import type { Request, RequestHandler } from "express";
import { AppError } from "../utils/errors";
import type { EvaluationService } from "../services/evaluation.service";

type EvaluationView = Awaited<ReturnType<EvaluationService["getEvaluation"]>>;

const pct = (value: number) => Math.round(value * 10000) / 100;
const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

function serializeEvaluationView(view: EvaluationView) {
  const { evaluation, submission, results } = view;
  return {
    viewer: { member_id: view.actor.id, is_leader: view.isLeader },
    members: view.members.map((member) => ({ id: member.id, display_name: member.displayName, role: member.role })),
    evaluation: evaluation && {
      status: evaluation.status,
      opened_at: evaluation.openedAt?.toISOString() ?? null,
      closes_at: evaluation.closesAt?.toISOString() ?? null,
      closed_at: evaluation.closedAt?.toISOString() ?? null,
      group_grade: evaluation.groupGrade === null ? null : Number(evaluation.groupGrade),
      finalized_at: evaluation.finalizedAt?.toISOString() ?? null,
    },
    submission: {
      submitted_count: submission.submittedCount,
      required_count: submission.requiredCount,
      total: submission.total,
      has_submitted: submission.hasSubmitted,
      submitted_member_ids: submission.submittedMemberIds,
    },
    my_ratings: view.myRatings.map((rating) => ({
      ratee_member_id: rating.rateeMemberId,
      stars: rating.stars,
      comment: rating.comment,
    })),
    results: {
      // Peer ratings stay hidden until ballots are frozen; until then shares and scores are provisional.
      peer_visible: results.peerVisible,
      member_count: results.contribution.memberCount,
      fair_share: pct(results.contribution.fairShare),
      total_task_points: results.contribution.totalTaskPoints,
      peer: {
        submitted_count: results.peerVisible ? results.contribution.peer.submittedCount : submission.submittedCount,
        required_count: results.contribution.peer.requiredCount || submission.requiredCount,
        applied: results.contribution.peer.applied,
        neutral_stars: results.contribution.peer.neutralStars === null ? null : round(results.contribution.peer.neutralStars),
      },
      members: results.contribution.members.map((member) => ({
        member_id: member.memberId,
        display_name: member.displayName,
        completed_tasks: member.completedTasks,
        late_tasks: member.lateTasks,
        no_deadline_tasks: member.noDeadlineTasks,
        task_points: member.taskPoints,
        task_share: pct(member.taskShare),
        average_stars: results.peerVisible ? member.averageStars : null,
        ratings_received: results.peerVisible ? member.ratingsReceived : null,
        peer_share: results.peerVisible ? pct(member.peerShare) : null,
        final_share: pct(member.finalShare),
        coefficient: round(member.coefficient, 3),
        suggested_score: member.suggestedScore,
        warning: member.warning,
      })),
      low_rating_reasons: results.lowRatingReasons.map((reason) => ({
        member_id: reason.memberId,
        stars: reason.stars,
        comment: reason.comment,
      })),
      final_scores: results.finalScores.map((score) => ({
        member_id: score.memberId,
        suggested_score: score.suggestedScore,
        final_score: score.finalScore,
      })),
    },
  };
}

function requireContext(request: Request) {
  const user = request.authUser;
  if (!user) throw new AppError(401, "unauthorized", "A valid access token is required");
  const projectId = request.params.projectId;
  if (typeof projectId !== "string") throw new AppError(400, "invalid_request", "A valid project ID is required");
  return { userId: user.id, projectId };
}

export function createEvaluationController(evaluationService: EvaluationService) {
  const respond = async (request: Request, response: Parameters<RequestHandler>[1], status = 200) => {
    const { userId, projectId } = requireContext(request);
    const view = await evaluationService.getEvaluation(projectId, userId);
    response.status(status).json(serializeEvaluationView(view));
  };

  return {
    get: (async (request, response) => {
      await respond(request, response);
    }) satisfies RequestHandler,

    open: (async (request, response) => {
      const { userId, projectId } = requireContext(request);
      await evaluationService.openEvaluation(projectId, userId, request.body.closes_in_days);
      await respond(request, response);
    }) satisfies RequestHandler,

    close: (async (request, response) => {
      const { userId, projectId } = requireContext(request);
      await evaluationService.closeEvaluation(projectId, userId);
      await respond(request, response);
    }) satisfies RequestHandler,

    submitRatings: (async (request, response) => {
      const { userId, projectId } = requireContext(request);
      await evaluationService.submitRatings(projectId, userId, request.body.ratings.map(
        (rating: { ratee_member_id: string; stars: number; comment: string | null }) => ({
          rateeMemberId: rating.ratee_member_id,
          stars: rating.stars,
          comment: rating.comment,
        }),
      ));
      await respond(request, response);
    }) satisfies RequestHandler,

    setGrade: (async (request, response) => {
      const { userId, projectId } = requireContext(request);
      await evaluationService.setGroupGrade(projectId, userId, request.body.group_grade);
      await respond(request, response);
    }) satisfies RequestHandler,

    unlock: (async (request, response) => {
      const { userId, projectId } = requireContext(request);
      await evaluationService.unlockScores(projectId, userId);
      await respond(request, response);
    }) satisfies RequestHandler,

    finalize: (async (request, response) => {
      const { userId, projectId } = requireContext(request);
      await evaluationService.finalizeScores(projectId, userId, request.body.scores.map(
        (score: { member_id: string; final_score: number }) => ({ memberId: score.member_id, finalScore: score.final_score }),
      ));
      await respond(request, response);
    }) satisfies RequestHandler,
  };
}
