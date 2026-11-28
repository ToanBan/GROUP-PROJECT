/**
 * defineTheme(config) — fills in the defaults every template shares (grid, type scale) and
 * derives the PowerPoint theme slots from the palette.
 *
 * Palette keys are ROLES, not literal colors — every template defines the same keys:
 *   navy    primary dark (cover/dark slides, headings)   blue  primary accent
 *   cyan    secondary accent, must read well on `navy`    text  body text
 *   muted   captions                                       surface  light card fill
 *   border  hairlines                                      white  page background
 *   success / warning / idle  status colors
 */
const baseFontSizes = {
  coverTitle: 36, slideTitle: 30, dividerTitle: 44, cardTitle: 17,
  body: 14, small: 12, kicker: 12, statValue: 34, footer: 10,
};

const baseSlide = { layout: "LAYOUT_WIDE", width: 13.333, height: 7.5 };

const baseSpacing = { margin: 0.6, gap: 0.3, cardPadding: 0.3, contentTop: 1.7, contentBottom: 6.7, radius: 0.12 };

function defineTheme(cfg) {
  const p = cfg.palette;
  const spacing = { ...baseSpacing, ...(cfg.spacing || {}) };
  spacing.contentWidth = baseSlide.width - spacing.margin * 2;
  spacing.contentHeight = spacing.contentBottom - spacing.contentTop;

  return {
    id: cfg.id,
    name: cfg.name,
    description: cfg.description,
    palette: p,
    style: cfg.style || {},
    coverIcon: cfg.coverIcon,
    slides: cfg.slides || {}, // per-template slide layouts overriding core/slides
    // Slides reference theme fonts (+mj-lt / +mn-lt), so changing fonts below restyles everything.
    fonts: { heading: "+mj-lt", body: "+mn-lt" },
    fontSizes: { ...baseFontSizes, ...(cfg.fontSizes || {}) },
    slide: baseSlide,
    spacing,
    chartColors: { status: [p.blue, p.cyan, p.idle], gridLine: p.border, label: p.muted },
    pptTheme: {
      name: cfg.name,
      headFontFace: cfg.headingFont || "Arial",
      bodyFontFace: cfg.bodyFont || "Calibri",
      // text1=text, text2=navy, background1=white, background2=surface,
      // accent1=blue, accent2=cyan, accent3=success, accent4=warning, accent5=muted, accent6=border
      colors: {
        dk1: p.text, lt1: p.white, dk2: p.navy, lt2: p.surface,
        accent1: p.blue, accent2: p.cyan, accent3: p.success, accent4: p.warning,
        accent5: p.muted, accent6: p.border, hlink: p.blue, folHlink: p.navy,
      },
    },
  };
}

module.exports = { defineTheme };
