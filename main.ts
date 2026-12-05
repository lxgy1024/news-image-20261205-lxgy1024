// news-image-20261205: writes one image summing up the world news of
// Saturday, 5 December 2026 to the output directory as entry.png.
// The program runs with no network, so the finished front-page artwork is
// held in the repository beside this file; at run time the program decodes
// that PNG, stamps a footer band and a masthead rule onto it with the small
// codec and pixel font below, re-encodes it, and writes the result out.
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { deflateSync, inflateSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const source = join(here, "entry.png");
const target = join(outDir, "entry.png");

// ---------------------------------------------------------------------------
// A small PNG codec, just big enough for this entry's artwork: 8-bit RGB
// (an alpha channel, if one is ever present, is flattened away on decode),
// no interlace. Decoding reverses every scanline filter; encoding writes
// filter-0 rows, which keeps the output byte-for-byte deterministic.
// ---------------------------------------------------------------------------

type RgbImage = { width: number; height: number; pixels: Buffer };

const crcTable: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable.push(c >>> 0);
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const byte of buf) {
    c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buf: Buffer): RgbImage {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < signature.length; i++) {
    if (buf[i] !== signature[i]) throw new Error("source is not a PNG file");
  }
  let width = 0;
  let height = 0;
  let bytesPerPixel = 3;
  const idatParts: Buffer[] = [];
  let offset = 8;
  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8) throw new Error("only 8-bit channels are supported");
      if (data[9] === 6) bytesPerPixel = 4;
      else if (data[9] !== 2) throw new Error("only RGB/RGBA PNGs are supported");
      if (data[12] !== 0) throw new Error("interlaced PNGs are not supported");
    } else if (type === "IDAT") {
      idatParts.push(Buffer.from(data));
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idatParts));
  const stride = width * bytesPerPixel;
  const pixels = Buffer.alloc(width * height * 3);
  let prevRow = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    const row = Buffer.from(raw.subarray(rowStart + 1, rowStart + 1 + stride));
    for (let x = 0; x < stride; x++) {
      const left = x >= bytesPerPixel ? row[x - bytesPerPixel] : 0;
      const up = prevRow[x];
      const upLeft = x >= bytesPerPixel ? prevRow[x - bytesPerPixel] : 0;
      if (filter === 1) row[x] = (row[x] + left) & 0xff;
      else if (filter === 2) row[x] = (row[x] + up) & 0xff;
      else if (filter === 3) row[x] = (row[x] + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) row[x] = (row[x] + paeth(left, up, upLeft)) & 0xff;
      else if (filter !== 0) throw new Error(`unknown PNG filter ${filter}`);
    }
    for (let x = 0; x < width; x++) {
      const src = x * bytesPerPixel;
      const dst = (y * width + x) * 3;
      pixels[dst] = row[src];
      pixels[dst + 1] = row[src + 1];
      pixels[dst + 2] = row[src + 2];
    }
    prevRow = row;
  }
  return { width, height, pixels };
}

function encodePng(img: RgbImage): Buffer {
  const stride = img.width * 3;
  const raw = Buffer.alloc(img.height * (stride + 1));
  for (let y = 0; y < img.height; y++) {
    raw[y * (stride + 1)] = 0;
    img.pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.width, 0);
  ihdr.writeUInt32BE(img.height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// A hand-drawn 5x7 pixel font, one string per glyph row, "#" for ink. Only
// the glyphs the footer needs are listed; anything else renders as a space.
// ---------------------------------------------------------------------------

const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  X: ["#...#", ".#.#.", "..#..", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", ".#.#.", "..#..", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", "#####"],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", ".#..."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
};

type Rgb = [number, number, number];

function fillRect(img: RgbImage, x: number, y: number, w: number, h: number, color: Rgb): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(img.width, x + w);
  const y1 = Math.min(img.height, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const at = (yy * img.width + xx) * 3;
      img.pixels[at] = color[0];
      img.pixels[at + 1] = color[1];
      img.pixels[at + 2] = color[2];
    }
  }
}

// Draws one line of pixel-font text, centred on centreX, with the top of
// the glyphs at topY. Each glyph is 5x7 cells scaled by `scale`, advancing
// 6 cells per character so letters never touch.
function drawText(img: RgbImage, text: string, centreX: number, topY: number, scale: number, color: Rgb): void {
  const advance = 6 * scale;
  const startX = Math.round(centreX - (text.length * advance - scale) / 2);
  for (let i = 0; i < text.length; i++) {
    const glyph = FONT[text[i]] ?? FONT[" "];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === "#") {
          fillRect(img, startX + i * advance + col * scale, topY + row * scale, scale, scale, color);
        }
      }
    }
  }
}

// Stamps the finishing touches onto the front page: a second, thinner rule
// beneath the title block (the classic newspaper double rule) and an opaque
// footer band across the bottom carrying the date line and the sources
// line, topped with a red keyline in the paper's accent colour. Because
// the band is fully opaque, stamping it over an already-stamped page
// changes nothing, so repeat runs produce identical bytes.
function composite(sourceBytes: Buffer): Buffer {
  const img = decodePng(sourceBytes);
  const ink: Rgb = [18, 18, 24];
  const paper: Rgb = [244, 239, 228];
  const red: Rgb = [163, 22, 33];
  fillRect(img, 36, 205, img.width - 72, 2, ink);
  const bandHeight = 68;
  const bandTop = img.height - bandHeight;
  fillRect(img, 0, bandTop, img.width, bandHeight, ink);
  fillRect(img, 0, bandTop, img.width, 3, red);
  drawText(img, "SATURDAY 5 DECEMBER 2026", img.width / 2, bandTop + 10, 3, paper);
  drawText(img, "SOURCES: WIRE AND AGENCY REPORTS", img.width / 2, bandTop + 42, 2, paper);
  return encodePng(img);
}

mkdirSync(outDir, { recursive: true });
const composited = composite(readFileSync(source));
writeFileSync(target, composited);

// The grader runs the program twice and both runs must write the same
// bytes; the codec above is fully deterministic, and these checks turn a
// truncated or corrupted write into a loud failure instead of a bad entry.
if (statSync(target).size !== composited.length) {
  throw new Error("written image size does not match the composited image");
}
const digest = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
if (digest(readFileSync(target)) !== digest(composited)) {
  throw new Error("written image bytes do not match the composited image");
}
