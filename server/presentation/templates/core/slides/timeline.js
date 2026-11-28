/**
 * Slide 7 — Milestone timeline (native line + dots) and task assignment table.
 * Completed segments of the line are drawn in blue so progress is visible at a glance.
 */

module.exports = async function timeline({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fontSizes, fonts, palette } = theme;
  const L = labels.timeline;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  const { color } = c;
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const ms = data.milestones.slice(0, 6);
  const n = ms.length;
  const top = spacing.contentTop;
  const lineY = top + 0.72;
  const colW = spacing.contentWidth / n;
  const px = (i) => spacing.margin + colW * i + colW / 2;

  if (n > 0) {
  // Base track, then the "done" portion on top
  c.addLine(slide, px(0), lineY, px(n - 1), lineY, { color: color.border, width: 3 });
  const lastDone = ms.map((m) => m.status).lastIndexOf("done");
  const reach = ms.findIndex((m) => m.status === "in-progress");
  const doneTo = reach >= 0 ? reach : lastDone;
  if (doneTo > 0) c.addLine(slide, px(0), lineY, px(doneTo), lineY, { color: color.blue, width: 3 });

  ms.forEach((m, i) => {
    const x = px(i);
    c.addText(slide, m.date, { x: x - colW / 2, y: top, w: colW, h: 0.3, align: "center", fontSize: fontSizes.small, bold: true, color: m.status === "todo" ? color.muted : color.blue });
    const d = 0.3;
    const fill = m.status === "done" ? color.blue : m.status === "in-progress" ? color.cyan : color.white;
    slide.addShape(c.S.ellipse, { x: x - d / 2, y: lineY - d / 2, w: d, h: d, fill: { color: fill }, line: { color: m.status === "todo" ? color.muted : color.white, width: m.status === "todo" ? 1.5 : 2.5 } });
    c.addText(slide, m.title, { x: x - colW / 2 + 0.05, y: lineY + 0.32, w: colW - 0.1, h: 0.35, align: "center", fontFace: fonts.heading, fontSize: 15, bold: true, color: color.navy });
    c.addText(slide, m.caption, { x: x - colW / 2 + 0.05, y: lineY + 0.67, w: colW - 0.1, h: 0.3, align: "center", fontSize: fontSizes.small, color: color.muted });
  });

  }

  // Task table
  // In-progress uses the template accent (not the warning hue) so it stays readable on white.
  const statusColor = { done: color.success, "in-progress": color.blue, todo: color.muted };
  const header = L.columns.map((t) => ({ text: t, options: { bold: true, color: color.white, fill: { color: color.navy }, fontSize: 13 } }));
  const rows = data.tasks.slice(0, 5).map((t, i) => {
    const fill = { color: i % 2 ? color.surface : color.white };
    return [
      { text: t.name, options: { fill, bold: true, color: color.text } },
      { text: t.assignee, options: { fill, color: color.text } },
      { text: t.deadline, options: { fill, color: color.muted } },
      { text: `●  ${labels.status[t.status] || t.status}`, options: { fill, bold: true, color: statusColor[t.status] || color.muted } },
    ];
  });
  const ty = 3.75;
  slide.addTable([header, ...rows], {
    x: spacing.margin, y: ty, w: spacing.contentWidth,
    colW: [4.6, 3.0, 2.0, spacing.contentWidth - 9.6],
    rowH: 0.48, fontFace: "+mn-lt", fontSize: fontSizes.body, valign: "middle",
    margin: [0, 0.15, 0, 0.2],
    border: { type: "solid", pt: 0.75, color: palette.border },
  });

  slide.addNotes("Mốc tiến độ chính và phân công công việc hiện tại.");
  return slide;
};
