/** Creative · Progress — big doughnut with the % in its hole, color KPI tiles, per-member progress bars. */
const U = require("./_util");

module.exports = async function progress({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes, palette } = theme;
  const { color } = c;
  const L = labels.progress;
  const s = data.statistics;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const todo = s.todo != null ? s.todo : Math.max(s.total - s.completed - s.inProgress, 0);
  const rate = s.completionRate != null ? s.completionRate : Math.round((s.completed / Math.max(s.total, 1)) * 100);

  // Doughnut card
  const lw = 5.2, lh = U.bottom - U.top;
  c.addCard(slide, { x: 0.6, y: U.top, w: lw, h: lh, variant: "surface" });
  const statusColors = [palette.blue, palette.cyan, palette.idle];
  const chartBox = { x: 0.8, y: U.top + 0.15, w: lw - 0.4, h: lh - 1.0 };
  c.addChart(slide, {
    type: "doughnut", ...chartBox,
    series: [{ name: L.statusChart, labels: [labels.status.done, labels.status["in-progress"], labels.status.todo], values: [s.completed, s.inProgress, todo] }],
    colors: statusColors,
    options: { showLegend: false, showPercent: false, holeSize: 68, dataBorder: { pt: 3, color: palette.surface } },
  });
  c.addText(slide, `${rate}%`, { x: chartBox.x + chartBox.w / 2 - 1.1, y: chartBox.y + chartBox.h / 2 - 0.5, w: 2.2, h: 0.65, align: "center", fontFace: fonts.heading, fontSize: 36, bold: true, color: color.navy });
  c.addText(slide, L.completion, { x: chartBox.x + chartBox.w / 2 - 1.1, y: chartBox.y + chartBox.h / 2 + 0.15, w: 2.2, h: 0.3, align: "center", fontSize: fontSizes.small, color: color.muted });
  // Custom legend chips
  const leg = [labels.status.done, labels.status["in-progress"], labels.status.todo];
  const lgW = (lw - 0.4) / 3;
  leg.forEach((t, i) => {
    const x = 0.8 + i * lgW, y = U.bottom - 0.6;
    slide.addShape(c.S.ellipse, { x, y: y + 0.07, w: 0.2, h: 0.2, fill: { color: statusColors[i] }, line: { color: statusColors[i], width: 0 } });
    c.addText(slide, t, { x: x + 0.28, y, w: lgW - 0.3, h: 0.34, fontSize: fontSizes.small, color: color.text });
  });

  // KPI tiles
  const rx = 0.6 + lw + 0.35, rw = 12.733 - rx;
  const kw = (rw - 0.4) / 3, kh = 1.2;
  [[s.total, L.total, "navy"], [s.completed, L.completed, "blue"], [s.inProgress, L.inProgress, "cyan"]].forEach(([v, l, role], i) => {
    const x = rx + i * (kw + 0.2);
    slide.addShape(c.S.roundRect, { x, y: U.top, w: kw, h: kh, rectRadius: 0.25, fill: { color: color[role] }, line: { color: color[role], width: 0 } });
    c.addText(slide, String(v), { x: x + 0.25, y: U.top + 0.12, w: kw - 0.5, h: 0.6, fontFace: fonts.heading, fontSize: 28, bold: true, color: color.white });
    c.addText(slide, l, { x: x + 0.25, y: U.top + 0.75, w: kw - 0.5, h: 0.32, fontSize: fontSizes.small, color: color.white });
  });

  // Per-member progress bars (native shapes, still editable)
  const by = U.top + kh + 0.35;
  c.addText(slide, L.memberChart, { x: rx, y: by, w: rw, h: 0.4, fontFace: fonts.heading, fontSize: 17, bold: true, color: color.navy });
  const members = (s.byMember || []).slice(0, 6);
  const rowH = Math.min(0.58, (U.bottom - by - 0.55) / Math.max(members.length, 1));
  const nameW = 1.6, numW = 0.75, barW = rw - nameW - numW - 0.2;
  members.forEach((m, i) => {
    const y = by + 0.55 + i * rowH;
    const total = m.completed + m.inProgress + (m.todo || 0);
    const a = U.accent(c, i);
    c.addText(slide, m.name, { x: rx, y, w: nameW, h: 0.32, valign: "middle", fontSize: fontSizes.body, bold: true, color: color.text });
    slide.addShape(c.S.roundRect, { x: rx + nameW, y: y + 0.07, w: barW, h: 0.2, rectRadius: 0.1, fill: { color: color.surface }, line: { color: color.surface, width: 0 } });
    const fw = Math.max(0.2, (barW * m.completed) / Math.max(total, 1));
    slide.addShape(c.S.roundRect, { x: rx + nameW, y: y + 0.07, w: fw, h: 0.2, rectRadius: 0.1, fill: { color: a.fill }, line: { color: a.fill, width: 0 } });
    c.addText(slide, `${m.completed}/${total}`, { x: rx + nameW + barW + 0.15, y, w: numW, h: 0.32, valign: "middle", align: "right", fontSize: fontSizes.body, bold: true, color: color.muted });
  });

  slide.addNotes("Số liệu tiến độ tổng thể và theo từng thành viên.");
  return slide;
};
