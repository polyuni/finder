// For the tests: the site as it is published. It runs the step "Build the site" of .github/workflows/update.yml itself, so what is tested
// is what visitors get: the ?v= behind the addresses and offline.json. Needs bash and python3.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../", import.meta.url).pathname;
const lines = readFileSync(join(ROOT, ".github/workflows/update.yml"), "utf8").split("\n");
const from = lines.findIndex((line) => /- name: Build the site/.test(line)) + 2, to = lines.findIndex((line, i) => i > from && /^ {6}- /.test(line));
const STEP = lines.slice(from, to).map((line) => line.slice(10)).join("\n");

// change(folder): what is different in site/ in this version. Gives the folder of the published copy
export function publish(change = () => {}) {
  const folder = mkdtempSync(join(tmpdir(), "published-"));
  cpSync(join(ROOT, "site"), join(folder, "site"), { recursive: true });
  symlinkSync(join(ROOT, "scripts"), join(folder, "scripts"));
  change(join(folder, "site"));
  execFileSync("bash", ["-e", "-c", STEP], { cwd: folder, stdio: ["ignore", "ignore", "inherit"] });
  return join(folder, "_site");
}
