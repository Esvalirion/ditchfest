// The fest room: the DITCHFEST club room the in-game plugin shows and joins.
// Nadeo gives a recreated room a new id, so it lives in the database
// (settings 'fest_room', migration 012) and an admin changes it in /admin —
// no plugin release, no redeploy. Unset, or before migration 012, it is the
// first pair of config PLUGIN_ROOMS.
const { pool } = require('../db');
const { PLUGIN_ROOMS } = require('../config');

const KEY = 'fest_room';
const CACHE_MS = 30_000;
let cached = null; // { value: { club, room }, at }

/** { club, room } of the fest room. Cached 30 s: room-maps polls it. */
async function getFestRoom() {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  let value = PLUGIN_ROOMS[0];
  try {
    const { rows } = await pool.query('SELECT value FROM settings WHERE key = $1', [KEY]);
    if (rows.length && isRoomPair(rows[0].value)) value = { club: rows[0].value.club, room: rows[0].value.room };
  } catch (e) {
    // 42P01 = no settings table yet (migration 012 not applied): config default.
    if (e.code !== '42P01') throw e;
  }
  cached = { value, at: Date.now() };
  return value;
}

async function setFestRoom({ club, room }, accountId) {
  await pool.query(
    `INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [KEY, JSON.stringify({ club, room }), accountId]
  );
  cached = null;
}

function isRoomPair(v) {
  return v && Number.isInteger(v.club) && v.club > 0 && Number.isInteger(v.room) && v.room > 0;
}

module.exports = { getFestRoom, setFestRoom, isRoomPair };
