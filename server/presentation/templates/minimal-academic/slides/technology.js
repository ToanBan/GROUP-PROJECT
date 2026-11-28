/** Academic · Methods/Technology — a ruled table: group | items with their role. */
const G = require("./_grid");

module.exports = async function technology({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes, palette } = theme;
  const { color } = c;
  const L = labels.technology;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const groups = Object.values(data.technologies).slice(0, 4);
  const rowH = (G.bottom - G.top) / groups.length;
  const labelW = 2.9;
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const y = G.top + i * rowH;
    c.addLine(slide, G.mx, y, G.mx + G.mw, y, { color: i === 0 ? color.navy : color.border, width: i === 0 ? 1.5 : 0.75 });
    await c.addIconCircle(slide, { x: G.mx, y: y + 0.28, d: 0.45, icon: g.icon });
    c.addText(slide, g.label, { x: G.mx + 0.62, y: y + 0.24, w: labelW - 0.7, h: 0.38, fontFace: fonts.heading, fontSize: 17, bold: true, color: color.navy });
    c.addText(slide, g.caption || "", { x: G.mx + 0.62, y: y + 0.62, w: labelW - 0.7, h: 0.3, fontSize: fontSizes.small, color: color.muted });

    // Items laid out as up to 3 inline columns: name (bold) over note (muted)
    const items = g.items.slice(0, 3);
    const iw = (G.mw - labelW) / 3;
    items.forEach((t, j) => {
      const x = G.mx + labelW + j * iw;
      c.addText(slide, t.name, { x, y: y + 0.24, w: iw - 0.2, h: 0.38, fontSize: 16, bold: true, color: color.text });
      c.addText(slide, t.note || "", { x, y: y + 0.62, w: iw - 0.2, h: 0.3, fontSize: fontSizes.small, color: color.muted });
    });
  }
  c.addLine(slide, G.mx, G.bottom, G.mx + G.mw, G.bottom, { color: color.navy, width: 1.5 });

  slide.addNotes("Giải thích lý do lựa chọn phương pháp và công cụ.");
  return slide;
};
