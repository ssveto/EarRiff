import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/icons');
mkdirSync(outDir, { recursive: true });

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const rowBytes = width * 4 + 1;
  const raw = Buffer.alloc(rowBytes * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * rowBytes] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(
      raw,
      y * rowBytes + 1,
    );
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function blend(data, size, x, y, red, green, blue, alpha) {
  if (x < 0 || y < 0 || x >= size || y >= size || alpha <= 0) return;
  const index = (y * size + x) * 4;
  const a = clamp(alpha, 0, 1);
  data[index] = Math.round(red * a + data[index] * (1 - a));
  data[index + 1] = Math.round(green * a + data[index + 1] * (1 - a));
  data[index + 2] = Math.round(blue * a + data[index + 2] * (1 - a));
  data[index + 3] = 255;
}

function fillRoundedRect(data, size, x, y, width, height, radius, color, alpha = 1) {
  const [red, green, blue] = color;
  const startX = Math.floor(x - 1);
  const endX = Math.ceil(x + width + 1);
  const startY = Math.floor(y - 1);
  const endY = Math.ceil(y + height + 1);
  for (let py = startY; py <= endY; py += 1) {
    for (let px = startX; px <= endX; px += 1) {
      const sampleX = px + 0.5;
      const sampleY = py + 0.5;
      const qx = Math.max(x + radius - sampleX, 0, sampleX - (x + width - radius));
      const qy = Math.max(y + radius - sampleY, 0, sampleY - (y + height - radius));
      const distance = Math.hypot(qx, qy) - radius;
      const coverage = clamp(0.5 - distance, 0, 1);
      if (coverage > 0) blend(data, size, px, py, red, green, blue, coverage * alpha);
    }
  }
}

function fillRing(data, size, centerX, centerY, radius, thickness, color, alpha) {
  const [red, green, blue] = color;
  const startX = Math.floor(centerX - radius - thickness);
  const endX = Math.ceil(centerX + radius + thickness);
  const startY = Math.floor(centerY - radius - thickness);
  const endY = Math.ceil(centerY + radius + thickness);
  for (let py = startY; py <= endY; py += 1) {
    for (let px = startX; px <= endX; px += 1) {
      const distance = Math.hypot(px + 0.5 - centerX, py + 0.5 - centerY);
      const edge = Math.abs(distance - radius) - thickness / 2;
      const coverage = clamp(0.5 - edge, 0, 1);
      if (coverage > 0) blend(data, size, px, py, red, green, blue, coverage * alpha);
    }
  }
}

function makeIcon(size) {
  const data = new Uint8Array(size * size * 4);
  const amber = [245, 176, 76];

  for (let y = 0; y < size; y += 1) {
    const t = y / size;
    const red = 27 - 20 * t;
    const green = 21 - 16 * t;
    const blue = 16 - 12 * t;
    for (let x = 0; x < size; x += 1) {
      const index = (y * size + x) * 4;
      data[index] = red;
      data[index + 1] = green;
      data[index + 2] = blue;
      data[index + 3] = 255;
    }
  }

  const glowX = size * 0.5;
  const glowY = size * 0.33;
  const glowRadius = size * 0.58;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const distance = Math.hypot(x + 0.5 - glowX, y + 0.5 - glowY);
      const falloff = Math.max(0, 1 - distance / glowRadius) ** 2.2;
      if (falloff > 0) blend(data, size, x, y, amber[0], amber[1], amber[2], 0.22 * falloff);
    }
  }

  fillRing(data, size, glowX, glowY, size * 0.1, size * 0.018, amber, 0.92);
  fillRing(data, size, glowX, glowY, size * 0.155, size * 0.014, amber, 0.6);
  fillRing(data, size, glowX, glowY, size * 0.21, size * 0.011, amber, 0.32);

  const bodyX = size * 0.245;
  const bodyY = size * 0.455;
  const bodyW = size * 0.51;
  const bodyH = size * 0.33;
  const bodyRadius = size * 0.035;
  fillRoundedRect(data, size, bodyX, bodyY, bodyW, bodyH, bodyRadius, [247, 238, 220], 1);
  fillRoundedRect(
    data,
    size,
    bodyX + size * 0.012,
    bodyY + size * 0.012,
    bodyW - size * 0.024,
    bodyH - size * 0.024,
    bodyRadius * 0.7,
    [252, 246, 235],
    1,
  );

  const keyCount = 5;
  const gap = Math.max(1, size * 0.008);
  for (let keyIndex = 1; keyIndex < keyCount; keyIndex += 1) {
    const x = bodyX + (bodyW * keyIndex) / keyCount - gap / 2;
    fillRoundedRect(
      data,
      size,
      x,
      bodyY + size * 0.02,
      gap,
      bodyH - size * 0.035,
      gap / 2,
      [58, 42, 26],
      0.55,
    );
  }

  const blackWidth = size * 0.05;
  const blackHeight = bodyH * 0.56;
  for (const boundary of [1, 2, 4]) {
    const centerX = bodyX + (bodyW * boundary) / keyCount;
    fillRoundedRect(
      data,
      size,
      centerX - blackWidth / 2,
      bodyY,
      blackWidth,
      blackHeight,
      size * 0.008,
      [30, 23, 18],
      1,
    );
    fillRoundedRect(
      data,
      size,
      centerX - blackWidth / 2 + size * 0.006,
      bodyY + size * 0.006,
      blackWidth - size * 0.012,
      blackHeight * 0.5,
      size * 0.005,
      [68, 54, 42],
      0.45,
    );
  }

  return encodePng(size, size, data);
}

const outputs = [
  ['icon-180.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['icon-maskable-512.png', 512],
];

for (const [name, size] of outputs) {
  writeFileSync(resolve(outDir, name), makeIcon(size));
  console.log(`wrote public/icons/${name}`);
}
