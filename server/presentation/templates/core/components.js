/**
 * Reusable slide components for the Modern Tech template.
 *
 * Every component draws native PowerPoint shapes/text/charts, so everything stays editable.
 * Only icons are images (react-icons rendered to PNG), because PowerPoint has no native icon set.
 *
 * Colors: components use pres.SchemeColor (theme slots) so the deck can be re-themed in one
 * place. A few options are hex-only in PptxGenJS (shadows, chart colors, gridlines) — those
 * read from theme.palette instead.
 */
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const Fa = require("react-icons/fa");

// ---------------------------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------------------------
const iconCache = new Map();

/** Render a react-icons/fa icon (by name, e.g. "FaRocket") to a base64 PNG data string. */
async function iconData(name, hex = "FFFFFF", px = 256) {
  const key = `${name}-${hex}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const Comp = Fa[name] || Fa.FaCircle; // unknown names fall back gracefully
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { color: `#${hex}`, size: px }));
  const buf = await sharp(Buffer.from(svg)).resize(px, px).png().toBuffer();
  const data = "image/png;base64," + buf.toString("base64");
  iconCache.set(key, data);
  return data;
}


// ---------------------------------------------------------------------------------------------
// Factory: binds components to one PptxGenJS instance
// ---------------------------------------------------------------------------------------------
function createComponents(pres, theme) {
  const { palette, fonts, fontSizes, spacing, chartColors } = theme;
  // Style knobs — what makes each template look different beyond its colors.
  const style = {
    cards: "filled",        // "filled" (tinted cards) | "outline" (white cards with hairline border)
    iconShape: "circle",    // "circle" | "square" | "rounded"
    rotateAccents: null,    // e.g. ["blue", "cyan", "warning"]: icon colors cycle per card
    coverDark: true,        // dark or light cover
    closingDark: true,      // dark or light conclusion slide
    ...(theme.style || {}),
  };
  // Fresh object every call — PptxGenJS mutates option objects in place.
  const softShadow = () => ({ type: "outer", color: palette.navy, opacity: 0.1, blur: 10, offset: 2, angle: 90 });
  const C = pres.SchemeColor;
  /** Is a palette role light enough that it needs dark text/icons on top? */
  const isLight = (role) => {
    const hex = palette[role] || "000000";
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6;
  };
  const S = pres.ShapeType;

  // Named color roles used by all components (scheme references, not hex).
  const color = {
    navy: C.text2,
    text: C.text1,
    white: C.background1,
    surface: C.background2,
    blue: C.accent1,
    cyan: C.accent2,
    success: C.accent3,
    warning: C.accent4,
    muted: C.accent5,
    border: C.accent6,
  };

  // ------------------------------------------------------------------ layouts (slide frames)

  /**
   * addFooter — footer objects shared by every content layout.
   * Footer text and slide number live on the layout (not on slides) so they stay consistent
   * and users can edit them once in Slide Master view.
   */
  function addFooter(footerText, dark = false) {
    return [
      {
        text: {
          text: footerText,
          options: {
            x: spacing.margin, y: 6.98, w: 9, h: 0.3, margin: 0,
            fontFace: fonts.body, fontSize: fontSizes.footer,
            color: dark ? color.border : color.muted, valign: "middle",
          },
        },
      },
    ];
  }

  // Escape "&" for strings PptxGenJS writes unescaped into layout XML.
  const xmlSafe = (s) => String(s).replace(/&(?!amp;|lt;|gt;|quot;|apos;)/g, "&amp;");

  // Header geometry differs per template (style.header):
  //   "top"     — kicker + full-width title across the top (Modern Tech)
  //   "sidebar" — big section number, kicker and title stacked in a left column (Academic)
  //   "badge"   — numbered circle badge, kicker and title beside it (Creative)
  const H = {
    top: { k: { x: spacing.margin, y: 0.42, w: 9, h: 0.32 }, t: { x: spacing.margin, y: 0.74, w: spacing.contentWidth, h: 0.7 } },
    sidebar: { k: { x: spacing.margin, y: 1.32, w: 3.3, h: 0.3 }, t: { x: spacing.margin, y: 1.68, w: 3.3, h: 1.65 } },
    badge: { k: { x: 1.6, y: 0.47, w: 8, h: 0.3 }, t: { x: 1.6, y: 0.76, w: spacing.contentWidth - 1.0, h: 0.72 } },
  }[style.header || "top"];
  const headerBox = H.t;

  /** Register the slide layouts. Call once before adding slides. */
  function defineLayouts(footerText) {
    const footer = xmlSafe(footerText);
    const headerPlaceholders = (dark) => [
      {
        placeholder: {
          options: {
            name: "kicker", type: "body", ...H.k, margin: 0,
            fontFace: fonts.body, fontSize: fontSizes.kicker, bold: true, charSpacing: 2,
            color: dark ? color.cyan : color.blue, valign: "top",
          },
          text: "",
        },
      },
      {
        placeholder: {
          options: {
            name: "title", type: "title", ...H.t, margin: 0,
            fontFace: fonts.heading, fontSize: fontSizes.slideTitle, bold: true, align: "left",
            color: dark ? color.white : color.navy, valign: "top",
          },
          text: "",
        },
      },
    ];
    const slideNumber = (dark) => ({
      x: 12.13, y: 6.98, w: 0.6, h: 0.3, fontFace: "Calibri", fontSize: fontSizes.footer,
      color: dark ? palette.border : palette.muted, align: "right", margin: 0, valign: "middle",
    });

    // Light content frame — used by most slides.
    pres.defineSlideMaster({
      title: "MT_CONTENT",
      background: { color: palette.white },
      objects: [...headerPlaceholders(false), ...addFooter(footer, false)],
      slideNumber: slideNumber(false),
    });

    // Dark content frame — for contrast (conclusion, section dividers).
    pres.defineSlideMaster({
      title: "MT_DARK",
      background: { color: palette.navy },
      objects: [...headerPlaceholders(true), ...addFooter(footer, true)],
      slideNumber: slideNumber(true),
    });

    // Cover frame — no footer, big title placeholder.
    pres.defineSlideMaster({
      title: "MT_COVER",
      background: { color: style.coverDark ? palette.navy : palette.white },
      objects: [
        {
          placeholder: {
            options: {
              name: "title", type: "title", x: spacing.margin, y: 1.5, w: 6.7, h: 1.9, margin: 0,
              fontFace: fonts.heading, fontSize: fontSizes.coverTitle, bold: true, align: "left",
              // Bottom-aligned so 1-, 2- and 3-line titles all sit right above the tagline.
              color: style.coverDark ? color.white : color.navy, valign: "bottom",
            },
            text: "",
          },
        },
      ],
    });
  }

  // ------------------------------------------------------------------ header / title

  /** addTitle — fills the layout's title placeholder (position/style come from the layout). */
  function addTitle(slide, title, options = {}) {
    // PptxGenJS lets the layout placeholder's options override the ones passed here, so a
    // custom font size only sticks when it is set on the text run itself.
    const { fontSize, ...rest } = options;
    const text = fontSize ? [{ text: String(title), options: { fontSize } }] : title;
    slide.addText(text, { placeholder: "title", ...rest });
  }

  /** addHeader — small uppercase kicker ("02 · TỔNG QUAN") + slide title. */
  function addHeader(slide, { kicker, title, dark = false, titleOptions }) {
    const m = String(kicker || "").match(/^(\d+)\s*·\s*(.*)$/);
    const num = m ? m[1] : "";
    const label = m ? m[2] : kicker || "";
    if (style.header === "sidebar" && num) {
      addText(slide, num, { x: spacing.margin, y: 0.42, w: 3.3, h: 0.85, fontFace: fonts.heading, fontSize: 48, bold: true, color: color.blue });
    } else if (style.header === "badge" && num) {
      const d = 0.8;
      slide.addShape(S.ellipse, { x: spacing.margin, y: 0.5, w: d, h: d, fill: { color: dark ? color.cyan : color.blue }, line: { color: color.white, width: 0 } });
      addText(slide, num, { x: spacing.margin, y: 0.5, w: d, h: d, align: "center", valign: "middle", fontFace: fonts.heading, fontSize: 20, bold: true, color: color.white });
    }
    const shown = style.header === "sidebar" || style.header === "badge" ? label : kicker;
    if (shown) slide.addText(shown.toUpperCase(), { placeholder: "kicker" });
    // Long titles (e.g. task names from user data) are shrunk to stay inside the title frame.
    const metrics = { w: headerBox.w, h: headerBox.h, lineSpacing: 1.2, charWidth: 0.56 };
    const size = fitFontSize(title, { ...metrics, max: fontSizes.slideTitle, min: 18 });
    const sized = size < fontSizes.slideTitle ? { fontSize: size } : {};
    addTitle(slide, clampText(title, { ...metrics, size }), { ...sized, ...titleOptions });
  }

  // ------------------------------------------------------------------ primitives

  /** Rounded card background. variant: "surface" | "white" | "navy" | "glass" | "tint". */
  function addCard(slide, { x, y, w, h, variant = "surface", name }) {
    const r = spacing.radius;
    const outline = style.cards === "outline";
    const base = { x, y, w, h, objectName: name, ...(r > 0 ? { rectRadius: r } : {}) };
    const fills = {
      surface: outline
        ? { fill: { color: color.white }, line: { color: color.border, width: 1 } }
        : { fill: { color: color.surface }, line: { color: color.surface, width: 0 } },
      white: outline
        ? { fill: { color: color.white }, line: { color: color.border, width: 1 } }
        : { fill: { color: color.white }, line: { color: color.border, width: 0.75 }, shadow: softShadow() },
      navy: { fill: { color: color.navy }, line: { color: color.navy, width: 0 } },
      glass: { fill: { color: color.white, transparency: 91 }, line: { color: color.white, width: 0.75, transparency: 80 } },
      // Outline templates keep the page neutral: the "tint" band becomes plain light gray.
      tint: outline
        ? { fill: { color: color.surface }, line: { color: color.surface, width: 0 } }
        : { fill: { color: color.blue, transparency: 92 }, line: { color: color.blue, width: 0, transparency: 100 } },
    };
    slide.addShape(r > 0 ? S.roundRect : S.rect, { ...base, ...fills[variant] });
  }

  /** Circle with a centered icon — the deck's repeated visual motif. */
  async function addIconCircle(slide, { x, y, d = 0.6, icon, fill, iconHex, index, name }) {
    // With rotateAccents, cards in a row get different icon colors (only when no fill is forced).
    if (fill === undefined && style.rotateAccents && index != null) {
      const role = style.rotateAccents[index % style.rotateAccents.length];
      fill = color[role];
      iconHex = iconHex || (isLight(role) ? palette.navy : palette.white);
    }
    fill = fill || color.navy;
    iconHex = iconHex || palette.cyan;
    const shape = style.iconShape === "square" ? S.rect : style.iconShape === "rounded" ? S.roundRect : S.ellipse;
    slide.addShape(shape, { x, y, w: d, h: d, fill: { color: fill }, line: { color: fill, width: 0 }, objectName: name, ...(shape === S.roundRect ? { rectRadius: d * 0.28 } : {}) });
    const pad = d * 0.27;
    slide.addImage({ data: await iconData(icon, iconHex), x: x + pad, y: y + pad, w: d - pad * 2, h: d - pad * 2 });
  }

  /** Plain text box with the template defaults applied. */
  function addText(slide, text, opts) {
    slide.addText(text, {
      isTextBox: true, margin: 0, fontFace: fonts.body, fontSize: fontSizes.body,
      color: color.text, valign: "top", ...opts,
    });
  }

  /** Bullet list (native bullets, not "•" characters). */
  function addBullets(slide, items, opts = {}) {
    const { bulletColor, ...rest } = opts;
    const runs = items.map((t, i) => ({
      text: t,
      options: {
        bullet: { indent: 14, ...(bulletColor ? { color: bulletColor } : {}) },
        breakLine: i < items.length - 1,
        paraSpaceAfter: 8,
      },
    }));
    addText(slide, runs, rest);
  }

  /** Icon + text rows (e.g. checklists) — icons align to the first line of each row. */
  async function addIconList(slide, items, { x, y, w, rowH = 0.42, icon = "FaCheckCircle", iconHex = palette.blue, textColor = color.text, fontSize = fontSizes.body }) {
    for (let i = 0; i < items.length; i++) {
      const ry = y + i * rowH;
      slide.addImage({ data: await iconData(icon, iconHex), x, y: ry + 0.04, w: 0.22, h: 0.22 });
      addText(slide, items[i], { x: x + 0.36, y: ry, w: w - 0.36, h: rowH, fontSize, color: textColor });
    }
  }

  /** Small rounded label ("pill"). */
  function addPill(slide, { x, y, w, h = 0.32, text, fill = color.blue, fillTransparency = 88, textColor = color.blue, fontSize = fontSizes.small }) {
    slide.addShape(S.roundRect, { x, y, w, h, rectRadius: h / 2, fill: { color: fill, transparency: fillTransparency }, line: { color: fill, width: 0, transparency: 100 } });
    addText(slide, text, { x, y, w, h, align: "center", valign: "middle", fontSize, bold: true, color: textColor });
  }

  // ------------------------------------------------------------------ composite components

  /**
   * addTextCard — card with optional icon, heading, and body text or bullets.
   * variant controls background; text colors adapt for dark variants automatically.
   */
  async function addTextCard(slide, { x, y, w, h, title, body, bullets, icon, variant = "surface", iconLayout = "top", name }) {
    const dark = variant === "navy" || variant === "glass";
    const p = spacing.cardPadding;
    addCard(slide, { x, y, w, h, variant, name });

    let cx = x + p;
    let cy = y + p;
    let cw = w - p * 2;

    if (icon && iconLayout === "top") {
      await addIconCircle(slide, { x: cx, y: cy, d: 0.62, icon, fill: dark ? color.cyan : color.navy, iconHex: dark ? palette.navy : palette.cyan });
      cy += 0.82;
    } else if (icon && iconLayout === "left") {
      await addIconCircle(slide, { x: cx, y: cy, d: 0.62, icon, fill: dark ? color.cyan : color.navy, iconHex: dark ? palette.navy : palette.cyan });
      cx += 0.84;
      cw -= 0.84;
    }

    if (title) {
      addText(slide, title, {
        x: cx, y: cy, w: cw, h: 0.42, fontFace: fonts.heading, fontSize: fontSizes.cardTitle, bold: true,
        color: dark ? color.white : color.navy, valign: iconLayout === "left" ? "middle" : "top",
      });
      cy += iconLayout === "left" ? 0.62 : 0.5;
    }
    // In "left" layout the icon sits beside the heading only; body text uses the full card width.
    if (icon && iconLayout === "left") {
      cx = x + p;
      cw = w - p * 2;
      cy += 0.1;
    }

    const bodyH = y + h - p - cy;
    if (bullets && bullets.length) {
      addBullets(slide, bullets, { x: cx, y: cy, w: cw, h: bodyH, color: dark ? color.white : color.text, bulletColor: dark ? palette.cyan : palette.blue });
    } else if (body) {
      addText(slide, body, { x: cx, y: cy, w: cw, h: bodyH, color: dark ? color.white : color.text, lineSpacingMultiple: 1.1 });
    }
  }

  /**
   * addStatCard — big number + label (+ optional icon). Used for KPIs.
   * highlight=true renders it navy to draw the eye to the single most important number.
   */
  async function addStatCard(slide, { x, y, w, h, value, label, icon, highlight = false, valueColor }) {
    const p = spacing.cardPadding;
    addCard(slide, { x, y, w, h, variant: highlight ? "navy" : "surface" });
    if (icon) {
      await addIconCircle(slide, {
        x: x + w - p - 0.5, y: y + p, d: 0.5, icon,
        fill: highlight ? color.cyan : color.white, iconHex: highlight ? palette.navy : palette.blue,
      });
    }
    addText(slide, String(value), {
      x: x + p, y: y + p - 0.05, w: w - p * 2 - 0.55, h: 0.65, fontFace: fonts.heading, fontSize: fontSizes.statValue, bold: true,
      color: valueColor || (highlight ? color.cyan : color.navy),
    });
    addText(slide, label, { x: x + p, y: y + h - p - 0.3, w: w - p * 2, h: 0.32, fontSize: fontSizes.body, color: highlight ? color.white : color.muted });
  }

  /**
   * addChart — native, editable chart with the template's quiet styling.
   * type: "doughnut" | "bar" | "stackedBar" | "line"
   * series: [{ name, labels, values }]
   */
  function addChart(slide, { type, x, y, w, h, title, series, colors = chartColors.status, options = {} }) {
    const common = {
      x, y, w, h,
      chartColors: colors,
      showTitle: !!title, title, titleFontFace: "+mj-lt", titleFontSize: 14, titleColor: palette.navy, titleBold: true,
      showLegend: true, legendPos: "b", legendFontFace: "+mn-lt", legendFontSize: 12, legendColor: palette.muted,
      dataLabelFontFace: "+mn-lt", dataLabelFontSize: 12,
    };

    if (type === "doughnut") {
      slide.addChart(pres.ChartType.doughnut, series, {
        ...common, holeSize: 62, showPercent: true, showValue: false, dataLabelColor: palette.white,
        dataBorder: { pt: 2, color: palette.white }, legendPos: "r", ...options,
      });
      return;
    }

    const axis = {
      catAxisLabelColor: palette.muted, valAxisLabelColor: palette.muted,
      catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt",
      catAxisLabelFontSize: 12, valAxisLabelFontSize: 11,
      catAxisLineShow: false, valAxisLineShow: false,
      valGridLine: { color: chartColors.gridLine, size: 0.5 },
      catGridLine: { style: "none" },
    };

    if (type === "bar" || type === "stackedBar") {
      slide.addChart(pres.ChartType.bar, series, {
        ...common, ...axis, barDir: "col", barGapWidthPct: 70,
        barGrouping: type === "stackedBar" ? "stacked" : "clustered",
        showValue: true,
        // Stacked charts only accept ctr/inEnd/inBase label positions.
        dataLabelPosition: type === "stackedBar" ? "ctr" : "outEnd",
        dataLabelColor: type === "stackedBar" ? palette.white : palette.text,
        ...options,
      });
      return;
    }

    slide.addChart(pres.ChartType.line, series, { ...common, ...axis, lineSize: 2.5, lineDataSymbolSize: 8, ...options });
  }

  /** Browser-framed image placeholder (for screenshots). Replace with a real image later. */
  async function addImagePlaceholder(slide, { x, y, w, h, caption, image }) {
    addCard(slide, { x, y, w, h, variant: "white", name: "Screenshot frame" });
    // Mock browser toolbar: three dots + address field (communicates "screenshot" instantly).
    const dots = [palette.idle, palette.idle, palette.idle];
    dots.forEach((c, i) => slide.addShape(S.ellipse, { x: x + 0.22 + i * 0.2, y: y + 0.17, w: 0.12, h: 0.12, fill: { color: c }, line: { color: c, width: 0 } }));
    slide.addShape(S.roundRect, { x: x + 0.95, y: y + 0.12, w: w * 0.45, h: 0.22, rectRadius: 0.11, fill: { color: color.surface }, line: { color: color.surface, width: 0 } });

    const ix = x + 0.15, iy = y + 0.48, iw = w - 0.3, ih = h - 0.63;
    if (image) {
      slide.addImage({ path: image, x: ix, y: iy, w: iw, h: ih, sizing: { type: "cover", w: iw, h: ih } });
    } else {
      slide.addShape(S.rect, { x: ix, y: iy, w: iw, h: ih, fill: { color: color.surface }, line: { color: color.border, width: 1, dashType: "dash" }, objectName: "Screenshot placeholder" });
      const d = 0.7;
      await addIconCircle(slide, { x: ix + iw / 2 - d / 2, y: iy + ih / 2 - 0.6, d, icon: "FaImage", fill: color.white, iconHex: palette.blue });
      addText(slide, caption || "Chèn ảnh chụp màn hình", { x: ix, y: iy + ih / 2 + 0.25, w: iw, h: 0.35, align: "center", color: color.muted });
    }
  }

  /**
   * addSectionDivider — optional full-bleed dark divider slide (number + title + subtitle).
   * Not part of the default 10-slide flow; enable with options.sectionDividers = true.
   */
  async function addSectionDivider({ number, title, subtitle, sectionTitle }) {
    const slide = pres.addSlide({ masterName: "MT_DARK", sectionTitle });
    addText(slide, number, { x: spacing.margin, y: 2.0, w: 3, h: 1.2, fontFace: fonts.heading, fontSize: 72, bold: true, color: color.cyan });
    addText(slide, title, { x: spacing.margin, y: 3.25, w: 9, h: 0.9, fontFace: fonts.heading, fontSize: fontSizes.dividerTitle, bold: true, color: color.white });
    if (subtitle) addText(slide, subtitle, { x: spacing.margin, y: 4.2, w: 8, h: 0.5, fontSize: 18, color: color.border });
    // Same concentric-ring motif as the cover, kept subtle.
    [3.2, 2.3, 1.4].forEach((d, i) => slide.addShape(S.ellipse, {
      x: 10.4 - d / 2, y: 3.75 - d / 2, w: d, h: d, fill: { color: color.cyan, transparency: 100 },
      line: { color: color.cyan, width: 1, transparency: 50 + i * 15 },
    }));
    return slide;
  }

  /**
   * fitFontSize — largest font size (stepping down from `max` to `min`) at which `text` is
   * estimated to fit a w × h box. PptxGenJS's `fit: "shrink"` is only applied by PowerPoint
   * after the user edits the text, so long data (task titles, descriptions) must be sized here.
   * `charWidth` is the average glyph width in em (≈0.48 Calibri body text, ≈0.56 bold headings),
   * measured on Vietnamese text and kept slightly conservative so text never overflows.
   */
  function fitFontSize(text, { w, h, max, min = 10, lineSpacing = 1.2, charWidth = 0.48 }) {
    const value = String(text || "");
    for (let size = max; size >= min; size -= 1) {
      const charsPerLine = Math.max(1, Math.floor((w * 72) / (size * charWidth)));
      const maxLines = Math.max(1, Math.floor((h * 72) / (size * lineSpacing)));
      if (countLines(value, charsPerLine) <= maxLines) return size;
    }
    return min;
  }

  /** Lines needed when words wrap at `charsPerLine` (words never split unless longer than a line). */
  function countLines(value, charsPerLine) {
    return value.split(/\n/).reduce((sum, paragraph) => {
      let lines = 1;
      let used = 0;
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const len = word.length;
        if (used === 0) {
          lines += Math.floor(Math.max(len - 1, 0) / charsPerLine);
          used = len % charsPerLine || charsPerLine;
        } else if (used + 1 + len <= charsPerLine) {
          used += 1 + len;
        } else {
          lines += 1 + Math.floor(Math.max(len - 1, 0) / charsPerLine);
          used = len % charsPerLine || charsPerLine;
        }
      }
      return sum + lines;
    }, 0);
  }

  /** Cut text that cannot fit even at the smallest size, on a word boundary, with an ellipsis. */
  function clampText(text, { w, h, size, lineSpacing = 1.2, charWidth = 0.48 }) {
    const value = String(text || "");
    const charsPerLine = Math.max(1, Math.floor((w * 72) / (size * charWidth)));
    const maxLines = Math.max(1, Math.floor((h * 72) / (size * lineSpacing)));
    if (countLines(value, charsPerLine) <= maxLines) return value;
    const words = value.split(" ");
    while (words.length > 1 && countLines(`${words.join(" ")}…`, charsPerLine) > maxLines) words.pop();
    return `${words.join(" ").replace(/[\s,.;:–-]+$/, "")}…`;
  }

  /** Straight connector line between two points (handles direction via flipH). */
  function addLine(slide, x1, y1, x2, y2, line) {
    slide.addShape(S.line, {
      x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.max(Math.abs(x2 - x1), 0.001), h: Math.max(Math.abs(y2 - y1), 0.001),
      flipH: (x2 - x1) * (y2 - y1) < 0, line,
    });
  }

  return {
    color, S, style, theme, isLight, iconData, defineLayouts,
    addHeader, addTitle, addFooter, addCard, addIconCircle, addText, addBullets, addIconList, addPill,
    addTextCard, addStatCard, addChart, addImagePlaceholder, addSectionDivider, addLine,
    fitFontSize, clampText, headerBox,
  };
}

module.exports = { createComponents, iconData };
