import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Prisma, type PrismaClient } from "@prisma/client";
import { buildPresentation, list, type PresentationTemplate } from "../presentation/templates";
import { AppError } from "../utils/errors";

const projectForPresentationSelection = {
  id: true,
  name: true,
  course: true,
  description: true,
  members: {
    where: { status: "active" },
    orderBy: { createdAt: "asc" },
    select: { id: true, displayName: true, role: true },
  },
  tasks: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      dueAt: true,
      assigneeMemberId: true,
      assignee: { select: { displayName: true } },
      activities: {
        where: { action: "status_changed" },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true, newValue: true },
      },
    },
  },
} satisfies Prisma.ProjectSelect;

type ProjectForPresentation = Prisma.ProjectGetPayload<{
  select: typeof projectForPresentationSelection;
}>;

type ExportPresentationInput = {
  projectId: string;
  userId: string;
  templateId?: string;
};

function isDoneStatusChange(value: Prisma.JsonValue | null) {
  return value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && value.status === "done";
}

function getCompletionDate(task: ProjectForPresentation["tasks"][number]) {
  return task.activities.find((activity) => isDoneStatusChange(activity.newValue))?.createdAt ?? null;
}

function getSafeFilename(projectName: string) {
  const safeName = projectName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return `presentation-${safeName || "project"}.pptx`;
}

function toTemplateInput(project: ProjectForPresentation) {
  const rawTasks = project.tasks.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    assigneeId: task.assigneeMemberId,
    dueDate: task.dueAt,
    completedAt: getCompletionDate(task),
  }));
  const data = {
    project: {
      name: project.name,
      description: project.description,
      courseName: project.course,
      teamName: "Nhóm dự án",
      university: "",
      faculty: "",
      lecturer: "",
      // Export day in Vietnam time (YYYY-MM-DD), shown on the cover as the presentation date.
      presentationDate: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }),
    },
    members: project.members.map((member) => ({
      id: member.id,
      fullName: member.displayName,
      role: MEMBER_ROLE_LABELS[member.role] ?? "Thành viên",
    })),
    tasks: rawTasks,
  };
  const { mapProjectToPresentationData } = require("../presentation/utils/map-project-data") as {
    mapProjectToPresentationData: (raw: typeof data) => Record<string, unknown>;
  };
  // Same data shape as the sample decks in server/templates: the mapper derives statistics,
  // charts, timeline, task table, team duties and results from the real tasks, and leaves
  // editable "[...]" placeholders for content the app does not store (objectives, scope, ...).
  return mapProjectToPresentationData(data);
}

const MEMBER_ROLE_LABELS: Record<string, string> = {
  leader: "Trưởng nhóm",
  member: "Thành viên",
};

export class PresentationService {
  constructor(private readonly prisma: PrismaClient) {}

  listTemplates(): PresentationTemplate[] {
    return list();
  }

  async exportProject(input: ExportPresentationInput) {
    const templateId = input.templateId || "modern-tech";
    if (!list().some((template) => template.id === templateId)) {
      throw new AppError(400, "invalid_template", "Choose a valid presentation template");
    }

    const project = await this.prisma.project.findFirst({
      where: {
        id: input.projectId,
        members: { some: { userId: input.userId, status: "active" } },
      },
      select: projectForPresentationSelection,
    });
    if (!project) {
      throw new AppError(404, "project_not_found", "Project not found");
    }

    const tempDirectory = await mkdtemp(path.join(os.tmpdir(), "arena-presentation-"));
    const outputPath = path.join(tempDirectory, "presentation.pptx");
    try {
      // Default slide flow = the full 10-slide deck of the templates in server/templates.
      await buildPresentation(templateId, toTemplateInput(project), { outputPath });

      return {
        buffer: await readFile(outputPath),
        filename: getSafeFilename(project.name),
      };
    } finally {
      await rm(tempDirectory, { recursive: true, force: true });
    }
  }
}
