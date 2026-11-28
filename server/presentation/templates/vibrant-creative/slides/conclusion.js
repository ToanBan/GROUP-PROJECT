/** Creative · Conclusion (dark) — three tilted color tiles and a centered thank-you. */
const U = require("./_util");

module.exports = async function conclusion({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes, palette } = theme;
  const { color } = c;
  const L = labels.conclusion;
  const k = data.conclusion;
  const slide = pres.addSlide({ masterName: "MT_DARK", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title, dark: true });

  const tiles = [[L.summary, k.summary, -2], [L.limitations, k.limitations, 1.5], [L.future, data.futureImprovements, -1]];
  const tw = 3.75, gap = (12.133 - tw * 3) / 2, th = 3.0, y = U.top + 0.15;
  tiles.forEach(([head, items, rot], i) => {
    const a = U.accent(c, i);
    const x = 0.6 + i * (tw + gap);
    slide.addShape(c.S.roundRect, { x, y, w: tw, h: th, rectRadius: 0.25, rotate: rot, fill: { color: a.fill }, line: { color: a.fill, width: 0 } });
    c.addText(slide, head, { x: x + 0.35, y: y + 0.35, w: tw - 0.7, h: 0.45, rotate: rot, fontFace: fonts.heading, fontSize: 19, bold: true, color: a.text });
    c.addBullets(slide, (items || []).slice(0, 3), { x: x + 0.35, y: y + 0.95, w: tw - 0.7, h: th - 1.2, rotate: rot, color: a.text, bulletColor: a.role === "warning" ? palette.navy : palette.white });
    slide.addShape(c.S.ellipse, { x: x + tw / 2 - 0.15, y: y - 0.12, w: 0.3, h: 0.3, fill: { color: color.white }, line: { color: color.navy, width: 2 } });
  });

  c.addText(slide, L.thanks, { x: 0.6, y: 5.35, w: 12.133, h: 0.7, align: "center", fontFace: fonts.heading, fontSize: 32, bold: true, color: color.white });
  c.addText(slide, `${L.qa}  ·  ${data.project.teamName}`, { x: 0.6, y: 6.05, w: 12.133, h: 0.4, align: "center", fontSize: 18, color: color.cyan });

  slide.addNotes("Tóm tắt, hạn chế và hướng phát triển; mời thầy cô đặt câu hỏi.");
  return slide;
};
