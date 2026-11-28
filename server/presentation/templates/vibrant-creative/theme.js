/**
 * Vibrant Creative — deep violet with coral, pink and sunny yellow; extra-round cards;
 * icon colors rotate card by card. Feel: energetic, youthful. Good for marketing, design,
 * communication, social-science and club projects.
 */
const { defineTheme } = require("../core/define-theme");
const slides = require("./slides");

module.exports = defineTheme({
  id: "vibrant-creative",
  name: "Vibrant Creative",
  description: "Tím đậm phối cam san hô, hồng và vàng, bo tròn mạnh — trẻ trung, sáng tạo.",
  headingFont: "Arial",
  bodyFont: "Calibri",
  coverIcon: "FaLightbulb",
  palette: {
    navy: "2B1159",   // deep violet (primary)
    blue: "F2613F",   // coral (accent on light pages)
    cyan: "F472B6",   // pink (accent on violet)
    text: "1F1535", muted: "6B6480", surface: "F6F2FC", border: "E7DEF5", white: "FFFFFF",
    success: "16A34A", warning: "FBBF24", idle: "DDD3EE",
  },
  style: {
    header: "badge", cards: "filled", iconShape: "rounded", cover: "bubbles", coverDark: true, closingDark: true,
    rotateAccents: ["blue", "cyan", "warning", "navy"],
  },
  spacing: { radius: 0.25, contentTop: 1.75 },
  slides, // playful layouts: color tiles, sticky notes, kanban, bubbles — see ./slides
});
