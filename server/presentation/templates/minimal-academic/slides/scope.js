/** Academic · Scope — two-column feature list, then in/out of scope side by side. */
const G = require("./_grid");

module.exports = async function scope({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes, palette } = theme;
  const { color } = c;
  const L = labels.scope;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  c.addText(slide, L.features.toUpperCase(), { x: G.mx, y: G.top, w: G.mw, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.blue });
  const feats = data.features.slice(0, 6);
  const colW = (G.mw - 0.5) / 2;
  for (let i = 0; i < feats.length; i++) {
    const f = feats[i];
    const x = G.mx + (i % 2) * (colW + 0.5);
    const y = G.top + 0.5 + Math.floor(i / 2) * 0.95;
    await c.addIconCircle(slide, { x, y: y + 0.05, d: 0.45, icon: f.icon });
    c.addText(slide, c.clampText(f.title, { w: colW - 0.65, h: 0.35, size: 16, charWidth: 0.56 }), { x: x + 0.65, y, w: colW - 0.65, h: 0.35, fontFace: fonts.heading, fontSize: 16, bold: true, color: color.navy });
    c.addText(slide, f.description, { x: x + 0.65, y: y + 0.36, w: colW - 0.65, h: 0.55, color: color.muted });
  }

  // In / out of scope — two outlined panels
  const by = 4.15, bh = G.bottom - by;
  const blocks = [[L.inScope, data.scope.inScope, "FaCheck", palette.success], [L.outScope, data.scope.outOfScope, "FaTimes", palette.muted]];
  for (let k = 0; k < 2; k++) {
    const [head, items, icon, hex] = blocks[k];
    const x = G.mx + k * (colW + 0.5);
    c.addCard(slide, { x, y: by, w: colW, h: bh, variant: "surface" });
    c.addText(slide, head, { x: x + 0.3, y: by + 0.25, w: colW - 0.6, h: 0.4, fontFace: fonts.heading, fontSize: 17, bold: true, color: color.navy });
    await c.addIconList(slide, (items || []).slice(0, 3), { x: x + 0.3, y: by + 0.85, w: colW - 0.6, rowH: 0.55, icon, iconHex: hex });
  }

  slide.addNotes("Giải thích nội dung chính và giới hạn của đề tài.");
  return slide;
};
