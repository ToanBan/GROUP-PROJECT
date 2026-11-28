/** Academic · Conclusion — three ruled columns, then a serif closing line. */
const G = require("./_grid");

module.exports = async function conclusion({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes, palette } = theme;
  const { color } = c;
  const L = labels.conclusion;
  const k = data.conclusion;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const cols = [[L.summary, k.summary, "FaClipboardList"], [L.limitations, k.limitations, "FaExclamation"], [L.future, data.futureImprovements, "FaArrowRight"]];
  const cw = (G.mw - 0.6) / 3;
  for (let i = 0; i < 3; i++) {
    const [head, items, icon] = cols[i];
    const x = G.mx + i * (cw + 0.3);
    c.addLine(slide, x, G.top, x + cw, G.top, { color: color.navy, width: 1.5 });
    await c.addIconCircle(slide, { x, y: G.top + 0.25, d: 0.42, icon });
    c.addText(slide, head, { x: x + 0.55, y: G.top + 0.22, w: cw - 0.55, h: 0.48, valign: "middle", fontFace: fonts.heading, fontSize: 17, bold: true, color: color.navy });
    c.addBullets(slide, (items || []).slice(0, 3), { x, y: G.top + 0.9, w: cw, h: 2.4, color: color.text, bulletColor: palette.blue });
  }

  // Margin: Q&A
  c.addText(slide, L.qa, { x: G.sx, y: G.sideTop, w: G.sw, h: 0.4, fontFace: fonts.heading, fontSize: 18, italic: true, color: color.blue });

  c.addLine(slide, G.mx, 4.55, G.mx + G.mw, 4.55, { color: color.border, width: 0.75 });
  c.addText(slide, L.thanks, { x: G.mx, y: 4.85, w: G.mw, h: 0.9, fontFace: fonts.heading, fontSize: 32, italic: true, color: color.navy });
  c.addText(slide, `${data.project.teamName}  ·  ${data.project.name}`, { x: G.mx, y: 5.8, w: G.mw, h: 0.35, fontSize: fontSizes.body, color: color.muted });

  slide.addNotes("Tóm tắt, hạn chế và hướng phát triển; mời thầy cô đặt câu hỏi.");
  return slide;
};
