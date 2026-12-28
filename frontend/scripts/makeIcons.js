// Regenerates the PNG app icons: node scripts/makeIcons.js
import zlib from 'node:zlib';
import fs from 'node:fs';

const table = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const x of buf) c = table[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const check = Buffer.alloc(4);
  check.writeUInt32BE(crc(body));
  return Buffer.concat([length, body, check]);
}

for (const size of [192, 512]) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 64;
      const v = (y / size) * 64;
      let color = [29, 78, 216];
      if (v >= 18 && v < 30 && u >= 16 && u < 48) color = [245, 158, 11];
      const wall = v >= 34 && v < 50 && ((u >= 18 && u < 22) || (u >= 42 && u < 46));
      if (wall || (v >= 46 && v < 50 && u >= 18 && u < 46) || (v >= 38 && v < 46 && u >= 28 && u < 36)) color = [255, 255, 255];
      raw.set(color, y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  fs.writeFileSync(
    new URL(`../public/icon-${size}.png`, import.meta.url),
    Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]),
  );
}
