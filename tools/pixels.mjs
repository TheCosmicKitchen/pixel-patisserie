// Node-only pixel helpers for the exporter: read LibreSprite/Aseprite files into RGBA frames,
// and read/write PNGs. No dependencies, so the GitHub Action needs no install step.
// The .ase parsing mirrors ase-reader.js (the browser version the menu uses).
import { inflateSync, deflateSync } from "node:zlib";

const CHUNK = { OLD_PALETTE_4: 0x0004, OLD_PALETTE_11: 0x0011, LAYER: 0x2004, CEL: 0x2005, TAGS: 0x2018, PALETTE: 0x2019 };
const LAYER_VISIBLE = 1, LAYER_REFERENCE = 64, LAYER_GROUP = 1;
const CEL_RAW = 0, CEL_LINKED = 1, CEL_COMPRESSED = 2;

/** An RGBA image: { w, h, data: Uint8ClampedArray } */
export const blank = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });

/** Draws src over dst at (x, y) with "normal" blending and an extra opacity (0..1). */
function over(dst, src, x, y, alpha = 1) {
  for (let sy = 0; sy < src.h; sy++) {
    const dy = y + sy; if (dy < 0 || dy >= dst.h) continue;
    for (let sx = 0; sx < src.w; sx++) {
      const dx = x + sx; if (dx < 0 || dx >= dst.w) continue;
      const s = (sy * src.w + sx) * 4, d = (dy * dst.w + dx) * 4;
      const sa = (src.data[s + 3] / 255) * alpha; if (!sa) continue;
      const da = dst.data[d + 3] / 255, oa = sa + da * (1 - sa);
      for (let c = 0; c < 3; c++) dst.data[d + c] = Math.round((src.data[s + c] * sa + dst.data[d + c] * da * (1 - sa)) / oa);
      dst.data[d + 3] = Math.round(oa * 255);
    }
  }
}

/** Parses an .ase/.aseprite buffer into { width, height, frames: [{ duration, image }], tags, warnings }. */
export function readAse(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let p = 0;
  const byte = () => v.getUint8(p++), word = () => { const x = v.getUint16(p, true); p += 2; return x; };
  const short = () => { const x = v.getInt16(p, true); p += 2; return x; }, dword = () => { const x = v.getUint32(p, true); p += 4; return x; };
  const bytes = (n) => { const b = buf.subarray(p, p + n); p += n; return b; };
  const string = () => bytes(word()).toString("utf8");

  p = 4;
  if (word() !== 0xA5E0) throw new Error("Not an Aseprite/LibreSprite file");
  const frameCount = word(), width = word(), height = word(), depth = word(), flags = dword();
  p += 10; const transparentIndex = byte(); p = 128;
  const bpp = depth / 8, palette = [], layers = [], tags = [], frames = [], warnings = new Set();

  for (let f = 0; f < frameCount; f++) {
    const start = p, frameBytes = dword();
    if (word() !== 0xF1FA) throw new Error(`Frame ${f} is corrupt`);
    const oldChunks = word(), duration = word(); p += 2; const newChunks = dword();
    const frame = { duration: duration || 100, cels: new Map() };
    for (let c = 0, n = newChunks || oldChunks; c < n; c++) {
      const chunkStart = p, size = dword(), type = word(), end = chunkStart + size;
      if (type === CHUNK.LAYER) {
        const lflags = word(), ltype = word(), level = word(); p += 4;
        const blend = word(), opacity = byte(); p += 3;
        layers.push({ flags: lflags, type: ltype, level, blend, opacity, name: string() });
      } else if (type === CHUNK.CEL) {
        const layer = word(), x = short(), y = short(), opacity = byte(), celType = word(); p += 7;
        if (celType === CEL_LINKED) frame.cels.set(layer, { link: word() });
        else if (celType === CEL_RAW || celType === CEL_COMPRESSED) {
          const w = word(), h = word();
          frame.cels.set(layer, { x, y, opacity, w, h, data: bytes(end - p), compressed: celType === CEL_COMPRESSED });
        }
      } else if (type === CHUNK.PALETTE) {
        p += 4; const first = dword(), last = dword(); p += 8;
        for (let i = first; i <= last; i++) { const ef = word(); palette[i] = [byte(), byte(), byte(), byte()]; if (ef & 1) string(); }
      } else if ((type === CHUNK.OLD_PALETTE_4 || type === CHUNK.OLD_PALETTE_11) && !palette.length) {
        const scale = type === CHUNK.OLD_PALETTE_11 ? 255 / 63 : 1; let idx = 0;
        for (let packets = word(); packets > 0; packets--) {
          idx += byte(); let k = byte() || 256;
          while (k--) palette[idx++] = [Math.round(byte() * scale), Math.round(byte() * scale), Math.round(byte() * scale), 255];
        }
      } else if (type === CHUNK.TAGS) {
        let k = word(); p += 8;
        while (k--) { const from = word(), to = word(), direction = byte(); p += 12; tags.push({ from, to, direction, name: string() }); }
      }
      p = end;
    }
    frames.push(frame);
    p = start + frameBytes;
  }

  const drawable = [], stack = [];
  layers.forEach((l, i) => {
    stack.length = l.level;
    const visible = stack.every(Boolean) && (l.flags & LAYER_VISIBLE) && !(l.flags & LAYER_REFERENCE);
    if (l.type === LAYER_GROUP) stack[l.level] = visible; else drawable[i] = !!visible;
  });
  const layerOpacity = (l) => (flags & 1) ? l.opacity / 255 : 1;

  const celImage = (cel) => {
    if (!cel.image) {
      const src = cel.compressed ? inflateSync(cel.data) : cel.data, img = blank(cel.w, cel.h);
      for (let i = 0, j = 0; i < cel.w * cel.h; i++, j += 4) {
        if (bpp === 4) img.data.set(src.subarray(i * 4, i * 4 + 4), j);
        else if (bpp === 2) { img.data[j] = img.data[j + 1] = img.data[j + 2] = src[i * 2]; img.data[j + 3] = src[i * 2 + 1]; }
        else { const k = src[i]; if (k === transparentIndex) continue; img.data.set(palette[k] || [0, 0, 0, 255], j); }
      }
      cel.image = img;
    }
    return cel.image;
  };

  const out = frames.map((frame) => {
    const image = blank(width, height);
    layers.forEach((layer, i) => {
      if (!drawable[i]) return;
      let cel = frame.cels.get(i);
      if (cel && "link" in cel) cel = frames[cel.link]?.cels.get(i);
      if (!cel || !cel.data) return;
      if (layer.blend) warnings.add(`layer "${layer.name}" uses a blend mode other than Normal; exported as Normal`);
      over(image, celImage(cel), cel.x, cel.y, layerOpacity(layer) * (cel.opacity / 255));
    });
    return { duration: frame.duration, image };
  });
  return { width, height, frames: out, tags, warnings: [...warnings] };
}

// ---- PNG ----
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b) => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length), t = Buffer.from(type, "ascii");
  out.writeUInt32BE(data.length, 0); t.copy(out, 4); Buffer.from(data).copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([t, Buffer.from(data)])), 8 + data.length);
  return out;
}

/** Encodes an RGBA image as a PNG (8-bit RGBA, no filtering, so output is stable byte-for-byte). */
export function writePng(img) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.w, 0); ihdr.writeUInt32BE(img.h, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((img.w * 4 + 1) * img.h);
  for (let y = 0; y < img.h; y++) Buffer.from(img.data.buffer, img.data.byteOffset + y * img.w * 4, img.w * 4).copy(raw, y * (img.w * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/** Decodes a non-interlaced 8-bit PNG (greyscale, RGB, palette, grey+alpha or RGBA) into RGBA. */
export function readPng(buf) {
  let p = 8, w, h, depth, type, plte, trns; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), t = buf.toString("ascii", p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (t === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; if (d[12]) throw new Error("interlaced PNGs aren't supported"); }
    else if (t === "PLTE") plte = d; else if (t === "tRNS") trns = d; else if (t === "IDAT") idat.push(d);
    p += 12 + len;
  }
  if (depth !== 8) throw new Error(`only 8-bit PNGs are supported (got ${depth})`);
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], stride = w * ch, raw = inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(stride * h), img = blank(w, h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? px[y * stride + x - ch] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= ch && y ? px[(y - 1) * stride + x - ch] : 0;
      const pr = () => { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
      px[y * stride + x] = (line[x] + [0, a, b, (a + b) >> 1, pr()][f]) & 255;
    }
  }
  for (let i = 0; i < w * h; i++) {
    const s = px.subarray(i * ch, i * ch + ch), j = i * 4;
    if (type === 6) img.data.set(s, j);
    else if (type === 2) img.data.set([s[0], s[1], s[2], 255], j);
    else if (type === 0) img.data.set([s[0], s[0], s[0], 255], j);
    else if (type === 4) img.data.set([s[0], s[0], s[0], s[1]], j);
    else img.data.set([plte[s[0] * 3], plte[s[0] * 3 + 1], plte[s[0] * 3 + 2], trns && s[0] < trns.length ? trns[s[0]] : 255], j);
  }
  return img;
}

/** Copies a w×h region starting at (x, y). */
export function crop(img, x, y, w, h) {
  const out = blank(w, h);
  for (let r = 0; r < h; r++) out.data.set(img.data.subarray(((y + r) * img.w + x) * 4, ((y + r) * img.w + x + w) * 4), r * w * 4);
  return out;
}

/** The smallest box holding every non-transparent pixel: { x, y, w, h }. */
export function bounds(img) {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++)
    if (img.data[(y * img.w + x) * 4 + 3]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return x1 < 0 ? { x: 0, y: 0, w: img.w, h: img.h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Lays frames side by side in one row. */
export function strip(images) {
  const out = blank(images.reduce((s, i) => s + i.w, 0), Math.max(...images.map((i) => i.h)));
  let x = 0; for (const i of images) { over(out, i, x, 0); x += i.w; }
  return out;
}

/** True when two images have the same size and every pixel matches (fully transparent pixels count as equal). */
export function same(a, b) {
  if (a.w !== b.w || a.h !== b.h) return false;
  for (let i = 0; i < a.data.length; i += 4) {
    if (!a.data[i + 3] && !b.data[i + 3]) continue;
    for (let c = 0; c < 4; c++) if (a.data[i + c] !== b.data[i + c]) return false;
  }
  return true;
}
