import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { query, pool } from '../server/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PEOPLE_DIR = path.resolve(__dirname, '../public/photos/people');

const rows = (await query('SELECT user_id, photos FROM profiles')).rows;
let updated = 0;

for (const row of rows) {
  let photos;
  try {
    photos = JSON.parse(row.photos);
  } catch {
    continue;
  }
  const match = Array.isArray(photos) && photos.length === 1
    && /^\/photos\/people\/([a-z0-9]+)\.jpg$/.exec(photos[0]);
  if (!match) continue;
  const base = match[1];
  const [second, third] = [`/photos/people/${base}-2.jpg`, `/photos/people/${base}-3.jpg`];
  if (
    !fs.existsSync(path.join(PEOPLE_DIR, `${base}-2.jpg`))
    || !fs.existsSync(path.join(PEOPLE_DIR, `${base}-3.jpg`))
  ) {
    continue;
  }
  await query(
    'UPDATE profiles SET photos = ? WHERE user_id = ?',
    [JSON.stringify([photos[0], second, third]), row.user_id],
  );
  updated += 1;
}

console.log(`[galerie] ${updated} profil(s) passés à 3 photos.`);
await pool.end();
