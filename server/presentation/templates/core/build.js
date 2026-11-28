/**
 * Core builder shared by every template.
 *
 *   const { buildPresentation } = require("./core/build");
 *   await buildPresentation(theme, presentationData, { outputPath: "output/deck.pptx" });
 *
 * A template = a theme object (colors, fonts, spacing, style knobs). Slide logic lives here once,
 * and never contains content: everything comes from `data` (+ optional `data.labels`).
 */
const path = require("path");
const pptxgen = require("pptxgenjs");
const defaultLabels = require("./labels");
const { createComponents } = require("./components");
const { applyTheme } = require("../../utils/apply-theme");

const slides = {
  cover: require("./slides/cover"),
  projectSummary: require("./slides/project-summary"),
  completedTasks: require("./slides/completed-tasks"),
  overview: require("./slides/overview"),
  objectives: require("./slides/objectives"),
  scope: require("./slides/scope"),
  technology: require("./slides/technology"),
  team: require("./slides/team"),
  timeline: require("./slides/timeline"),
  progress: require("./slides/progress"),
  results: require("./slides/results"),
  conclusion: require("./slides/conclusion"),
};

// Slide order, grouped into PowerPoint sections (visible in the slide sorter).
const FLOW = [
  { section: "intro", slides: ["cover", "overview", "objectives", "scope", "technology"] },
  { section: "plan", slides: ["team", "timeline", "progress"] },
  { section: "outcome", slides: ["results", "conclusion"] },
];

const isEmpty = (v) => !v || (Array.isArray(v) ? v.length === 0 : Object.keys(v).length === 0);
// A slide is skipped when the data it needs is absent.
const SKIP_IF = {
  completedTasks: (d) => isEmpty(d.completedTasks),
  objectives: (d) => isEmpty(d.objectives),
  scope: (d) => isEmpty(d.features),
  technology: (d) => isEmpty(d.technologies),
  team: (d) => isEmpty(d.members),
  timeline: (d) => isEmpty(d.tasks) && isEmpty(d.milestones),
  progress: (d) => !d.statistics || !d.statistics.total,
  results: (d) => !d.results || (isEmpty(d.results.completedFeatures) && isEmpty(d.results.achievements)),
};

/** Shallow-deep merge so callers can override only a few labels. */
function mergeLabels(base, override = {}) {
  const out = { ...base };
  for (const [k, v] of Object.entries(override)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) ? { ...(base[k] || {}), ...v } : v;
  }
  return out;
}

async function buildPresentation(theme, data, options = {}) {
  const outputPath = options.outputPath || path.join(__dirname, `../../output/${theme.id}.pptx`);
  const labels = mergeLabels(defaultLabels, data.labels);

  const pres = new pptxgen();
  pres.layout = theme.slide.layout; // must be set before adding slides
  pres.theme = { headFontFace: theme.pptTheme.headFontFace, bodyFontFace: theme.pptTheme.bodyFontFace };
  pres.title = data.project.name;
  pres.author = data.project.teamName;
  pres.subject = `${data.project.type || "Project"} — ${data.project.university}`;

  const c = createComponents(pres, theme);
  c.defineLayouts(`${data.project.teamName}  ·  ${data.project.name}`);

  // Skip slides whose data is missing (e.g. a course with no tech stack), then renumber kickers
  // so the "01 · ..." sequence stays continuous whatever is skipped.
  const flow = (options.slideFlow || FLOW)
    .map((g) => ({ ...g, slides: g.slides.filter((k) => !SKIP_IF[k] || !SKIP_IF[k](data)) }))
    .filter((g) => g.slides.length);
  let n = 0;
  for (const g of flow) for (const k of g.slides) {
    if (k === "cover" || !labels[k] || !labels[k].kicker) continue;
    n += 1;
    labels[k] = { ...labels[k], kicker: `${String(n).padStart(2, "0")} · ${labels[k].kicker.replace(/^\d+\s*·\s*/, "")}` };
  }

  let divider = 0;
  for (const group of flow) {
    const sectionTitle = labels.sections[group.section] || group.section;
    pres.addSection({ title: sectionTitle });
    if (options.sectionDividers && group.section !== "intro") {
      divider += 1;
      await c.addSectionDivider({ number: String(divider).padStart(2, "0"), title: sectionTitle, sectionTitle });
    }
    for (const key of group.slides) {
      // A template may replace any slide with its own layout (theme.slides); otherwise core is used.
      const render = (theme.slides && theme.slides[key]) || slides[key];
      await render({ pres, c, data, labels, theme, sectionTitle });
    }
  }

  await pres.writeFile({ fileName: outputPath });
  // PptxGenJS can't write theme colors — patch them in so scheme colors resolve to our palette.
  await applyTheme(outputPath, theme.pptTheme);
  return outputPath;
}

/** Convenience: raw data from the task-assignment website -> .pptx in one call. */
async function buildFromProject(theme, raw, options = {}) {
  const { mapProjectToPresentationData } = require("../../utils/map-project-data");
  return buildPresentation(theme, mapProjectToPresentationData(raw), options);
}

module.exports = { buildPresentation, buildFromProject, slides };
