const { Router } = require('express');
const { requireAdmin } = require('../middleware/auth');
const { getFestRoom, setFestRoom, isRoomPair } = require('../services/festRoom');
const { getRoom } = require('../services/room');

const router = Router();

// GET /api/admin/fest-room -> { club, room, name, isRunning }. Admin-only.
// name/isRunning come from Nadeo through tm-api; null when it's unreachable,
// so the ids still show.
router.get('/admin/fest-room', requireAdmin, async (_req, res) => {
  const fest = await getFestRoom();
  res.json({ ...fest, ...(await describeRoom(fest)) });
});

// POST /api/admin/fest-room { club, room } — set the room the in-game plugin
// shows and joins. Checked through tm-api first, so a typo can't point every
// player at a room that doesn't exist.
router.post('/admin/fest-room', requireAdmin, async (req, res) => {
  const pair = { club: Number(req.body?.club), room: Number(req.body?.room) };
  if (!isRoomPair(pair)) return res.status(400).json({ error: 'bad_ids' });
  const info = await describeRoom(pair);
  if (info.name == null) return res.status(404).json({ error: 'room_not_found' });
  try {
    await setFestRoom(pair, req.accountId);
  } catch (e) {
    if (e.code === '42P01') return res.status(503).json({ error: 'settings_not_migrated' });
    throw e;
  }
  res.json({ ...pair, ...info });
});

async function describeRoom(pair) {
  try {
    const room = await getRoom(pair);
    return { name: room.name || '', isRunning: !!room.running };
  } catch (e) {
    console.error('[admin/fest-room]', String(e));
    return { name: null, isRunning: null };
  }
}

module.exports = router;
