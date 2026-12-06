// Builds the static, demo-capable site and copies it to ../nameradar (served at sogz.cc/nameradar).
import { execSync } from "node:child_process";
import { cpSync, rmSync, existsSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dest = resolve(root, "..", "nameradar");
execSync("npx next build", {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, STATIC_EXPORT: "1", NEXT_PUBLIC_BASE_PATH: "/nameradar" },
});
if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });
cpSync(resolve(root, "out"), dest, { recursive: true });
// GitHub Pages must not run Jekyll, or the _next/ folder would be dropped.
writeFileSync(resolve(root, "..", ".nojekyll"), "");
console.log("Static NameRadar copied to", dest);
