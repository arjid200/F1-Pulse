/**
 * F1 Pulse — app.js v5.0
 *
 * Animations:
 *   1. 5-Red-Lights "Lights Out" launch gantry + final-hour mini gantry
 *   2. Flip / roll digit transitions on the countdown
 *   3. Animated team-colored points bars relative to P1
 *   4. Pull-to-refresh with F1 telemetry spinner
 *   5. Interactive card press & smooth tab transitions
 *   6. Live session progress bar
 *
 * Features:
 *   1. Full Driver & Constructor standings (Top 5 / Full Grid toggle)
 *   2. Full Season Calendar with filters & tap-to-preview weekend schedule
 *   3. Last Race Podium card + slide-up Full Results drawer
 *   4. Gap-to-Leader & expandable driver/team season stats
 *   5. Favorite Driver/Team highlight + ambient glow tinting
 *   7. Offline localStorage cache + Local / Track / UTC timezone switcher
 */

'use strict';

/* ═══════════════════════════════════════════
   Constants & Endpoints
   ═══════════════════════════════════════════ */
const BASE       = 'https://api.jolpi.ca/ergast/f1';
const HEADERS    = { 'Accept': 'application/json' };
const TIMEOUT_MS = 12_000;
const CACHE_KEY     = 'f1pulse_cache_v1';
const FAV_KEY       = 'f1pulse_fav_v1';
const TZ_KEY        = 'f1pulse_tz_mode_v1';
const REMIND_KEY    = 'f1pulse_reminders_v1';
const GLASS_KEY     = 'f1pulse_liquid_glass_v1';

const URLS = {
  next:           `${BASE}/current/next.json`,
  last:           `${BASE}/current/last.json`,
  lastResults:    `${BASE}/current/last/results.json`,
  lastQualifying: `${BASE}/current/last/qualifying.json`,
  standings:      `${BASE}/current/driverStandings.json`,
  constructors:   `${BASE}/current/constructorStandings.json`,
  calendar:       `${BASE}/current.json`,
};

/* ═══════════════════════════════════════════
   Team Colours & Circuit Track Timezones
   ═══════════════════════════════════════════ */
const TEAM_COLOURS = {
  'mercedes':        '#27F4D2',
  'red bull':        '#3671C6',
  'ferrari':         '#E80020',
  'mclaren':         '#FF8000',
  'aston martin':    '#229971',
  'alpine':          '#FF87BC',
  'williams':        '#64C4FF',
  'haas':            '#B6BABD',
  'kick sauber':     '#52E252',
  'sauber':          '#52E252',
  'alfa romeo':      '#52E252',
  'audi':            '#D00000',
  'rb':              '#6692FF',
  'alphatauri':      '#6692FF',
  'racing bulls':    '#6692FF',
  'visa cash app rb':'#6692FF',
  'cadillac':        '#CC0000',
};

const CIRCUIT_TIMEZONES = {
  albert_park:   'Australia/Melbourne',
  shanghai:      'Asia/Shanghai',
  suzuka:        'Asia/Tokyo',
  bahrain:       'Asia/Bahrain',
  jeddah:        'Asia/Riyadh',
  miami:         'America/New_York',
  imola:         'Europe/Rome',
  monaco:        'Europe/Monaco',
  catalunya:     'Europe/Madrid',
  villeneuve:    'America/Toronto',
  red_bull_ring: 'Europe/Vienna',
  silverstone:   'Europe/London',
  spa:           'Europe/Brussels',
  hungaroring:   'Europe/Budapest',
  zandvoort:     'Europe/Amsterdam',
  monza:         'Europe/Rome',
  baku:          'Asia/Baku',
  marina_bay:    'Asia/Singapore',
  americas:      'America/Chicago',
  rodriguez:     'America/Mexico_City',
  interlagos:    'America/Sao_Paulo',
  vegas:         'America/Los_Angeles',
  losail:        'Asia/Qatar',
  yas_marina:    'Asia/Dubai',
};

function teamColour(name) {
  if (!name) return null;
  const lc = String(name).toLowerCase();
  for (const [k, v] of Object.entries(TEAM_COLOURS)) {
    if (lc.includes(k)) return v;
  }
  return null;
}

/* ═══════════════════════════════════════════
   App State
   ═══════════════════════════════════════════ */
const state = {
  race: null,
  isNextRace: true,
  drivers: [],
  constructors: [],
  calendar: [],
  lastResultsRace: null,
  lastQualifyingRace: null,
  drawerResultsTab: 'race',
  titleFightSeries: [],
  standingsMode: 'drivers',
  showAllStandings: false,
  scheduleFilter: 'all',
  tzMode: localStorage.getItem(TZ_KEY) || 'local', // 'local' | 'track' | 'utc'
  favorite: loadFavorite(),
  reminders: loadReminders(),
  liquidGlass: localStorage.getItem(GLASS_KEY) === '1',
  usedCache: false,
};

/* ═══════════════════════════════════════════
   DOM & Security Utilities
   ═══════════════════════════════════════════ */
const $   = id => document.getElementById(id);
const pad = n  => String(n).padStart(2, '0');

const show = el => el && el.classList.remove('hidden');
const hide = el => el && el.classList.add('hidden');

function escHTML(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hexToRgba(hex, alpha) {
  const clean = String(hex || '').replace('#', '');
  if (clean.length !== 6) return `rgba(255, 24, 1, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/* ═══════════════════════════════════════════
   Motion Helpers (Framer Motion / Anime.js style)
   ═══════════════════════════════════════════ */
function moveSlidingIndicator(containerEl, indicatorEl, activeEl) {
  if (!containerEl || !indicatorEl || !activeEl) return;
  const w = activeEl.offsetWidth;
  if (!w) return;
  const x = activeEl.offsetLeft - 3;
  indicatorEl.style.width = `${w}px`;
  indicatorEl.style.transform = `translateX(${Math.max(0, x)}px)`;
}

function moveNavIndicator(activeBtn) {
  const nav = $('bottom-nav');
  const ind = $('nav-indicator');
  if (!nav || !ind || !activeBtn || !activeBtn.offsetWidth) return;
  ind.style.width = `${activeBtn.offsetWidth}px`;
  ind.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
}

function syncAllIndicators() {
  moveSlidingIndicator($('standings-seg'), $('seg-indicator'), document.querySelector('#standings-seg .seg-btn.active'));
  moveSlidingIndicator($('schedule-filters'), $('filter-indicator'), document.querySelector('#schedule-filters .filter-pill.active'));
  moveNavIndicator(document.querySelector('#bottom-nav .nav-item.active'));
}

function animateCountUp(el, targetVal, duration = 620) {
  if (!el) return;
  const end = Number(targetVal);
  if (isNaN(end) || typeof requestAnimationFrame !== 'function') {
    el.textContent = String(targetVal);
    return;
  }
  const start = performance.now();
  function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
    el.textContent = String(Math.round(end * eased));
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function staggerAnimate(elements, { delayStep = 40, duration = 360, y = 12 } = {}) {
  elements.forEach((el, i) => {
    if (typeof el.animate !== 'function') return;
    el.animate(
      [
        { opacity: 0, transform: `translateY(${y}px) scale(0.98)` },
        { opacity: 1, transform: 'translateY(0) scale(1)' }
      ],
      {
        duration,
        delay: Math.min(i, 12) * delayStep,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'both',
      }
    );
  });
}

/* ═══════════════════════════════════════════
   Feature 8: Haptic Feedback (Capacitor + Web)
   ═══════════════════════════════════════════ */
function triggerHaptic(style = 'LIGHT') {
  try {
    const haptics = window.Capacitor?.Plugins?.Haptics;
    if (haptics?.impact) {
      haptics.impact({ style });
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(style === 'HEAVY' ? 24 : style === 'MEDIUM' ? 16 : 10);
    }
  } catch {}
}

/* ═══════════════════════════════════════════
   Feature 7: Reminders & Toast Notifications
   ═══════════════════════════════════════════ */
let _toastTimer = null;

function showToast(msg) {
  const el = $('app-toast');
  if (!el) return;
  el.textContent = msg;
  show(el);
  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => hide(el), 2800);
}

function loadReminders() {
  try {
    return JSON.parse(localStorage.getItem(REMIND_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveReminders() {
  try {
    localStorage.setItem(REMIND_KEY, JSON.stringify(state.reminders));
  } catch {}
}

async function toggleSessionReminder(key, label, isoStr) {
  triggerHaptic('MEDIUM');
  const existing = state.reminders[key];
  const localNotifications = window.Capacitor?.Plugins?.LocalNotifications;

  if (existing) {
    delete state.reminders[key];
    saveReminders();
    if (localNotifications?.cancel) {
      try { await localNotifications.cancel({ notifications: [{ id: existing.id }] }); } catch {}
    }
    showToast(`Reminder removed for ${label}`);
    if (state.race) renderRace(state.race, state.isNextRace);
    return;
  }

  const fireMs = new Date(isoStr).getTime() - 15 * 60 * 1000;
  if (fireMs <= Date.now()) {
    showToast(`${label} starts in less than 15m`);
    return;
  }

  const notifId = Math.abs(key.split('').reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0)) % 999999;

  if (localNotifications?.schedule) {
    try {
      await localNotifications.requestPermissions();
      await localNotifications.schedule({
        notifications: [{
          id: notifId,
          title: `F1 Pulse · ${label} in 15m`,
          body: `${state.race?.raceName ?? 'Session'} starts in 15 minutes!`,
          schedule: { at: new Date(fireMs) },
        }],
      });
    } catch {}
  } else if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    try { await Notification.requestPermission(); } catch {}
  }

  state.reminders[key] = { id: notifId, label, isoStr };
  saveReminders();
  showToast(`Reminder set · 15m before ${label}`);
  if (state.race) renderRace(state.race, state.isNextRace);
}

/* ═══════════════════════════════════════════
   Offline Cache Layer (localStorage)
   ═══════════════════════════════════════════ */
function readCacheStore() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeCacheEntry(key, data) {
  try {
    const store = readCacheStore();
    store[key] = { ts: Date.now(), data };
    localStorage.setItem(CACHE_KEY, JSON.stringify(store));
  } catch {}
}

function readCacheEntry(key) {
  const store = readCacheStore();
  return store[key]?.data ?? null;
}

async function apiFetch(url, cacheKey, { bypassCache = false, ms = TIMEOUT_MS } = {}) {
  const ctrl = new AbortController();
  const tid  = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: HEADERS });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (cacheKey) writeCacheEntry(cacheKey, json);
    return { data: json, fromCache: false };
  } catch (err) {
    if (!bypassCache && cacheKey) {
      const cached = readCacheEntry(cacheKey);
      if (cached) {
        state.usedCache = true;
        return { data: cached, fromCache: true };
      }
    }
    throw err;
  } finally {
    clearTimeout(tid);
  }
}

/* ═══════════════════════════════════════════
   Timezone & Localization Engine
   ═══════════════════════════════════════════ */
function getDeviceTimeZone() {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && resolved !== 'UTC') return resolved;
  } catch {}
  return new Date().getTimezoneOffset() === -330 ? 'Asia/Kolkata' : 'UTC';
}

const DEVICE_TZ = getDeviceTimeZone();

function getTrackTimeZone(race) {
  const cid = race?.Circuit?.circuitId;
  return (cid && CIRCUIT_TIMEZONES[cid]) || DEVICE_TZ;
}

function getActiveTimeZone(raceOverride = state.race) {
  if (state.tzMode === 'utc') return 'UTC';
  if (state.tzMode === 'track') return getTrackTimeZone(raceOverride);
  return DEVICE_TZ;
}

function getTimeZoneCode(date, tz) {
  if (tz === 'UTC') return 'UTC';
  if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'IST';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'short',
    }).formatToParts(date);
    const p = parts.find(x => x.type === 'timeZoneName');
    if (p && p.value) {
      if (/GMT\+5:30/i.test(p.value)) return 'IST';
      return p.value;
    }
  } catch {}
  return tz || 'UTC';
}

function normalizeToUTC(dateStr, timeStr) {
  if (!dateStr) return null;
  if (!timeStr) return `${dateStr}T00:00:00Z`;
  const cleanTime = timeStr.trim();
  if (/Z|[+-]\d{2}:\d{2}$/i.test(cleanTime)) return `${dateStr}T${cleanTime}`;
  return `${dateStr}T${cleanTime}Z`;
}

function formatSessionDateTime(isoStr, raceOverride = state.race) {
  if (!isoStr) return 'Time TBC';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return 'Time TBC';

  const tz = getActiveTimeZone(raceOverride);
  const tzCode = getTimeZoneCode(d, tz);

  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: tz }).format(d);
  const day     = new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: tz }).format(d);
  const month   = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: tz }).format(d);
  const timeStr = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit', minute: '2-digit', hour12: true, timeZone: tz,
  }).format(d);

  return `${weekday}, ${day} ${month} · ${timeStr} ${tzCode}`;
}

function formatShortDate(isoStr, raceOverride = state.race) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '—';
  const tz = getActiveTimeZone(raceOverride);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', timeZone: tz,
  }).format(d);
}

function formatLongDate(isoStr, raceOverride = state.race) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '—';
  const tz = getActiveTimeZone(raceOverride);
  return d.toLocaleDateString(undefined, {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz,
  });
}

function cycleTimezoneMode() {
  const order = ['local', 'track', 'utc'];
  const nextIdx = (order.indexOf(state.tzMode) + 1) % order.length;
  state.tzMode = order[nextIdx];
  try { localStorage.setItem(TZ_KEY, state.tzMode); } catch {}

  if (state.race) renderRace(state.race, state.isNextRace);
  if (state.calendar.length) renderCalendar();
  updateFooterTimestamp();
}

/* ═══════════════════════════════════════════
   Favorite Driver / Team Highlighting
   ═══════════════════════════════════════════ */
function loadFavorite() {
  try {
    return JSON.parse(localStorage.getItem(FAV_KEY) || 'null');
  } catch {
    return null;
  }
}

function saveFavorite(fav) {
  state.favorite = fav;
  try {
    if (fav) localStorage.setItem(FAV_KEY, JSON.stringify(fav));
    else localStorage.removeItem(FAV_KEY);
  } catch {}
  applyFavoriteTheme();
  renderStandings();
}

function applyLiquidGlass(enabled) {
  if (document.body?.classList) {
    document.body.classList.toggle('liquid-glass', Boolean(enabled));
  }
  const btn = $('glass-toggle');
  if (btn) btn.setAttribute('aria-checked', String(Boolean(enabled)));
  requestAnimationFrame(syncAllIndicators);
}

function toggleLiquidGlass() {
  state.liquidGlass = !state.liquidGlass;
  try { localStorage.setItem(GLASS_KEY, state.liquidGlass ? '1' : '0'); } catch {}
  triggerHaptic('MEDIUM');
  applyLiquidGlass(state.liquidGlass);
  showToast(`Liquid Glass UI · ${state.liquidGlass ? 'ON' : 'OFF'}`);
}

function applyFavoriteTheme() {
  const root = document.documentElement;
  const banner = $('fav-banner');
  const bannerText = $('fav-banner-text');

  if (state.favorite && state.favorite.color) {
    root.style.setProperty('--fav-glow', hexToRgba(state.favorite.color, 0.24));
    if (banner && bannerText) {
      bannerText.textContent = `Highlighting ${state.favorite.name}`;
      show(banner);
    }
  } else {
    root.style.setProperty('--fav-glow', 'rgba(255, 24, 1, 0.25)');
    hide(banner);
  }
}

/* ═══════════════════════════════════════════
   Animation 1: 5-Red-Lights Launch Sequence
   ═══════════════════════════════════════════ */
function runLightsOutIntro() {
  const overlay = $('lights-overlay');
  const pods = document.querySelectorAll('#lights-pods .light-pod');
  const caption = $('lights-caption');
  if (!overlay || !pods.length) return;

  const dismiss = () => overlay.classList.add('lights-out');
  overlay.addEventListener('click', dismiss, { once: true });

  pods.forEach((pod, idx) => {
    setTimeout(() => pod.classList.add('on'), 180 + idx * 240);
  });

  setTimeout(() => {
    pods.forEach(pod => pod.classList.remove('on'));
    if (caption) caption.textContent = 'LIGHTS OUT AND AWAY WE GO!';
    triggerHaptic('MEDIUM');
  }, 1620);

  setTimeout(dismiss, 2050);
}

/* ═══════════════════════════════════════════
   Sync Status Manager
   ═══════════════════════════════════════════ */
function setSyncStatus(status, labelText) {
  const dot   = $('sync-dot');
  const label = $('sync-label');
  if (!dot || !label) return;

  dot.className = 'sync-dot';
  dot.classList.add(status);
  label.textContent = labelText;
}

/* ═══════════════════════════════════════════
   Animation 2: Flip / Roll Countdown Engine
   ═══════════════════════════════════════════ */
let _cdInt = null;
const _prevDigits = { days: null, hours: null, mins: null, secs: null };

function updateFlipDigit(el, key, value) {
  if (!el) return;
  if (_prevDigits[key] !== value) {
    _prevDigits[key] = value;
    el.textContent = value;
    el.classList.remove('flip');
    void el.offsetWidth;
    el.classList.add('flip');
  }
}

function startCountdown(raceISO) {
  if (_cdInt) {
    clearInterval(_cdInt);
    _cdInt = null;
  }

  const target      = new Date(raceISO).getTime();
  const grid        = $('countdown-grid');
  const loader      = $('cd-skeleton');
  const live        = $('race-live');
  const local       = $('cd-local-time');
  const miniGantry  = $('mini-gantry');

  hide(loader);
  hide(live);

  function tick() {
    const now  = Date.now();
    const diff = target - now;

    if (diff <= 0) {
      const raceFinished = diff < -2 * 60 * 60 * 1000;
      clearInterval(_cdInt);
      _cdInt = null;
      hide(grid);
      hide(local);
      hide(miniGantry);

      if (!raceFinished) {
        live.innerHTML = `<span>🏁</span><span>RACE IN PROGRESS</span><span>🏁</span>`;
        setSyncStatus('live', 'RACE LIVE');
      } else {
        live.innerHTML = `<span>🏁</span><span>RACE CONCLUDED</span><span>🏁</span>`;
        setSyncStatus('synced', 'COMPLETED');
      }
      show(live);
      return;
    }

    // Show 5-red-lights mini gantry in the final hour
    if (diff <= 3600 * 1000) show(miniGantry);
    else hide(miniGantry);

    const s = Math.floor(diff / 1000);
    updateFlipDigit($('cd-days'),  'days',  pad(Math.floor(s / 86400)));
    updateFlipDigit($('cd-hours'), 'hours', pad(Math.floor((s % 86400) / 3600)));
    updateFlipDigit($('cd-mins'),  'mins',  pad(Math.floor((s % 3600) / 60)));
    updateFlipDigit($('cd-secs'),  'secs',  pad(s % 60));

    show(grid);
  }

  tick();
  _cdInt = setInterval(tick, 1000);
}

/* ═══════════════════════════════════════════
   Weekend Schedule Builder + Live Progress Bar
   ═══════════════════════════════════════════ */
function buildSessionRows(race) {
  const sessionDefs = [
    { key: 'FirstPractice',    label: 'FP1',          durationHr: 1.0 },
    { key: 'SecondPractice',   label: 'FP2',          durationHr: 1.0 },
    { key: 'ThirdPractice',    label: 'FP3',          durationHr: 1.0 },
    { key: 'SprintQualifying', label: 'Sprint Quali', durationHr: 0.75 },
    { key: 'Sprint',           label: 'Sprint',       durationHr: 1.0 },
    { key: 'Qualifying',       label: 'Qualifying',   durationHr: 1.25 },
    { key: null,               label: 'Grand Prix',   date: race.date, time: race.time, durationHr: 2.0 },
  ];

  const now = Date.now();
  const sessionList = [];
  let anyLive = false;

  sessionDefs.forEach(({ key, label, date: d, time: t, durationHr }) => {
    const src  = key ? race[key] : null;
    const date = src?.date ?? d;
    const time = src?.time ?? t;
    if (!date) return;

    const iso     = normalizeToUTC(date, time);
    const startMs = new Date(iso).getTime();
    const endMs   = startMs + durationHr * 3600 * 1000;
    const isPast  = now > endMs;
    const isLive  = now >= startMs && now <= endMs;
    const isRace  = label === 'Grand Prix';
    const pct     = isLive ? Math.min(100, Math.max(4, Math.round(((now - startMs) / (endMs - startMs)) * 100))) : 0;

    if (isLive) anyLive = true;

    sessionList.push({
      key: `${race.round ?? 'r'}_${label}`,
      label,
      iso,
      startMs,
      isRace,
      isPast,
      isLive,
      pct,
      remindable: (label === 'Qualifying' || label === 'Grand Prix') && !isPast && !isLive,
      localStr: formatSessionDateTime(iso, race),
    });
  });

  sessionList.sort((a, b) => a.startMs - b.startMs);

  let html = '';
  sessionList.forEach((s, idx) => {
    let rowClass = 'session-row';
    if (s.isRace) rowClass += ' session-row--race';
    if (s.isPast) rowClass += ' session-row--past';
    if (s.isLive) rowClass += ' session-row--live';

    const liveBadge = s.isLive ? '<span class="session-live-pill">LIVE NOW</span>' : '';
    const isReminded = Boolean(state.reminders[s.key]);
    const remindBtn = s.remindable
      ? `<button type="button" class="remind-btn${isReminded ? ' active' : ''}" data-rkey="${escHTML(s.key)}" data-rlabel="${escHTML(s.label)}" data-riso="${escHTML(s.iso)}" title="${isReminded ? 'Cancel reminder' : 'Remind 15m before'}">🔔</button>`
      : '';
    const progressBar = s.isLive
      ? `<div class="session-progress" aria-label="Session progress ${s.pct}%">
           <div class="session-progress__fill" style="width:${s.pct}%"></div>
         </div>`
      : '';

    html += `
      <div class="${rowClass}" style="animation-delay:${(idx * 0.045).toFixed(3)}s">
        <div class="session-row__top">
          <div class="session-info">
            <span class="session-label">${escHTML(s.label)}</span>
            ${liveBadge}
          </div>
          <div class="session-actions">
            <span class="session-time">${escHTML(s.localStr)}</span>
            ${remindBtn}
          </div>
        </div>
        ${progressBar}
      </div>`;
  });

  return { html, anyLive };
}

/* ═══════════════════════════════════════════
   Render: Race Card
   ═══════════════════════════════════════════ */
function renderRace(race, isNext) {
  state.race = race;
  state.isNextRace = isNext;
  const raceISO = normalizeToUTC(race.date, race.time);

  $('hdr-country').textContent = race.Circuit?.Location?.country ?? '—';
  $('hdr-circuit').textContent = race.Circuit?.circuitName       ?? '—';

  $('race-label').textContent   = isNext ? 'NEXT RACE' : 'LAST RACE';
  $('race-round').textContent   = `RD ${pad(race.round ?? 0)}`;
  $('race-name').textContent    = (race.raceName ?? '—').toUpperCase();
  $('chip-circuit').textContent = race.Circuit?.circuitName ?? '—';
  $('chip-country').textContent = race.Circuit?.Location?.country ?? '—';

  const schedEl = $('session-schedule');
  const { html, anyLive } = buildSessionRows(race);
  if (schedEl) {
    schedEl.innerHTML = html;
    schedEl.querySelectorAll('.remind-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleSessionReminder(
          btn.getAttribute('data-rkey'),
          btn.getAttribute('data-rlabel'),
          btn.getAttribute('data-riso')
        );
      });
    });
  }

  hide($('race-skeleton'));
  hide($('race-error'));
  show($('race-content'));

  $('cd-local-text').textContent = formatSessionDateTime(raceISO, race);
  $('cd-status').textContent     = formatLongDate(raceISO, race);

  const tzCode = getTimeZoneCode(new Date(raceISO), getActiveTimeZone(race));
  const tzText = $('tz-badge-text');
  const tzModeTag = $('tz-mode-tag');
  if (tzText) tzText.textContent = tzCode;
  if (tzModeTag) tzModeTag.textContent = state.tzMode.toUpperCase();

  const schedTzText = $('sched-tz-text');
  if (schedTzText) schedTzText.textContent = `${tzCode} · ${state.tzMode.toUpperCase()}`;

  const season = race.season ?? '2026';
  if (anyLive) {
    setSyncStatus('live', 'SESSION LIVE');
  } else if (state.usedCache) {
    setSyncStatus('offline', 'CACHED');
  } else {
    setSyncStatus('synced', `${season} · SYNCED`);
  }

  if (isNext) {
    startCountdown(raceISO);
    show($('cd-local-time'));
  } else {
    hide($('cd-skeleton'));
    hide($('countdown-grid'));
    hide($('cd-local-time'));
    hide($('mini-gantry'));
    const b = $('race-live');
    b.innerHTML = `<span>🏁</span><span>SEASON CONCLUDED — ${escHTML(race.season ?? '')}</span><span>🏁</span>`;
    show(b);
  }
}

/* ═══════════════════════════════════════════
   Render: Last Race Podium & Full Results Drawer
   ═══════════════════════════════════════════ */
function renderPodium(race) {
  state.lastResultsRace = race;
  const results = race?.Results ?? [];
  const podiumGrid = $('podium-grid');
  const raceNameEl = $('podium-race-name');
  const btn = $('open-results-btn');

  if (!results.length || !podiumGrid) {
    hide($('podium-skeleton'));
    show($('podium-error'));
    return;
  }

  if (raceNameEl) raceNameEl.textContent = `${race.raceName} · Rd ${pad(race.round ?? 0)}`;
  podiumGrid.innerHTML = '';

  results.slice(0, 3).forEach(r => {
    const accent = teamColour(r.Constructor?.name) ?? 'var(--team-default)';
    const name   = `${r.Driver?.givenName ?? ''} ${r.Driver?.familyName ?? ''}`.trim();
    const team   = r.Constructor?.name ?? '—';
    const time   = r.Time?.time ?? r.status ?? '—';
    const hasFL  = r.FastestLap?.rank === '1';

    const row = document.createElement('div');
    row.className = 'podium-row';
    row.setAttribute('data-pos', r.position);
    row.style.setProperty('--accent', accent);

    row.innerHTML = `
      <span class="podium-medal">P${escHTML(r.position)}</span>
      <div class="podium-driver">
        <div class="podium-driver__name">${escHTML(name)}${hasFL ? '<span class="fl-badge">FL</span>' : ''}</div>
        <div class="podium-driver__team">${escHTML(team)}</div>
      </div>
      <span class="podium-time">${escHTML(time)}</span>`;

    podiumGrid.appendChild(row);
  });

  hide($('podium-skeleton'));
  hide($('podium-error'));
  show(podiumGrid);
  show(btn);
  staggerAnimate(Array.from(podiumGrid.children), { delayStep: 65, duration: 400, y: 14 });
}

function openResultsDrawer() {
  const race = state.lastResultsRace;
  if (!race) return;

  $('drawer-eyebrow').textContent  = `ROUND ${pad(race.round ?? 0)} CLASSIFICATION`;
  $('drawer-title').textContent    = race.raceName ?? 'Race Results';
  $('drawer-subtitle').textContent = `${race.Circuit?.circuitName ?? ''} · ${formatLongDate(normalizeToUTC(race.date, race.time), race)}`;

  renderDrawerResultsContent();
  openDrawer();
}

function renderDrawerResultsContent() {
  const race = state.lastResultsRace;
  const qualiRace = state.lastQualifyingRace;
  const body = $('drawer-body');
  if (!body || !race) return;

  body.innerHTML = '';

  // Race | Qualifying toggle inside drawer
  if (qualiRace?.QualifyingResults?.length) {
    const seg = document.createElement('div');
    seg.className = 'seg-control';
    seg.style.marginBottom = '8px';
    seg.innerHTML = `
      <span class="seg-indicator" id="drawer-seg-ind"></span>
      <button type="button" class="seg-btn${state.drawerResultsTab === 'race' ? ' active' : ''}" data-dtab="race">Race</button>
      <button type="button" class="seg-btn${state.drawerResultsTab === 'quali' ? ' active' : ''}" data-dtab="quali">Qualifying</button>`;
    body.appendChild(seg);

    seg.querySelectorAll('.seg-btn').forEach(b => {
      b.addEventListener('click', () => {
        triggerHaptic('LIGHT');
        state.drawerResultsTab = b.getAttribute('data-dtab');
        renderDrawerResultsContent();
      });
    });
    requestAnimationFrame(() => {
      moveSlidingIndicator(seg, seg.querySelector('#drawer-seg-ind'), seg.querySelector('.seg-btn.active'));
    });
  }

  const rowsWrap = document.createElement('div');
  rowsWrap.style.display = 'flex';
  rowsWrap.style.flexDirection = 'column';
  rowsWrap.style.gap = '8px';

  if (state.drawerResultsTab === 'quali' && qualiRace?.QualifyingResults?.length) {
    qualiRace.QualifyingResults.forEach(q => {
      const accent = teamColour(q.Constructor?.name) ?? 'var(--team-default)';
      const name   = `${q.Driver?.givenName ?? ''} ${q.Driver?.familyName ?? ''}`.trim();
      const team   = q.Constructor?.name ?? '—';
      const best   = q.Q3 || q.Q2 || q.Q1 || 'No Time';

      const div = document.createElement('div');
      div.className = 'result-row';
      div.style.borderLeft = `3px solid ${accent}`;
      div.innerHTML = `
        <span class="result-pos">${escHTML(q.position)}</span>
        <div class="result-info">
          <div class="result-name">${escHTML(name)}</div>
          <div class="result-team">${escHTML(team)}</div>
          <div class="quali-times">
            ${q.Q1 ? `<span class="quali-q">Q1 ${escHTML(q.Q1)}</span>` : ''}
            ${q.Q2 ? `<span class="quali-q">Q2 ${escHTML(q.Q2)}</span>` : ''}
            ${q.Q3 ? `<span class="quali-q">Q3 ${escHTML(q.Q3)}</span>` : ''}
          </div>
        </div>
        <div class="result-meta"><div>${escHTML(best)}</div></div>`;
      rowsWrap.appendChild(div);
    });
  } else {
    (race.Results ?? []).forEach(r => {
      const accent = teamColour(r.Constructor?.name) ?? 'var(--team-default)';
      const name   = `${r.Driver?.givenName ?? ''} ${r.Driver?.familyName ?? ''}`.trim();
      const team   = r.Constructor?.name ?? '—';
      const time   = r.Time?.time ?? r.status ?? '—';
      const pts    = Number(r.points) > 0 ? `+${r.points} pts` : '0 pts';
      const hasFL  = r.FastestLap?.rank === '1';

      const gridPos = Number(r.grid);
      const finPos  = Number(r.position);
      let deltaHtml = '';
      if (gridPos > 0 && finPos > 0) {
        const diff = gridPos - finPos;
        if (diff > 0) deltaHtml = `<span class="delta-badge up">▲ +${diff}</span>`;
        else if (diff < 0) deltaHtml = `<span class="delta-badge down">▼ ${diff}</span>`;
        else deltaHtml = `<span class="delta-badge same">—</span>`;
      }

      const div = document.createElement('div');
      div.className = 'result-row';
      div.style.borderLeft = `3px solid ${accent}`;
      div.innerHTML = `
        <span class="result-pos">${escHTML(r.position)}</span>
        <div class="result-info">
          <div class="result-name">${escHTML(name)}${hasFL ? '<span class="fl-badge">FL</span>' : ''}${deltaHtml}</div>
          <div class="result-team">${escHTML(team)} · Grid P${escHTML(r.grid ?? '—')}</div>
        </div>
        <div class="result-meta">
          <div>${escHTML(time)}</div>
          <div>${escHTML(pts)}</div>
        </div>`;
      rowsWrap.appendChild(div);
    });
  }

  body.appendChild(rowsWrap);
  staggerAnimate(Array.from(rowsWrap.children), { delayStep: 22, duration: 300, y: 10 });
}

/* ═══════════════════════════════════════════
   Render: Standings (Drivers & Constructors)
   ═══════════════════════════════════════════ */
function renderStandings() {
  const list = $('standings-list');
  const toggleBtn = $('standings-toggle-btn');
  const heading = $('standings-heading');
  if (!list) return;

  const isDrivers = state.standingsMode === 'drivers';
  const source = isDrivers ? state.drivers : state.constructors;

  if (heading) heading.textContent = isDrivers ? 'DRIVER STANDINGS' : 'CONSTRUCTOR STANDINGS';

  if (!source.length) {
    hide($('standings-skeleton'));
    hide(list);
    hide(toggleBtn);
    show($('standings-error'));
    return;
  }

  hide($('standings-error'));
  list.innerHTML = '';

  const p1Pts = Math.max(1, Number(source[0]?.points ?? 1));
  const limit = state.showAllStandings ? source.length : 5;
  const visible = source.slice(0, limit);

  visible.forEach((entry, i) => {
    const pts = Number(entry.points ?? 0);
    const gap = i === 0 && entry.position === '1' ? 'LEADER' : `-${p1Pts - pts} pts`;
    const pct = Math.min(100, Math.max(4, Math.round((pts / p1Pts) * 100)));

    let id, title, subtitle, accent, statsHtml, h2hBtnHtml = '', constructorId = '';

    if (isDrivers) {
      id            = entry.Driver?.driverId ?? entry.position;
      title         = `${entry.Driver?.givenName ?? ''} ${entry.Driver?.familyName ?? ''}`.trim();
      subtitle      = entry.Constructors?.[0]?.name ?? '—';
      constructorId = entry.Constructors?.[0]?.constructorId ?? '';
      accent        = teamColour(subtitle) ?? 'var(--team-default)';
      statsHtml = `
        <div class="stat-cell"><span class="stat-cell__lbl">Wins</span><span class="stat-cell__val">${escHTML(entry.wins ?? '0')}</span></div>
        <div class="stat-cell"><span class="stat-cell__lbl">Number</span><span class="stat-cell__val">#${escHTML(entry.Driver?.permanentNumber ?? '—')}</span></div>
        <div class="stat-cell"><span class="stat-cell__lbl">Code</span><span class="stat-cell__val">${escHTML(entry.Driver?.code ?? '—')}</span></div>`;
    } else {
      id            = entry.Constructor?.constructorId ?? entry.position;
      constructorId = id;
      title         = entry.Constructor?.name ?? '—';
      subtitle      = entry.Constructor?.nationality ?? 'Constructor';
      accent        = teamColour(title) ?? 'var(--team-default)';
      h2hBtnHtml    = `<button type="button" class="h2h-btn" data-cid="${escHTML(id)}" data-cname="${escHTML(title)}" title="Compare teammates">H2H</button>`;
      statsHtml = `
        <div class="stat-cell"><span class="stat-cell__lbl">Wins</span><span class="stat-cell__val">${escHTML(entry.wins ?? '0')}</span></div>
        <div class="stat-cell"><span class="stat-cell__lbl">Share</span><span class="stat-cell__val">${pct}%</span></div>
        <div class="stat-cell"><span class="stat-cell__lbl">Origin</span><span class="stat-cell__val">${escHTML(entry.Constructor?.nationality ?? '—')}</span></div>`;
    }

    const isFav = state.favorite && state.favorite.type === state.standingsMode && state.favorite.id === id;

    const li = document.createElement('li');
    li.className = `driver-item${isFav ? ' is-fav' : ''}`;
    li.setAttribute('data-pos', escHTML(entry.position));
    li.style.setProperty('--accent', accent);
    li.style.animationDelay = `${(Math.min(i, 10) * 0.05).toFixed(2)}s`;

    li.innerHTML = `
      <div class="driver-main-row">
        <span class="driver-pos">${escHTML(entry.position)}</span>
        <div class="driver-info">
          <div class="driver-name">${escHTML(title)}</div>
          <div class="driver-team">${escHTML(subtitle)}</div>
        </div>
        ${h2hBtnHtml}
        <button type="button" class="fav-star-btn${isFav ? ' active' : ''}" aria-label="Favorite ${escHTML(title)}" title="Highlight favorite">${isFav ? '★' : '☆'}</button>
        <div class="driver-pts-col">
          <span class="driver-pts-val">${escHTML(entry.points)}</span>
          <span class="driver-pts-gap">${escHTML(gap)}</span>
        </div>
      </div>
      <div class="pts-bar-track"><div class="pts-bar-fill" data-target="${pct}"></div></div>
      <div class="driver-details-wrap"><div class="driver-details">${statsHtml}</div></div>`;

    // Tap row to expand stats
    li.addEventListener('click', (e) => {
      if (e.target.closest('.fav-star-btn') || e.target.closest('.h2h-btn')) return;
      triggerHaptic('LIGHT');
      li.classList.toggle('expanded');
    });

    // Tap H2H button
    const h2hBtn = li.querySelector('.h2h-btn');
    if (h2hBtn) {
      h2hBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerHaptic('LIGHT');
        openTeammateH2H(h2hBtn.getAttribute('data-cid'), h2hBtn.getAttribute('data-cname'));
      });
    }

    // Tap star to toggle favorite
    const starBtn = li.querySelector('.fav-star-btn');
    starBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerHaptic('MEDIUM');
      if (isFav) {
        saveFavorite(null);
      } else {
        saveFavorite({ type: state.standingsMode, id, name: title, color: accent });
      }
    });

    list.appendChild(li);
  });

  hide($('standings-skeleton'));
  show(list);

  // Trigger smooth width animation for points bars + number count-up
  requestAnimationFrame(() => {
    list.querySelectorAll('.pts-bar-fill').forEach(bar => {
      bar.style.width = `${bar.getAttribute('data-target')}%`;
    });
    list.querySelectorAll('.driver-pts-val').forEach((valEl, idx) => {
      const targetPts = visible[idx]?.points ?? '0';
      animateCountUp(valEl, targetPts, 620);
    });
  });

  if (source.length > 5 && toggleBtn) {
    toggleBtn.textContent = state.showAllStandings
      ? 'Show Top 5'
      : `Show Full Grid (${source.length})`;
    show(toggleBtn);
  } else {
    hide(toggleBtn);
  }
}

function openTeammateH2H(constructorId, constructorName) {
  const mates = state.drivers.filter(d => d.Constructors?.[0]?.constructorId === constructorId);
  if (mates.length < 2) {
    showToast(`Not enough teammate data for ${constructorName}`);
    return;
  }

  const a = mates[0];
  const b = mates[1];
  const accent = teamColour(constructorName) ?? '#38BDF8';
  const ptsA = Number(a.points ?? 0);
  const ptsB = Number(b.points ?? 0);
  const total = Math.max(1, ptsA + ptsB);
  const pctA = Math.round((ptsA / total) * 100);
  const pctB = 100 - pctA;

  $('drawer-eyebrow').textContent  = 'TEAMMATE HEAD-TO-HEAD';
  $('drawer-title').textContent    = constructorName;
  $('drawer-subtitle').textContent = `Season Championship Comparison · ${total} Combined Pts`;

  const body = $('drawer-body');
  body.innerHTML = `
    <div class="h2h-split-bar">
      <div class="h2h-split-a" style="width:${pctA}%;background:${accent}"></div>
      <div class="h2h-split-b" style="width:${pctB}%;background:${accent}"></div>
    </div>
    <div class="h2h-grid">
      <div class="h2h-card" style="border-top:2px solid ${accent}">
        <div class="h2h-name">${escHTML(a.Driver?.givenName ?? '')} ${escHTML(a.Driver?.familyName ?? '')}</div>
        <div class="h2h-stat"><span>Position</span><strong>P${escHTML(a.position)}</strong></div>
        <div class="h2h-stat"><span>Points</span><strong>${escHTML(a.points)} (${pctA}%)</strong></div>
        <div class="h2h-stat"><span>Wins</span><strong>${escHTML(a.wins ?? '0')}</strong></div>
        <div class="h2h-stat"><span>Number</span><strong>#${escHTML(a.Driver?.permanentNumber ?? '—')}</strong></div>
      </div>
      <div class="h2h-card" style="border-top:2px solid ${accent}">
        <div class="h2h-name">${escHTML(b.Driver?.givenName ?? '')} ${escHTML(b.Driver?.familyName ?? '')}</div>
        <div class="h2h-stat"><span>Position</span><strong>P${escHTML(b.position)}</strong></div>
        <div class="h2h-stat"><span>Points</span><strong>${escHTML(b.points)} (${pctB}%)</strong></div>
        <div class="h2h-stat"><span>Wins</span><strong>${escHTML(b.wins ?? '0')}</strong></div>
        <div class="h2h-stat"><span>Number</span><strong>#${escHTML(b.Driver?.permanentNumber ?? '—')}</strong></div>
      </div>
    </div>`;

  openDrawer();
  staggerAnimate(Array.from(body.querySelectorAll('.h2h-card')), { delayStep: 60, duration: 340, y: 12 });
}

/* ═══════════════════════════════════════════
   Feature 3: Championship Title Fight SVG Chart
   ═══════════════════════════════════════════ */
async function loadTitleFight(opts) {
  if (!state.drivers.length) return;
  const top4 = state.drivers.slice(0, 4);
  const topIds = top4.map(d => d.Driver?.driverId);
  const maxRound = Math.max(1, state.calendar.length || 22);

  // Sample up to 5 checkpoints across the season
  const rawRounds = [1, Math.round(maxRound * 0.25), Math.round(maxRound * 0.5), Math.round(maxRound * 0.75), maxRound];
  const checkpoints = [...new Set(rawRounds.filter(r => r >= 1 && r <= maxRound))].sort((a, b) => a - b);

  try {
    const responses = await Promise.allSettled(
      checkpoints.map(r => apiFetch(`${BASE}/current/${r}/driverStandings.json`, `tf_r${r}`, opts))
    );

    const pointsMatrix = topIds.map(() => []);
    const validRounds = [];

    responses.forEach((res, idx) => {
      if (res.status !== 'fulfilled') return;
      const list = res.value?.data?.MRData?.StandingsTable?.StandingsLists?.[0];
      if (!list?.DriverStandings?.length) return;
      validRounds.push(Number(list.round || checkpoints[idx]));
      topIds.forEach((did, dIdx) => {
        const found = list.DriverStandings.find(x => x.Driver?.driverId === did);
        pointsMatrix[dIdx].push(Number(found?.points ?? 0));
      });
    });

    if (validRounds.length < 2) return;

    state.titleFightSeries = top4.map((d, i) => ({
      code: d.Driver?.code || d.Driver?.familyName?.slice(0, 3).toUpperCase() || `P${i + 1}`,
      color: teamColour(d.Constructors?.[0]?.name) ?? '#94A3B8',
      points: pointsMatrix[i],
      rounds: validRounds,
    }));

    renderTitleFightChart();
  } catch (e) {
    console.warn('[F1 Pulse] Title fight chart failed:', e.message);
  }
}

function renderTitleFightChart() {
  const card = $('title-fight-card');
  const chartEl = $('title-fight-chart');
  const legendEl = $('title-fight-legend');
  if (!card || !chartEl || !legendEl || !state.titleFightSeries.length) return;

  const series = state.titleFightSeries;
  const W = 320;
  const H = 125;
  const padX = 10;
  const padY = 12;

  const maxPts = Math.max(10, ...series.flatMap(s => s.points));
  const roundsCount = series[0].rounds.length;

  let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`;
  // Subtle horizontal grid lines
  [0.25, 0.5, 0.75, 1].forEach(frac => {
    const y = padY + (H - padY * 2) * (1 - frac);
    svg += `<line x1="${padX}" y1="${y.toFixed(1)}" x2="${W - padX}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 3" />`;
  });

  series.forEach((s, sIdx) => {
    const coords = s.points.map((pts, i) => {
      const x = padX + (i / Math.max(1, roundsCount - 1)) * (W - padX * 2);
      const y = padY + (1 - pts / maxPts) * (H - padY * 2);
      return [x.toFixed(1), y.toFixed(1)];
    });
    const dAttr = coords.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt[0]},${pt[1]}`).join(' ');
    svg += `<path class="tf-line" d="${dAttr}" stroke="${s.color}" style="animation-delay:${(sIdx * 0.12).toFixed(2)}s" />`;
    const last = coords[coords.length - 1];
    svg += `<circle cx="${last[0]}" cy="${last[1]}" r="3.5" fill="${s.color}" />`;
  });

  svg += `</svg>`;
  chartEl.innerHTML = svg;

  legendEl.innerHTML = series.map(s => {
    const latest = s.points[s.points.length - 1] ?? 0;
    return `<span class="tf-pill"><span class="tf-dot" style="background:${s.color}"></span>${escHTML(s.code)} · ${latest}</span>`;
  }).join('');

  const roundsPill = $('title-fight-rounds');
  if (roundsPill) {
    const rList = series[0].rounds;
    roundsPill.textContent = `R${rList[0]} → R${rList[rList.length - 1]}`;
  }

  show(card);
}

/* ═══════════════════════════════════════════
   Render: Season Schedule Calendar
   ═══════════════════════════════════════════ */
function renderCalendar() {
  const container = $('calendar-list');
  if (!container) return;

  if (!state.calendar.length) {
    hide($('schedule-skeleton'));
    show($('schedule-error'));
    return;
  }

  hide($('schedule-error'));
  container.innerHTML = '';

  const now = Date.now();
  const nextRound = state.isNextRace ? String(state.race?.round ?? '') : '';

  const filtered = state.calendar.filter(r => {
    const iso = normalizeToUTC(r.date, r.time);
    const isPast = new Date(iso).getTime() + 2 * 3600 * 1000 < now;
    if (state.scheduleFilter === 'upcoming')  return !isPast;
    if (state.scheduleFilter === 'completed') return isPast;
    return true;
  });

  filtered.forEach(r => {
    const iso = normalizeToUTC(r.date, r.time);
    const isPast = new Date(iso).getTime() + 2 * 3600 * 1000 < now;
    const isNext = r.round === nextRound;
    const hasSprint = Boolean(r.Sprint || r.SprintQualifying);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cal-item${isNext ? ' is-next' : ''}${isPast ? ' is-past' : ''}`;
    btn.innerHTML = `
      <span class="cal-round">R${pad(r.round ?? 0)}</span>
      <div class="cal-info">
        <div class="cal-name">${escHTML(r.raceName)}</div>
        <div class="cal-meta">${escHTML(r.Circuit?.Location?.country ?? '')} · ${escHTML(r.Circuit?.circuitName ?? '')}</div>
      </div>
      <div class="cal-right">
        <span class="cal-date">${escHTML(formatShortDate(iso, r))}</span>
        ${hasSprint ? '<span class="sprint-pill">SPRINT</span>' : ''}
      </div>`;

    btn.addEventListener('click', () => openRacePreviewDrawer(r));
    container.appendChild(btn);
  });

  const season = state.calendar[0]?.season ?? '2026';
  const eyebrow = $('schedule-season-eyebrow');
  if (eyebrow) eyebrow.textContent = `${season} SEASON · ${state.calendar.length} ROUNDS`;

  hide($('schedule-skeleton'));
  show(container);
  staggerAnimate(Array.from(container.children), { delayStep: 28, duration: 340, y: 10 });
}

function openRacePreviewDrawer(race) {
  $('drawer-eyebrow').textContent  = `ROUND ${pad(race.round ?? 0)} WEEKEND`;
  $('drawer-title').textContent    = race.raceName ?? 'Grand Prix';
  $('drawer-subtitle').textContent = `${race.Circuit?.circuitName ?? ''} · ${race.Circuit?.Location?.country ?? ''}`;

  const body = $('drawer-body');
  const { html } = buildSessionRows(race);
  body.innerHTML = `<div class="session-schedule" style="margin-top:0;border-top:none;padding-top:0;">${html}</div>`;
  openDrawer();
  staggerAnimate(Array.from(body.children), { delayStep: 26, duration: 320, y: 10 });
}

/* ═══════════════════════════════════════════
   Drawer & Tab Navigation Controls
   ═══════════════════════════════════════════ */
function openDrawer() {
  const bd = $('drawer-backdrop');
  const dr = $('app-drawer');
  if (bd) bd.classList.remove('closing');
  if (dr) dr.classList.remove('closing');
  show(bd);
  show(dr);
}

function closeDrawer() {
  const bd = $('drawer-backdrop');
  const dr = $('app-drawer');
  if (!dr || dr.classList.contains('hidden')) return;
  if (bd) bd.classList.add('closing');
  dr.classList.add('closing');
  setTimeout(() => {
    hide(bd);
    hide(dr);
    if (bd) bd.classList.remove('closing');
    dr.classList.remove('closing');
  }, 230);
}

const TAB_ORDER = ['pulse', 'standings', 'schedule'];
let _currentTabIdx = 0;

function switchTab(tabName) {
  triggerHaptic('LIGHT');
  const nextIdx = Math.max(0, TAB_ORDER.indexOf(tabName));
  const dirClass = nextIdx > _currentTabIdx ? 'from-right' : (nextIdx < _currentTabIdx ? 'from-left' : '');
  _currentTabIdx = nextIdx;

  document.querySelectorAll('.tab-panel').forEach(p => {
    const isTarget = p.id === `tab-${tabName}`;
    p.classList.remove('from-right', 'from-left');
    p.classList.toggle('active', isTarget);
    if (isTarget && dirClass) p.classList.add(dirClass);
  });
  document.querySelectorAll('.bottom-nav .nav-item').forEach(btn => {
    const active = btn.getAttribute('data-tab') === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
    if (active) moveNavIndicator(btn);
  });
  requestAnimationFrame(syncAllIndicators);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ═══════════════════════════════════════════
   Animation 4: Pull-to-Refresh Telemetry Gesture
   ═══════════════════════════════════════════ */
function setupPullToRefresh() {
  const ptrBar  = $('ptr-bar');
  const ptrText = $('ptr-text');
  if (!ptrBar) return;

  let startY = 0;
  let pulling = false;
  let pullDist = 0;

  window.addEventListener('touchstart', (e) => {
    if (window.scrollY <= 2 && !ptrBar.classList.contains('refreshing')) {
      startY = e.touches[0].clientY;
      pulling = true;
      pullDist = 0;
    }
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!pulling) return;
    const dy = e.touches[0].clientY - startY;
    if (dy > 8 && window.scrollY <= 2) {
      pullDist = Math.min(72, dy * 0.45);
      ptrBar.style.height = `${pullDist}px`;
      ptrBar.classList.add('visible');
      if (ptrText) {
        ptrText.textContent = pullDist >= 48 ? 'Release to sync telemetry' : 'Pull to refresh telemetry';
      }
    }
  }, { passive: true });

  window.addEventListener('touchend', () => {
    if (!pulling) return;
    pulling = false;

    if (pullDist >= 48) {
      triggerHaptic('MEDIUM');
      ptrBar.style.height = '';
      ptrBar.classList.add('refreshing');
      if (ptrText) ptrText.textContent = 'Syncing telemetry…';

      loadAllData({ bypassCache: true }).finally(() => {
        setTimeout(() => {
          ptrBar.classList.remove('refreshing', 'visible');
          ptrBar.style.height = '';
        }, 450);
      });
    } else {
      ptrBar.classList.remove('visible');
      ptrBar.style.height = '';
    }
  });
}

/* ═══════════════════════════════════════════
   Data Fetchers
   ═══════════════════════════════════════════ */
async function loadRace(opts) {
  try {
    const { data } = await apiFetch(URLS.next, 'next', opts);
    const races = data?.MRData?.RaceTable?.Races ?? [];
    if (races.length > 0) { renderRace(races[0], true); return; }
  } catch (e) { console.warn('[F1 Pulse] next.json failed:', e.message); }

  try {
    const { data } = await apiFetch(URLS.last, 'last', opts);
    const races = data?.MRData?.RaceTable?.Races ?? [];
    if (races.length > 0) { renderRace(races[0], false); return; }
  } catch (e) { console.warn('[F1 Pulse] last.json failed:', e.message); }

  hide($('race-skeleton'));
  hide($('cd-skeleton'));
  show($('race-error'));
  setSyncStatus('offline', 'OFFLINE');
}

async function loadLastResults(opts) {
  try {
    const { data } = await apiFetch(URLS.lastResults, 'lastResults', opts);
    const races = data?.MRData?.RaceTable?.Races ?? [];
    if (races.length > 0) renderPodium(races[0]);
    else throw new Error('Empty results');
  } catch (e) {
    console.warn('[F1 Pulse] lastResults failed:', e.message);
    if ($('podium-race-name')) $('podium-race-name').textContent = 'Unavailable';
    hide($('podium-skeleton'));
    show($('podium-error'));
  }
}

async function loadLastQualifying(opts) {
  try {
    const { data } = await apiFetch(URLS.lastQualifying, 'lastQualifying', opts);
    const races = data?.MRData?.RaceTable?.Races ?? [];
    if (races.length > 0) state.lastQualifyingRace = races[0];
  } catch (e) {
    console.warn('[F1 Pulse] lastQualifying failed:', e.message);
  }
}

async function loadDriverStandings(opts) {
  try {
    const { data } = await apiFetch(URLS.standings, 'driverStandings', opts);
    const lists = data?.MRData?.StandingsTable?.StandingsLists ?? [];
    state.drivers = lists[0]?.DriverStandings ?? [];
  } catch (e) {
    console.warn('[F1 Pulse] driverStandings failed:', e.message);
  }
}

async function loadConstructorStandings(opts) {
  try {
    const { data } = await apiFetch(URLS.constructors, 'constructorStandings', opts);
    const lists = data?.MRData?.StandingsTable?.StandingsLists ?? [];
    state.constructors = lists[0]?.ConstructorStandings ?? [];
  } catch (e) {
    console.warn('[F1 Pulse] constructorStandings failed:', e.message);
  }
}

async function loadCalendar(opts) {
  try {
    const { data } = await apiFetch(URLS.calendar, 'calendar', opts);
    state.calendar = data?.MRData?.RaceTable?.Races ?? [];
    renderCalendar();
  } catch (e) {
    console.warn('[F1 Pulse] calendar failed:', e.message);
    hide($('schedule-skeleton'));
    show($('schedule-error'));
  }
}

function updateFooterTimestamp() {
  const tz = getActiveTimeZone(state.race);
  const tzCode = getTimeZoneCode(new Date(), tz);
  const ts = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit', minute: '2-digit', hour12: true, timeZone: tz,
  }).format(new Date());

  const footerTs = $('footer-ts');
  if (footerTs) {
    footerTs.textContent = state.usedCache
      ? `Cached · ${ts} ${tzCode}`
      : `Updated ${ts} ${tzCode}`;
    footerTs.title = `Active timezone: ${tz}`;
  }
}

async function loadAllData(opts = {}) {
  state.usedCache = false;
  setSyncStatus('connecting', 'SYNCING…');

  await Promise.allSettled([
    loadRace(opts),
    loadLastResults(opts),
    loadLastQualifying(opts),
    loadDriverStandings(opts),
    loadConstructorStandings(opts),
    loadCalendar(opts),
  ]);

  renderStandings();
  loadTitleFight(opts);
  updateFooterTimestamp();
}

/* ═══════════════════════════════════════════
   Event Wiring & Boot
   ═══════════════════════════════════════════ */
function bindEvents() {
  document.querySelectorAll('.bottom-nav .nav-item').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
  });

  document.querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.standingsMode = btn.getAttribute('data-mode');
      state.showAllStandings = false;
      document.querySelectorAll('.seg-btn').forEach(b => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      moveSlidingIndicator($('standings-seg'), $('seg-indicator'), btn);
      renderStandings();
    });
  });

  $('standings-toggle-btn')?.addEventListener('click', () => {
    state.showAllStandings = !state.showAllStandings;
    renderStandings();
  });

  $('fav-clear-btn')?.addEventListener('click', () => saveFavorite(null));

  document.querySelectorAll('#schedule-filters .filter-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.scheduleFilter = btn.getAttribute('data-filter');
      document.querySelectorAll('#schedule-filters .filter-pill').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
      moveSlidingIndicator($('schedule-filters'), $('filter-indicator'), btn);
      renderCalendar();
    });
  });

  document.querySelectorAll('.tz-switcher').forEach(btn => {
    btn.addEventListener('click', cycleTimezoneMode);
  });

  $('open-results-btn')?.addEventListener('click', openResultsDrawer);
  $('drawer-close')?.addEventListener('click', closeDrawer);
  $('drawer-backdrop')?.addEventListener('click', closeDrawer);
  $('glass-toggle')?.addEventListener('click', toggleLiquidGlass);
}

function init() {
  applyLiquidGlass(state.liquidGlass);
  applyFavoriteTheme();
  bindEvents();
  setupPullToRefresh();
  runLightsOutIntro();
  loadAllData();
  requestAnimationFrame(syncAllIndicators);
  window.addEventListener('resize', syncAllIndicators);
}

document.readyState === 'loading'
  ? document.addEventListener('DOMContentLoaded', init)
  : init();
