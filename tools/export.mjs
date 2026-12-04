// Rebuilds exports/ from exports.json: the PNGs the other Cosmic Kitchen sites link to.
// Run from the repo root:  node tools/export.mjs
// Files in exports/ that the list no longer names are removed. Fails (exit 1) if a source is missing
// or a frame number is out of range, so a bad push shows up as a red Action instead of broken art.
import fs from "node:fs";
import path from "node:path";
import { readAse, readPng, writePng, crop, bounds, strip } from "./pixels.mjs";

const OUT = "exports";
const list = JSON.parse(fs.readFileSync("exports.json", "utf8"));
const cache = new Map();
const load = (from) => {
  if (!cache.has(from)) {
    if (!fs.existsSync(from)) throw new Error(`${from} doesn't exist`);
    const buf = fs.readFileSync(from);
    if (/\.(ase|aseprite)$/i.test(from)) {
      const a = readAse(buf);
      a.warnings.forEach((w) => console.warn(`  note: ${from}: ${w}`));
      cache.set(from, a.frames.map((f) => f.image));
    } else cache.set(from, [readPng(buf)]);
  }
  return cache.get(from);
};

const wanted = new Map();   // output path -> PNG bytes
let failed = false;
for (const [name, spec] of Object.entries(list)) {
  if (name.startsWith("_")) continue;
  try {
    const frames = load(spec.from);
    const pick = (n) => { if (n < 1 || n > frames.length) throw new Error(`frame ${n}, but ${spec.from} has ${frames.length}`); return frames[n - 1]; };
    const finish = (img) => { if (!spec.crop) return img; const b = bounds(img); return crop(img, b.x, b.y, b.w, b.h); };
    if (spec.each) {
      if (!name.includes("{n}")) throw new Error(`"each" needs {n} in the file name`);
      frames.forEach((f, i) => wanted.set(name.replace("{n}", i), writePng(finish(f))));
    } else if (spec.strip) wanted.set(name, writePng(strip(frames.map(finish))));
    else wanted.set(name, writePng(finish(pick(spec.frame || 1))));
  } catch (e) { console.error(`✗ ${name}: ${e.message}`); failed = true; }
}
if (failed) process.exit(1);

// write what changed, drop what's no longer listed
const existing = fs.existsSync(OUT) ? fs.readdirSync(OUT, { recursive: true }).map((f) => f.split(path.sep).join("/")).filter((f) => f.endsWith(".png")) : [];
let changed = 0;
for (const [name, png] of wanted) {
  const file = path.join(OUT, name);
  if (fs.existsSync(file) && fs.readFileSync(file).equals(png)) continue;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, png); console.log(`  wrote ${OUT}/${name}`); changed++;
}
for (const f of existing) if (!wanted.has(f)) { fs.rmSync(path.join(OUT, f)); console.log(`  removed ${OUT}/${f}`); changed++; }
console.log(changed ? `${changed} file(s) changed` : "exports are up to date");
