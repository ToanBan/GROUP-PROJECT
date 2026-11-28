import { describe, expect, it } from "vitest";
import { computeContribution, isLate, requiredBallots, type ScoreTask } from "../services/contribution-score";

const members = [
  { id: "an", displayName: "An" },
  { id: "binh", displayName: "Bình" },
  { id: "chi", displayName: "Chi" },
];

const due = (day: string) => new Date(`${day}T00:00:00.000Z`);
const at = (iso: string) => new Date(iso);

function done(assignee: string, difficulty: string, dueAt: Date | null, completedAt: Date | null): ScoreTask {
  return { assigneeMemberId: assignee, status: "done", difficulty, dueAt, completedAt };
}

// The worked example agreed on: An 6 points, Bình 9.5, Chi 4 (one hard task still in progress).
const exampleTasks: ScoreTask[] = [
  done("an", "hard", due("2026-10-01"), at("2026-09-30T10:00:00+07:00")),
  done("an", "medium", null, at("2026-10-02T10:00:00+07:00")),
  done("an", "easy", due("2026-10-05"), at("2026-10-05T20:00:00+07:00")),
  done("binh", "very_hard", due("2026-11-05"), at("2026-11-06T09:00:00+07:00")), // late
  done("binh", "hard", due("2026-10-10"), at("2026-10-09T09:00:00+07:00")),
  done("binh", "medium", due("2026-10-20"), at("2026-10-19T09:00:00+07:00")), // difficulty left at default
  done("chi", "medium", due("2026-11-01"), at("2026-10-30T09:00:00+07:00")),
  done("chi", "medium", null, null),
  { assigneeMemberId: "chi", status: "in_progress", difficulty: "hard", dueAt: null, completedAt: null },
  { assigneeMemberId: "chi", status: "review", difficulty: "hard", dueAt: null, completedAt: null },
  { assigneeMemberId: null, status: "done", difficulty: "hard", dueAt: null, completedAt: null },
];

const pct = (value: number) => Math.round(value * 1000) / 10;

describe("computeContribution — task part", () => {
  it("scores done tasks by difficulty and lateness only", () => {
    const result = computeContribution({ members, tasks: exampleTasks, ratings: [] });
    const [an, binh, chi] = result.members;

    expect(result.totalTaskPoints).toBe(19.5);
    expect([an.taskPoints, binh.taskPoints, chi.taskPoints]).toEqual([6, 9.5, 4]);
    expect([pct(an.taskShare), pct(binh.taskShare), pct(chi.taskShare)]).toEqual([30.8, 48.7, 20.5]);
    expect(binh.lateTasks).toBe(1);
    expect(an.noDeadlineTasks).toBe(1);
    expect(chi.completedTasks).toBe(2);
  });

  it("treats the due day as ending at midnight Vietnam time", () => {
    expect(isLate(due("2026-10-05"), at("2026-10-05T23:59:00+07:00"))).toBe(false);
    expect(isLate(due("2026-10-05"), at("2026-10-06T00:00:00+07:00"))).toBe(true);
    expect(isLate(null, at("2030-01-01T00:00:00Z"))).toBe(false);
    expect(isLate(due("2026-10-05"), null)).toBe(false);
  });

  it("splits the task part equally when nobody has finished a task", () => {
    const result = computeContribution({ members, tasks: [], ratings: [] });
    for (const member of result.members) expect(member.taskShare).toBeCloseTo(1 / 3);
  });
});

describe("computeContribution — peer part", () => {
  it("fills a missing ballot with the team's average stars", () => {
    // An and Bình submitted, Chi did not.
    const ratings = [
      { raterMemberId: "an", rateeMemberId: "binh", stars: 5 },
      { raterMemberId: "an", rateeMemberId: "chi", stars: 3 },
      { raterMemberId: "binh", rateeMemberId: "an", stars: 4 },
      { raterMemberId: "binh", rateeMemberId: "chi", stars: 3 },
    ];
    const result = computeContribution({ members, tasks: exampleTasks, ratings, groupGrade: 8 });
    const [an, binh, chi] = result.members;

    expect(result.peer).toMatchObject({ submittedCount: 2, requiredCount: 2, applied: true, neutralStars: 3.75 });
    expect([pct(an.peerShare), pct(binh.peerShare), pct(chi.peerShare)]).toEqual([34.4, 38.9, 26.7]);
    expect([pct(an.finalShare), pct(binh.finalShare), pct(chi.finalShare)]).toEqual([31.5, 46.8, 21.7]);
    expect([an.suggestedScore, binh.suggestedScore, chi.suggestedScore]).toEqual([7.8, 9.6, 6.6]);
    expect([an.averageStars, binh.averageStars, chi.averageStars]).toEqual([4, 5, 3]);
  });

  it("ignores peer ratings when fewer than half the team submitted", () => {
    const ratings = [
      { raterMemberId: "an", rateeMemberId: "binh", stars: 1 },
      { raterMemberId: "an", rateeMemberId: "chi", stars: 5 },
    ];
    const result = computeContribution({ members, tasks: exampleTasks, ratings });

    expect(result.peer).toMatchObject({ submittedCount: 1, requiredCount: 2, applied: false, neutralStars: null });
    for (const member of result.members) expect(member.peerShare).toBeCloseTo(1 / 3);
  });

  it("keeps the task ranking when everyone gives five stars", () => {
    const ratings = members.flatMap((rater) => members.filter((ratee) => ratee.id !== rater.id)
      .map((ratee) => ({ raterMemberId: rater.id, rateeMemberId: ratee.id, stars: 5 })));
    const result = computeContribution({ members, tasks: exampleTasks, ratings });
    for (const member of result.members) expect(member.peerShare).toBeCloseTo(1 / 3);
  });

  it("limits the damage of two members rating the top contributor down", () => {
    const tasks: ScoreTask[] = [
      done("an", "medium", null, null), done("an", "medium", null, null), done("an", "easy", null, null), // 5
      done("binh", "very_hard", null, null), done("binh", "hard", null, null), done("binh", "easy", null, null), // 9
      done("chi", "very_hard", null, null), done("chi", "easy", null, null), // 6
    ];
    const ratings = [
      { raterMemberId: "an", rateeMemberId: "binh", stars: 1 },
      { raterMemberId: "an", rateeMemberId: "chi", stars: 5 },
      { raterMemberId: "chi", rateeMemberId: "binh", stars: 1 },
      { raterMemberId: "chi", rateeMemberId: "an", stars: 5 },
      { raterMemberId: "binh", rateeMemberId: "an", stars: 3 },
      { raterMemberId: "binh", rateeMemberId: "chi", stars: 3 },
    ];
    const result = computeContribution({ members, tasks, ratings, groupGrade: 8 });
    const [an, binh, chi] = result.members;

    expect(binh.suggestedScore).toBeGreaterThan(an.suggestedScore!);
    expect(binh.suggestedScore).toBeGreaterThan(chi.suggestedScore!);
    expect(binh.warning).toBe(true);
    expect(an.warning).toBe(false);
  });

  it("does not count self ratings or ratings for people who left", () => {
    const ratings = [
      { raterMemberId: "an", rateeMemberId: "an", stars: 5 },
      { raterMemberId: "ghost", rateeMemberId: "binh", stars: 5 },
    ];
    const result = computeContribution({ members, tasks: [], ratings });
    expect(result.peer.submittedCount).toBe(0);
  });
});

describe("computeContribution — scores", () => {
  it("keeps the team average equal to the group grade and caps at 10", () => {
    const result = computeContribution({ members, tasks: exampleTasks, ratings: [], groupGrade: 8 });
    const coefficients = result.members.reduce((sum, member) => sum + member.coefficient, 0);
    expect(coefficients).toBeCloseTo(3);

    const high = computeContribution({
      members,
      tasks: [done("binh", "very_hard", null, null)],
      ratings: [],
      groupGrade: 9.5,
    });
    expect(high.members[1].suggestedScore).toBe(10);
  });

  it("leaves scores empty until the group grade is known", () => {
    const result = computeContribution({ members, tasks: exampleTasks, ratings: [] });
    expect(result.members.every((member) => member.suggestedScore === null)).toBe(true);
  });

  it("gives a one-person team exactly the group grade", () => {
    const result = computeContribution({ members: [members[0]], tasks: exampleTasks, ratings: [], groupGrade: 7.5 });
    expect(result.members[0].suggestedScore).toBe(7.5);
    expect(result.peer.requiredCount).toBe(0);
  });

  it("needs half the team, rounded up, to apply peer ratings", () => {
    expect([2, 3, 4, 5, 6].map(requiredBallots)).toEqual([1, 2, 2, 3, 3]);
  });
});
