import { Prisma, type PrismaClient } from "@prisma/client";

const ADMIN_LIST_PAGE_SIZE = 20;

export type AdminUserListQuery = {
  page: number;
  search: string;
  status: "all" | "active" | "inactive";
};

export type AdminProjectListQuery = {
  page: number;
  search: string;
  status: "all" | "active" | "overdue";
  sort: "deadline" | "progress";
};

function getPagination(page: number, total: number) {
  return {
    page,
    pageSize: ADMIN_LIST_PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / ADMIN_LIST_PAGE_SIZE)),
  };
}

function getUserWhere(query: AdminUserListQuery): Prisma.UserWhereInput {
  const clauses: Prisma.UserWhereInput[] = [];

  if (query.search) {
    clauses.push({
      OR: [
        { fullName: { contains: query.search, mode: "insensitive" } },
        { email: { contains: query.search, mode: "insensitive" } },
      ],
    });
  }

  if (query.status === "active") {
    clauses.push({ status: "active" });
  } else if (query.status === "inactive") {
    clauses.push({ status: { not: "active" } });
  }

  return clauses.length ? { AND: clauses } : {};
}

function getProjectSearchWhere(search: string): Prisma.ProjectWhereInput {
  if (!search) return {};

  return {
    OR: [
      { name: { contains: search, mode: "insensitive" } },
      { course: { contains: search, mode: "insensitive" } },
      {
        members: {
          some: {
            status: "active",
            role: "leader",
            OR: [
              { displayName: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          },
        },
      },
    ],
  };
}

function getProjectWhere(
  searchWhere: Prisma.ProjectWhereInput,
  status: AdminProjectListQuery["status"],
  today: Date,
): Prisma.ProjectWhereInput {
  const clauses: Prisma.ProjectWhereInput[] = [];
  if (Object.keys(searchWhere).length) clauses.push(searchWhere);

  if (status === "active") {
    clauses.push({
      status: "active",
      OR: [{ endDate: null }, { endDate: { gte: today } }],
    });
  } else if (status === "overdue") {
    clauses.push({ status: "active", endDate: { lt: today } });
  }

  return clauses.length ? { AND: clauses } : {};
}

type ProjectRow = {
  id: string;
  name: string;
  course: string;
  status: string;
  endDate: Date | null;
  members: { displayName: string }[];
  _count: { members: number; tasks: number };
};

export class AdminDirectoryService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listUsers(query: AdminUserListQuery) {
    const where = getUserWhere(query);
    const skip = (query.page - 1) * ADMIN_LIST_PAGE_SIZE;
    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: ADMIN_LIST_PAGE_SIZE,
        select: {
          id: true,
          fullName: true,
          email: true,
          status: true,
          createdAt: true,
        },
      }),
    ]);
    const projectCountRows = users.length
      ? await this.prisma.$queryRaw<{ userId: string; count: bigint | number }[]>(Prisma.sql`
          SELECT "user_id" AS "userId", COUNT(DISTINCT "project_id")::bigint AS "count"
          FROM "project_members"
          WHERE "status" = 'active'
            AND "user_id" IN (${Prisma.join(users.map((user) => user.id))})
          GROUP BY "user_id"
        `)
      : [];
    const projectCountByUserId = new Map(
      projectCountRows.map((row) => [row.userId, Number(row.count)]),
    );

    return {
      users: users.map((user) => ({
        id: user.id,
        name: user.fullName,
        email: user.email,
        status: user.status,
        projectCount: projectCountByUserId.get(user.id) ?? 0,
        joinedAt: user.createdAt.toISOString(),
      })),
      pagination: getPagination(query.page, total),
    };
  }

  async listProjects(query: AdminProjectListQuery) {
    const todayDate = this.now();
    const today = new Date(Date.UTC(
      todayDate.getUTCFullYear(),
      todayDate.getUTCMonth(),
      todayDate.getUTCDate(),
    ));
    const searchWhere = getProjectSearchWhere(query.search);
    const where = getProjectWhere(searchWhere, query.status, today);
    const allWhere = getProjectWhere(searchWhere, "all", today);
    const skip = (query.page - 1) * ADMIN_LIST_PAGE_SIZE;

    const [total, allCount, activeCount, overdueCount, projects] = await Promise.all([
      this.prisma.project.count({ where }),
      this.prisma.project.count({ where: allWhere }),
      this.prisma.project.count({
        where: getProjectWhere(searchWhere, "active", today),
      }),
      this.prisma.project.count({
        where: getProjectWhere(searchWhere, "overdue", today),
      }),
      this.getProjectPage(query, where, searchWhere, today, skip),
    ]);

    const projectIds = projects.map((project) => project.id);
    const completedTaskCounts = projectIds.length
      ? await this.prisma.task.groupBy({
          by: ["projectId"],
          where: { projectId: { in: projectIds }, status: "done" },
          _count: { _all: true },
        })
      : [];
    const completedByProjectId = new Map(
      completedTaskCounts.map((row) => [row.projectId, row._count._all]),
    );

    return {
      projects: projects.map((project) => {
        const completedTasks = completedByProjectId.get(project.id) ?? 0;
        const progress = project._count.tasks
          ? Math.round((completedTasks / project._count.tasks) * 100)
          : 0;
        const isOverdue = project.status === "active"
          && project.endDate !== null
          && project.endDate < today;

        return {
          id: project.id,
          name: project.name,
          course: project.course,
          leader: project.members[0]?.displayName ?? "—",
          memberCount: project._count.members,
          progress,
          deadline: project.endDate?.toISOString().slice(0, 10) ?? null,
          status: isOverdue ? "overdue" : project.status,
        };
      }),
      pagination: getPagination(query.page, total),
      counts: {
        all: allCount,
        active: activeCount,
        overdue: overdueCount,
      },
    };
  }

  private async getProjectPage(
    query: AdminProjectListQuery,
    where: Prisma.ProjectWhereInput,
    searchWhere: Prisma.ProjectWhereInput,
    today: Date,
    skip: number,
  ): Promise<ProjectRow[]> {
    const select = {
      id: true,
      name: true,
      course: true,
      status: true,
      endDate: true,
      members: {
        where: { status: "active", role: "leader" },
        orderBy: { joinedAt: "asc" as const },
        take: 1,
        select: { displayName: true },
      },
      _count: {
        select: {
          members: { where: { status: "active" } },
          tasks: true,
        },
      },
    } satisfies Prisma.ProjectSelect;

    if (query.sort === "deadline") {
      return this.prisma.project.findMany({
        where,
        orderBy: [{ endDate: { sort: "asc", nulls: "last" } }, { id: "asc" }],
        skip,
        take: ADMIN_LIST_PAGE_SIZE,
        select,
      });
    }

    const pattern = `%${query.search}%`;
    const searchSql = query.search
      ? Prisma.sql`
          AND (
            p."name" ILIKE ${pattern}
            OR p."course" ILIKE ${pattern}
            OR EXISTS (
              SELECT 1
              FROM "project_members" pm
              WHERE pm."project_id" = p."id"
                AND pm."status" = 'active'
                AND pm."role" = 'leader'
                AND (
                  pm."display_name" ILIKE ${pattern}
                  OR pm."email" ILIKE ${pattern}
                )
            )
          )
        `
      : Prisma.empty;
    const statusSql = query.status === "active"
      ? Prisma.sql`
          AND p."status" = 'active'
          AND (p."end_date" IS NULL OR p."end_date" >= ${today})
        `
      : query.status === "overdue"
        ? Prisma.sql`AND p."status" = 'active' AND p."end_date" < ${today}`
        : Prisma.empty;
    const orderedIds = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT p."id" AS "id"
      FROM "projects" p
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*) AS "totalCount",
          COUNT(*) FILTER (WHERE t."status" = 'done') AS "completedCount"
        FROM "tasks" t
        WHERE t."project_id" = p."id"
      ) task_counts ON TRUE
      WHERE TRUE
      ${searchSql}
      ${statusSql}
      ORDER BY COALESCE(
        task_counts."completedCount"::numeric
          / NULLIF(task_counts."totalCount"::numeric, 0),
        0
      ) DESC, p."id" ASC
      LIMIT ${ADMIN_LIST_PAGE_SIZE}
      OFFSET ${skip}
    `);

    if (!orderedIds.length) return [];

    const rows = await this.prisma.project.findMany({
      where: { AND: [where, { id: { in: orderedIds.map(({ id }) => id) } }] },
      select,
    });
    const rowsById = new Map(rows.map((project) => [project.id, project]));
    return orderedIds.flatMap(({ id }) => {
      const project = rowsById.get(id);
      return project ? [project] : [];
    });
  }
}
