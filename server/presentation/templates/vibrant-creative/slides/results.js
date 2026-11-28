/** Creative · Results — screenshot on a color blob, checklist chips, achievement bubbles. */
const U = require("./_util");

module.exports = async function results({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes, palette } = theme;
  const { color } = c;
  const L = labels.results;
  const r = data.results;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  // Color blobs behind the screenshot
  slide.addShape(c.S.ellipse, { x: 0.35, y: 3.9, w: 3.0, h: 3.0, fill: { color: color.cyan, transparency: 40 }, line: { color: color.cyan, width: 0, transparency: 100 } });
  slide.addShape(c.S.ellipse, { x: 6.55, y: 1.45, w: 1.2, h: 1.2, fill: { color: color.warning }, line: { color: color.warning, width: 0 } });
  await c.addImagePlaceholder(slide, { x: 0.9, y: U.top + 0.1, w: 6.4, h: 4.2, image: r.screenshot && r.screenshot.image });
  c.addText(slide, (r.screenshot && r.screenshot.caption) || "", { x: 0.9, y: U.top + 4.4, w: 6.4, h: 0.3, align: "center", fontSize: fontSizes.small, italic: true, color: color.muted });

  const rx = 7.9, rw = 12.733 - rx;
  c.addText(slide, L.completed, { x: rx, y: U.top, w: rw, h: 0.4, fontFace: fonts.heading, fontSize: 17, bold: true, color: color.navy });
  const feats = (r.completedFeatures || []).slice(0, 5);
  for (let i = 0; i < feats.length; i++) {
    const y = U.top + 0.5 + i * 0.56;
    slide.addShape(c.S.roundRect, { x: rx, y, w: rw, h: 0.46, rectRadius: 0.23, fill: { color: color.surface }, line: { color: color.surface, width: 0 } });
    slide.addImage({ data: await c.iconData("FaCheckCircle", palette.success), x: rx + 0.15, y: y + 0.11, w: 0.24, h: 0.24 });
    c.addText(slide, feats[i], { x: rx + 0.5, y, w: rw - 0.65, h: 0.46, valign: "middle", fontSize: fontSizes.body, color: color.text });
  }

  const ach = (r.achievements || []).slice(0, 3);
  const slot = rw / Math.max(ach.length, 1);
  ach.forEach((a, i) => {
    const ac = U.accent(c, i);
    const d = 1.0, cx = rx + slot * i + slot / 2, y = 5.3;
    slide.addShape(c.S.ellipse, { x: cx - d / 2, y, w: d, h: d, fill: { color: ac.fill }, line: { color: ac.fill, width: 0 } });
    c.addText(slide, a.value, { x: cx - 0.7, y, w: 1.4, h: d, align: "center", valign: "middle", fontFace: fonts.heading, fontSize: 17, bold: true, color: ac.text });
    c.addText(slide, a.label, { x: cx - slot / 2, y: y + d + 0.03, w: slot, h: 0.36, align: "center", fontSize: fontSizes.small, color: color.muted });
  });

  slide.addNotes("Trình diễn sản phẩm; thay ảnh placeholder bằng hình thực tế.");
  return slide;
};
