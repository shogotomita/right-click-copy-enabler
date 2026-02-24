// アイコン生成スクリプト — 外部依存なし、raw PNG 生成
// マウスカーソル + アンロック（鍵解除）モチーフ
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// PNG ファイル生成ユーティリティ
const crc32Table = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c;
  }
  return table;
})();

const crc32 = (buf) => {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc = crc32Table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
};

const createPngChunk = (type, data) => {
  const typeBytes = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crcValue = Buffer.alloc(4);
  crcValue.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([length, typeBytes, data, crcValue]);
};

const createPng = (width, height, pixels) => {
  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // IDAT — raw pixel data with filter bytes
  const rawData = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    rawData[y * (1 + width * 4)] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * 4;
      const dstIdx = y * (1 + width * 4) + 1 + x * 4;
      rawData[dstIdx] = pixels[srcIdx];
      rawData[dstIdx + 1] = pixels[srcIdx + 1];
      rawData[dstIdx + 2] = pixels[srcIdx + 2];
      rawData[dstIdx + 3] = pixels[srcIdx + 3];
    }
  }

  const compressed = zlib.deflateSync(rawData);

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = createPngChunk('IHDR', ihdr);
  const idatChunk = createPngChunk('IDAT', compressed);
  const iendChunk = createPngChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
};

// ピクセル描画ユーティリティ
const setPixel = (pixels, width, x, y, r, g, b, a = 255) => {
  if (x < 0 || x >= width || y < 0) return;
  const height = pixels.length / (width * 4);
  if (y >= height) return;
  const idx = (y * width + x) * 4;
  // アルファブレンド
  if (a < 255 && pixels[idx + 3] > 0) {
    const srcA = a / 255;
    const dstA = pixels[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    pixels[idx] = Math.round((r * srcA + pixels[idx] * dstA * (1 - srcA)) / outA);
    pixels[idx + 1] = Math.round((g * srcA + pixels[idx + 1] * dstA * (1 - srcA)) / outA);
    pixels[idx + 2] = Math.round((b * srcA + pixels[idx + 2] * dstA * (1 - srcA)) / outA);
    pixels[idx + 3] = Math.round(outA * 255);
  } else {
    pixels[idx] = r;
    pixels[idx + 1] = g;
    pixels[idx + 2] = b;
    pixels[idx + 3] = a;
  }
};

const fillRect = (pixels, width, x, y, w, h, r, g, b, a = 255) => {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      setPixel(pixels, width, x + dx, y + dy, r, g, b, a);
    }
  }
};

const fillCircle = (pixels, width, cx, cy, radius, r, g, b, a = 255) => {
  const r2 = radius * radius;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= r2) {
        setPixel(pixels, width, Math.round(cx + dx), Math.round(cy + dy), r, g, b, a);
      }
    }
  }
};

// アイコン描画: マウスカーソル + アンロック（解除された南京錠）
const drawIcon = (size) => {
  const pixels = new Uint8Array(size * size * 4);

  // 背景: 角丸風の緑色（#4CAF50）
  const bgR = 76, bgG = 175, bgB = 80;
  const margin = Math.max(1, Math.round(size * 0.08));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // 簡易角丸: 四隅の角をカットする
      const cornerR = Math.round(size * 0.18);
      const inCorner = (
        (x < margin + cornerR && y < margin + cornerR && ((x - margin - cornerR) ** 2 + (y - margin - cornerR) ** 2) > cornerR ** 2) ||
        (x >= size - margin - cornerR && y < margin + cornerR && ((x - (size - margin - cornerR - 1)) ** 2 + (y - margin - cornerR) ** 2) > cornerR ** 2) ||
        (x < margin + cornerR && y >= size - margin - cornerR && ((x - margin - cornerR) ** 2 + (y - (size - margin - cornerR - 1)) ** 2) > cornerR ** 2) ||
        (x >= size - margin - cornerR && y >= size - margin - cornerR && ((x - (size - margin - cornerR - 1)) ** 2 + (y - (size - margin - cornerR - 1)) ** 2) > cornerR ** 2)
      );
      if (x >= margin && x < size - margin && y >= margin && y < size - margin && !inCorner) {
        setPixel(pixels, size, x, y, bgR, bgG, bgB);
      }
    }
  }

  // マウスカーソル（白色、左側）
  const cursorScale = size / 128;
  const cursorX = Math.round(size * 0.15);
  const cursorY = Math.round(size * 0.15);
  const cW = 255, cG = 255, cB = 255;

  // カーソル形状をポイントリストで描画
  const cursorPoints = [
    [0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7], [0, 8], [0, 9], [0, 10], [0, 11],
    [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [1, 7], [1, 8], [1, 9], [1, 10],
    [2, 2], [2, 3], [2, 4], [2, 5], [2, 6], [2, 7], [2, 8], [2, 9],
    [3, 3], [3, 4], [3, 5], [3, 6], [3, 7], [3, 8],
    [4, 4], [4, 5], [4, 6], [4, 7],
    [5, 5], [5, 6], [5, 7], [5, 8],
    [6, 6], [6, 7], [6, 8], [6, 9],
    [7, 7], [7, 8], [7, 9], [7, 10],
    [8, 8], [8, 9],
    [3, 9], [3, 10],
    [4, 10], [4, 11],
    [5, 9], [5, 10],
  ];

  const cScale = Math.max(1, Math.round(cursorScale * 3.5));
  cursorPoints.forEach(([px, py]) => {
    fillRect(pixels, size, cursorX + Math.round(px * cScale), cursorY + Math.round(py * cScale), cScale, cScale, cW, cG, cB);
  });

  // 解錠された南京錠（右下）
  const lockScale = size / 128;
  const lockX = Math.round(size * 0.52);
  const lockY = Math.round(size * 0.45);
  const lW = 255, lG = 255, lB = 255;
  const lockThick = Math.max(1, Math.round(lockScale * 4));
  const lockBodyW = Math.round(lockScale * 30);
  const lockBodyH = Math.round(lockScale * 24);
  const shackleW = Math.round(lockScale * 20);
  const shackleH = Math.round(lockScale * 16);

  // 錠本体（四角形）
  fillRect(pixels, size, lockX, lockY + shackleH, lockBodyW, lockBodyH, lW, lG, lB);

  // 鍵穴（緑色の丸 + 線）
  const keyholeX = lockX + Math.round(lockBodyW / 2);
  const keyholeY = lockY + shackleH + Math.round(lockBodyH * 0.4);
  const keyholeR = Math.max(1, Math.round(lockScale * 4));
  fillCircle(pixels, size, keyholeX, keyholeY, keyholeR, bgR, bgG, bgB);
  fillRect(pixels, size, keyholeX - Math.max(1, Math.round(lockScale)), keyholeY + keyholeR,
    Math.max(2, Math.round(lockScale * 2.5)), Math.round(lockBodyH * 0.3), bgR, bgG, bgB);

  // シャックル（U字型、開いた状態 — 右側が上に持ち上がっている）
  const shackleLeft = lockX + Math.round(lockBodyW * 0.15);
  const shackleRight = lockX + lockBodyW - Math.round(lockBodyW * 0.15) - lockThick;

  // 左側の縦棒
  fillRect(pixels, size, shackleLeft, lockY + Math.round(shackleH * 0.4), lockThick, Math.round(shackleH * 0.7), lW, lG, lB);

  // 右側の縦棒（持ち上がっている）
  fillRect(pixels, size, shackleRight, lockY - Math.round(shackleH * 0.3), lockThick, Math.round(shackleH * 0.8), lW, lG, lB);

  // 左上の角丸部分（水平接続）
  fillRect(pixels, size, shackleLeft, lockY + Math.round(shackleH * 0.4), shackleW, lockThick, lW, lG, lB);

  return pixels;
};

// 生成
const iconsDir = path.join(__dirname, '..', 'icons');

[16, 48, 128].forEach((size) => {
  const pixels = drawIcon(size);
  const png = createPng(size, size, pixels);
  const filePath = path.join(iconsDir, `icon-${size}.png`);
  fs.writeFileSync(filePath, png);
  console.log(`Generated: ${filePath} (${png.length} bytes)`);
});

console.log('Done!');
