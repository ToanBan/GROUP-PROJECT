/** Academic · Objectives — a numbered list of objectives as table-like rows; outcomes in the margin. */
const G = require("./_grid");

module.exports = async function objectives({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes, palette } = theme;
  const { color } = c;
  const L = labels.objectives;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  // Margin: expected outcomes
  c.addText(slide, L.outcomes.toUpperCase(), { x: G.sx, y: G.sideTop, w: G.sw, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.muted });
  const outs = (data.expectedOutcomes || []).slice(0, 3);
  for (let i = 0; i < outs.length; i++) {
    const y = G.sideTop + 0.45 + i * 0.85;
    slide.addImage({ data: await c.iconData("FaCheck", palette.blue), x: G.sx, y: y + 0.05, w: 0.2, h: 0.2 });
    c.addText(slide, outs[i], { x: G.sx + 0.35, y, w: G.sw - 0.35, h: 0.75, color: color.text });
  }

  // Main: objective rows
  const items = data.objectives.slice(0, 4);
  const rowH = (G.bottom - G.top) / items.length;
  for (let i = 0; i < items.length; i++) {
    const o = items[i];
    const y = G.top + i * rowH;
    c.addText(slide, String(i + 1).padStart(2, "0"), { x: G.mx, y: y + 0.2, w: 0.9, h: 0.7, fontFace: fonts.heading, fontSize: 34, bold: true, color: color.blue });
    await c.addIconCircle(slide, { x: G.mx + 1.05, y: y + 0.32, d: 0.5, icon: o.icon });
    c.addText(slide, o.title, { x: G.mx + 1.75, y: y + 0.2, w: 2.6, h: rowH - 0.4, valign: "middle", fontFace: fonts.heading, fontSize: 18, bold: true, color: color.navy });
    c.addText(slide, o.description, { x: G.mx + 4.5, y: y + 0.2, w: G.mw - 4.5, h: rowH - 0.4, valign: "middle", color: color.text });
    if (i < items.length - 1) c.addLine(slide, G.mx, y + rowH, G.mx + G.mw, y + rowH, { color: color.border, width: 0.75 });
  }

  slide.addNotes("Trình bày mục tiêu và kết quả mong đợi.");
  return slide;
};
