import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkCssTokens } from "./check-css-tokens.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { cwd: root, encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean)
  .filter((file) => !file.startsWith(".design/") && fs.existsSync(path.join(root, file)));

const styles = files.filter((file) => /\.(css|scss)$/.test(file));
const sources = files.filter((file) => /\.(css|scss|html)$/.test(file));

if (styles.length === 0) {
  console.log("CSS tokens: no application stylesheets found.");
} else {
  const result = checkCssTokens({
    tokens: styles,
    src: sources,
    prefixes: ["--"],
    cwd: root,
  });
  if (!result.ok) {
    for (const error of result.errors) {
      console.error(`${error.file}:${error.line}: undefined CSS token ${error.token}`);
    }
    process.exit(1);
  }
  console.log(`CSS tokens: passed (${result.scannedCount} files, ${result.definedCount} defined tokens).`);
}
