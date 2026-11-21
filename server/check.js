import { initDb, query, pool } from './db.js';

async function check() {
  const version = await query('SELECT current_database() AS database, version() AS version');
  await initDb();
  const tables = await query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name`,
  );
  const counts = await query(
    `SELECT
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM profiles) AS profiles,
       (SELECT COUNT(*) FROM conversations) AS conversations,
       (SELECT COUNT(*) FROM meets) AS meets`,
  );
  console.log(`[db] connecté à ${version.rows[0].database}`);
  console.log(`[db] ${version.rows[0].version.split(',')[0]}`);
  console.log(`[db] ${tables.rows.length} tables : ${tables.rows.map((r) => r.table_name).join(', ')}`);
  console.log('[db] lignes', counts.rows[0]);
}

check()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('[db] échec', err);
    await pool.end().catch(() => {});
    process.exit(1);
  });
