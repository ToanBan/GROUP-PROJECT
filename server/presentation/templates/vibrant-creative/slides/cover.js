/** Creative · Cover — big title, info as translucent "stickers", colorful bubbles. */
const { drawBubbles, coverInfo, addCoverTitle, addCoverTagline } = require("../../core/slides/cover");

module.exports = async function cover({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fontSizes } = theme;
  const { color } = c;
  const { project } = data;
  const L = labels.cover;
  const slide = pres.addSlide({ masterName: "MT_COVER", sectionTitle });

  const chip = (project.type || "").toUpperCase();
  if (chip) c.addPill(slide, { x: spacing.margin, y: 0.95, w: Math.min(6.4, 0.5 + chip.length * 0.085), h: 0.36, text: chip, fill: color.warning, fillTransparency: 0, textColor: color.navy });
  addCoverTitle(slide, c, theme, project);
  addCoverTagline(slide, c, theme, project, { color: color.border });

  // Empty fields are skipped (coverInfo), so stickers never show a label without a value.
  coverInfo(project, L).forEach(([label, value], i) => {
    const x = spacing.margin + (i % 2) * 3.3, y = 4.4 + Math.floor(i / 2) * 0.95;
    slide.addShape(c.S.roundRect, { x, y, w: 3.15, h: 0.8, rectRadius: 0.4, fill: { color: color.white, transparency: 90 }, line: { color: color.white, width: 0, transparency: 100 } });
    c.addText(slide, label.toUpperCase(), { x: x + 0.3, y: y + 0.1, w: 2.6, h: 0.25, fontSize: 11, bold: true, charSpacing: 1.5, color: color.cyan });
    c.addText(slide, value, { x: x + 0.3, y: y + 0.36, w: 2.7, h: 0.34, fontSize: 15, bold: true, color: color.white, fit: "shrink" });
  });
  if (project.supervisor) c.addText(slide, `GVHD: ${project.supervisor}`, { x: spacing.margin, y: 6.4, w: 6.4, h: 0.35, fontSize: fontSizes.body, color: color.border });

  await drawBubbles(slide, c);
  slide.addNotes("Giới thiệu tên đề tài, nhóm thực hiện và giảng viên hướng dẫn.");
  return slide;
};
