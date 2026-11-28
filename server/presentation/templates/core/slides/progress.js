/**
 * Slide 8 — Progress & statistics: 4 KPI cards + doughnut (status mix) + stacked column (per member).
 * The completion-rate card is the only navy one: one number gets the emphasis.
 */

module.exports = async function progress({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, palette, chartColors } = theme;
  const L = labels.progress;
  const s = data.statistics;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  const { color } = c;
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const todo = s.todo != null ? s.todo : Math.max(s.total - s.completed - s.inProgress, 0);
  const rate = s.completionRate != null ? s.completionRate : Math.round((s.completed / Math.max(s.total, 1)) * 100);

  const top = spacing.contentTop;
  const kw = (spacing.contentWidth - spacing.gap * 3) / 4;
  const kh = 1.6;
  const kpis = [
    { value: s.total, label: L.total, icon: "FaTasks" },
    { value: s.completed, label: L.completed, icon: "FaCheck" },
    { value: s.inProgress, label: L.inProgress, icon: "FaSpinner" },
    { value: `${rate}%`, label: L.completion, icon: "FaTrophy", highlight: true },
  ];
  for (let i = 0; i < kpis.length; i++) {
    await c.addStatCard(slide, { x: spacing.margin + i * (kw + spacing.gap), y: top, w: kw, h: kh, ...kpis[i] });
  }

  // Chart cards
  const cy = top + kh + spacing.gap;
  const chH = spacing.contentBottom - cy;
  const leftW = 4.9;
  const rightW = spacing.contentWidth - leftW - spacing.gap;
  c.addCard(slide, { x: spacing.margin, y: cy, w: leftW, h: chH, variant: "white", name: "Status chart card" });
  c.addCard(slide, { x: spacing.margin + leftW + spacing.gap, y: cy, w: rightW, h: chH, variant: "white", name: "Member chart card" });

  c.addChart(slide, {
    type: "doughnut", x: spacing.margin + 0.15, y: cy + 0.1, w: leftW - 0.3, h: chH - 0.2, title: L.statusChart,
    series: [{ name: L.statusChart, labels: [labels.status.done, labels.status["in-progress"], labels.status.todo], values: [s.completed, s.inProgress, todo] }],
    colors: chartColors.status,
  });

  const members = s.byMember || [];
  const names = members.map((m) => m.name);
  c.addChart(slide, {
    type: "stackedBar", x: spacing.margin + leftW + spacing.gap + 0.15, y: cy + 0.1, w: rightW - 0.3, h: chH - 0.2, title: L.memberChart,
    series: [
      { name: labels.status.done, labels: names, values: members.map((m) => m.completed) },
      { name: labels.status["in-progress"], labels: names, values: members.map((m) => m.inProgress) },
      { name: labels.status.todo, labels: names, values: members.map((m) => m.todo || 0) },
    ],
    colors: chartColors.status,
    options: { showValue: true, dataLabelColor: palette.white, legendPos: "t", valAxisHidden: true, valGridLine: { style: "none" }, dataLabelFormatCode: "#;;;" },
  });

  slide.addNotes("Số liệu tiến độ tổng thể và phân bổ công việc theo thành viên.");
  return slide;
};
