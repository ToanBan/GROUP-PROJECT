/** Academic · Team — a member register: one ruled row per person. */
const G = require("./_grid");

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
  // Margin: team name and size
  c.addText(slide, data.project.teamName, { x: G.sx, y: G.sideTop, w: G.sw, h: 0.45, fontFace: fonts.heading, fontSize: 20, bold: true, color: color.navy });
  c.addText(slide, `${members.length} thành viên`, { x: G.sx, y: G.sideTop + 0.45, w: G.sw, h: 0.3, fontSize: fontSizes.body, color: color.muted });

  const rowH = Math.min(1.1, (G.bottom - G.top) / members.length);
  members.forEach((m, i) => {
    const y = G.top + i * rowH;
    const d = Math.min(0.7, rowH - 0.3);
    slide.addShape(c.S.rect, { x: G.mx, y: y + (rowH - d) / 2, w: d, h: d, fill: { color: i === 0 ? color.blue : color.navy }, line: { color: color.navy, width: 0 } });
    c.addText(slide, initials(m.name), { x: G.mx, y: y + (rowH - d) / 2, w: d, h: d, align: "center", valign: "middle", fontFace: fonts.heading, fontSize: 16, bold: true, color: color.white });
    c.addText(slide, m.name, { x: G.mx + d + 0.25, y: y + rowH / 2 - 0.36, w: 2.6, h: 0.38, fontFace: fonts.heading, fontSize: 17, bold: true, color: color.navy });
    c.addText(slide, m.studentId || "", { x: G.mx + d + 0.25, y: y + rowH / 2 + 0.02, w: 2.6, h: 0.3, fontSize: fontSizes.small, color: color.muted });
    c.addText(slide, m.role, { x: G.mx + 3.65, y, w: 1.7, h: rowH, valign: "middle", fontSize: fontSizes.body, bold: true, color: color.blue });
    c.addText(slide, (m.responsibilities || []).slice(0, 3).join("  ·  "), { x: G.mx + 5.4, y, w: G.mw - 5.4, h: rowH, valign: "middle", color: color.text });
    if (i < members.length - 1) c.addLine(slide, G.mx, y + rowH, G.mx + G.mw, y + rowH, { color: color.border, width: 0.75 });
  });

  slide.addNotes("Giới thiệu từng thành viên và vai trò chính.");
  return slide;
};
