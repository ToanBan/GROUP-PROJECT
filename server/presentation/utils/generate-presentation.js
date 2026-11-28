#!/usr/bin/env node
/**
 * CLI generator.
 *   node utils/generate-presentation.js                                  # sample data, default template
 *   node utils/generate-presentation.js --template=minimal-academic      # pick a template
 *   node utils/generate-presentation.js --all                            # one file per template
 *   node utils/generate-presentation.js data.json out/deck.pptx          # custom data / output
 *   node utils/generate-presentation.js data/sample-raw-project.json out.pptx --raw   # raw website data
 *   add --dividers for section divider slides
 */
const path = require("path");
const fs = require("fs");
const templates = require("../templates");
const { mapProjectToPresentationData } = require("./map-project-data");

(async () => {
  const flags = process.argv.slice(2).filter((a) => a.startsWith("--"));
  const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const flag = (name) => flags.find((f) => f === `--${name}` || f.startsWith(`--${name}=`));
  const templateFlag = flag("template");
  const ids = flag("all") ? templates.list().map((t) => t.id) : [templateFlag ? templateFlag.split("=")[1] : templates.DEFAULT_ID];

  const dataFile = path.resolve(args[0] || path.join(__dirname, "../data/sample-data.js"));
  const loaded = dataFile.endsWith(".json") ? JSON.parse(fs.readFileSync(dataFile, "utf8")) : require(dataFile);
  // --raw: input is raw project/members/tasks data from the website -> map it first.
  const data = flag("raw") ? mapProjectToPresentationData(loaded) : loaded;

  for (const id of ids) {
    const outFile = path.resolve(
      args[1] && ids.length === 1 ? args[1] : path.join(args[1] ? path.dirname(path.resolve(args[1])) : path.join(__dirname, "../output"), `${id}.pptx`)
    );
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    const out = await templates.buildPresentation(id, data, { outputPath: outFile, sectionDividers: !!flag("dividers") });
    console.log(`✔ [${id}] ${path.relative(process.cwd(), out)}`);
  }
})().catch((err) => {
  console.error("✖ Failed to generate presentation:\n", err);
  process.exit(1);
});
