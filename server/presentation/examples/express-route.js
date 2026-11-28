/**
 * Example: "Tạo slide thuyết trình" endpoint for the task-assignment website (Express).
 * Adapt the 3 queries to your ORM (Prisma, Sequelize, Mongoose...) — everything else stays the same.
 *
 *   GET /api/templates                                   -> list for the template picker
 *   GET /api/projects/:id/presentation?template=<id>     -> downloads <project>.pptx
 */
const os = require("os");
const path = require("path");
const fs = require("fs/promises");
const express = require("express");
const templates = require("../templates");

const router = express.Router();

// Template picker data (name, description, swatches, preview image path)
router.get("/templates", (req, res) => res.json(templates.list()));

router.get("/projects/:id/presentation", async (req, res, next) => {
  const templateId = req.query.template || templates.DEFAULT_ID;
  const file = path.join(os.tmpdir(), `presentation-${req.params.id}-${Date.now()}.pptx`);
  try {
    // 1) Load data from your DB (replace with real queries; check the user belongs to the project!)
    const project = await db.project.findById(req.params.id);
    const members = await db.member.findByProject(req.params.id);
    const tasks = await db.task.findByProject(req.params.id);

    // 2) Shape it the way utils/map-project-data.js expects
    const raw = {
      project: {
        name: project.name,
        description: project.description,
        courseName: project.course.name,
        courseCode: project.course.code,
        subjectType: project.course.subjectType, // optional: "it" | "business" | "science" | "social" | "general"
        university: project.course.university,
        faculty: project.course.faculty,
        teamName: project.groupName,
        lecturer: project.course.lecturerName,
        presentationDate: project.presentationDate,
      },
      members: members.map((m) => ({ id: m.userId, fullName: m.fullName, studentId: m.studentCode, role: m.role, avatarUrl: m.avatarLocalPath })),
      tasks: tasks.map((t) => ({ id: t.id, title: t.title, description: t.description, assigneeId: t.assigneeId, status: t.status, category: t.category, dueDate: t.dueDate, completedAt: t.completedAt })),
    };

    // 3) Build and send
    await templates.buildFromProject(templateId, raw, { outputPath: file });
    res.download(file, `${project.name}.pptx`, async () => { await fs.rm(file, { force: true }); });
  } catch (err) {
    await fs.rm(file, { force: true });
    next(err);
  }
});

module.exports = router;
