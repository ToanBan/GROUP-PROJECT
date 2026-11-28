/**
 * Runs Vitest with a normalised working directory.
 * On Windows a lower-case drive letter (e.g. "d:\" when VS Code opens the folder) makes Node
 * load Vitest's runner twice ("d:/..." and "D:/..." are different module URLs), and every
 * suite fails with "Cannot read properties of undefined (reading 'config')".
 */
const { spawnSync } = require("node:child_process");
const path = require("node:path");

let cwd = process.cwd();
if (process.platform === "win32" && /^[a-z]:/.test(cwd)) cwd = cwd.charAt(0).toUpperCase() + cwd.slice(1);

const cli = path.join(cwd, "node_modules", "vitest", "vitest.mjs");
const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(result.status ?? 1);
