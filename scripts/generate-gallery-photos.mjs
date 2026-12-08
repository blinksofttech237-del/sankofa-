import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PEOPLE_DIR = path.resolve(__dirname, '../public/photos/people');

// Deux recadrages complémentaires à partir du portrait principal :
// -2 : plan buste, -3 : portrait serré. Ils composent la galerie de 3 photos.
const VARIANTS = [
  { suffix: '-2', ratio: 0.72, centerY: 0.37 },
  { suffix: '-3', ratio: 0.56, centerY: 0.22 },
];

function crop(buffer, { ratio, centerY }) {
  const image = jpeg.decode(buffer, { useTArray: true });
  const { width, height } = image;
  const cropW = Math.round(width * ratio);
  const cropH = Math.round(height * ratio);
  const x = Math.max(0, Math.min(width - cropW, Math.round(width / 2 - cropW / 2)));
  const y = Math.max(0, Math.min(height - cropH, Math.round(height * centerY - cropH / 2)));

  const out = new Uint8Array(cropW * cropH * 4);
  for (let row = 0; row < cropH; row += 1) {
    const from = ((y + row) * width + x) * 4;
    out.set(image.data.subarray(from, from + cropW * 4), row * cropW * 4);
  }
  return jpeg.encode({ data: out, width: cropW, height: cropH }, 88).data;
}

let created = 0;
for (const file of fs.readdirSync(PEOPLE_DIR)) {
  if (!file.endsWith('.jpg') || /-\d\.jpg$/.test(file)) continue;
  const source = fs.readFileSync(path.join(PEOPLE_DIR, file));
  const base = file.replace(/\.jpg$/, '');
  for (const variant of VARIANTS) {
    const target = path.join(PEOPLE_DIR, `${base}${variant.suffix}.jpg`);
    if (fs.existsSync(target)) continue;
    fs.writeFileSync(target, crop(source, variant));
    created += 1;
  }
}
console.log(`[galerie] ${created} variantes générées dans ${PEOPLE_DIR}`);
