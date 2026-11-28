/**
 * Slide 1 — Cover.
 * Left: project identity (shared by all templates). Right: an illustration chosen by
 * theme.style.cover — every illustration is built from native shapes, so it stays editable.
 *   "network"   — nodes + links + rings (Modern Tech)
 *   "editorial" — half-bleed color panel with emblem and year (Academic)
 *   "bubbles"   — overlapping colorful circles (Creative)
 */

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Cover info cells [label, value]; empty ones are dropped so no bare labels are left behind. */
function coverInfo(project, L) {
  return [
    [L.university, project.university],
    [L.faculty, project.faculty],
    [L.team, project.teamName],
    [L.date, formatDate(project.presentationDate)],
  ].filter(([, value]) => String(value || "").trim());
}

/** Project name in the cover title placeholder (6.7 × 1.9 in), shrunk for long names. */
function addCoverTitle(slide, c, theme, project) {
  const box = { w: 6.7, h: 1.9, lineSpacing: 1.2, charWidth: 0.56 };
  const size = c.fitFontSize(project.name, { ...box, max: theme.fontSizes.coverTitle, min: 22 });
  c.addTitle(slide, c.clampText(project.name, { ...box, size }), size < theme.fontSizes.coverTitle ? { fontSize: size } : {});
}

/** Tagline under the cover title (max two lines above the info hairline). */
function addCoverTagline(slide, c, theme, project, opts) {
  if (!project.tagline) return;
  const box = { w: 6.4, h: 0.7, lineSpacing: 1.1 * 1.2 };
  const size = c.fitFontSize(project.tagline, { ...box, max: 16, min: 12 });
  c.addText(slide, c.clampText(project.tagline, { ...box, size }), { x: theme.spacing.margin, y: 3.5, w: box.w, h: box.h, fontSize: size, lineSpacingMultiple: 1.1, ...opts });
}

// ---------------------------------------------------------------- illustrations

async function drawNetwork(slide, c) {
  const { color, theme } = c;
  const cx = 10.15, cy = 3.75;
  [5.2, 3.9, 2.6].forEach((d, i) => slide.addShape(c.S.ellipse, {
    x: cx - d / 2, y: cy - d / 2, w: d, h: d,
    fill: { color: color.cyan, transparency: 100 }, line: { color: color.cyan, width: 1, transparency: 55 + i * 12 },
  }));
  const nodes = [
    [8.35, 2.0, 0.34, "cyan"], [11.75, 1.75, 0.26, "blue"], [12.45, 3.6, 0.36, "cyan"],
    [11.95, 5.65, 0.28, "white"], [8.75, 5.85, 0.3, "blue"], [7.75, 3.95, 0.22, "white"],
    [10.6, 1.0, 0.18, "white"], [9.5, 6.45, 0.16, "cyan"],
  ];
  nodes.forEach(([x, y]) => c.addLine(slide, cx, cy, x, y, { color: color.cyan, width: 1, transparency: 45 }));
  for (let i = 0; i < 5; i++) {
    const [x1, y1] = nodes[i];
    const [x2, y2] = nodes[(i + 1) % 5];
    c.addLine(slide, x1, y1, x2, y2, { color: color.white, width: 0.75, transparency: 75, dashType: "dash" });
  }
  nodes.forEach(([x, y, d, role]) => {
    slide.addShape(c.S.ellipse, { x: x - d / 2, y: y - d / 2, w: d, h: d, fill: { color: color[role] }, line: { color: color.navy, width: 2 } });
  });
  slide.addShape(c.S.ellipse, { x: cx - 0.95, y: cy - 0.95, w: 1.9, h: 1.9, fill: { color: color.cyan, transparency: 85 }, line: { color: color.cyan, width: 0, transparency: 100 } });
  await c.addIconCircle(slide, { x: cx - 0.65, y: cy - 0.65, d: 1.3, icon: theme.coverIcon || "FaCode", fill: color.blue, iconHex: theme.palette.white, name: "Hub" });
}

async function drawEditorial(slide, c, project) {
  const { color, theme } = c;
  const px = 8.45, pw = theme.slide.width - px;
  // Half-bleed panel (a deliberate block, not an edge stripe)
  slide.addShape(c.S.rect, { x: px, y: 0, w: pw, h: theme.slide.height, fill: { color: color.navy }, line: { color: color.navy, width: 0 }, objectName: "Cover panel" });
  // Emblem: thin square frames around the icon
  const ex = px + pw / 2, ey = 2.75;
  [2.6, 2.1].forEach((d, i) => slide.addShape(c.S.rect, {
    x: ex - d / 2, y: ey - d / 2, w: d, h: d, rotate: 45,
    fill: { color: color.white, transparency: 100 }, line: { color: color.cyan, width: i ? 0.75 : 1.5, transparency: i ? 40 : 0 },
  }));
  slide.addImage({ data: await c.iconData(theme.coverIcon || "FaGraduationCap", theme.palette.cyan), x: ex - 0.55, y: ey - 0.55, w: 1.1, h: 1.1 });
  const year = (String(project.presentationDate || "").match(/\d{4}/) || [""])[0];
  if (year) c.addText(slide, year, { x: px, y: 4.75, w: pw, h: 0.9, align: "center", fontFace: theme.fonts.heading, fontSize: 48, bold: true, color: color.white });
  if (year || project.university) c.addLine(slide, ex - 0.6, 5.75, ex + 0.6, 5.75, { color: color.cyan, width: 1.5 });
  if (project.university) c.addText(slide, project.university, { x: px + 0.4, y: 5.95, w: pw - 0.8, h: 0.5, align: "center", fontSize: 14, color: color.border });
}

async function drawBubbles(slide, c) {
  const { color, theme } = c;
  const blobs = [
    [10.6, 3.3, 4.0, "blue", 0],
    [8.9, 5.0, 2.4, "cyan", 10],
    [12.4, 5.9, 1.6, "warning", 0],
    [12.0, 1.2, 1.1, "cyan", 35],
    [8.6, 1.6, 0.6, "warning", 0],
  ];
  // Outline ring behind for depth
  slide.addShape(c.S.ellipse, { x: 10.6 - 2.6, y: 3.3 - 2.6, w: 5.2, h: 5.2, fill: { color: color.white, transparency: 100 }, line: { color: color.white, width: 1, transparency: 70, dashType: "dash" } });
  blobs.forEach(([x, y, d, role, t]) => slide.addShape(c.S.ellipse, {
    x: x - d / 2, y: y - d / 2, w: d, h: d, fill: { color: color[role], transparency: t }, line: { color: color[role], width: 0, transparency: 100 },
  }));
  // Icon badge on the main bubble
  await c.addIconCircle(slide, { x: 10.6 - 0.75, y: 3.3 - 0.75, d: 1.5, icon: theme.coverIcon || "FaLightbulb", fill: color.white, iconHex: theme.palette.blue, name: "Badge" });
}

// ---------------------------------------------------------------- slide

module.exports = async function cover({ pres, c, data, labels, sectionTitle, theme }) {
  const { spacing, fontSizes } = theme;
  const { project } = data;
  const L = labels.cover;
  const slide = pres.addSlide({ masterName: "MT_COVER", sectionTitle });
  const { color, style } = c;
  const dark = style.coverDark;

  // Course / project-type chip
  const chip = (project.type || "").toUpperCase();
  if (chip) c.addPill(slide, {
    x: spacing.margin, y: 0.95, w: Math.min(6.4, 0.5 + chip.length * 0.085), h: 0.36, text: chip,
    fill: dark ? color.cyan : color.blue, fillTransparency: dark ? 82 : 88, textColor: dark ? color.cyan : color.blue,
  });

  addCoverTitle(slide, c, theme, project);
  addCoverTagline(slide, c, theme, project, { color: dark ? color.border : color.muted });

  // 2 × 2 info grid (label above value). A hairline keeps it airy instead of boxed.
  c.addLine(slide, spacing.margin, 4.35, 7.0, 4.35, dark ? { color: color.white, width: 0.75, transparency: 75 } : { color: color.border, width: 1 });
  coverInfo(project, L).forEach(([label, value], i) => {
    const x = spacing.margin + (i % 2) * 3.3;
    const y = 4.6 + Math.floor(i / 2) * 0.92;
    c.addText(slide, label.toUpperCase(), { x, y, w: 3.1, h: 0.28, fontSize: fontSizes.small, bold: true, charSpacing: 1.5, color: dark ? color.cyan : color.blue });
    c.addText(slide, value || "", { x, y: y + 0.3, w: 3.1, h: 0.4, fontSize: 16, bold: true, color: dark ? color.white : color.navy });
  });
  if (project.supervisor) {
    c.addText(slide, `GVHD: ${project.supervisor}`, { x: spacing.margin, y: 6.5, w: 6.4, h: 0.35, fontSize: fontSizes.body, color: dark ? color.border : color.muted });
  }

  const variant = style.cover || "network";
  if (variant === "editorial") await drawEditorial(slide, c, project);
  else if (variant === "bubbles") await drawBubbles(slide, c);
  else await drawNetwork(slide, c);

  slide.addNotes("Giới thiệu tên đề tài, nhóm thực hiện và giảng viên hướng dẫn.");
  return slide;
};
module.exports.drawBubbles = drawBubbles;
module.exports.formatDate = formatDate;
module.exports.coverInfo = coverInfo;
module.exports.addCoverTitle = addCoverTitle;
module.exports.addCoverTagline = addCoverTagline;
