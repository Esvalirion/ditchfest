<!-- One map: thumbnail/author/edition, external links (trackmania.io leaderboard,
     Trackmania Exchange when the map is listed there), the top 5 times from
     trackmania.io, and the Ditchfest rating (vote count + your own toggle).
     Route is /map/:mapUid — this is where MapRow's map name links now,
     instead of redirecting straight to trackmania.io. -->
<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, RouterLink } from 'vue-router';
import { api } from '../utils/api';
import { track } from '../utils/analytics';
import { playInGameUrl, PLAY_HINT } from '../utils/playInGame';
import { copyText } from '../utils/clipboard';
import { useSessionStore } from '../stores/session';
import { showVoters, hideVoters, invalidateVoters } from '../utils/votersPopover';
import { useParallax } from '../utils/parallax';
import StyleTags from '../components/StyleTags.vue';

const route = useRoute();
const session = useSessionStore();

const state = ref('loading'); // 'loading' | 'not-found' | 'error' | 'ready'
const map = ref(null);
const votePending = ref(false);
const idCopied = ref(false);
let idCopiedTimer = null;

// TMX id when the live lookup found the map, the map UID otherwise (not on TMX
// or TMX unreachable) — every map gets a copy button.
const hasTmxId = computed(() => !!(map.value && map.value.tmxUrl && map.value.tmxId != null));

async function copyId() {
  const text = hasTmxId.value ? String(map.value.tmxId) : map.value.mapUid;
  if (!(await copyText(text))) return;
  idCopied.value = true;
  track(hasTmxId.value ? 'copy-tmx-id' : 'copy-map-uid');
  clearTimeout(idCopiedTimer);
  idCopiedTimer = setTimeout(() => (idCopied.value = false), 1500);
}

// The map card uses the thumbnail as a drifting parallax background, same idea
// as the latest-edition panel on the home page. mapCard anchors the cursor math.
const mapCard = ref(null);
const handleCardMove = useParallax(() => mapCard.value);

// Admin co-author editor state. coauthorDraft is a newline-separated list of
// accountIds; seeded from map.coauthors on every load so the admin always
// edits the current set. saveCoauthors replaces the whole set server-side.
const coauthorDraft = ref('');
const savingCoauthors = ref(false);
const coauthorMsg = ref('');
const coauthorErr = ref(false);

function formatTime(ms) {
  if (ms == null) return '—';
  const total = Math.round(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

async function load(mapUid) {
  state.value = 'loading';
  map.value = null;

  if (!mapUid) {
    state.value = 'error';
    return;
  }

  try {
    const data = await api('/api/map/' + encodeURIComponent(mapUid));
    map.value = data;
    state.value = 'ready';
    document.title = 'Ditchfest ' + (data.name || 'Map');
    // Seed the co-author editor from the current set (empty when none).
    coauthorDraft.value = (data.coauthors || []).map((c) => c.accountId).join('\n');
    coauthorMsg.value = '';
    coauthorErr.value = false;
  } catch (e) {
    state.value = e.status === 404 ? 'not-found' : 'error';
  }
}

async function saveCoauthors() {
  if (!map.value) return;
  // Split on any whitespace, dedup, drop empties — the server does the same,
  // but doing it here keeps the UI honest about what it's about to send.
  const accountIds = [
    ...new Set(
      coauthorDraft.value
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean)
    ),
  ];
  savingCoauthors.value = true;
  coauthorErr.value = false;
  coauthorMsg.value = 'Saving…';
  try {
    await api('/api/map/' + encodeURIComponent(map.value.mapUid) + '/coauthors', {
      body: { accountIds },
    });
    coauthorMsg.value = 'Saved.';
    await load(map.value.mapUid);
  } catch (e) {
    coauthorErr.value = true;
    if (e.status === 401) {
      session.sessionExpired();
      coauthorMsg.value = 'Session expired.';
    } else {
      coauthorMsg.value = 'Failed to save co-authors.';
    }
  } finally {
    savingCoauthors.value = false;
  }
}

async function toggleVote() {
  if (!session.isLoggedIn) {
    session.login();
    return;
  }
  const value = !map.value.voted;
  votePending.value = true;
  try {
    const data = await api('/api/vote', { body: { mapUid: map.value.mapUid, value } });
    map.value.votes = data.votes;
    map.value.voted = data.voted;
    track('vote', { value: data.voted ? 'on' : 'off', source: 'map' });
    invalidateVoters(map.value.mapUid);
  } catch (e) {
    if (e.status === 401) session.sessionExpired();
  } finally {
    votePending.value = false;
  }
}

watch(() => route.params.mapUid, load, { immediate: true });
</script>

<template>
  <div id="map-root">
    <p v-if="state === 'loading'" class="subtitle">Loading…</p>

    <template v-else-if="state === 'not-found' || state === 'error'">
      <p class="subtitle">
        {{ state === 'not-found' ? 'No such map.' : 'Failed to load this map. Try again later.' }}
      </p>
      <p class="subtitle">
        <RouterLink class="back-link" :to="{ name: 'maps' }">← Back to Maps</RouterLink>
      </p>
    </template>

    <template v-else-if="map">
      <div
        class="map-card"
        ref="mapCard"
        :class="{ 'has-hero': map.thumbnailUrl }"
        @mousemove="handleCardMove"
      >
        <div
          v-if="map.thumbnailUrl"
          class="parallax-hero"
          :style="{ backgroundImage: `url(${map.thumbnailUrl})` }"
          aria-hidden="true"
        ></div>
        <div v-if="map.thumbnailUrl" class="map-card-scrim" aria-hidden="true"></div>
        <div class="map-card-body">
        <div class="map-card-headline">
        <h1 class="map-card-name">{{ map.name }}</h1>
        <div class="map-card-meta">
          <RouterLink v-if="map.authorAccountId" :to="{ name: 'mapper', params: { id: map.authorAccountId } }">
            {{ map.authorName || 'Unknown mapper' }}
          </RouterLink>
          <span v-else>{{ map.authorName || 'Unknown mapper' }}</span>
          <template v-for="(co, i) in map.coauthors" :key="co.accountId">
            <span class="map-card-coauthors-sep">{{ i === 0 ? ' & ' : ', ' }}</span>
            <RouterLink :to="{ name: 'mapper', params: { id: co.accountId } }">
              {{ co.name || co.accountId }}
            </RouterLink>
          </template>
          <span class="map-card-dot">·</span>
          <span>{{ map.editionName }}</span>
        </div>
        <StyleTags
          v-if="map.style || map.tags?.length || map.onTmx === false"
          class="map-card-tags"
          :style="map.style"
          :tags="map.tags"
          :on-tmx="map.onTmx"
        />
        </div>

        <div class="map-card-foot">
        <div class="map-links">
          <a
            class="map-link-btn map-link-btn-play"
            :href="playInGameUrl(map.mapUid)"
            :title="PLAY_HINT"
            @click="track('map-play')"
          >▶ Play in game</a>
          <a
            class="map-link-btn"
            :href="map.downloadUrl"
            download
            title="Download the .Map.Gbx file"
            @click="track('map-download')"
          >⬇ Download</a>
          <!-- TMX id when the live TMX lookup found the map (same condition as
               the Trackmania Exchange link below), the map UID otherwise. -->
          <button
            type="button"
            class="map-link-btn"
            :class="{ 'map-link-btn-ok': idCopied }"
            :title="hasTmxId ? `Copy TMX ID (${map.tmxId})` : `Copy map UID (${map.mapUid})`"
            @click="copyId"
          >{{ idCopied ? '✓ Copied' : hasTmxId ? `Copy TMX ID · ${map.tmxId}` : 'Copy UID' }}</button>
          <a class="map-link-btn" :href="map.tmioUrl" target="_blank" rel="noopener">Trackmania.io</a>
          <a v-if="map.tmxUrl" class="map-link-btn" :href="map.tmxUrl" target="_blank" rel="noopener">Trackmania Exchange</a>
          <!-- Confirmed absence → link to the community list where the map can
               be picked up for upload; a plain non-link pill stays for the
               "TMX unreachable" case (tmxUrl null while onTmx is not false). -->
          <RouterLink
            v-else-if="map.onTmx === false"
            class="map-link-btn map-link-btn-disabled map-link-btn-link"
            :to="{ name: 'missing-tmx' }"
            title="See all maps missing from TMX"
          >Not on TMX</RouterLink>
          <span v-else class="map-link-btn map-link-btn-disabled">Not on TMX</span>
        </div>

        <div v-if="session.isAdmin" class="coauthors-admin">
          <label class="coauthors-admin-label">Co-authors (accountIds, one per line)</label>
          <textarea
            v-model="coauthorDraft"
            class="coauthors-admin-input"
            rows="3"
            placeholder="one accountId per line&#10;(leave empty to clear)"
            :disabled="savingCoauthors"
          />
          <button class="coauthors-admin-btn" :disabled="savingCoauthors" @click="saveCoauthors">
            {{ savingCoauthors ? 'Saving…' : 'Save co-authors' }}
          </button>
          <div v-if="coauthorMsg" class="coauthors-admin-msg" :class="{ 'coauthors-admin-err': coauthorErr }">
            {{ coauthorMsg }}
          </div>
        </div>
        </div>
        </div>
      </div>

      <h2 class="map-section">Ditchfest rating</h2>
      <div class="map-rating">
        <button
          class="vote-btn"
          :class="{ voted: map.voted }"
          :disabled="votePending"
          @click="toggleVote"
          @mouseenter="showVoters($event.currentTarget, map.mapUid, map.votes)"
          @mouseleave="hideVoters"
        >{{ map.voted ? '✓' : '+' }} {{ map.votes }}</button>
        <span class="map-rating-label">{{ map.votes === 1 ? 'vote' : 'votes' }}</span>
      </div>

      <h2 class="map-section">Top 5 times</h2>
      <p v-if="!map.leaderboard.length" class="ach-empty">No leaderboard data available.</p>
      <table v-else class="map-leaderboard">
        <tbody>
          <tr v-for="row in map.leaderboard" :key="row.position">
            <td class="lb-position">#{{ row.position }}</td>
            <td class="lb-name">{{ row.name || 'Unknown' }}</td>
            <td class="lb-time">{{ formatTime(row.time) }}</td>
          </tr>
        </tbody>
      </table>

      <p class="subtitle">
        <RouterLink class="back-link" :to="{ name: 'maps' }">← Back to Maps</RouterLink>
      </p>
    </template>
  </div>
</template>

<style scoped>
#map-root {
  max-width: 820px;
  margin: 0 auto;
}

.map-card {
  position: relative;
  overflow: hidden;
  padding: 24px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background-color: var(--color-overlay-2);
  box-shadow: var(--shadow-card);
  text-align: center;
}

/* With a hero image, lean on it for the card background (same as the home
 * page's latest panel) and give it banner height so the thumbnail has room
 * to breathe instead of hugging the text. Without one, the overlay background
 * above shows and the card stays content-sized.
 *
 * min-height must exceed the body's natural height to actually open up the
 * banner — otherwise the content already fills the card and the value is a
 * no-op. 680px comfortably clears the headline + tags + links block. The
 * admin co-author form adds more, but it sits below and just grows the card
 * past the min — which is fine, the banner simply gets taller. */
.map-card.has-hero {
  min-height: 680px;
  display: flex;
  flex-direction: column;
  background-color: var(--color-bg-elevated);
}

/* The hero backdrop is .parallax-hero (base.css) — shared drift treatment
 * with the home/mapper cards. No brightness filter here: the scrim gradient
 * below does the darkening toward the bottom, where the text lives. */

/* Gradient scrim: darkened at BOTH ends (top and bottom) where the text
 * lives, lighter in the middle so the thumbnail still reads. The bottom stays
 * fully opaque so the name/meta/links/admin form sit on a solid field;
 * the top is strongly tinted too so the card's top edge reads as a card.
 * On top of this, the body itself carries a translucent plaque (see
 * .map-card-body-plaque) as a second guarantee against bright photo patches. */
.map-card-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to bottom,
    color-mix(in srgb, var(--color-bg-elevated) 70%, transparent) 0%,
    color-mix(in srgb, var(--color-bg-elevated) 35%, transparent) 35%,
    color-mix(in srgb, var(--color-bg-elevated) 55%, transparent) 70%,
    var(--color-bg-elevated) 100%
  );
  z-index: 0;
  pointer-events: none;
}

.map-card-body {
  position: relative;
  z-index: 1;
}

/* With a hero image the card is a flex column (see .has-hero): make the body a
 * flex column too so the headline (name/authors/tags) sticks to the top and
 * the foot (links + admin form) sticks to the bottom. Without a hero this is a
 * no-op, the body flows normally. */
.map-card.has-hero .map-card-body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
}

/* Foot (links + admin co-author form) pushed to the bottom of the banner. */
.map-card.has-hero .map-card-foot {
  margin-top: auto;
}

.map-card-name {
  margin: 16px 0 0 0;
  color: var(--color-text-bright);
  font-size: 1.6rem;
  overflow-wrap: anywhere;
}

.map-card-meta {
  margin-top: 8px;
  color: var(--color-text-muted);
  font-size: 0.9rem;
}

.map-card-meta a {
  color: var(--color-text-muted);
}

.map-card-meta a:hover {
  color: var(--color-text-bright);
}

/* Translucent plaque behind the name + meta + tags: a second guarantee that
 * the text stays legible on bright patches of the hero photo (the gradient
 * scrim is the first). align-self: center keeps the plaque centered within the
 * flex column instead of stretching full-width. Only with a hero. */
.map-card.has-hero .map-card-headline {
  align-self: center;
  max-width: 90%;
  padding: 12px 18px;
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-bg-elevated) 45%, transparent);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
}

.map-card.has-hero .map-card-name {
  margin-top: 0;
}

.map-card-dot {
  margin: 0 6px;
}

.map-card-tags {
  margin-top: 12px;
  justify-content: center;
}

.map-links {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 20px;
}

.map-link-btn {
  display: inline-block;
  padding: 8px 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-bg);
  color: var(--color-text-bright);
  font-size: 0.9rem;
  text-decoration: none;
  transition: border var(--transition-fast), background var(--transition-fast);
}

.map-link-btn:hover {
  border: 1px solid var(--color-text-bright);
  background: var(--color-bg);
}

@media (pointer: coarse) {
  .map-link-btn {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
}

button.map-link-btn {
  font-family: inherit;
  line-height: inherit;
  cursor: pointer;
}

.map-link-btn-ok,
.map-link-btn-ok:hover {
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.map-link-btn-play {
  border-color: var(--color-text-bright);
  font-weight: 600;
}

.map-link-btn-disabled {
  color: var(--color-text-faintest);
  cursor: default;
}

.map-link-btn-disabled:hover {
  border: 1px solid var(--color-border);
  background: none;
}

/* Confirmed-absent variant: still visually quiet, but a real link to
   /missing-tmx. Later in the file than the -disabled:hover rule above so
   the same-specificity hover wins. */
.map-link-btn-link {
  cursor: pointer;
}

.map-link-btn-link:hover {
  color: var(--color-text-muted);
  border: 1px solid var(--color-border);
  background: none;
}

.map-section {
  color: var(--color-text-muted);
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin: 32px 0 0 0;
}

.map-rating {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
}

.map-rating-label {
  color: var(--color-text-dim);
  font-size: 0.9rem;
}

/* .vote-btn lives in base.css (shared with MapRow). */

.map-leaderboard {
  width: 100%;
  margin-top: 16px;
  border: 1px solid var(--color-border-soft);
  border-radius: var(--radius-md);
  background-color: var(--color-overlay-1);
  border-collapse: collapse;
  overflow: hidden;
}

.map-leaderboard td {
  padding: 10px 16px;
  border-bottom: 1px solid var(--color-border-hairline);
}

.map-leaderboard tr:last-child td {
  border-bottom: none;
}

.lb-position {
  color: var(--color-text-dim);
  width: 48px;
}

.lb-name {
  color: var(--color-text-bright);
}

.lb-time {
  color: var(--color-text-dim);
  text-align: right;
  font-family: var(--font-family-mono);
}

.map-card-coauthors-sep {
  margin-left: 4px;
  color: var(--color-text-faintest);
}

/* Admin co-author editor — inline block inside the map card, shown only for
   admins. Styled to match the rest of the card, not the separate admin pages. */
.coauthors-admin {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--color-border-hairline);
  text-align: left;
}

.coauthors-admin-label {
  display: block;
  color: var(--color-text-muted);
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 8px;
}

.coauthors-admin-input {
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  background: var(--color-bg);
  color: var(--color-text-bright);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-family: var(--font-family-mono);
  font-size: 0.85rem;
  resize: vertical;
}

.coauthors-admin-input:focus {
  outline: none;
  border-color: var(--color-text-bright);
}

.coauthors-admin-btn {
  margin-top: 10px;
  padding: 6px 14px;
  background: var(--color-bg);
  color: var(--color-text-bright);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-size: 0.85rem;
  cursor: pointer;
  transition: border var(--transition-fast), background var(--transition-fast);
}

.coauthors-admin-btn:hover:not(:disabled) {
  border-color: var(--color-text-bright);
}

.coauthors-admin-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.coauthors-admin-msg {
  margin-top: 8px;
  color: var(--color-text-dim);
  font-size: 0.85rem;
}

.coauthors-admin-err {
  color: var(--color-danger);
}
</style>
