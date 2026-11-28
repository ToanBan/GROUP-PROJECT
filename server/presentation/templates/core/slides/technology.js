/**
 * Slide 5 — Technology stack: one column card per layer, technologies as white "chips".
 */

module.exports = async function technology({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fontSizes, fonts } = theme;
  const L = labels.technology;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  const { color } = c;
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const groups = Object.values(data.technologies).slice(0, 4);
  const n = groups.length;
  const top = spacing.contentTop;
  const cw = (spacing.contentWidth - spacing.gap * (n - 1)) / n;
  const ch = spacing.contentHeight;
  const p = spacing.cardPadding;

  for (let i = 0; i < n; i++) {
    const g = groups[i];
    const x = spacing.margin + i * (cw + spacing.gap);
    c.addCard(slide, { x, y: top, w: cw, h: ch, variant: "surface", name: `Tech: ${g.label}` });
    await c.addIconCircle(slide, { x: x + p, y: top + p, d: 0.62, icon: g.icon, index: i });
    c.addText(slide, g.label, { x: x + p, y: top + 1.08, w: cw - p * 2, h: 0.4, fontFace: fonts.heading, fontSize: fontSizes.cardTitle, bold: true, color: color.navy });
    c.addText(slide, g.caption || "", { x: x + p, y: top + 1.48, w: cw - p * 2, h: 0.3, fontSize: fontSizes.small, color: color.muted });

    const chipH = 0.72, chipGap = 0.16;
    g.items.slice(0, 4).forEach((t, j) => {
      const y = top + 2.0 + j * (chipH + chipGap);
      c.addCard(slide, { x: x + p * 0.7, y, w: cw - p * 1.4, h: chipH, variant: "white", name: `Chip ${t.name}` });
      c.addText(slide, t.name, { x: x + p * 0.7 + 0.2, y: y + 0.08, w: cw - p * 1.4 - 0.4, h: 0.32, fontSize: 15, bold: true, color: color.text });
      c.addText(slide, t.note || "", { x: x + p * 0.7 + 0.2, y: y + 0.38, w: cw - p * 1.4 - 0.4, h: 0.26, fontSize: fontSizes.small, color: color.muted });
    });
  }

  slide.addNotes("Giải thích lý do lựa chọn từng công nghệ.");
  return slide;
};
