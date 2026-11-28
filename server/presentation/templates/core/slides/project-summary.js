module.exports = async function projectSummary({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fontSizes, fonts } = theme;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  const { color } = c;
  const project = data.project;
  const statistics = data.statistics;

  c.addHeader(slide, { kicker: labels.projectSummary.kicker, title: labels.projectSummary.title });

  const descriptionBox = { w: spacing.contentWidth, h: 1.3, lineSpacing: 1.15 * 1.2 };
  const descriptionSize = c.fitFontSize(project.tagline || "Chưa có mô tả dự án.", { ...descriptionBox, max: fontSizes.body + 2, min: 11 });
  const description = c.clampText(project.tagline || "Chưa có mô tả dự án.", { ...descriptionBox, size: descriptionSize });
  c.addText(slide, description, {
    x: spacing.margin,
    y: spacing.contentTop,
    w: spacing.contentWidth,
    h: descriptionBox.h,
    fontSize: descriptionSize,
    color: color.text,
    lineSpacingMultiple: 1.15,
  });

  const metrics = [
    { value: statistics.total, label: "Tổng số công việc" },
    { value: statistics.completed, label: "Đã hoàn thành" },
    { value: `${statistics.total ? Math.round((statistics.completed / statistics.total) * 100) : 0}%`, label: "Tiến độ hoàn thành" },
  ];
  const gap = spacing.gap;
  const cardY = spacing.contentTop + 1.6;
  const cardW = (spacing.contentWidth - gap * 2) / metrics.length;
  for (const [index, metric] of metrics.entries()) {
    await c.addStatCard(slide, {
      x: spacing.margin + index * (cardW + gap),
      y: cardY,
      w: cardW,
      h: 1.55,
      value: metric.value,
      label: metric.label,
      highlight: index === 1,
    });
  }

  const detailsY = cardY + 1.95;
  c.addText(slide, "MÔN HỌC", {
    x: spacing.margin,
    y: detailsY,
    w: 2,
    h: 0.3,
    fontSize: fontSizes.small,
    bold: true,
    color: color.muted,
  });
  c.addText(slide, project.type || "Chưa cập nhật", {
    x: spacing.margin,
    y: detailsY + 0.38,
    w: spacing.contentWidth,
    h: 0.45,
    fontFace: fonts.heading,
    fontSize: fontSizes.body + 2,
    bold: true,
    color: color.navy,
    fit: "shrink",
  });

  slide.addNotes("Tổng quan dự án và số lượng công việc đã hoàn thành.");
  return slide;
};
