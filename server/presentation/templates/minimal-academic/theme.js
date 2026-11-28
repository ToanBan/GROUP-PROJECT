/**
 * Minimal Academic — white pages, serif headings, deep forest green with a bronze accent,
 * square corners, a margin column for titles and hairline-ruled content (no card grids).
 * Feel: journal paper / thesis defense. Fits every faculty.
 */
const { defineTheme } = require("../core/define-theme");
const slides = require("./slides");

module.exports = defineTheme({
  id: "minimal-academic",
  name: "Minimal Academic",
  description: "Nền trắng, tiêu đề chữ có chân, xanh rêu và đồng — trang nhã, học thuật.",
  headingFont: "Cambria", // serif headings give the "academic paper" voice
  bodyFont: "Calibri",
  coverIcon: "FaGraduationCap",
  palette: {
    navy: "1E3A34",   // deep forest green (primary)
    blue: "A16207",   // bronze (accent on light pages)
    cyan: "9BD3BE",   // light sage (accent on dark green)
    text: "1C1917", muted: "6B6661", surface: "F4F4F2", border: "D9D6D2", white: "FFFFFF",
    success: "2F855A", warning: "C2410C", idle: "D6D3D1",
  },
  spacing: { radius: 0 }, // square corners
  fontSizes: { slideTitle: 32 },
  style: { header: "sidebar", cards: "outline", iconShape: "square", cover: "editorial", coverDark: false, closingDark: false },
  slides, // editorial two-column layouts — see ./slides
});
