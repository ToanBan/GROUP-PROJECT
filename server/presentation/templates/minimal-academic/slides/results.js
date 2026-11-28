/** Academic · Results — completed items in the margin; wide figure with caption and a ruled figure strip. */
const G = require("./_grid");

module.exports = async function results({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes, palette } = theme;
  const { color } = c;
  const L = labels.results;
  const r = data.results;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  c.addText(slide, L.completed.toUpperCase(), { x: G.sx, y: G.sideTop, w: G.sw, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.muted });
  await c.addIconList(slide, (r.completedFeatures || []).slice(0, 5), { x: G.sx, y: G.sideTop + 0.42, w: G.sw, rowH: 0.56, icon: "FaCheck", iconHex: palette.success });

  const imgH = 3.95;
  await c.addImagePlaceholder(slide, { x: G.mx, y: G.top, w: G.mw, h: imgH, image: r.screenshot && r.screenshot.image });
  c.addText(slide, [
    { text: "Hình 1. ", options: { bold: true, italic: true } },
    { text: (r.screenshot && r.screenshot.caption) || "", options: { italic: true } },
  ], { x: G.mx, y: G.top + imgH + 0.08, w: G.mw, h: 0.3, fontSize: fontSizes.small, color: color.muted });

  const sy = 5.35;
  c.addLine(slide, G.mx, sy, G.mx + G.mw, sy, { color: color.navy, width: 1.5 });
  const ach = (r.achievements || []).slice(0, 3);
  const aw = G.mw / Math.max(ach.length, 1);
  ach.forEach((a, i) => {
    const x = G.mx + i * aw;
    if (i) c.addLine(slide, x, sy + 0.2, x, G.bottom - 0.05, { color: color.border, width: 0.75 });
    c.addText(slide, a.value, { x: x + (i ? 0.25 : 0), y: sy + 0.15, w: aw - 0.3, h: 0.6, fontFace: fonts.heading, fontSize: 28, bold: true, color: color.blue });
    c.addText(slide, a.label, { x: x + (i ? 0.25 : 0), y: sy + 0.78, w: aw - 0.3, h: 0.5, color: color.text });
  });

  slide.addNotes("Trình diễn sản phẩm; thay ảnh placeholder bằng hình thực tế.");
  return slide;
};
