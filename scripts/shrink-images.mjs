#!/usr/bin/env node
// Downscale images so an agent can read them without blowing the request
// payload limit. Uses macOS `sips`; no dependencies.
//
// Usage:
//   node scripts/shrink-images.mjs <in-dir> <out-dir> [max-width] [quality]
//
// Defaults: max-width 900, quality 60. Writes JPEGs named <name>.jpg.
// Skip a file when its output already exists, so re-runs stay cheap.

import { execFile } from "node:child_process";
import { mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error(`Node.js 22 or newer is required (found ${process.versions.node}).`);
  process.exit(2);
}

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(`Usage: node scripts/shrink-images.mjs <in-dir> <out-dir> [max-width] [quality]

Downscale images into a second directory so an agent can read them without
exceeding a request payload limit. Requires macOS \`sips\`.

  in-dir      directory holding the original images
  out-dir     directory for the downscaled JPEG copies
  max-width   longest edge in pixels, default 900
  quality     JPEG quality 0-100, default 60

Skips a file when its output already exists, so re-runs stay cheap.
Requires Node.js >= 22 and macOS \`sips\`.
Exit codes: 0 = done, 64 = missing arguments.`);
  process.exit(0);
}

const [inDir, outDir, widthArg, qualityArg] = process.argv.slice(2);
if (!inDir || !outDir) {
  console.error("Usage: node scripts/shrink-images.mjs <in-dir> <out-dir> [max-width] [quality]");
  process.exit(64);
}

const maxWidth = Number(widthArg ?? 900);
const quality = Number(qualityArg ?? 60);
const IMAGE = /\.(png|jpe?g|webp|tiff?|heic)$/i;

await mkdir(outDir, { recursive: true });
const entries = await readdir(inDir, { withFileTypes: true });

let done = 0;
let skipped = 0;
let bytesBefore = 0;
let bytesAfter = 0;

for (const entry of entries) {
  if (!entry.isFile() || !IMAGE.test(entry.name)) continue;
  const src = path.join(inDir, entry.name);
  const dest = path.join(outDir, path.parse(entry.name).name + ".jpg");

  bytesBefore += (await stat(src)).size;

  try {
    await stat(dest);
    bytesAfter += (await stat(dest)).size;
    skipped += 1;
    continue;
  } catch {
    // not built yet
  }

  try {
    await run("sips", [
      "-s", "format", "jpeg",
      "-s", "formatOptions", String(quality),
      "-Z", String(maxWidth),
      src,
      "--out", dest,
    ], { stdio: "ignore" });
    bytesAfter += (await stat(dest)).size;
    done += 1;
  } catch (error) {
    console.error(`fail ${entry.name}: ${error.message}`);
  }
}

const mb = (n) => (n / 1024 / 1024).toFixed(1);
console.log(`done ${done}  skipped ${skipped}  ${mb(bytesBefore)} MB -> ${mb(bytesAfter)} MB`);
console.log(`out: ${outDir}`);
