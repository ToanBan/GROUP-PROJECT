/**
 * Slide 10 — Conclusion (dark): three glass cards + thank-you line.
 * Dark background mirrors the cover, closing the "sandwich".
 */

module.exports = async function conclusion({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fonts, palette } = theme;
  const L = labels.conclusion;
  const k = data.conclusion;
  const { color, style } = c;
  // Dark closing slide mirrors a dark cover; templates with a light cover close light too.
  const dark = style.closingDark;
  const slide = pres.addSlide({ masterName: dark ? "MT_DARK" : "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const top = spacing.contentTop;
  const cw = (spacing.contentWidth - spacing.gap * 2) / 3;
  const ch = 2.6;
  const cards = [
    { title: L.summary, bullets: k.summary, icon: "FaClipboardList" },
    { title: L.limitations, bullets: k.limitations, icon: "FaExclamationCircle" },
    { title: L.future, bullets: data.futureImprovements, icon: "FaRocket" },
  ];
  for (let i = 0; i < 3; i++) {
    await c.addTextCard(slide, { x: spacing.margin + i * (cw + spacing.gap), y: top, w: cw, h: ch, variant: dark ? "glass" : "surface", iconLayout: "left", ...cards[i], bullets: cards[i].bullets.slice(0, 3) });
  }

  // Thank-you block
  const ty = top + ch + 0.75;
  c.addText(slide, L.thanks, { x: spacing.margin, y: ty, w: 8.5, h: 0.7, fontFace: fonts.heading, fontSize: 30, bold: true, color: dark ? color.white : color.navy });
  c.addText(slide, `${L.qa}  ·  ${data.project.teamName}`, { x: spacing.margin, y: ty + 0.75, w: 8.5, h: 0.4, fontSize: 18, color: dark ? color.cyan : color.blue });
  await c.addIconCircle(slide, { x: 11.35, y: ty - 0.05, d: 1.2, icon: "FaComments", fill: dark ? color.cyan : color.blue, iconHex: dark ? palette.navy : palette.white });

  slide.addNotes("Tóm tắt, nêu hạn chế thẳng thắn và hướng phát triển; mời thầy cô đặt câu hỏi.");
  return slide;
};
