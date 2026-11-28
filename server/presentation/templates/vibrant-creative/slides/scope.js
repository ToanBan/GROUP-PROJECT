/** Creative · Scope — pill-shaped feature chips + in/out cards. */
const U = require("./_util");

module.exports = async function scope({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes, palette } = theme;
  const { color } = c;
  const L = labels.scope;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const areaW = 7.6, pw = (areaW - 0.3) / 2, ph = 1.15;
  c.addText(slide, L.features.toUpperCase(), { x: 0.6, y: U.top, w: areaW, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.blue });
  const feats = data.features.slice(0, 6);
  for (let i = 0; i < feats.length; i++) {
    const f = feats[i];
    const x = 0.6 + (i % 2) * (pw + 0.3), y = U.top + 0.45 + Math.floor(i / 2) * (ph + 0.3);
    slide.addShape(c.S.roundRect, { x, y, w: pw, h: ph, rectRadius: ph / 2, fill: { color: color.surface }, line: { color: color.surface, width: 0 } });
    await c.addIconCircle(slide, { x: x + 0.22, y: y + (ph - 0.72) / 2, d: 0.72, icon: f.icon, index: i });
    c.addText(slide, c.clampText(f.title, { w: pw - 1.35, h: 0.36, size: 15, charWidth: 0.56 }), { x: x + 1.12, y: y + 0.2, w: pw - 1.35, h: 0.36, fontFace: fonts.heading, fontSize: 15, bold: true, color: color.navy });
    c.addText(slide, c.clampText(f.description, { w: pw - 1.35, h: 0.45, size: fontSizes.small }), { x: x + 1.12, y: y + 0.56, w: pw - 1.35, h: 0.45, fontSize: fontSizes.small, color: color.muted });
  }

  const rx = 0.6 + areaW + 0.35, rw = 12.733 - rx;
  const blocks = [
    [L.inScope, data.scope.inScope, "FaCheckCircle", palette.success, { color: color.success, transparency: 88 }, U.top, 2.45],
    [L.outScope, data.scope.outOfScope, "FaTimesCircle", palette.muted, { color: color.surface }, U.top + 2.75, U.bottom - U.top - 2.75],
  ];
  for (const [head, items, icon, hex, fill, y, h] of blocks) {
    slide.addShape(c.S.roundRect, { x: rx, y, w: rw, h, rectRadius: 0.25, fill, line: { color: color.white, width: 0, transparency: 100 } });
    c.addText(slide, head, { x: rx + 0.3, y: y + 0.25, w: rw - 0.6, h: 0.4, fontFace: fonts.heading, fontSize: 17, bold: true, color: color.navy });
    await c.addIconList(slide, (items || []).slice(0, 3), { x: rx + 0.3, y: y + 0.8, w: rw - 0.6, rowH: 0.5, icon, iconHex: hex });
  }

  slide.addNotes("Giải thích nội dung chính và giới hạn của đề tài.");
  return slide;
};
