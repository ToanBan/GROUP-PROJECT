/**
 * Slide 4 — Scope: feature grid (2 × 3) + navy boundary card (in scope / out of scope).
 */

module.exports = async function scope({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fontSizes, fonts, palette } = theme;
  const L = labels.scope;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  const { color } = c;
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const top = spacing.contentTop;
  const gridW = 7.95;
  const features = data.features.slice(0, 6);

  // Section label above the grid
  c.addText(slide, L.features.toUpperCase(), { x: spacing.margin, y: top, w: gridW, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.muted });

  const gy = top + 0.45;
  const cols = 2, rows = 3;
  const cw = (gridW - spacing.gap) / cols;
  const rh = (spacing.contentBottom - gy - spacing.gap * (rows - 1)) / rows;
  for (let i = 0; i < features.length; i++) {
    const f = features[i];
    const x = spacing.margin + (i % cols) * (cw + spacing.gap);
    const y = gy + Math.floor(i / cols) * (rh + spacing.gap);
    c.addCard(slide, { x, y, w: cw, h: rh, variant: "surface", name: `Feature ${i + 1}` });
    await c.addIconCircle(slide, { x: x + 0.25, y: y + (rh - 0.6) / 2, d: 0.6, icon: f.icon, fill: color.white, iconHex: palette.blue });
    c.addText(slide, c.clampText(f.title, { w: cw - 1.25, h: 0.38, size: 15, charWidth: 0.56 }), { x: x + 1.05, y: y + 0.2, w: cw - 1.25, h: 0.38, fontFace: fonts.heading, fontSize: 15, bold: true, color: color.navy, valign: "middle" });
    c.addText(slide, f.description, { x: x + 1.05, y: y + 0.58, w: cw - 1.25, h: rh - 0.75, color: color.muted });
  }

  // Boundary card
  const bx = spacing.margin + gridW + spacing.gap;
  const bw = spacing.contentWidth - gridW - spacing.gap;
  const bh = spacing.contentHeight;
  const p = spacing.cardPadding + 0.05;
  c.addCard(slide, { x: bx, y: top, w: bw, h: bh, variant: "navy", name: "System boundary" });
  c.addText(slide, L.boundary, { x: bx + p, y: top + p, w: bw - p * 2, h: 0.42, fontFace: fonts.heading, fontSize: fontSizes.cardTitle, bold: true, color: color.white });

  const listBlock = async (label, items, icon, iconHex, y) => {
    c.addText(slide, label.toUpperCase(), { x: bx + p, y, w: bw - p * 2, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 1.5, color: color.cyan });
    await c.addIconList(slide, items.slice(0, 3), { x: bx + p, y: y + 0.42, w: bw - p * 2, rowH: 0.44, icon, iconHex, textColor: color.white });
  };
  await listBlock(L.inScope, data.scope.inScope, "FaCheckCircle", palette.cyan, top + 0.95);
  c.addLine(slide, bx + p, top + 2.85, bx + bw - p, top + 2.85, { color: color.white, width: 0.75, transparency: 80 });
  await listBlock(L.outScope, data.scope.outOfScope, "FaTimesCircle", palette.idle, top + 3.05);

  slide.addNotes("Giải thích chức năng chính và những gì nằm ngoài phạm vi để tránh hiểu nhầm.");
  return slide;
};
