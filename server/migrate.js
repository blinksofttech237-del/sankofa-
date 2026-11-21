import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { initDb, query, transaction, pool } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SQLITE_PATH = path.resolve(__dirname, '../data/sankofa.db');

const TABLES = [
  'users',
  'profiles',
  'likes',
  'passes',
  'matches',
  'conversations',
  'messages',
  'notifications',
  'reports',
  'blocks',
  'billing',
  'meets',
];

const COLUMNS = {
  users: ['id', 'email', 'password_hash', 'plan', 'plan_months', 'plan_expires', 'auto_renew', 'incognito', 'notif_prefs', 'created_at', 'last_seen'],
  profiles: ['user_id', 'first_name', 'gender', 'seeking', 'birthdate', 'country', 'city', 'origin_country', 'headline', 'bio', 'profession', 'education', 'height_cm', 'languages', 'interests', 'religion', 'children', 'smoking', 'drinking', 'relationship_goal', 'avatar', 'photos', 'verified', 'online', 'last_active', 'pref_age_min', 'pref_age_max', 'pref_countries', 'created_at', 'updated_at'],
  likes: ['id', 'from_user', 'to_user', 'kind', 'created_at'],
  passes: ['from_user', 'to_user', 'created_at'],
  matches: ['id', 'user_a', 'user_b', 'created_at'],
  conversations: ['id', 'user_a', 'user_b', 'created_at', 'last_message_at'],
  messages: ['id', 'conversation_id', 'sender_id', 'body', 'created_at', 'read_at'],
  notifications: ['id', 'user_id', 'type', 'title', 'body', 'link', 'read_at', 'created_at'],
  reports: ['id', 'reporter_id', 'reported_id', 'reason', 'details', 'created_at'],
  blocks: ['blocker_id', 'blocked_id', 'created_at'],
  billing: ['id', 'user_id', 'plan', 'months', 'amount', 'currency', 'status', 'created_at'],
  meets: ['id', 'conversation_id', 'user_a', 'user_b', 'proposed_by', 'status', 'created_at', 'decided_at'],
};

const IDENTITY_TABLES = [
  'users',
  'likes',
  'matches',
  'conversations',
  'messages',
  'notifications',
  'reports',
  'billing',
  'meets',
];

async function syncSequences() {
  for (const table of IDENTITY_TABLES) {
    await query(
      `SELECT setval(
         pg_get_serial_sequence('${table}', 'id'),
         COALESCE((SELECT MAX(id) FROM ${table}), 1),
         EXISTS (SELECT 1 FROM ${table})
       )`,
    );
  }
}

async function migrate() {
  if (!fs.existsSync(SQLITE_PATH)) {
    throw new Error(`Base SQLite introuvable : ${SQLITE_PATH}. Utilisez « npm run seed » pour créer les données directement dans Supabase.`);
  }

  await initDb();
  const source = new DatabaseSync(SQLITE_PATH, { readOnly: true });
  const counts = {};

  await query(
    `TRUNCATE TABLE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`,
  );

  await transaction(async (tx) => {
    for (const table of TABLES) {
      const columns = COLUMNS[table];
      const rows = source.prepare(`SELECT ${columns.join(', ')} FROM ${table}`).all();
      counts[table] = rows.length;
      for (const row of rows) {
        const values = columns.map((column) => {
          const value = row[column];
          return value === undefined ? null : value;
        });
        await tx.run(
          `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
          ...values,
        );
      }
    }
  });

  await syncSequences();
  source.close();

  console.log('[migrate] données copiées depuis SQLite :');
  for (const [table, count] of Object.entries(counts)) {
    console.log(`  - ${table}: ${count}`);
  }
  console.log('[migrate] terminé.');
}

migrate()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('[migrate] échec', err);
    await pool.end().catch(() => {});
    process.exit(1);
  });
