/**
 * Academic · Project summary — title and course in the margin column; serif lead paragraph,
 * a ruled strip of key figures and a hairline progress bar in the main column.
 * (The core version spans the full width and would run into the sidebar title.)
 */
const G = require("./_grid");

module.exports = async function projectSummary({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes } = theme;
  const { color } = c;
  const { project, statistics } = data;
  const L = labels.projectSummary;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  // Margin column: course
  const course = project.type || "Chưa cập nhật";
  c.addText(slide, "MÔN HỌC", { x: G.sx, y: G.sideTop, w: G.sw, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.muted });
  const courseBox = { w: G.sw, h: 1.0, lineSpacing: 1.2, charWidth: 0.56 };
  const courseSize = c.fitFontSize(course, { ...courseBox, max: 19, min: 13 });
  c.addText(slide, c.clampText(course, { ...courseBox, size: courseSize }), {
    x: G.sx, y: G.sideTop + 0.4, w: G.sw, h: courseBox.h, fontFace: fonts.heading, fontSize: courseSize, bold: true, color: color.navy,
  });

  // Main column: lead paragraph
  const description = project.tagline || "Chưa có mô tả dự án.";
  c.addText(slide, "GIỚI THIỆU", { x: G.mx, y: G.top, w: G.mw, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.blue });
  const leadBox = { w: G.mw, h: 1.95, lineSpacing: 1.15 * 1.2, charWidth: 0.5 };
  const leadSize = c.fitFontSize(description, { ...leadBox, max: 21, min: 12 });
  c.addText(slide, c.clampText(description, { ...leadBox, size: leadSize }), {
    x: G.mx, y: G.top + 0.4, w: G.mw, h: leadBox.h, fontFace: fonts.heading, fontSize: leadSize, color: color.navy, lineSpacingMultiple: 1.15,
  });

  // Ruled strip of key figures
  const total = statistics.total || 0;
  const completed = statistics.completed || 0;
  const rate = total ? Math.round((completed / total) * 100) : 0;
  const figures = [
    { value: String(total), label: "Tổng số công việc" },
    { value: String(completed), label: "Đã hoàn thành" },
    { value: `${rate}%`, label: "Tiến độ hoàn thành" },
  ];
  const sy = 3.25;
  c.addLine(slide, G.mx, sy, G.mx + G.mw, sy, { color: color.navy, width: 1.5 });
  const fw = G.mw / figures.length;
  figures.forEach((f, i) => {
    const x = G.mx + i * fw + (i ? 0.3 : 0);
    if (i) c.addLine(slide, G.mx + i * fw, sy + 0.25, G.mx + i * fw, sy + 1.45, { color: color.border, width: 0.75 });
    c.addText(slide, f.value, { x, y: sy + 0.2, w: fw - 0.4, h: 0.75, fontFace: fonts.heading, fontSize: 36, bold: true, color: i === 1 ? color.blue : color.navy });
    c.addText(slide, f.label, { x, y: sy + 1.0, w: fw - 0.4, h: 0.4, color: color.text });
  });

  // Completion bar
  const by = 5.35;
  c.addLine(slide, G.mx, by - 0.25, G.mx + G.mw, by - 0.25, { color: color.border, width: 0.75 });
  c.addText(slide, "TIẾN ĐỘ HOÀN THÀNH", { x: G.mx, y: by, w: G.mw * 0.7, h: 0.3, fontSize: fontSizes.small, bold: true, charSpacing: 2, color: color.muted });
  c.addText(slide, `${completed}/${total} công việc`, { x: G.mx + G.mw * 0.5, y: by, w: G.mw * 0.5, h: 0.3, align: "right", fontSize: fontSizes.small, color: color.muted });
  slide.addShape(c.S.rect, { x: G.mx, y: by + 0.5, w: G.mw, h: 0.14, fill: { color: color.surface }, line: { color: color.border, width: 0.5 } });
  if (rate > 0) {
    slide.addShape(c.S.rect, { x: G.mx, y: by + 0.5, w: (G.mw * rate) / 100, h: 0.14, fill: { color: color.navy }, line: { color: color.navy, width: 0 } });
  }

  slide.addNotes("Tổng quan dự án và số lượng công việc đã hoàn thành.");
  return slide;
};
