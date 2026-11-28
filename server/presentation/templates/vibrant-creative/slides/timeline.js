/** Creative · Plan — compact milestone track + a 3-column kanban board of tasks. */
const U = require("./_util");

module.exports = async function timeline({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes } = theme;
  const { color } = c;
  const L = labels.timeline;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  // Milestone track
  const ms = data.milestones.slice(0, 6);
  const n = ms.length;
  const ty = U.top + 0.5;
  const x0 = 1.1, x1 = 12.23;
  const px = (i) => (n > 1 ? x0 + ((x1 - x0) * i) / (n - 1) : (x0 + x1) / 2);
  if (n > 0) {
    slide.addShape(c.S.roundRect, { x: x0, y: ty - 0.07, w: x1 - x0, h: 0.14, rectRadius: 0.07, fill: { color: color.surface }, line: { color: color.surface, width: 0 } });
    const reach = ms.findIndex((m) => m.status === "in-progress");
    const doneTo = reach >= 0 ? reach : ms.map((m) => m.status).lastIndexOf("done");
    if (doneTo > 0) slide.addShape(c.S.roundRect, { x: x0, y: ty - 0.07, w: px(doneTo) - x0, h: 0.14, rectRadius: 0.07, fill: { color: color.blue }, line: { color: color.blue, width: 0 } });
    ms.forEach((m, i) => {
      const x = px(i), d = 0.42;
      const fill = m.status === "done" ? color.blue : m.status === "in-progress" ? color.cyan : color.white;
      slide.addShape(c.S.ellipse, { x: x - d / 2, y: ty - d / 2, w: d, h: d, fill: { color: fill }, line: { color: m.status === "todo" ? color.border : color.white, width: 3 } });
      const lx = Math.min(Math.max(x - 1.1, 0.6), 12.733 - 2.2); // keep labels inside the margins
      const al = lx > x - 1.1 ? "left" : lx < x - 1.1 ? "right" : "center";
      c.addText(slide, m.date, { x: lx, y: ty - 0.6, w: 2.2, h: 0.28, align: al, fontSize: fontSizes.small, bold: true, color: m.status === "todo" ? color.muted : color.blue });
      c.addText(slide, m.title, { x: lx, y: ty + 0.3, w: 2.2, h: 0.32, align: al, fontFace: fonts.heading, fontSize: 14, bold: true, color: color.navy });
    });
  }

  // Kanban
  const ky = ty + 0.95, kh = U.bottom - ky;
  const cols = [["todo", color.muted], ["in-progress", color.blue], ["done", color.success]];
  const cw = (12.133 - 0.6) / 3;
  cols.forEach(([status, accent], ci) => {
    const x = 0.6 + ci * (cw + 0.3);
    const tasks = data.tasks.filter((t) => t.status === status);
    slide.addShape(c.S.roundRect, { x, y: ky, w: cw, h: kh, rectRadius: 0.25, fill: { color: color.surface }, line: { color: color.surface, width: 0 } });
    slide.addShape(c.S.ellipse, { x: x + 0.3, y: ky + 0.3, w: 0.2, h: 0.2, fill: { color: accent }, line: { color: accent, width: 0 } });
    c.addText(slide, labels.status[status], { x: x + 0.6, y: ky + 0.22, w: cw - 1.4, h: 0.36, fontFace: fonts.heading, fontSize: 15, bold: true, color: color.navy });
    c.addText(slide, String(tasks.length), { x: x + cw - 0.8, y: ky + 0.22, w: 0.5, h: 0.36, align: "right", fontSize: 15, bold: true, color: color.muted });

    const chipH = 0.78, max = Math.max(1, Math.floor((kh - 0.8) / (chipH + 0.12)));
    tasks.slice(0, max).forEach((t, j) => {
      const y = ky + 0.75 + j * (chipH + 0.12);
      slide.addShape(c.S.roundRect, { x: x + 0.2, y, w: cw - 0.4, h: chipH, rectRadius: 0.15, fill: { color: color.white }, line: { color: color.border, width: 0.75 } });
      c.addText(slide, c.clampText(t.name, { w: cw - 0.8, h: 0.34, size: 14, charWidth: 0.56 }), { x: x + 0.4, y: y + 0.08, w: cw - 0.8, h: 0.34, fontSize: 14, bold: true, color: color.text });
      c.addText(slide, `${t.assignee}  ·  ${t.deadline}`, { x: x + 0.4, y: y + 0.42, w: cw - 0.8, h: 0.28, fontSize: fontSizes.small, color: color.muted });
    });
    if (tasks.length > max) c.addText(slide, `+${tasks.length - max}`, { x: x + 0.2, y: ky + kh - 0.35, w: cw - 0.4, h: 0.3, align: "center", fontSize: fontSizes.small, color: color.muted });
  });

  slide.addNotes("Mốc tiến độ và bảng công việc theo trạng thái.");
  return slide;
};
