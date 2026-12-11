import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
if (args.length < 1 || args.length > 2) {
  console.error("Usage: node .github/scripts/release-check.mjs <tag> [output-notes-path]");
  process.exit(1);
}

const rawTag = args[0].trim();
const expectedVersion = rawTag.startsWith("v") ? rawTag.slice(1) : rawTag;
const outputNotesPath = args[1]?.trim() || "";

const pkgJson = JSON.parse(fs.readFileSync(path.resolve("package.json"), "utf8"));
if (pkgJson.version !== expectedVersion) {
  console.error(`Version mismatch in package.json: expected ${expectedVersion}, got ${pkgJson.version}`);
  process.exit(1);
}

for (const requiredFile of ["README.md", "LICENSE", "NOTICE", "CHANGELOG.md"]) {
  if (!fs.existsSync(path.resolve(requiredFile))) {
    console.error(`Missing required file: ${requiredFile}`);
    process.exit(1);
  }
}

const changelog = fs.readFileSync(path.resolve("CHANGELOG.md"), "utf8");
const escaped = expectedVersion.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sectionRegex = new RegExp(
  `^##\\s+\\[?${escaped}\\]?[^\\n]*\\n([\\s\\S]*?)(?=\\n##\\s+|$(?![\\s\\S]))`,
  "m"
);
const match = changelog.match(sectionRegex);
if (!match || !match[1]?.trim()) {
  console.error(`CHANGELOG.md does not contain a non-empty section for ${expectedVersion}`);
  process.exit(1);
}

const notes = `# Release v${expectedVersion}\n\n${match[1].trim()}\n`;
if (outputNotesPath) {
  fs.mkdirSync(path.dirname(path.resolve(outputNotesPath)), { recursive: true });
  fs.writeFileSync(outputNotesPath, notes, "utf8");
}

console.log(`Verified release v${expectedVersion}`);
