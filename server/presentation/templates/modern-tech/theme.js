/**
 * Modern Tech — deep navy + blue/cyan, rounded tinted cards, network illustration.
 * Feel: technology product launch. Best for IT / engineering projects.
 */
const { defineTheme } = require("../core/define-theme");

module.exports = defineTheme({
  id: "modern-tech",
  name: "Modern Tech",
  description: "Navy và xanh cyan, thẻ bo tròn, minh họa mạng kết nối — hiện đại, công nghệ.",
  headingFont: "Arial",
  bodyFont: "Calibri",
  coverIcon: "FaCode",
  palette: {
    navy: "0B1F3A", blue: "2563EB", cyan: "06B6D4",
    text: "0F172A", muted: "64748B", surface: "F1F5F9", border: "E2E8F0", white: "FFFFFF",
    success: "10B981", warning: "F59E0B", idle: "CBD5E1",
  },
  spacing: { radius: 0.12 },
  style: { cards: "filled", iconShape: "circle", cover: "network", coverDark: true, closingDark: true },
});
