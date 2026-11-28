/** Academic · Statistics — headline figure with a progress rule in the margin; one horizontal chart in the main column. */
const G = require("./_grid");

module.exports = async function progress({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes, palette, chartColors } = theme;
  const { color } = c;
  const L = labels.progress;
  const s = data.statistics;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const rate = s.completionRate != null ? s.completionRate : Math.round((s.completed / Math.max(s.total, 1)) * 100);
  c.addText(slide, `${rate}%`, { x: G.sx, y: G.sideTop - 0.1, w: G.sw, h: 0.9, fontFace: fonts.heading, fontSize: 54, bold: true, color: color.blue });
  c.addText(slide, L.completion, { x: G.sx, y: G.sideTop + 0.8, w: G.sw, h: 0.3, color: color.muted });
  slide.addShape(c.S.rect, { x: G.sx, y: G.sideTop + 1.2, w: G.sw, h: 0.1, fill: { color: color.border }, line: { color: color.border, width: 0 } });
  slide.addShape(c.S.rect, { x: G.sx, y: G.sideTop + 1.2, w: Math.max(0.05, (G.sw * rate) / 100), h: 0.1, fill: { color: color.blue }, line: { color: color.blue, width: 0 } });
  [[s.total, L.total], [s.completed, L.completed], [s.inProgress, L.inProgress]].forEach(([v, l], i) => {
    const y = G.sideTop + 1.6 + i * 0.5;
    c.addText(slide, [
      { text: `${v}`, options: { fontFace: fonts.heading, bold: true, fontSize: 18, color: color.navy } },
      { text: `   ${l}`, options: { color: color.text } },
    ], { x: G.sx, y, w: G.sw, h: 0.4, valign: "middle" });
  });

  const members = s.byMember || [];
  const names = members.map((m) => m.name);
  c.addChart(slide, {
    type: "stackedBar", x: G.mx - 0.1, y: G.top - 0.1, w: G.mw + 0.2, h: G.bottom - G.top + 0.2, title: L.memberChart,
    series: [
      { name: labels.status.done, labels: names, values: members.map((m) => m.completed) },
      { name: labels.status["in-progress"], labels: names, values: members.map((m) => m.inProgress) },
      { name: labels.status.todo, labels: names, values: members.map((m) => m.todo || 0) },
    ],
    colors: [palette.navy, palette.blue, palette.idle],
    options: { barDir: "bar", legendPos: "t", valAxisHidden: true, valGridLine: { style: "none" }, dataLabelFormatCode: "#;;;", catAxisOrientation: "maxMin", barGapWidthPct: 55 },
  });

  slide.addNotes("Tỷ lệ hoàn thành và phân bổ công việc theo thành viên.");
  return slide;
};
