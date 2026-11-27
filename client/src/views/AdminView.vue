<!-- Ported from admin.html + js/admin.js. Add and remove admins by Ubisoft
     account ID. Reachable only from your own account page, and every action
     is gated server-side (the API answers 403 to non-admins) — this page
     checks first purely so it can show a clean message instead of a broken
     list. -->
<script setup>
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import { api } from '../utils/api';
import { useSessionStore } from '../stores/session';

const session = useSessionStore();

const state = ref('loading'); // 'unauthenticated' | 'loading' | 'forbidden' | 'error' | 'ready'
const admins = ref([]);

const newAccountId = ref('');
const adding = ref(false);
const addMsg = ref('');
const addError = ref(false);

// Fest room: the DITCHFEST club room the in-game plugin shows and joins.
// Nadeo gives a recreated room a new id; changing it here needs no plugin
// release (server: services/festRoom.js).
const festRoom = ref(null); // { club, room, name, isRunning }
const festClub = ref('');
const festRoomId = ref('');
const savingFest = ref(false);
const festMsg = ref('');
const festError = ref(false);

async function loadFestRoom() {
  try {
    festRoom.value = await api('/api/admin/fest-room');
    festClub.value = String(festRoom.value.club);
    festRoomId.value = String(festRoom.value.room);
  } catch (e) {
    festError.value = true;
    festMsg.value = 'Could not load the fest room.';
  }
}

function festErrorText(e) {
  switch (e.message) {
    case 'bad_ids':
      return 'Club and room must be positive numbers.';
    case 'room_not_found':
      return 'Nadeo has no such room (or tm-api is down). Nothing changed.';
    case 'settings_not_migrated':
      return 'Database migration 012 is not applied yet.';
    default:
      return 'Error: ' + e.message;
  }
}

async function saveFestRoom() {
  savingFest.value = true;
  festError.value = false;
  festMsg.value = 'Checking the room…';
  try {
    festRoom.value = await api('/api/admin/fest-room', {
      body: { club: Number(festClub.value), room: Number(festRoomId.value) },
    });
    festMsg.value = 'Saved. The plugin picks it up within a minute.';
  } catch (e) {
    festError.value = true;
    festMsg.value = festErrorText(e);
  } finally {
    savingFest.value = false;
  }
}

async function load() {
  if (!session.isLoggedIn) {
    state.value = 'unauthenticated';
    return;
  }
  state.value = 'loading';
  try {
    const data = await api('/api/admins');
    admins.value = data.admins || [];
    state.value = 'ready';
    loadFestRoom();
  } catch (e) {
    if (e.status === 403) state.value = 'forbidden';
    else if (e.status === 401) session.sessionExpired();
    else state.value = 'error';
  }
}

function errorText(e) {
  switch (e.message) {
    case 'unknown_account':
      return 'No Trackmania account with that ID was found.';
    case 'missing_accountId':
      return 'Enter an account ID.';
    case 'lookup_failed':
      return 'Could not verify the account. Try again.';
    case 'forbidden':
      return 'Access denied.';
    default:
      return 'Error: ' + e.message;
  }
}

async function addAdmin() {
  const accountId = newAccountId.value.trim();
  if (!accountId) return;

  adding.value = true;
  addError.value = false;
  addMsg.value = 'Adding…';

  try {
    await api('/api/admins', { body: { accountId } });
    newAccountId.value = '';
    addMsg.value = '';
    await load(); // re-read the list rather than patch it locally
  } catch (e) {
    addError.value = true;
    addMsg.value = errorText(e);
  } finally {
    adding.value = false;
  }
}

async function removeAdmin(admin) {
  admin._removing = true;
  try {
    await api('/api/admins/remove', { body: { accountId: admin.accountId } });
    await load();
  } catch (e) {
    admin._removing = false;
  }
}

load();
</script>

<template>
  <div id="admin-root">
    <h1 class="visually-hidden">Admin</h1>
    <p v-if="state === 'unauthenticated'" class="subtitle">Log in to access the admin panel.</p>
    <p v-else-if="state === 'loading'" class="subtitle">Loading…</p>
    <p v-else-if="state === 'forbidden'" class="subtitle">Access denied — admins only.</p>
    <p v-else-if="state === 'error'" class="subtitle">Failed to load. Try again later.</p>

    <template v-else-if="state === 'ready'">
      <div class="admin-nav-link">
        <RouterLink :to="{ name: 'admin-campaigns' }">Manage campaigns →</RouterLink>
        <RouterLink :to="{ name: 'admin-links' }">Linked accounts →</RouterLink>
      </div>

      <div class="admin-card">
        <label class="admin-label">Fest room for the in-game plugin (club ID, room ID)</label>
        <div class="admin-add">
          <input
            v-model="festClub"
            type="text"
            inputmode="numeric"
            class="admin-input"
            placeholder="club, e.g. 52818"
            aria-label="Club ID"
            @keydown.enter="saveFestRoom"
          />
          <input
            v-model="festRoomId"
            type="text"
            inputmode="numeric"
            class="admin-input"
            placeholder="room, e.g. 316252"
            aria-label="Room ID"
            @keydown.enter="saveFestRoom"
          />
          <button class="auth-btn" :disabled="savingFest" @click="saveFestRoom">Save</button>
        </div>
        <div v-if="festRoom" class="fest-room-now">
          Now: {{ festRoom.name ?? '(name unavailable)' }} · {{ festRoom.club }}/{{ festRoom.room }}
          <template v-if="festRoom.isRunning != null"> · {{ festRoom.isRunning ? 'running' : 'asleep' }}</template>
        </div>
        <div class="admin-msg" :class="{ 'admin-err': festError }">{{ festMsg }}</div>
      </div>

      <div class="admin-card">
        <label class="admin-label">Add admin by Ubisoft account ID</label>
        <div class="admin-add">
          <input
            v-model="newAccountId"
            type="text"
            class="admin-input"
            placeholder="e.g. 9963810c-63ef-42d7-acd5-56c132c22b06"
            @keydown.enter="addAdmin"
          />
          <button class="auth-btn" :disabled="adding" @click="addAdmin">Add</button>
        </div>
        <div class="admin-msg" :class="{ 'admin-err': addError }">{{ addMsg }}</div>
      </div>

      <div class="admin-list">
        <div v-for="a in admins" :key="a.accountId" class="admin-row">
          <div class="admin-info">
            <div class="admin-name">{{ a.displayName || 'Unknown' }}{{ a.isRoot ? ' (owner)' : '' }}</div>
            <div class="admin-id">{{ a.accountId }}</div>
          </div>
          <!-- The root admin comes from a Worker var and cannot be removed here. -->
          <button
            v-if="!a.isRoot"
            class="auth-btn admin-remove"
            :disabled="a._removing"
            @click="removeAdmin(a)"
          >Remove</button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* .admin-card / .admin-label / .admin-input / .admin-msg / .admin-err /
   .admin-info / .admin-name / .admin-id / .admin-remove live in base.css
   (shared with AdminLinksView). Only this page's layout bits are local. */

.admin-nav-link {
  max-width: 640px;
  margin: 0 auto 16px auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.admin-nav-link a {
  color: var(--color-text-muted);
  font-size: 0.9rem;
}

.admin-add {
  display: flex;
  gap: 8px;
}

/* Stretch inside the .admin-add flex row (the base class is width-agnostic). */
.admin-input {
  flex: 1;
  min-width: 0;
}

.fest-room-now {
  margin-top: 10px;
  font-size: 0.85rem;
  color: var(--color-text-muted);
}

.admin-list {
  max-width: 640px;
  margin: 0 auto;
}

.admin-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  margin-bottom: 8px;
  background-color: var(--color-overlay-1);
}
</style>
