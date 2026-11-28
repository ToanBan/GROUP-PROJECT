/** Academic · Overview — serif lead paragraph, two numbered columns, key figures in the margin. */
const G = require("./_grid");

module.exports = async function overview({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes } = theme;
  const { color } = c;
  const L = labels.overview;
  const o = data.overview;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  // Margin column: key figures stacked
  (o.highlights || []).slice(0, 3).forEach((h, i) => {
    const y = G.sideTop + i * 1.0;
    c.addText(slide, h.value, { x: G.sx, y, w: G.sw, h: 0.55, fontFace: fonts.heading, fontSize: 30, bold: true, color: color.navy });
    c.addText(slide, h.label, { x: G.sx, y: y + 0.55, w: G.sw, h: 0.3, fontSize: fontSizes.small, color: color.muted });
  });

  // Lead paragraph
  c.addText(slide, L.intro.toUpperCase(), { x: G.mx, y: G.top, w: G.mw, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.blue });
  c.addText(slide, o.introduction, { x: G.mx, y: G.top + 0.4, w: G.mw, h: 1.75, fontFace: fonts.heading, fontSize: 21, color: color.navy, lineSpacingMultiple: 1.15 });
  c.addLine(slide, G.mx, 3.0, G.mx + G.mw, 3.0, { color: color.border, width: 0.75 });

  // Two numbered columns
  const colW = (G.mw - 0.5) / 2;
  [[L.problem, o.problems], [L.why, o.importance]].forEach(([head, items], ci) => {
    const x = G.mx + ci * (colW + 0.5);
    c.addText(slide, head, { x, y: 3.25, w: colW, h: 0.45, fontFace: fonts.heading, fontSize: 19, bold: true, color: color.navy });
    (items || []).slice(0, 3).forEach((t, i) => {
      const y = 3.9 + i * 0.95;
      c.addText(slide, String(i + 1).padStart(2, "0"), { x, y, w: 0.5, h: 0.4, fontFace: fonts.heading, fontSize: 16, bold: true, color: color.blue });
      c.addText(slide, t, { x: x + 0.55, y: y + 0.02, w: colW - 0.55, h: 0.7, color: color.text });
      if (i < 2) c.addLine(slide, x, y + 0.78, x + colW, y + 0.78, { color: color.border, width: 0.5 });
    });
  });

  slide.addNotes("Nêu bối cảnh, vấn đề hiện tại và lý do nhóm chọn đề tài.");
  return slide;
};
