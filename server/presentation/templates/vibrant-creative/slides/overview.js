/** Creative · Overview — coral statement panel, bubble stats, two tilted sticky notes. */
const U = require("./_util");

module.exports = async function overview({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes } = theme;
  const { color } = c;
  const L = labels.overview;
  const o = data.overview;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const pw = 6.2;
  slide.addShape(c.S.roundRect, { x: 0.6, y: U.top, w: pw, h: 2.8, rectRadius: 0.3, fill: { color: color.blue }, line: { color: color.blue, width: 0 } });
  c.addText(slide, L.intro.toUpperCase(), { x: 0.95, y: U.top + 0.3, w: pw - 0.7, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.white });
  c.addText(slide, o.introduction, { x: 0.95, y: U.top + 0.7, w: pw - 0.7, h: 1.9, fontSize: 18, color: color.white, lineSpacingMultiple: 1.12 });

  // Bubble stats
  const hl = (o.highlights || []).slice(0, 3);
  const slot = pw / Math.max(hl.length, 1);
  hl.forEach((h, i) => {
    const a = U.accent(c, i + 1);
    const d = 1.1, cx = 0.6 + slot * i + slot / 2;
    slide.addShape(c.S.ellipse, { x: cx - d / 2, y: 4.85, w: d, h: d, fill: { color: a.fill }, line: { color: a.fill, width: 0 } });
    c.addText(slide, h.value, { x: cx - d / 2 - 0.2, y: 4.85, w: d + 0.4, h: d, align: "center", valign: "middle", fontFace: fonts.heading, fontSize: 20, bold: true, color: a.text });
    c.addText(slide, h.label, { x: cx - slot / 2, y: 6.05, w: slot, h: 0.35, align: "center", fontSize: fontSizes.small, color: color.muted });
  });

  // Sticky notes (shape + text share the same rotation)
  const notes = [[L.problem, o.problems, "warning", 20, -1.5, U.top + 0.05], [L.why, o.importance, "cyan", 70, 1.5, U.top + 2.6]];
  notes.forEach(([head, items, role, t, rot, y]) => {
    const x = 7.25, w = 5.45, h = 2.3;
    slide.addShape(c.S.roundRect, { x, y, w, h, rectRadius: 0.2, rotate: rot, fill: { color: color[role], transparency: t }, line: { color: color[role], width: 0, transparency: 100 } });
    c.addText(slide, head, { x: x + 0.35, y: y + 0.3, w: w - 0.7, h: 0.42, rotate: rot, fontFace: fonts.heading, fontSize: 18, bold: true, color: color.navy });
    c.addBullets(slide, (items || []).slice(0, 3), { x: x + 0.35, y: y + 0.85, w: w - 0.7, h: 1.3, rotate: rot, color: color.text, bulletColor: theme.palette.navy });
    slide.addShape(c.S.ellipse, { x: x + w / 2 - 0.13, y: y - 0.1, w: 0.26, h: 0.26, fill: { color: color.navy }, line: { color: color.white, width: 2 } });
  });

  slide.addNotes("Nêu bối cảnh, vấn đề hiện tại và lý do nhóm chọn đề tài.");
  return slide;
};
