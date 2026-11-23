const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  const table = [];
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c;
  }
  for (const byte of buf) crc = (crc >>> 8) ^ table[(crc ^ byte) & 0xFF];
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function writeChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function createMinimalPNG(width, height) {
  const signature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 2;
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;

  const rawData = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    rawData[y * (width * 3 + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const idx = y * (width * 3 + 1) + 1 + x * 3;
      const ratio = (x + y) / (width + height);
      rawData[idx] = Math.round(37 * (1 - ratio) + 124 * ratio);
      rawData[idx + 1] = Math.round(99 * (1 - ratio) + 58 * ratio);
      rawData[idx + 2] = Math.round(235 * (1 - ratio) + 237 * ratio);
    }
  }
  const compressed = zlib.deflateSync(rawData);

  return Buffer.concat([
    signature,
    writeChunk('IHDR', ihdrData),
    writeChunk('IDAT', compressed),
    writeChunk('IEND', Buffer.alloc(0))
  ]);
}

const publicDir = path.join(__dirname, '..', 'public');
if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });

for (const size of [192, 512]) {
  const png = createMinimalPNG(size, size);
  fs.writeFileSync(path.join(publicDir, `pwa-${size}x${size}.png`), png);
  console.log(`Generated pwa-${size}x${size}.png`);
}
console.log('Done!');