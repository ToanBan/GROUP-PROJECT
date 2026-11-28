import { Prisma, type PrismaClient } from "@prisma/client";

export type AdminOverviewRange = "7d" | "30d" | "90d";

const rangeDays: Record<AdminOverviewRange, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

const activitySelection = {
  id: true,
  action: true,
  newValue: true,
  createdAt: true,
  actorMember: { select: { displayName: true } },
  task: {
    select: {
      title: true,
      project: { select: { name: true } },
    },
  },
} satisfies Prisma.TaskActivitySelect;

type ActivitySummary = Prisma.TaskActivityGetPayload<{
  select: typeof activitySelection;
}>;

type CountRow = { count: bigint | number };
type ProjectBucketRow = { bucketIndex: number; count: bigint | number };

function getActivityLabel(activity: ActivitySummary): string {
  if (activity.action === "created") return "tạo công việc";
  if (activity.action === "difficulty_changed") return "đổi độ khó công việc";

  const newValue = activity.newValue;
  const status = typeof newValue === "object" && newValue !== null && "status" in newValue
    ? newValue.status
    : null;

  if (activity.action === "status_changed" && status === "done") {
    return "hoàn thành công việc";
  }
  return "cập nhật trạng thái công việc";
}

export class AdminOverviewService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getOverview(range: AdminOverviewRange) {
    const end = this.now();
    const days = rangeDays[range];
    const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
    const bucketDays = range === "7d" ? 1 : 7;
    const bucketSeconds = bucketDays * 24 * 60 * 60;
    const bucketCount = Math.ceil(days / bucketDays);
    const today = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));

    const [
      totalUsers,
      activeProjects,
      overdueProjects,
      completedTaskRows,
      projectBuckets,
      activities,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.project.count({ where: { status: "active" } }),
      this.prisma.project.count({
        where: {
          status: "active",
          endDate: { lt: today },
        },
      }),
      this.prisma.$queryRaw<CountRow[]>(Prisma.sql`
        SELECT COUNT(DISTINCT "task_id")::bigint AS "count"
        FROM "task_activities"
        WHERE "action" = 'status_changed'
          AND "created_at" >= ${start}
          AND "created_at" < ${end}
          AND "new_value" ->> 'status' = 'done'
      `),
      this.prisma.$queryRaw<ProjectBucketRow[]>(Prisma.sql`
        SELECT
          FLOOR(EXTRACT(EPOCH FROM ("created_at" - ${start})) / ${bucketSeconds})::int AS "bucketIndex",
          COUNT(*)::bigint AS "count"
        FROM "projects"
        WHERE "created_at" >= ${start}
          AND "created_at" < ${end}
        GROUP BY 1
        ORDER BY 1
      `),
      this.prisma.taskActivity.findMany({
        where: {
          createdAt: { gte: start, lt: end },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 20,
        select: activitySelection,
      }),
    ]);

    const projectCounts = new Map(
      projectBuckets.map((row) => [row.bucketIndex, Number(row.count)]),
    );
    const bucketLengthMs = bucketSeconds * 1000;
    const projectCreationSeries = Array.from({ length: bucketCount }, (_, bucketIndex) => {
      const bucketStart = new Date(start.getTime() + bucketIndex * bucketLengthMs);
      const bucketEnd = new Date(Math.min(bucketStart.getTime() + bucketLengthMs, end.getTime()));
      return {
        start: bucketStart.toISOString(),
        end: bucketEnd.toISOString(),
        count: projectCounts.get(bucketIndex) ?? 0,
      };
    });

    return {
      range,
      period: { start: start.toISOString(), end: end.toISOString() },
      metrics: {
        totalUsers,
        activeProjects,
        completedTasks: Number(completedTaskRows[0]?.count ?? 0),
      },
      alerts: {
        overdueProjects,
      },
      projectCreationSeries,
      recentActivity: activities.map((activity) => ({
        id: activity.id,
        actor: activity.actorMember.displayName,
        action: getActivityLabel(activity),
        subject: activity.task.title,
        project: activity.task.project.name,
        createdAt: activity.createdAt.toISOString(),
      })),
    };
  }
}
