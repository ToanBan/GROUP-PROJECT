/**
 * Contribution score — pure calculation, no database access.
 *
 *   task points     = difficulty weight × deadline factor, for each DONE task, credited to its assignee
 *   task share      = member task points / team task points            (equal split when the team has none)
 *   peer share      = member average stars / sum of averages           (equal split when too few ballots)
 *   final share     = 80% task share + 20% peer share
 *   coefficient     = 0.5 + 0.5 × memberCount × final share            (half the pool equal, half by share)
 *   suggested score = min(10, group grade × coefficient), rounded to 0.1
 *
 * Peer ratings: each member rates every other member 1–5 stars. A ballot is counted only when at least
 * half the team (rounded up) has submitted; a missing ballot counts as "equal stars for everyone",
 * set to the average of all stars actually given, so it favours nobody.
 */

export const DIFFICULTY_WEIGHTS = { easy: 1, medium: 2, hard: 3, very_hard: 5 } as const;
export type TaskDifficulty = keyof typeof DIFFICULTY_WEIGHTS;

export const TASK_WEIGHT = 0.8;
export const PEER_WEIGHT = 0.2;
export const LATE_FACTOR = 0.9;
export const MAX_SCORE = 10;
/** Average stars at or below this, while the task share is at least the fair share, triggers a warning. */
export const LOW_STARS_WARNING = 2;

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ScoreMember = { id: string; displayName: string };

export type ScoreTask = {
  assigneeMemberId: string | null;
  status: string;
  difficulty: string;
  /** Due date as stored by the app: midnight UTC of the due day. */
  dueAt: Date | null;
  /** When the task last moved to "done" (null if unknown). */
  completedAt: Date | null;
};

export type ScoreRating = { raterMemberId: string; rateeMemberId: string; stars: number };

export type MemberContribution = {
  memberId: string;
  displayName: string;
  completedTasks: number;
  lateTasks: number;
  noDeadlineTasks: number;
  taskPoints: number;
  taskShare: number;
  /** Average of the stars this member actually received (null when nobody rated them). */
  averageStars: number | null;
  ratingsReceived: number;
  peerShare: number;
  finalShare: number;
  coefficient: number;
  suggestedScore: number | null;
  /** High task share but very low peer stars — the leader should look before finalizing. */
  warning: boolean;
};

export type ContributionResult = {
  memberCount: number;
  fairShare: number;
  totalTaskPoints: number;
  peer: {
    submittedCount: number;
    requiredCount: number;
    applied: boolean;
    /** Stars assigned to every cell of a missing ballot (null when peer ratings are not applied). */
    neutralStars: number | null;
  };
  members: MemberContribution[];
};

const round = (value: number, digits: number) => {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

export function difficultyWeight(difficulty: string): number {
  return DIFFICULTY_WEIGHTS[difficulty as TaskDifficulty] ?? DIFFICULTY_WEIGHTS.medium;
}

/** Late = completed after the end of the due day in Vietnam time. Unknown dates are never late. */
export function isLate(dueAt: Date | null, completedAt: Date | null): boolean {
  if (!dueAt || !completedAt) return false;
  const endOfDueDayVietnam = dueAt.getTime() + DAY_MS - VIETNAM_OFFSET_MS;
  return completedAt.getTime() >= endOfDueDayVietnam;
}

export function requiredBallots(memberCount: number): number {
  return Math.ceil(memberCount / 2);
}

export function computeContribution(input: {
  members: ScoreMember[];
  tasks: ScoreTask[];
  ratings: ScoreRating[];
  groupGrade?: number | null;
}): ContributionResult {
  const { members } = input;
  const n = members.length;
  const fairShare = n ? 1 / n : 0;
  const memberIds = new Set(members.map((member) => member.id));

  // ---- task part
  const taskStats = new Map(members.map((member) => [member.id, { points: 0, done: 0, late: 0, noDeadline: 0 }]));
  for (const task of input.tasks) {
    if (task.status !== "done" || !task.assigneeMemberId) continue;
    const stats = taskStats.get(task.assigneeMemberId);
    if (!stats) continue; // assignee left the team
    const late = isLate(task.dueAt, task.completedAt);
    stats.points += difficultyWeight(task.difficulty) * (late ? LATE_FACTOR : 1);
    stats.done += 1;
    if (late) stats.late += 1;
    if (!task.dueAt) stats.noDeadline += 1;
  }
  const totalTaskPoints = [...taskStats.values()].reduce((sum, stats) => sum + stats.points, 0);

  // ---- peer part (only ratings between current members, never self)
  const ratings = input.ratings.filter((rating) => rating.raterMemberId !== rating.rateeMemberId
    && memberIds.has(rating.raterMemberId) && memberIds.has(rating.rateeMemberId)
    && rating.stars >= 1 && rating.stars <= 5);
  const submitters = new Set(ratings.map((rating) => rating.raterMemberId));
  const requiredCount = n > 1 ? requiredBallots(n) : 0;
  const peerApplied = n > 1 && submitters.size >= requiredCount;
  const neutralStars = peerApplied
    ? ratings.reduce((sum, rating) => sum + rating.stars, 0) / ratings.length
    : null;
  const starsByPair = new Map(ratings.map((rating) => [`${rating.raterMemberId}:${rating.rateeMemberId}`, rating.stars]));

  const filledAverage = new Map<string, number>();
  for (const ratee of members) {
    if (!peerApplied || neutralStars === null) break;
    const cells = members.filter((rater) => rater.id !== ratee.id)
      .map((rater) => starsByPair.get(`${rater.id}:${ratee.id}`) ?? neutralStars);
    filledAverage.set(ratee.id, cells.reduce((sum, stars) => sum + stars, 0) / cells.length);
  }
  const filledTotal = [...filledAverage.values()].reduce((sum, value) => sum + value, 0);

  const grade = input.groupGrade ?? null;
  const contributions = members.map((member): MemberContribution => {
    const stats = taskStats.get(member.id)!;
    const received = ratings.filter((rating) => rating.rateeMemberId === member.id);
    const averageStars = received.length
      ? received.reduce((sum, rating) => sum + rating.stars, 0) / received.length
      : null;
    const taskShare = totalTaskPoints > 0 ? stats.points / totalTaskPoints : fairShare;
    const peerShare = peerApplied && filledTotal > 0 ? filledAverage.get(member.id)! / filledTotal : fairShare;
    const finalShare = TASK_WEIGHT * taskShare + PEER_WEIGHT * peerShare;
    const coefficient = n ? 0.5 + 0.5 * n * finalShare : 0;
    return {
      memberId: member.id,
      displayName: member.displayName,
      completedTasks: stats.done,
      lateTasks: stats.late,
      noDeadlineTasks: stats.noDeadline,
      taskPoints: round(stats.points, 2),
      taskShare,
      averageStars: averageStars === null ? null : round(averageStars, 2),
      ratingsReceived: received.length,
      peerShare,
      finalShare,
      coefficient,
      suggestedScore: grade === null ? null : round(Math.min(MAX_SCORE, Math.max(0, grade * coefficient)), 1),
      warning: averageStars !== null && averageStars <= LOW_STARS_WARNING && taskShare >= fairShare - 1e-9,
    };
  });

  return {
    memberCount: n,
    fairShare,
    totalTaskPoints: round(totalTaskPoints, 2),
    peer: { submittedCount: submitters.size, requiredCount, applied: peerApplied, neutralStars },
    members: contributions,
  };
}
