/**
 * mapProjectToPresentationData(raw) — turns data from the task-assignment website into the
 * `presentationData` object the template renders.
 *
 * What is derived automatically from tasks:
 *   statistics, per-member chart, task table, milestones (grouped by month), member
 *   responsibilities, completed items, achievements (completion / on-time rates), main content
 *   areas (grouped by task category).
 * What comes from the subject profile as editable "[...]" placeholders:
 *   objectives, expected outcomes, methods/tools, limitations, future work.
 *
 * Expected input (adapt `normalize*` below if your DB uses other field names):
 * {
 *   project: { name, description, courseName, courseCode?, subjectType?, university, faculty,
 *              teamName, lecturer?, presentationDate?, startDate?, endDate?, technologies? },
 *   members: [{ id, fullName, studentId?, role?, avatarUrl? }],
 *   tasks:   [{ id, title, description?, assigneeId, status, category?, dueDate?, completedAt? }]
 * }
 */
const { detectProfile, PH } = require("../templates/core/profiles");

// ------------------------------------------------------------------ normalizers

/** Map any status vocabulary your app uses onto the template's three states. */
function normalizeStatus(s) {
  const v = String(s || "").toLowerCase().replace(/[\s_-]/g, "");
  if (["done", "completed", "complete", "finished", "closed", "hoanthanh", "approved"].includes(v)) return "done";
  if (["inprogress", "doing", "review", "inreview", "testing", "danglam", "submitted"].includes(v)) return "in-progress";
  return "todo";
}

const toDate = (d) => (d ? new Date(d) : null);
const pad = (n) => String(n).padStart(2, "0");
const fmtDate = (d) => (d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : "—");
const fmtMonth = (d) => `${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

/** "Nguyễn Minh Anh" -> "Minh Anh" (short label for chart axes). */
const shortName = (full) => full.trim().split(/\s+/).slice(-2).join(" ");

/** Keep bullet text short enough for the card widths (~45 chars). */
const clip = (s, n = 45) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

// ------------------------------------------------------------------ main mapper

function mapProjectToPresentationData(raw, { now = new Date() } = {}) {
  const profile = detectProfile(raw.project);
  const p = raw.project;

  const members = raw.members || [];
  const tasks = (raw.tasks || []).map((t) => ({
    ...t,
    status: normalizeStatus(t.status),
    due: toDate(t.dueDate),
    completed: toDate(t.completedAt),
  }));
  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const memberName = (id) => (byId[id] ? byId[id].fullName : "—");

  // ---- statistics
  const count = (st) => tasks.filter((t) => t.status === st).length;
  const statistics = {
    total: tasks.length,
    completed: count("done"),
    inProgress: count("in-progress"),
    todo: count("todo"),
    byMember: members.map((m) => {
      const mine = tasks.filter((t) => t.assigneeId === m.id);
      return {
        name: shortName(m.fullName),
        completed: mine.filter((t) => t.status === "done").length,
        inProgress: mine.filter((t) => t.status === "in-progress").length,
        todo: mine.filter((t) => t.status === "todo").length,
      };
    }),
  };
  const rate = Math.round((statistics.completed / Math.max(statistics.total, 1)) * 100);

  // ---- on-time rate (only tasks with both dates)
  const timed = tasks.filter((t) => t.status === "done" && t.due && t.completed);
  const onTime = timed.length ? Math.round((timed.filter((t) => t.completed <= t.due).length / timed.length) * 100) : null;

  // ---- milestones: tasks grouped by due month (max 5, evenly sampled if more)
  const months = new Map();
  tasks.filter((t) => t.due).sort((a, b) => a.due - b.due).forEach((t) => {
    const key = fmtMonth(t.due);
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(t);
  });
  let groups = [...months.entries()];
  if (groups.length > 5) {
    const step = (groups.length - 1) / 4;
    groups = [0, 1, 2, 3, 4].map((i) => groups[Math.round(i * step)]);
  }
  const phaseNames = ["Khởi động", "Triển khai", "Thực hiện", "Hoàn thiện", "Báo cáo"];
  const milestones = groups.map(([month, list], i) => {
    const done = list.every((t) => t.status === "done");
    const started = list.some((t) => t.status !== "todo");
    // Name the phase after its most common category when available, else a generic phase name.
    const cats = list.map((t) => t.category).filter(Boolean);
    const topCat = cats.sort((a, b) => cats.filter((c) => c === b).length - cats.filter((c) => c === a).length)[0];
    return {
      date: month,
      title: clip(topCat || phaseNames[Math.min(i, phaseNames.length - 1)], 22),
      caption: `${list.length} công việc`,
      status: done ? "done" : started ? "in-progress" : "todo",
    };
  });

  // ---- task table: in-progress first, then upcoming, then most recently done (5 rows)
  const order = { "in-progress": 0, todo: 1, done: 2 };
  // Pick round-robin across statuses so every state is represented (the kanban layout needs it).
  const byStatus = ["in-progress", "todo", "done"].map((st) => tasks.filter((t) => t.status === st)
    .sort((a, b) => (st === "done" ? (b.completed || 0) - (a.completed || 0) : (a.due || 0) - (b.due || 0))));
  const picked = [];
  for (let r = 0; picked.length < 5 && byStatus.some((l) => l.length > r); r++) {
    byStatus.forEach((l) => { if (l[r] && picked.length < 5) picked.push(l[r]); });
  }
  const tableTasks = picked
    .sort((a, b) => order[a.status] - order[b.status] || (a.due || 0) - (b.due || 0))
    .map((t) => ({ name: clip(t.title, 40), assignee: memberName(t.assigneeId), deadline: fmtDate(t.due), status: t.status }));

  // ---- main content areas = task categories (fallback: task titles)
  const catCounts = {};
  tasks.forEach((t) => { if (t.category) catCounts[t.category] = (catCounts[t.category] || 0) + 1; });
  const catEntries = Object.entries(catCounts).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const features = (catEntries.length ? catEntries.map(([cat, n]) => {
    const doneN = tasks.filter((t) => t.category === cat && t.status === "done").length;
    return { title: clip(cat, 28), description: `${n} công việc · ${doneN} đã hoàn thành` };
  }) : tasks.slice(0, 6).map((t) => ({ title: clip(t.title, 28), description: clip(t.description || memberName(t.assigneeId), 40) })))
    .map((f, i) => ({ icon: profile.featureIcons[i % profile.featureIcons.length], ...f }));

  // ---- members: responsibilities = their own task titles (done first)
  const mappedMembers = members.slice(0, 6).map((m) => {
    const mine = tasks.filter((t) => t.assigneeId === m.id).sort((a, b) => order[b.status] - order[a.status]);
    return {
      name: m.fullName,
      studentId: m.studentId ? `MSSV ${m.studentId}` : "",
      role: clip(m.role || "Thành viên", 18),
      photo: m.avatarUrl || undefined,
      responsibilities: mine.slice(0, 3).map((t) => clip(t.title, 34)),
    };
  });

  // ---- completed items (most recent first)
  const doneTasks = tasks.filter((t) => t.status === "done").sort((a, b) => (b.completed || 0) - (a.completed || 0));

  // ---- methods / technologies: real data if the project has it, else profile placeholders
  const approach = {};
  Object.entries(profile.approach).forEach(([key, g]) => {
    const real = p.technologies && p.technologies[key];
    approach[key] = {
      ...g,
      items: real && real.length
        ? real.slice(0, 3).map((x) => (typeof x === "string" ? { name: x, note: "" } : x))
        : [{ name: PH("Nhập nội dung"), note: "Mô tả ngắn" }, { name: PH("Nhập nội dung"), note: "Mô tả ngắn" }],
    };
  });

  return {
    profile: profile.id,
    labels: profile.labels,
    project: {
      type: p.courseCode ? `${p.courseCode} · ${p.courseName}` : p.courseName || "Đồ án môn học",
      name: p.name,
      tagline: p.description ? clip(p.description, 110) : PH("Mô tả ngắn về đề tài"),
      university: p.university,
      faculty: p.faculty,
      teamName: p.teamName,
      supervisor: p.lecturer,
      presentationDate: p.presentationDate || now.toISOString().slice(0, 10),
    },
    overview: {
      introduction: p.description || PH("Giới thiệu đề tài trong 2–3 câu"),
      highlights: [
        { value: String(members.length), label: "thành viên" },
        { value: String(tasks.length), label: "công việc" },
        { value: String(milestones.length || "—"), label: "giai đoạn" },
      ],
      problems: [PH("Vấn đề 1"), PH("Vấn đề 2"), PH("Vấn đề 3")],
      importance: [PH("Ý nghĩa 1"), PH("Ý nghĩa 2"), PH("Ý nghĩa 3")],
    },
    objectives: profile.objectives.map((o) => ({ ...o, description: PH("Mô tả ngắn mục tiêu này") })),
    expectedOutcomes: [PH("Kết quả mong đợi 1"), PH("Kết quả mong đợi 2"), PH("Kết quả mong đợi 3")],
    features,
    scope: {
      inScope: [PH("Nội dung trong phạm vi"), PH("Nội dung trong phạm vi"), PH("Nội dung trong phạm vi")],
      outOfScope: [PH("Nội dung ngoài phạm vi"), PH("Nội dung ngoài phạm vi")],
    },
    technologies: approach,
    members: mappedMembers,
    milestones,
    tasks: tableTasks,
    statistics,
    results: {
      completedFeatures: doneTasks.slice(0, 5).map((t) => clip(t.title, 42)),
      achievements: [
        { value: `${rate}%`, label: "khối lượng hoàn thành" },
        { value: String(statistics.completed), label: "công việc đã xong" },
        onTime != null ? { value: `${onTime}%`, label: "hoàn thành đúng hạn" } : { value: String(members.length), label: "thành viên tham gia" },
      ],
      screenshot: { caption: PH("Chú thích hình ảnh kết quả"), image: null },
    },
    conclusion: {
      summary: [`Hoàn thành ${rate}% khối lượng công việc`, `${statistics.completed}/${statistics.total} công việc đã xong`, PH("Kết quả nổi bật nhất")],
      limitations: [PH("Hạn chế 1"), PH("Hạn chế 2")],
    },
    futureImprovements: [PH("Hướng phát triển 1"), PH("Hướng phát triển 2")],
  };
}

module.exports = { mapProjectToPresentationData, normalizeStatus };
