/**
 * Academic · Completed tasks — one slide per task (long descriptions continue on extra slides).
 * Margin column: task title, assignee, completion date. Main column: the description.
 * (The core version spans the full width and would run into the sidebar title.)
 */
const G = require("./_grid");
const { splitDescription, formatDate } = require("../../core/slides/completed-tasks");

module.exports = async function completedTasks({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes } = theme;
  const { color } = c;
  const tasks = data.completedTasks;
  const L = labels.completedTasks;

  for (const [index, task] of tasks.entries()) {
    // Main column is narrower than the core full-width box, so pages hold less text.
    const pages = splitDescription(task.description || "", 1100);
    for (const [pageIndex, description] of pages.entries()) {
      const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
      c.addHeader(slide, { kicker: L.kicker, title: task.title });

      // Margin column: metadata, stacked
      const meta = [
        ["NGƯỜI PHỤ TRÁCH", task.assignee || "Chưa phân công"],
        ["NGÀY HOÀN THÀNH", formatDate(task.completedAt)],
      ];
      meta.forEach(([label, value], i) => {
        const y = G.sideTop + i * 0.95;
        c.addText(slide, label, { x: G.sx, y, w: G.sw, h: 0.28, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.muted });
        c.addText(slide, value, { x: G.sx, y: y + 0.32, w: G.sw, h: 0.45, fontFace: fonts.heading, fontSize: 17, bold: true, color: color.navy, fit: "shrink" });
      });
      const counter = `Công việc ${index + 1}/${tasks.length}${pages.length > 1 ? ` · Phần ${pageIndex + 1}/${pages.length}` : ""}`;
      c.addLine(slide, G.sx, G.sideTop + 2.05, G.sx + 1.2, G.sideTop + 2.05, { color: color.blue, width: 1.5 });
      c.addText(slide, counter, { x: G.sx, y: G.sideTop + 2.2, w: G.sw, h: 0.3, fontSize: fontSizes.small, italic: true, color: color.muted });

      // Main column: description
      c.addText(slide, "MÔ TẢ CÔNG VIỆC", { x: G.mx, y: G.top, w: G.mw, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.blue });
      c.addLine(slide, G.mx, G.top + 0.45, G.mx + G.mw, G.top + 0.45, { color: color.border, width: 0.75 });
      const box = { w: G.mw, h: G.bottom - (G.top + 0.65), lineSpacing: 1.2 * 1.2 };
      c.addText(slide, description, {
        x: G.mx, y: G.top + 0.65, w: box.w, h: box.h,
        fontSize: c.fitFontSize(description, { ...box, max: fontSizes.body + 2, min: 11 }),
        color: color.text, lineSpacingMultiple: 1.2,
      });
    }
  }
};
