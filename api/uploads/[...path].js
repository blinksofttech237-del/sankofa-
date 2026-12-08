import fs from 'node:fs';
import path from 'node:path';
import { UPLOAD_DIR } from '../../server/db.js';

const TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

export default function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Méthode non autorisée.' });
    return;
  }
  const segments = Array.isArray(req.query.path) ? req.query.path : [req.query.path].filter(Boolean);
  let relative;
  try {
    relative = segments.map((part) => decodeURIComponent(String(part))).join('/');
  } catch {
    res.status(400).json({ error: 'Chemin invalide.' });
    return;
  }
  const target = path.resolve(UPLOAD_DIR, relative);
  if (target !== UPLOAD_DIR && !target.startsWith(`${UPLOAD_DIR}${path.sep}`)) {
    res.status(404).json({ error: 'Fichier introuvable.' });
    return;
  }
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    res.status(404).json({ error: 'Fichier introuvable.' });
    return;
  }
  res.setHeader('Content-Type', TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  if (req.method === 'HEAD') {
    res.status(200).end();
    return;
  }
  fs.createReadStream(target).pipe(res);
}
