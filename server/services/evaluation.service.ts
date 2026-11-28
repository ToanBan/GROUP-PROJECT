import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../utils/errors";
import { writeAuditLog } from "./audit-log.service";
import { computeContribution, requiredBallots, type ContributionResult } from "./contribution-score";

type Transaction = Prisma.TransactionClient;
type Database = PrismaClient | Transaction;

const LOW_STARS_NEEDING_REASON = 2;
export const MAX_OPEN_DAYS = 30;
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * pending   – not opened yet (the leader may already have entered the group grade)
 * open      – members can submit/update ballots; closes at closesAt, or when the leader closes it if null
 * closed    – ballots frozen, peer ratings visible to the team
 * finalized – final scores locked (the leader can unlock them again)
 */
export type EvaluationStatus = "pending" | "open" | "closed" | "finalized";

export type RatingInput = { rateeMemberId: string; stars: number; comment: string | null };

type Actor = { id: string; displayName: string; role: string };

const evaluationSelection = {
  id: true,
  status: true,
  openedAt: true,
  closesAt: true,
  closedAt: true,
  groupGrade: true,
  finalizedAt: true,
} satisfies Prisma.ProjectEvaluationSelect;

type EvaluationRecord = Prisma.ProjectEvaluationGetPayload<{ select: typeof evaluationSelection }>;

/** 23:59:59.999 Vietnam time, `days` calendar days from today (1 = end of today). */
export function closingTimeAfterDays(days: number, now = new Date()) {
  const vietnamNow = new Date(now.getTime() + VIETNAM_OFFSET_MS);
  const startOfTodayVietnam = Date.UTC(vietnamNow.getUTCFullYear(), vietnamNow.getUTCMonth(), vietnamNow.getUTCDate());
  return new Date(startOfTodayVietnam + days * DAY_MS - VIETNAM_OFFSET_MS - 1);
}

function isDoneStatusChange(value: Prisma.JsonValue | null) {
  return value !== null && typeof value === "object" && !Array.isArray(value) && value.status === "done";
}

/** Peer ratings are only revealed once ballots are frozen, so nobody can watch who rated what. */
export function peerRatingsVisible(status: string | undefined) {
  return status === "closed" || status === "finalized";
}

export class EvaluationService {
  constructor(private readonly prisma: PrismaClient) {}

  // ------------------------------------------------------------------ helpers

  private async requireContext(db: Database, projectId: string, userId: string) {
    const project = await db.project.findUnique({ where: { id: projectId }, select: { id: true, name: true } });
    if (!project) throw new AppError(404, "project_not_found", "Project not found");

    const actor = await db.projectMember.findFirst({
      where: { projectId, userId, status: "active" },
      select: { id: true, displayName: true, role: true },
    });
    if (!actor) throw new AppError(403, "forbidden", "Only active project members can access the evaluation");
    return { project, actor };
  }

  private requireLeader(actor: Actor) {
    if (actor.role !== "leader") {
      throw new AppError(403, "forbidden", "Only the project leader can manage the evaluation");
    }
  }

  /** Close an open evaluation whose deadline has passed (stored lazily on access). */
  private async syncDeadline(db: Database, evaluation: EvaluationRecord | null) {
    if (!evaluation || evaluation.status !== "open" || !evaluation.closesAt || evaluation.closesAt > new Date()) {
      return evaluation;
    }
    return db.projectEvaluation.update({
      where: { id: evaluation.id },
      data: { status: "closed", closedAt: evaluation.closesAt },
      select: evaluationSelection,
    });
  }

  private async loadEvaluation(db: Database, projectId: string) {
    const evaluation = await db.projectEvaluation.findUnique({ where: { projectId }, select: evaluationSelection });
    return this.syncDeadline(db, evaluation);
  }

  private stateError(status: string) {
    const messages: Record<string, string> = {
      pending: "The evaluation has not been opened yet",
      open: "The evaluation is still open",
      closed: "The evaluation is closed",
      finalized: "Scores are finalized — unlock them first",
    };
    return new AppError(409, `evaluation_${status}`, messages[status] ?? "Invalid evaluation state");
  }

  private async activeMembers(db: Database, projectId: string) {
    return db.projectMember.findMany({
      where: { projectId, status: "active" },
      orderBy: { createdAt: "asc" },
      select: { id: true, displayName: true, role: true },
    });
  }

  /**
   * Contribution for the whole team. Before ballots are frozen the peer part is left out (equal split),
   * so the task part and a provisional score are visible at any time without revealing ratings.
   */
  private async computeResults(db: Database, projectId: string, evaluation: EvaluationRecord | null) {
    const includePeer = peerRatingsVisible(evaluation?.status);
    const [members, tasks, ratings] = await Promise.all([
      this.activeMembers(db, projectId),
      db.task.findMany({
        where: { projectId },
        select: {
          assigneeMemberId: true,
          status: true,
          difficulty: true,
          dueAt: true,
          activities: {
            where: { action: "status_changed" },
            orderBy: { createdAt: "desc" },
            select: { createdAt: true, newValue: true },
          },
        },
      }),
      evaluation
        ? db.peerRating.findMany({
          where: { evaluationId: evaluation.id },
          select: { raterMemberId: true, rateeMemberId: true, stars: true, comment: true },
        })
        : Promise.resolve([]),
    ]);

    const result = computeContribution({
      members,
      tasks: tasks.map((task) => ({
        assigneeMemberId: task.assigneeMemberId,
        status: task.status,
        difficulty: task.difficulty,
        dueAt: task.dueAt,
        completedAt: task.activities.find((activity) => isDoneStatusChange(activity.newValue))?.createdAt ?? null,
      })),
      ratings: includePeer ? ratings : [],
      groupGrade: evaluation?.groupGrade === null || evaluation?.groupGrade === undefined ? null : Number(evaluation.groupGrade),
    });
    return { members, ratings, result, includePeer };
  }

  /** The evaluation row, created as "pending" when the leader acts before opening it. */
  private async ensureEvaluation(db: Database, projectId: string) {
    const existing = await this.loadEvaluation(db, projectId);
    if (existing) return existing;
    return db.projectEvaluation.create({ data: { projectId, status: "pending" }, select: evaluationSelection });
  }

  private audit(db: Database, userId: string, actor: Actor, project: { id: string; name: string }, evaluationId: string,
    action: string, metadata?: Prisma.InputJsonValue) {
    return writeAuditLog(db, {
      actorUserId: userId,
      actorName: actor.displayName,
      action,
      entityType: "evaluation",
      entityId: evaluationId,
      entityName: project.name,
      projectId: project.id,
      projectName: project.name,
      ...(metadata === undefined ? {} : { metadata }),
    });
  }

  // ------------------------------------------------------------------ read

  async getEvaluation(projectId: string, userId: string) {
    const { actor } = await this.requireContext(this.prisma, projectId, userId);
    const evaluation = await this.loadEvaluation(this.prisma, projectId);
    const isLeader = actor.role === "leader";
    const { members, ratings, result, includePeer } = await this.computeResults(this.prisma, projectId, evaluation);

    const memberIds = new Set(members.map((member) => member.id));
    const submittedIds = [...new Set(ratings.map((rating) => rating.raterMemberId))].filter((id) => memberIds.has(id));
    const storedScores = evaluation
      ? (await this.prisma.memberScore.findMany({
        where: { evaluationId: evaluation.id },
        select: { memberId: true, suggestedScore: true, finalScore: true },
      })).map((score) => ({
        memberId: score.memberId,
        suggestedScore: Number(score.suggestedScore),
        finalScore: Number(score.finalScore),
      }))
      : [];

    return {
      actor,
      members,
      isLeader,
      evaluation,
      submission: {
        submittedCount: submittedIds.length,
        requiredCount: members.length > 1 ? requiredBallots(members.length) : 0,
        total: members.length,
        hasSubmitted: submittedIds.includes(actor.id),
        // Who has submitted (not what) — leader only, so they can remind the others.
        submittedMemberIds: isLeader ? submittedIds : null,
      },
      myRatings: ratings
        .filter((rating) => rating.raterMemberId === actor.id)
        .map(({ rateeMemberId, stars, comment }) => ({ rateeMemberId, stars, comment })),
      results: {
        contribution: result as ContributionResult,
        peerVisible: includePeer,
        // Reasons behind low ratings — leader only, never with the rater's identity, only once frozen.
        lowRatingReasons: isLeader && includePeer
          ? ratings
            .filter((rating) => rating.stars <= LOW_STARS_NEEDING_REASON && rating.comment && memberIds.has(rating.rateeMemberId))
            .map((rating) => ({ memberId: rating.rateeMemberId, stars: rating.stars, comment: rating.comment! }))
          : [],
        // Locked scores, or — after an unlock — the previously finalized ones for comparison.
        finalScores: storedScores,
      },
    };
  }

  // ------------------------------------------------------------------ leader actions

  /**
   * Open (or reopen / extend) for a number of days — closing at 23:59 Vietnam time on the last day —
   * or with no deadline (`closesInDays` null) until the leader closes it. Ballots already cast are kept.
   */
  openEvaluation(projectId: string, userId: string, closesInDays: number | null) {
    return this.prisma.$transaction(async (transaction) => {
      const { project, actor } = await this.requireContext(transaction, projectId, userId);
      this.requireLeader(actor);

      if (closesInDays !== null && (!Number.isInteger(closesInDays) || closesInDays < 1 || closesInDays > MAX_OPEN_DAYS)) {
        throw new AppError(400, "invalid_request", `The evaluation can stay open 1–${MAX_OPEN_DAYS} days`);
      }
      const current = await this.ensureEvaluation(transaction, projectId);
      if (current.status === "finalized") throw this.stateError("finalized");

      const closesAt = closesInDays === null ? null : closingTimeAfterDays(closesInDays);
      const evaluation = await transaction.projectEvaluation.update({
        where: { id: current.id },
        data: {
          status: "open",
          closesAt,
          closedAt: null,
          openedAt: current.status === "pending" ? new Date() : current.openedAt ?? new Date(),
        },
        select: evaluationSelection,
      });

      await this.audit(transaction, userId, actor, project, evaluation.id, "evaluation.opened", {
        closesAt: closesAt?.toISOString() ?? null,
        days: closesInDays,
        previousStatus: current.status,
      });
      return evaluation;
    });
  }

  closeEvaluation(projectId: string, userId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const { project, actor } = await this.requireContext(transaction, projectId, userId);
      this.requireLeader(actor);
      const current = await this.loadEvaluation(transaction, projectId);
      if (!current || current.status !== "open") throw this.stateError(current?.status ?? "pending");

      const evaluation = await transaction.projectEvaluation.update({
        where: { id: current.id },
        data: { status: "closed", closedAt: new Date() },
        select: evaluationSelection,
      });
      await this.audit(transaction, userId, actor, project, evaluation.id, "evaluation.closed");
      return evaluation;
    });
  }

  /** Allowed at any time before scores are finalized — before, during or after the evaluation. */
  setGroupGrade(projectId: string, userId: string, groupGrade: number) {
    return this.prisma.$transaction(async (transaction) => {
      const { project, actor } = await this.requireContext(transaction, projectId, userId);
      this.requireLeader(actor);
      const current = await this.ensureEvaluation(transaction, projectId);
      if (current.status === "finalized") throw this.stateError("finalized");

      const evaluation = await transaction.projectEvaluation.update({
        where: { id: current.id },
        data: { groupGrade: new Prisma.Decimal(groupGrade) },
        select: evaluationSelection,
      });
      await this.audit(transaction, userId, actor, project, evaluation.id, "evaluation.grade_set", {
        groupGrade,
        previousGroupGrade: current.groupGrade === null ? null : Number(current.groupGrade),
      });
      return evaluation;
    });
  }

  /** Locks the final scores. An evaluation that is still pending or open is closed in the same step. */
  finalizeScores(projectId: string, userId: string, scores: { memberId: string; finalScore: number }[]) {
    return this.prisma.$transaction(async (transaction) => {
      const { project, actor } = await this.requireContext(transaction, projectId, userId);
      this.requireLeader(actor);
      const current = await this.ensureEvaluation(transaction, projectId);
      if (current.status === "finalized") throw this.stateError("finalized");
      if (current.groupGrade === null) {
        throw new AppError(409, "group_grade_required", "Enter the group grade before finalizing scores");
      }

      const now = new Date();
      const closed = current.status === "closed"
        ? current
        : await transaction.projectEvaluation.update({
          where: { id: current.id },
          data: { status: "closed", closedAt: now },
          select: evaluationSelection,
        });

      const { members, result } = await this.computeResults(transaction, projectId, closed);
      const byMember = new Map(scores.map((score) => [score.memberId, score.finalScore]));
      if (byMember.size !== scores.length || members.length !== scores.length || members.some((member) => !byMember.has(member.id))) {
        throw new AppError(400, "invalid_request", "Provide exactly one final score for every active member");
      }

      await transaction.memberScore.deleteMany({ where: { evaluationId: current.id } });
      await transaction.memberScore.createMany({
        data: result.members.map((member) => ({
          evaluationId: current.id,
          projectId,
          memberId: member.memberId,
          suggestedScore: new Prisma.Decimal(member.suggestedScore ?? 0),
          finalScore: new Prisma.Decimal(byMember.get(member.memberId)!),
        })),
      });
      const evaluation = await transaction.projectEvaluation.update({
        where: { id: current.id },
        data: { status: "finalized", finalizedAt: now },
        select: evaluationSelection,
      });

      await this.audit(transaction, userId, actor, project, evaluation.id, "evaluation.finalized", {
        groupGrade: Number(current.groupGrade),
        closedEvaluation: current.status !== "closed",
        scores: result.members.map((member) => ({
          member: member.displayName,
          suggested: member.suggestedScore,
          final: byMember.get(member.memberId),
        })),
      });
      return evaluation;
    });
  }

  /** Reopens finalized scores for editing (e.g. the lecturer changed the grade). Previous scores stay for comparison. */
  unlockScores(projectId: string, userId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const { project, actor } = await this.requireContext(transaction, projectId, userId);
      this.requireLeader(actor);
      const current = await this.loadEvaluation(transaction, projectId);
      if (!current || current.status !== "finalized") {
        throw new AppError(409, "evaluation_not_finalized", "Scores are not finalized");
      }

      const previous = await transaction.memberScore.findMany({
        where: { evaluationId: current.id },
        select: { member: { select: { displayName: true } }, finalScore: true },
      });
      const evaluation = await transaction.projectEvaluation.update({
        where: { id: current.id },
        data: { status: "closed", finalizedAt: null },
        select: evaluationSelection,
      });
      await this.audit(transaction, userId, actor, project, evaluation.id, "evaluation.unlocked", {
        previousScores: previous.map((score) => ({ member: score.member.displayName, final: Number(score.finalScore) })),
      });
      return evaluation;
    });
  }

  // ------------------------------------------------------------------ member action

  submitRatings(projectId: string, userId: string, ratings: RatingInput[]) {
    return this.prisma.$transaction(async (transaction) => {
      const { project, actor } = await this.requireContext(transaction, projectId, userId);
      const evaluation = await this.loadEvaluation(transaction, projectId);
      if (!evaluation || evaluation.status !== "open") throw this.stateError(evaluation?.status ?? "pending");
      const others = (await this.activeMembers(transaction, projectId)).filter((member) => member.id !== actor.id);

      const byRatee = new Map(ratings.map((rating) => [rating.rateeMemberId, rating]));
      if (byRatee.size !== ratings.length || ratings.length !== others.length || others.some((member) => !byRatee.has(member.id))) {
        throw new AppError(400, "invalid_request", "Rate every other active member exactly once");
      }
      if (ratings.some((rating) => rating.stars <= LOW_STARS_NEEDING_REASON && !rating.comment?.trim())) {
        throw new AppError(400, "reason_required", "A reason is required for ratings of 1 or 2 stars");
      }

      // Submitting again replaces the previous ballot (allowed until the evaluation closes).
      await transaction.peerRating.deleteMany({ where: { evaluationId: evaluation.id, raterMemberId: actor.id } });
      await transaction.peerRating.createMany({
        data: ratings.map((rating) => ({
          evaluationId: evaluation.id,
          projectId,
          raterMemberId: actor.id,
          rateeMemberId: rating.rateeMemberId,
          stars: rating.stars,
          comment: rating.comment?.trim() || null,
        })),
      });

      // The log records that a ballot was cast, never its content.
      await this.audit(transaction, userId, actor, project, evaluation.id, "evaluation.rating_submitted");
    });
  }
}
