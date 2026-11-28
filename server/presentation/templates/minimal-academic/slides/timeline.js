/** Academic · Plan — vertical milestone list in the margin; task register + status note in the main column. */
const G = require("./_grid");

module.exports = async function timeline({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes } = theme;
  const { color } = c;
  const L = labels.timeline;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  // Margin: vertical timeline
  const ms = data.milestones.slice(0, 5);
  const step = ms.length > 1 ? Math.min(0.66, (G.bottom - 0.3 - G.sideTop) / (ms.length - 1)) : 0;
  const lx = G.sx + 0.08;
  if (ms.length > 1) c.addLine(slide, lx, G.sideTop + 0.12, lx, G.sideTop + 0.12 + step * (ms.length - 1), { color: color.border, width: 1.5 });
  ms.forEach((m, i) => {
    const y = G.sideTop + i * step;
    const fill = m.status === "done" ? color.navy : m.status === "in-progress" ? color.blue : color.white;
    slide.addShape(c.S.rect, { x: lx - 0.08, y: y + 0.04, w: 0.16, h: 0.16, fill: { color: fill }, line: { color: m.status === "todo" ? color.muted : fill, width: 1 } });
    c.addText(slide, [
      { text: `${m.date}  `, options: { bold: true, color: color.blue, fontSize: fontSizes.small } },
      { text: m.title, options: { bold: true, color: color.navy } },
    ], { x: lx + 0.25, y: y - 0.04, w: G.sw - 0.35, h: 0.32 });
    c.addText(slide, m.caption, { x: lx + 0.25, y: y + 0.27, w: G.sw - 0.35, h: 0.26, fontSize: fontSizes.small, color: color.muted });
  });

  // Main: task register
  const statusColor = { done: color.success, "in-progress": color.blue, todo: color.muted };
  const head = L.columns.map((t) => ({ text: t, options: { bold: true, color: color.navy, fontSize: 13, border: [{ type: "none" }, { type: "none" }, { pt: 1.5, color: theme.palette.navy }, { type: "none" }] } }));
  const hair = [{ type: "none" }, { type: "none" }, { pt: 0.75, color: theme.palette.border }, { type: "none" }];
  const rows = data.tasks.slice(0, 5).map((t) => [
    { text: t.name, options: { bold: true, color: color.text, border: hair } },
    { text: t.assignee, options: { color: color.text, border: hair } },
    { text: t.deadline, options: { color: color.muted, border: hair } },
    { text: labels.status[t.status] || t.status, options: { bold: true, italic: true, color: statusColor[t.status] || color.muted, border: hair } },
  ]);
  slide.addTable([head, ...rows], {
    x: G.mx, y: G.top, w: G.mw, colW: [3.2, 2.2, 1.35, G.mw - 6.75],
    rowH: 0.62, fontFace: "+mn-lt", fontSize: fontSizes.body, valign: "middle", margin: [0, 0.1, 0, 0],
  });

  // Status note computed from the data — a sentence, not another chart
  const doing = data.tasks.filter((t) => t.status === "in-progress").length;
  const todo = data.tasks.filter((t) => t.status === "todo").length;
  const ny = G.top + 0.62 * (rows.length + 1) + 0.45;
  c.addCard(slide, { x: G.mx, y: ny, w: G.mw, h: G.bottom - ny, variant: "tint" });
  c.addText(slide, [
    { text: "Ghi chú tiến độ\n", options: { fontFace: fonts.heading, bold: true, fontSize: 16, color: color.navy, breakLine: false } },
    { text: `${doing} công việc đang thực hiện, ${todo} công việc chưa bắt đầu trong danh sách trên. Các mốc đã hoàn thành được tô đậm ở cột bên trái.`, options: { color: color.text } },
  ], { x: G.mx + 0.3, y: ny + 0.2, w: G.mw - 0.6, h: G.bottom - ny - 0.4, valign: "middle" });

  slide.addNotes("Mốc tiến độ chính và phân công công việc hiện tại.");
  return slide;
};
