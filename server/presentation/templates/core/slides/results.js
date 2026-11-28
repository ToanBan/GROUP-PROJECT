/**
 * Slide 9 — Results: framed screenshot placeholder (left), checklist + achievement stats (right).
 */

module.exports = async function results({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fontSizes, fonts, palette } = theme;
  const L = labels.results;
  const r = data.results;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  const { color } = c;
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const top = spacing.contentTop;
  const imgW = 6.5;
  const imgH = 4.55; // ≈ 16:10 browser screenshot inside the frame
  await c.addImagePlaceholder(slide, { x: spacing.margin, y: top, w: imgW, h: imgH, image: r.screenshot && r.screenshot.image });
  c.addText(slide, r.screenshot ? r.screenshot.caption : "", { x: spacing.margin, y: top + imgH + 0.12, w: imgW, h: 0.3, align: "center", fontSize: fontSizes.small, italic: true, color: color.muted });

  const rx = spacing.margin + imgW + 0.45;
  const rw = spacing.margin + spacing.contentWidth - rx;
  c.addText(slide, L.completed.toUpperCase(), { x: rx, y: top, w: rw, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.muted });
  await c.addIconList(slide, r.completedFeatures.slice(0, 5), { x: rx, y: top + 0.45, w: rw, rowH: 0.46, icon: "FaCheckCircle", iconHex: palette.success });

  const sy = top + 3.0;
  c.addText(slide, L.outcomes.toUpperCase(), { x: rx, y: sy, w: rw, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.muted });
  const ach = r.achievements.slice(0, 3);
  const aw = (rw - 0.2 * (ach.length - 1)) / ach.length;
  const ay = sy + 0.45;
  const ah = spacing.contentBottom - ay;
  ach.forEach((a, i) => {
    const x = rx + i * (aw + 0.2);
    c.addCard(slide, { x, y: ay, w: aw, h: ah, variant: i === 0 ? "navy" : "surface", name: `Achievement ${i + 1}` });
    c.addText(slide, a.value, { x: x + 0.2, y: ay + 0.25, w: aw - 0.4, h: 0.6, fontFace: fonts.heading, fontSize: 26, bold: true, color: i === 0 ? color.cyan : color.blue, fit: "shrink" });
    c.addText(slide, a.label, { x: x + 0.2, y: ay + 0.9, w: aw - 0.4, h: ah - 1.05, fontSize: fontSizes.small, color: i === 0 ? color.white : color.muted });
  });

  slide.addNotes("Trình diễn sản phẩm: thay ảnh placeholder bằng ảnh chụp màn hình thực tế.");
  return slide;
};
