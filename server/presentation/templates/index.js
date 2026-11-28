/**
 * Template registry — what the website shows in its "choose a template" picker.
 *
 *   const templates = require("./presentation/templates");
 *   templates.list();                                   // [{ id, name, description, colors, preview }]
 *   await templates.buildFromProject("minimal-academic", raw, { outputPath });
 *
 * Adding a template: create templates/<id>/theme.js (+ index.js) and add it to REGISTRY.
 */
const REGISTRY = {
  "modern-tech": require("./modern-tech"),
  "minimal-academic": require("./minimal-academic"),
  "vibrant-creative": require("./vibrant-creative"),
};
const DEFAULT_ID = "modern-tech";

function get(id) {
  const t = REGISTRY[id];
  if (!t) throw new Error(`Unknown template "${id}". Available: ${Object.keys(REGISTRY).join(", ")}`);
  return t;
}

/** Metadata for the UI: name, description, 3 swatch colors and a preview image path. */
function list() {
  return Object.values(REGISTRY).map(({ theme }) => ({
    id: theme.id,
    name: theme.name,
    description: theme.description,
    colors: [theme.palette.navy, theme.palette.blue, theme.palette.cyan].map((h) => `#${h}`),
    preview: `previews/${theme.id}.png`,
  }));
}

module.exports = {
  list,
  get,
  DEFAULT_ID,
  buildPresentation: (id, data, options) => get(id || DEFAULT_ID).buildPresentation(data, options),
  buildFromProject: (id, raw, options) => get(id || DEFAULT_ID).buildFromProject(raw, options),
};
