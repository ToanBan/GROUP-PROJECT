/**
 * Slide 6 — Team. Card width adapts to 3–6 members; avatars use initials (swap for photos later).
 */

const initials = (name) => {
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1] || "";
  const prev = parts.length > 1 ? parts[parts.length - 2] : "";
  return (prev[0] || "") + (last[0] || "");
};

module.exports = async function team({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fontSizes, fonts, palette } = theme;
  const L = labels.team;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  const { color } = c;
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const members = data.members.slice(0, 6);
  const n = members.length;
  const gap = 0.25;
  const top = spacing.contentTop;
  const cw = (spacing.contentWidth - gap * (n - 1)) / n;
  const ch = spacing.contentBottom - top;
  const p = 0.25;

  members.forEach((m, i) => {
    const x = spacing.margin + i * (cw + gap);
    c.addCard(slide, { x, y: top, w: cw, h: ch, variant: "white", name: `Member ${m.name}` });
    // Avatar: initials on navy with a cyan ring
    const d = 1.3;
    const ax = x + (cw - d) / 2, ay = top + 0.4;
    slide.addShape(c.S.ellipse, { x: ax - 0.07, y: ay - 0.07, w: d + 0.14, h: d + 0.14, fill: { color: color.white }, line: { color: color.cyan, width: 2 } });
    slide.addShape(c.S.ellipse, { x: ax, y: ay, w: d, h: d, fill: { color: c.style.rotateAccents ? color[c.style.rotateAccents[i % c.style.rotateAccents.length]] : i === 0 ? color.blue : color.navy }, line: { color: color.navy, width: 0 } });
    const rot = c.style.rotateAccents;
    const onLight = rot && c.isLight(rot[i % rot.length]);
    c.addText(slide, m.photo ? "" : initials(m.name).toUpperCase(), { x: ax, y: ay, w: d, h: d, align: "center", valign: "middle", fontFace: fonts.heading, fontSize: 26, bold: true, color: onLight ? color.navy : color.white });
    if (m.photo) slide.addImage({ path: m.photo, x: ax, y: ay, w: d, h: d, rounding: true });

    c.addText(slide, m.name, { x: x + p, y: top + 1.98, w: cw - p * 2, h: 0.6, align: "center", valign: "middle", fontFace: fonts.heading, fontSize: 15, bold: true, color: color.navy });
    c.addPill(slide, { x: x + (cw - Math.min(cw - 0.4, 1.7)) / 2, y: top + 2.68, w: Math.min(cw - 0.4, 1.7), h: 0.34, text: m.role });

    if (m.studentId) c.addText(slide, m.studentId, { x: x + p, y: top + 3.12, w: cw - p * 2, h: 0.3, align: "center", fontSize: fontSizes.small, color: color.muted });
    c.addLine(slide, x + p, top + 3.6, x + cw - p, top + 3.6, { color: color.border, width: 0.75 });
    // Show 3 duties when they fit on one line each, otherwise 2 (long task titles wrap).
    const perLine = Math.floor((cw - p * 2 - 0.2) * 9.5);
    const duties = (m.responsibilities || []).slice(0, 3);
    const shown = duties.some((t) => t.length > perLine) ? duties.slice(0, 2) : duties;
    if (shown.length) c.addBullets(slide, shown, { x: x + p, y: top + 3.8, w: cw - p * 2, h: ch - 3.95, color: color.text, bulletColor: palette.blue });
  });

  slide.addNotes("Giới thiệu từng thành viên và vai trò chính.");
  return slide;
};
