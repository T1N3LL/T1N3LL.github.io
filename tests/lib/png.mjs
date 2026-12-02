// Minimal PNG decoder for 8-bit RGB/RGBA, non-interlaced images (what Chrome's screenshots produce). No dependencies.
// Used to verify full-page screenshots: headless Chrome's captureBeyondViewport can intermittently return a tiled image.
import { inflateSync } from 'node:zlib';

export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let pos = 8, width = 0, height = 0, channels = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('latin1', pos + 4, pos + 8), body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0); height = body.readUInt32BE(4);
      const depth = body[8], color = body[9], interlace = body[12];
      if (depth !== 8 || interlace !== 0 || (color !== 2 && color !== 6)) throw new Error(`unsupported PNG (depth ${depth}, color ${color}, interlace ${interlace})`);
      channels = color === 6 ? 4 : 3;
    } else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels, data = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, out = y * stride, prev = out - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? data[out + x - channels] : 0, b = y ? data[prev + x] : 0, c = y && x >= channels ? data[prev + x - channels] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      data[out + x] = v & 255;
    }
  }
  return { width, height, channels, data };
}

/** Mean absolute difference (0–255) between rows [ya, ya+rows) of image A and [yb, yb+rows) of image B, sampled. */
export function rowDiff(A, ya, B, yb, rows) {
  const w = Math.min(A.width, B.width);
  let sum = 0, n = 0;
  for (let r = 0; r < rows; r += 3) {
    for (let x = 0; x < w; x += 4) {
      const ia = ((ya + r) * A.width + x) * A.channels, ib = ((yb + r) * B.width + x) * B.channels;
      sum += Math.abs(A.data[ia] - B.data[ib]) + Math.abs(A.data[ia + 1] - B.data[ib + 1]) + Math.abs(A.data[ia + 2] - B.data[ib + 2]);
      n += 3;
    }
  }
  return sum / n;
}

/** True if the top band of a tall image reappears further down (the signature of a tiled capture). */
export function looksTiled(img, band = 120) {
  if (img.height < band * 4) return false;
  for (let y = band * 2; y + band < img.height; y += 8) if (rowDiff(img, 0, img, y, band) < 0.5) return true;
  return false;
}
