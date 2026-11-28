/**
 * Slide 3 — Objectives (icon cards) + expected outcomes (tinted band).
 */

module.exports = async function objectives({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fontSizes, fonts, palette } = theme;
  const L = labels.objectives;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  const { color } = c;
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const items = data.objectives.slice(0, 4);
  const n = items.length;
  const cardW = (spacing.contentWidth - spacing.gap * (n - 1)) / n;
  const cardH = 3.0;
  const top = spacing.contentTop;
  const p = spacing.cardPadding;

  for (let i = 0; i < n; i++) {
    const o = items[i];
    const x = spacing.margin + i * (cardW + spacing.gap);
    c.addCard(slide, { x, y: top, w: cardW, h: cardH, variant: "surface", name: `Objective ${i + 1}` });
    await c.addIconCircle(slide, { x: x + p, y: top + p, d: 0.7, icon: o.icon, index: i });
    // Large faint index number — adds rhythm without extra color
    c.addText(slide, String(i + 1).padStart(2, "0"), { x: x + cardW - p - 1.0, y: top + p - 0.05, w: 1.0, h: 0.6, align: "right", fontFace: fonts.heading, fontSize: 28, bold: true, color: color.border });
    c.addText(slide, o.title, { x: x + p, y: top + 1.15, w: cardW - p * 2, h: 0.62, fontFace: fonts.heading, fontSize: fontSizes.cardTitle, bold: true, color: color.navy });
    c.addText(slide, o.description, { x: x + p, y: top + 1.85, w: cardW - p * 2, h: cardH - 1.85 - p, color: color.text, lineSpacingMultiple: 1.1 });
  }

  // Expected outcomes band
  const by = top + cardH + spacing.gap + 0.05;
  const bh = spacing.contentBottom - by;
  c.addCard(slide, { x: spacing.margin, y: by, w: spacing.contentWidth, h: bh, variant: "tint", name: "Expected outcomes" });
  await c.addIconCircle(slide, { x: spacing.margin + p, y: by + (bh - 0.6) / 2, d: 0.6, icon: "FaFlagCheckered", fill: color.blue, iconHex: palette.white });
  c.addText(slide, L.outcomes, { x: spacing.margin + p + 0.8, y: by, w: 1.9, h: bh, valign: "middle", fontFace: fonts.heading, fontSize: 16, bold: true, color: color.navy });

  const outcomes = data.expectedOutcomes.slice(0, 3);
  const ox = spacing.margin + 3.2;
  const ow = (spacing.margin + spacing.contentWidth - p - ox - spacing.gap * 2) / 3;
  for (let i = 0; i < outcomes.length; i++) {
    const x = ox + i * (ow + spacing.gap);
    slide.addImage({ data: await c.iconData("FaCheckCircle", palette.blue), x, y: by + bh / 2 - 0.13, w: 0.26, h: 0.26 });
    c.addText(slide, outcomes[i], { x: x + 0.4, y: by + 0.2, w: ow - 0.4, h: bh - 0.4, valign: "middle", color: color.text });
  }

  slide.addNotes("Trình bày 4 mục tiêu chính và kết quả đo lường được mà nhóm cam kết.");
  return slide;
};
