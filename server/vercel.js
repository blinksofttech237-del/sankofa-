import { app, ensureServerReady } from './index.js';

let initialized = null;

export async function vercelHandler(req, res) {
  if (!initialized) initialized = ensureServerReady();
  await initialized;
  return app(req, res);
}
