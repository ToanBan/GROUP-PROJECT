/** Creative · Technology/Methods — one row per group, items as rounded chips. */
const U = require("./_util");

module.exports = async function technology({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes } = theme;
  const { color } = c;
  const L = labels.technology;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const groups = Object.values(data.technologies).slice(0, 4);
  const gap = 0.2;
  const rh = (U.bottom - U.top + 0.05 - gap * (groups.length - 1)) / groups.length;
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const y = U.top + i * (rh + gap);
    slide.addShape(c.S.roundRect, { x: 0.6, y, w: 12.133, h: rh, rectRadius: rh / 2, fill: { color: color.surface }, line: { color: color.surface, width: 0 } });
    await c.addIconCircle(slide, { x: 0.78, y: y + (rh - 0.68) / 2, d: 0.68, icon: g.icon, index: i });
    c.addText(slide, g.label, { x: 1.65, y: y + rh / 2 - 0.36, w: 2.5, h: 0.36, fontFace: fonts.heading, fontSize: 17, bold: true, color: color.navy });
    c.addText(slide, g.caption || "", { x: 1.65, y: y + rh / 2 + 0.02, w: 2.5, h: 0.3, fontSize: fontSizes.small, color: color.muted });

    const items = g.items.slice(0, 3);
    const cx0 = 4.3, cw = (12.733 - 0.25 - cx0 - 0.2 * 2) / 3, chh = Math.min(0.72, rh - 0.24);
    items.forEach((t, j) => {
      const x = cx0 + j * (cw + 0.2), cy = y + (rh - chh) / 2;
      slide.addShape(c.S.roundRect, { x, y: cy, w: cw, h: chh, rectRadius: chh / 2, fill: { color: color.white }, line: { color: color.border, width: 0.75 } });
      c.addText(slide, t.name, { x: x + 0.3, y: cy + 0.06, w: cw - 0.6, h: 0.32, fontSize: 14, bold: true, color: color.text });
      c.addText(slide, t.note || "", { x: x + 0.3, y: cy + 0.37, w: cw - 0.6, h: 0.26, fontSize: fontSizes.small, color: color.muted });
    });
  }

  slide.addNotes("Giải thích lý do lựa chọn công nghệ / phương pháp.");
  return slide;
};
