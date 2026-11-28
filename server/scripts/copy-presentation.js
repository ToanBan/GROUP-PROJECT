const fs = require("node:fs");
const path = require("node:path");

const source = path.resolve(__dirname, "..", "presentation");
const destination = path.resolve(__dirname, "..", "dist", "presentation");

fs.mkdirSync(path.join(destination, "utils"), { recursive: true });
fs.cpSync(path.join(source, "templates"), path.join(destination, "templates"), { recursive: true });
for (const file of ["map-project-data.js", "apply-theme.js"]) {
  fs.copyFileSync(path.join(source, "utils", file), path.join(destination, "utils", file));
}
