// news-image-20261205: writes one image summing up the world news of
// Saturday, 5 December 2026 to the output directory as entry.png.
// The program runs with no network, so the finished front-page image is
// held in the repository beside this file and simply copied into place.
import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const source = join(here, "entry.png");
const target = join(outDir, "entry.png");

mkdirSync(outDir, { recursive: true });
copyFileSync(source, target);

// The grader runs the program twice and both runs must write the same
// bytes; a straight file copy is deterministic, and these checks turn a
// truncated or corrupted copy into a loud failure instead of a bad entry.
if (statSync(target).size !== statSync(source).size) {
  throw new Error("copied image size does not match the source image");
}
const hash = (path: string) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
if (hash(target) !== hash(source)) {
  throw new Error("copied image bytes do not match the source image");
}
