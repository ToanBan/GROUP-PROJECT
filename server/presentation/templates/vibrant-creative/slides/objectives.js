/** Creative · Objectives — 2×2 bold color tiles + outcome checklist column. */
const U = require("./_util");

module.exports = async function objectives({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes, palette } = theme;
  const { color } = c;
  const L = labels.objectives;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const areaW = 8.0, gap = 0.3;
  const tw = (areaW - gap) / 2, th = (U.bottom - U.top - gap) / 2;
  const items = data.objectives.slice(0, 4);
  for (let i = 0; i < items.length; i++) {
    const o = items[i];
    const a = U.accent(c, i);
    const x = 0.6 + (i % 2) * (tw + gap), y = U.top + Math.floor(i / 2) * (th + gap);
    slide.addShape(c.S.roundRect, { x, y, w: tw, h: th, rectRadius: 0.25, fill: { color: a.fill }, line: { color: a.fill, width: 0 } });
    slide.addShape(c.S.roundRect, { x: x + 0.3, y: y + 0.3, w: 0.62, h: 0.62, rectRadius: 0.17, fill: { color: color.white }, line: { color: color.white, width: 0 } });
    slide.addImage({ data: await c.iconData(o.icon, a.hex), x: x + 0.45, y: y + 0.45, w: 0.32, h: 0.32 });
    c.addText(slide, String(i + 1).padStart(2, "0"), { x: x + tw - 1.3, y: y + 0.2, w: 1.0, h: 0.6, align: "right", fontFace: fonts.heading, fontSize: 30, bold: true, color: a.text, transparency: 45 });
    c.addText(slide, o.title, { x: x + 0.3, y: y + 1.05, w: tw - 0.6, h: 0.42, fontFace: fonts.heading, fontSize: 18, bold: true, color: a.text });
    c.addText(slide, o.description, { x: x + 0.3, y: y + 1.48, w: tw - 0.6, h: th - 1.6, color: a.text });
  }

  const rx = 0.6 + areaW + 0.35, rw = 12.733 - rx;
  c.addText(slide, L.outcomes, { x: rx, y: U.top, w: rw, h: 0.45, fontFace: fonts.heading, fontSize: 18, bold: true, color: color.navy });
  const outs = (data.expectedOutcomes || []).slice(0, 3);
  const ch = 1.3;
  for (let i = 0; i < outs.length; i++) {
    const y = U.top + 0.65 + i * (ch + 0.2);
    c.addCard(slide, { x: rx, y, w: rw, h: ch, variant: "surface" });
    await c.addIconCircle(slide, { x: rx + 0.25, y: y + (ch - 0.5) / 2, d: 0.5, icon: "FaCheck", fill: color.success, iconHex: palette.white });
    c.addText(slide, outs[i], { x: rx + 0.95, y: y + 0.15, w: rw - 1.15, h: ch - 0.3, valign: "middle", color: color.text });
  }

  slide.addNotes("Trình bày mục tiêu và kết quả mong đợi.");
  return slide;
};
