/** vibrant-creative template — the theme is all that differs; slides come from ../core. */
const theme = require("./theme");
const core = require("../core/build");

module.exports = {
  theme,
  buildPresentation: (data, options) => core.buildPresentation(theme, data, options),
  buildFromProject: (raw, options) => core.buildFromProject(theme, raw, options),
};
