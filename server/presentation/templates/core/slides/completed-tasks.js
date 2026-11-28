function splitDescription(description, limit = 1000) {
  const text = description.trim();
  if (!text) return ["Chưa có mô tả."];

  const chunks = [];
  let remaining = text;
  while (remaining.length > limit) {
    let splitAt = remaining.lastIndexOf(" ", limit);
    if (splitAt < limit * 0.6) splitAt = limit;
    const chunkEnd = splitAt === limit ? limit : splitAt + 1;
    chunks.push(remaining.slice(0, chunkEnd));
    remaining = remaining.slice(chunkEnd);
  }
  chunks.push(remaining);
  return chunks;
}

function formatDate(value) {
  if (!value) return "Chưa ghi nhận";
  return new Date(value).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

module.exports = async function completedTasks({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fontSizes, fonts } = theme;
  const { color } = c;
  const tasks = data.completedTasks;

  for (const [index, task] of tasks.entries()) {
    const descriptionPages = splitDescription(task.description || "");
    for (const [pageIndex, description] of descriptionPages.entries()) {
      const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
      const pageLabel = descriptionPages.length > 1
        ? ` · Phần ${pageIndex + 1}/${descriptionPages.length}`
        : "";
      c.addHeader(slide, {
        kicker: `${labels.completedTasks.kicker} · ${index + 1}/${tasks.length}${pageLabel}`,
        title: task.title,
      });

      const metadataY = spacing.contentTop;
      const metadata = [
        { label: "NGƯỜI PHỤ TRÁCH", value: task.assignee || "Chưa phân công" },
        { label: "NGÀY HOÀN THÀNH", value: formatDate(task.completedAt) },
      ];
      const metadataGap = spacing.gap;
      const metadataW = (spacing.contentWidth - metadataGap) / metadata.length;
      metadata.forEach((item, metadataIndex) => {
        const x = spacing.margin + metadataIndex * (metadataW + metadataGap);
        c.addText(slide, item.label, {
          x,
          y: metadataY,
          w: metadataW,
          h: 0.28,
          fontSize: fontSizes.small,
          bold: true,
          charSpacing: 1,
          color: color.muted,
        });
        c.addText(slide, item.value, {
          x,
          y: metadataY + 0.36,
          w: metadataW,
          h: 0.48,
          fontFace: fonts.heading,
          fontSize: fontSizes.body + 2,
          bold: true,
          color: color.navy,
          fit: "shrink",
        });
      });

      const descriptionY = metadataY + 1.2;
      c.addText(slide, "MÔ TẢ CÔNG VIỆC", {
        x: spacing.margin,
        y: descriptionY,
        w: spacing.contentWidth,
        h: 0.3,
        fontSize: fontSizes.small,
        bold: true,
        charSpacing: 1,
        color: color.muted,
      });
      const descriptionBox = { w: spacing.contentWidth, h: spacing.contentBottom - descriptionY - 0.5, lineSpacing: 1.15 * 1.2 };
      c.addText(slide, description, {
        x: spacing.margin,
        y: descriptionY + 0.45,
        w: descriptionBox.w,
        h: descriptionBox.h,
        fontSize: c.fitFontSize(description, { ...descriptionBox, max: fontSizes.body + 1, min: 11 }),
        color: color.text,
        lineSpacingMultiple: 1.15,
        valign: "top",
      });
    }
  }
};

module.exports.splitDescription = splitDescription;
module.exports.formatDate = formatDate;
