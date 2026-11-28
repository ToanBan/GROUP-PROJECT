/** Creative · Team — staggered avatar bubbles joined by a dashed path. */
const U = require("./_util");

const initials = (name) => {
  const p = name.trim().split(/\s+/);
  return ((p.length > 1 ? p[p.length - 2][0] : "") + (p[p.length - 1] || "")[0]).toUpperCase();
};

module.exports = async function team({ pres, c, data, labels, sectionTitle, theme }) {
  const { fonts, fontSizes } = theme;
  const { color } = c;
  const L = labels.team;
  const slide = pres.addSlide({ masterName: "MT_CONTENT", sectionTitle });
  c.addHeader(slide, { kicker: L.kicker, title: L.title });

  const members = data.members.slice(0, 6);
  const n = members.length;
  const slot = 12.133 / n;
  const d = Math.min(1.45, slot - 0.6);
  const pos = members.map((m, i) => ({ cx: 0.6 + slot * i + slot / 2, y: U.top + 0.15 + (i % 2) * 0.55 }));

  // Dashed path between avatar centers (drawn first, behind the bubbles)
  for (let i = 0; i < n - 1; i++) {
    c.addLine(slide, pos[i].cx, pos[i].y + d / 2, pos[i + 1].cx, pos[i + 1].y + d / 2, { color: color.border, width: 2, dashType: "dash" });
  }

  members.forEach((m, i) => {
    const a = U.accent(c, i);
    const { cx, y } = pos[i];
    slide.addShape(c.S.ellipse, { x: cx - d / 2, y, w: d, h: d, fill: { color: a.fill }, line: { color: color.white, width: 4 } });
    c.addText(slide, initials(m.name), { x: cx - d / 2, y, w: d, h: d, align: "center", valign: "middle", fontFace: fonts.heading, fontSize: 26, bold: true, color: a.text });
    if (m.photo) slide.addImage({ path: m.photo, x: cx - d / 2, y, w: d, h: d, rounding: true });

    const tw = slot - 0.2;
    c.addText(slide, m.name, { x: cx - tw / 2, y: y + d + 0.12, w: tw, h: 0.5, align: "center", valign: "top", fontFace: fonts.heading, fontSize: 15, bold: true, color: color.navy });
    const pw = Math.min(tw - 0.2, 1.7);
    c.addPill(slide, { x: cx - pw / 2, y: y + d + 0.65, w: pw, h: 0.34, text: m.role, fill: a.fill, fillTransparency: 82, textColor: color.navy });

    const perLine = Math.floor(tw * 8.5);
    const duties = (m.responsibilities || []).slice(0, 3);
    const shown = duties.some((t) => t.length > perLine) ? duties.slice(0, 2) : duties;
    c.addText(slide, shown.join("\n"), { x: cx - tw / 2, y: y + d + 1.12, w: tw, h: 1.25, align: "center", fontSize: fontSizes.body, color: color.text, paraSpaceAfter: 4 });
  });

  slide.addNotes("Giới thiệu từng thành viên và vai trò chính.");
  return slide;
};
