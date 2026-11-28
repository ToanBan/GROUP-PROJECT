/**
 * Slide 2 — Project overview.
 * A dark "hero" card for the introduction balances two light cards (problem / why it matters).
 */

module.exports = async function overview({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fontSizes, fonts } = theme;
  const L = labels.overview;
  const o = data.overview;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  const { color } = c;
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const top = spacing.contentTop;
  const h = spacing.contentHeight;
  const leftW = 5.7;
  const p = spacing.cardPadding + 0.1;

  // Hero card (navy)
  c.addCard(slide, { x: spacing.margin, y: top, w: leftW, h, variant: "navy", name: "Introduction card" });
  c.addText(slide, L.intro.toUpperCase(), { x: spacing.margin + p, y: top + p, w: leftW - p * 2, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.cyan });
  c.addText(slide, o.introduction, { x: spacing.margin + p, y: top + p + 0.45, w: leftW - p * 2, h: 2.2, fontSize: 18, color: color.white, lineSpacingMultiple: 1.15 });

  // Highlight numbers along the bottom of the hero card
  const hl = (o.highlights || []).slice(0, 3);
  const hy = top + h - p - 1.0;
  c.addLine(slide, spacing.margin + p, hy - 0.25, spacing.margin + leftW - p, hy - 0.25, { color: color.white, width: 0.75, transparency: 80 });
  const hw = (leftW - p * 2) / Math.max(hl.length, 1);
  hl.forEach((item, i) => {
    const x = spacing.margin + p + i * hw;
    c.addText(slide, item.value, { x, y: hy, w: hw - 0.1, h: 0.55, fontFace: fonts.heading, fontSize: 28, bold: true, color: color.cyan });
    c.addText(slide, item.label, { x, y: hy + 0.58, w: hw - 0.1, h: 0.4, fontSize: fontSizes.body, color: color.border });
  });

  // Right column: two stacked cards
  const rx = spacing.margin + leftW + spacing.gap;
  const rw = spacing.contentWidth - leftW - spacing.gap;
  const ch = (h - spacing.gap) / 2;
  await c.addTextCard(slide, { x: rx, y: top, w: rw, h: ch, title: L.problem, bullets: o.problems, icon: "FaExclamationTriangle", iconLayout: "left" });
  await c.addTextCard(slide, { x: rx, y: top + ch + spacing.gap, w: rw, h: ch, title: L.why, bullets: o.importance, icon: "FaLightbulb", iconLayout: "left" });

  slide.addNotes("Nêu bối cảnh, vấn đề hiện tại và lý do nhóm chọn đề tài.");
  return slide;
};
