// Shared state, Supabase client, data loading and small helpers.
const cfg = window.BRAVE_CONFIG || {};
export const sb = window.supabase.createClient(cfg.url, cfg.key, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'brave-auth' }
});
export const KID_DOMAIN = 'kids.brave-family.app';
export const APP_VERSION = '3.8 · 4 Dec';

export const state = {
  session: null,
  profile: null,
  family: null,
  d: null,           // loaded family data
  tab: null,
  ui: {},            // per-screen UI state (selected tabs, etc.)
  modal: null,       // { kind, ...props }
  toast: null
};

let renderFn = () => {};
export function setRenderer(fn) { renderFn = fn; }
export function render() { renderFn(); }

// ───────── helpers ─────────
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function P() { return state.family?.parent_label || 'Mom'; }
export function fillP(t) { return String(t ?? '').replaceAll('{P}', P()); }
export function kid() { return state.family?.child_name || 'Taym'; }
export function ymd(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
export function today() { return ymd(); }
export function addDays(dateStr, n) { const d = new Date(dateStr + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); }
export function mondayOf(dateStr = today()) {
  const d = new Date(dateStr + 'T12:00:00'); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return ymd(d);
}
export function localDay(ts) { return ymd(new Date(ts)); }
export function dayName(dateStr, style = 'short') { return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-GB', { weekday: style }); }
export function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
export function sum(arr, f = x => x) { return arr.reduce((a, x) => a + f(x), 0); }
export function uid() { return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2); }

export function toast(msg) {
  state.toast = msg; render();
  clearTimeout(toast._t); toast._t = setTimeout(() => { state.toast = null; render(); }, 2800);
}
export function openModal(kind, props = {}) { state.modal = { kind, ...props }; render(); }
export function closeModal() { state.modal = null; render(); }

export async function run(promise, okMsg) {
  const res = await promise;
  if (res && res.error) { toast(friendly(res.error.message)); throw res.error; }
  if (okMsg) toast(okMsg);
  return res;
}
export function friendly(m = '') {
  if (/Not enough points/i.test(m)) return 'Not enough points yet. Keep going!';
  if (/already taken this week/i.test(m)) return 'You already got this weekly prize. It comes back on Monday!';
  if (/Invalid login/i.test(m)) return 'Wrong username/email or password.';
  if (/already registered|already used/i.test(m)) return 'That login already exists.';
  if (/Password should be/i.test(m)) return 'Password needs at least 6 characters.';
  if (/Email not confirmed/i.test(m)) return 'Email not confirmed yet. Check your inbox, or ask to switch off email confirmation in Supabase.';
  return m || 'Something went wrong. Try again.';
}

// ───────── data ─────────
export async function loadProfile() {
  const { data: { session } } = await sb.auth.getSession();
  state.session = session;
  if (!session) { state.profile = null; state.family = null; state.d = null; return; }
  const { data: prof } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  state.profile = prof || null;
  if (prof) {
    const { data: fam } = await sb.from('families').select('*').eq('id', prof.family_id).single();
    state.family = fam;
  }
}

export async function loadAll() {
  if (!state.profile) return;
  const parent = state.profile.role === 'parent';
  const since = addDays(today(), -62);
  const q = (t, f = x => x) => f(sb.from(t).select('*'));
  const jobs = {
    family: sb.from('families').select('*').eq('id', state.profile.family_id).single(),
    profiles: q('profiles'),
    ladders: q('ladders', x => x.order('sort')),
    steps: q('ladder_steps', x => x.order('position')),
    missions: q('missions', x => x.order('sort')),
    logs: q('mission_logs', x => x.gte('log_date', since)),
    attempts: q('brave_attempts', x => x.gte('attempt_date', since).order('created_at')),
    attendance: q('attendance', x => x.gte('day', since)),
    events: q('point_events', x => x.gte('created_at', since + 'T00:00:00').order('created_at', { ascending: false })),
    balance: q('points_balance'),
    calm: q('calm_uses', x => x.gte('created_at', since + 'T00:00:00')),
    rewards: q('rewards', x => x.order('sort')),
    redemptions: q('redemptions', x => x.order('created_at', { ascending: false }).limit(50)),
    gifts: q('gifts', x => x.order('created_at')),
    secrets: q('gift_secrets'),
    wishes: q('wishes', x => x.order('created_at')),
    hearts: q('hearts', x => x.gte('created_at', addDays(today(), -1) + 'T00:00:00').order('created_at')),
    meals: q('meals', x => x.gte('day', since)),
    activity: q('activity', x => x.order('created_at', { ascending: false }).limit(80)),
    study: q('study_tasks', x => x.gte('day', since)),
    focus: q('focus_sessions', x => x.gte('started_at', since + 'T00:00:00').order('started_at')),
    packs: q('study_packs', x => x.order('created_at', { ascending: false }).limit(80)),
    cards: q('study_cards', x => x.order('sort').limit(3000)),
    quizzes: q('quiz_attempts', x => x.gte('created_at', since + 'T00:00:00').order('created_at')),
    memos: q('memo_texts', x => x.order('created_at', { ascending: false }).limit(50)),
    memoRecs: q('memo_recordings', x => x.order('created_at', { ascending: false }).limit(60))
  };
  if (parent) {
    jobs.accommodations = q('accommodations', x => x.order('sort'));
    jobs.worries = q('worries', x => x.order('created_at', { ascending: false }).limit(50));
    jobs.weights = q('weights', x => x.order('day'));
  }
  const keys = Object.keys(jobs);
  const results = await Promise.all(keys.map(k => jobs[k]));
  const d = {};
  keys.forEach((k, i) => { d[k] = results[i].data || (k === 'family' ? null : []); });
  state.family = d.family || state.family;
  d.balance = d.balance?.[0]?.balance ?? 0;
  d.accommodations = d.accommodations || [];
  d.worries = d.worries || [];
  d.weights = d.weights || [];
  d.meals = d.meals || [];
  d.activity = d.activity || [];
  d.study = d.study || [];
  d.focus = d.focus || [];
  d.packs = d.packs || []; d.cards = d.cards || []; d.quizzes = d.quizzes || []; d.memos = d.memos || []; d.memoRecs = d.memoRecs || [];
  state.d = d;
}

let reloadTimer = null;
export function scheduleReload() {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(async () => { await loadAll(); render(); }, 400);
}
let channel = null;
export function subscribe() {
  if (channel) sb.removeChannel(channel);
  channel = sb.channel('family-' + state.profile.family_id);
  ['point_events', 'brave_attempts', 'attendance', 'mission_logs', 'hearts', 'gifts', 'redemptions', 'calm_uses', 'wishes', 'ladders', 'meals', 'activity', 'study_tasks', 'focus_sessions', 'study_packs', 'study_cards', 'quiz_attempts', 'memo_texts', 'memo_recordings']
    .forEach(t => channel.on('postgres_changes', { event: '*', schema: 'public', table: t }, scheduleReload));
  channel.subscribe();
}
export function unsubscribe() { if (channel) { sb.removeChannel(channel); channel = null; } }

// ───────── derived data ─────────
export function ladder(key) { return state.d.ladders.find(l => l.id === key) || state.d.ladders.find(l => l.kind === key && !l.archived); }
export function paths() { return state.d.ladders.filter(l => !l.archived).sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title)); }
export function summitFor(l) {
  if (!l) return null;
  return state.d.gifts.filter(g => g.kind === 'summit' && g.status !== 'given' && (g.ladder_id === l.id || (!g.ladder_id && l.kind === 'school'))).slice(-1)[0] || null;
}
export function stepsOf(l) { return l ? state.d.steps.filter(s => s.ladder_id === l.id).sort((a, b) => a.position - b.position) : []; }
export function currentStep(l) { return stepsOf(l).find(s => s.position === l.current_position) || null; }
export function attemptsOf(step) { return step ? state.d.attempts.filter(a => a.step_id === step.id) : []; }
export function todaysAttempt(step) {
  const t = today();
  const list = attemptsOf(step).filter(a => a.attempt_date === t);
  return list[list.length - 1] || null;
}
export function readiness(step) {
  const rated = attemptsOf(step).filter(a => a.fear_before != null && a.result !== 'not');
  const last = rated.slice(-3).map(a => a.fear_before);
  const lowDays = last.filter(f => f <= 3).length;
  return { last, ready: last.length >= 2 && lowDays >= 2 && last[last.length - 1] <= 3, doneCount: attemptsOf(step).filter(a => a.result === 'done').length };
}
export function mystery() { return state.d.gifts.filter(g => g.kind === 'mystery' && g.status !== 'given').slice(-1)[0] || null; }
export function summit() { const s = state.d.gifts.filter(g => g.kind === 'summit'); return s.filter(g => g.status !== 'given').slice(-1)[0] || s.slice(-1)[0] || null; }
export function secretFor(g) { return g ? state.d.secrets.find(s => s.gift_id === g.id) : null; }
export function eventsOn(dateStr) { return state.d.events.filter(e => localDay(e.created_at) === dateStr); }
export function earnedOn(dateStr) { return sum(eventsOn(dateStr).filter(e => e.points > 0), e => e.points); }
export const OFF_REASONS = [['Public holiday', '🏖️'], ['School closed', '🏫'], ['Sick', '🤒'], ['Family reason', '👪']];
export const offIcon = r => (OFF_REASONS.find(([n]) => n === r) || [0, '📝'])[1];
export function attendanceOn(dateStr) { return state.d.attendance.find(a => a.day === dateStr) || null; }
export function logsFor(mission, dateStr = today()) { return state.d.logs.filter(l => l.mission_id === mission.id && l.log_date === dateStr); }
export function routineMissions(part) { return state.d.missions.filter(m => m.kind === 'routine' && m.active && (!part || (m.part || 'morning') === part)); }
export const PARTS = [['morning', 'Morning routine'], ['evening', 'Evening routine'], ['bedtime', 'Bedtime routine']];
export const isWeekend = d => { const w = new Date(d + 'T12:00:00').getDay(); return w === 0 || w === 6; };
export const isSchoolDay = d => !isWeekend(d);
// Does this routine step apply on this day? School-only morning steps need a school day today;
// school-only evening/bedtime steps ("for tomorrow") need a school day tomorrow.
export function appliesOn(m, d) {
  if (!m.school_only) return true;
  return (m.part || 'morning') === 'morning' ? isSchoolDay(d) : isSchoolDay(addDays(d, 1));
}
const DEFAULT_TIMES = { morning: ['05:00', '11:30'], evening: ['15:00', '20:30'], bedtime: ['19:00', '23:59'] };
export function partTimes(part) { const t = state.family?.routine_times || {}; return t[part] || DEFAULT_TIMES[part]; }
const hm = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
const nowMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
// Can Taym tick this step right now? Returns { open, date, note }
export function stepWindow(m) {
  if (m.timing === 'next_morning') {
    const [a, b] = partTimes('morning');
    const open = nowMin() >= hm(a) && nowMin() <= hm(b);
    return { open, date: addDays(today(), -1), note: open ? 'For last night' : `Tick it tomorrow morning (from ${a})` };
  }
  const [a, b] = partTimes(m.part || 'morning');
  const n = nowMin();
  if (n < hm(a)) return { open: false, date: today(), note: `Opens at ${a}` };
  if (n > hm(b)) return { open: false, date: today(), note: `Closed at ${b}` };
  return { open: true, date: today(), note: '' };
}
export function currentPart() { const h = new Date().getHours(); return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 19 ? 'evening' : 'bedtime'; }
export function behaviourMissions() { return state.d.missions.filter(m => m.kind === 'behaviour' && m.active); }
// Weekly prizes can be taken once per week (Mon–Sun). Declined requests don't count.
export function takenThisWeek(r) {
  if (r.tier !== 'weekly') return false;
  const mon = mondayOf(today());
  return state.d.redemptions.some(x => x.reward_id === r.id && ['claimed', 'approved', 'used'].includes(x.status) && localDay(x.created_at) >= mon);
}
export function childProfile() { return state.d.profiles.find(p => p.role === 'child') || null; }
export function heartsToday() { const t = today(); return state.d.hearts.filter(h => localDay(h.created_at) === t); }
export function schoolStreak() {
  // consecutive weekdays (latest first) marked 'went'
  // days off with a reason (holiday, school closed…) are skipped: they don't break the streak
  const days = state.d.attendance.filter(a => a.status !== 'off' && new Date(a.day + 'T12:00:00').getDay() % 6 !== 0).sort((a, b) => b.day.localeCompare(a.day));
  let n = 0; for (const a of days) { if (a.status === 'went') n++; else break; } return n;
}

// A wish link: only real web addresses (http/https), shown as a tappable link that wraps inside its box.
export function cleanUrl(v) {
  v = (v || '').trim(); if (!v) return '';
  if (!/^https?:\/\//i.test(v) && /^[\w-]+(\.[\w-]+)+/.test(v)) v = 'https://' + v;
  try { const u = new URL(v); return /^https?:$/.test(u.protocol) && !/\s/.test(v) ? u.href : null; } catch { return null; }
}
export function wishLink(w, size = 'small') {
  if (!w.url) return '';
  let host = w.url; try { host = new URL(w.url).hostname.replace(/^www\./, ''); } catch {}
  return `<a class="${size} bold wish-link" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">🔗 ${esc(host)}<span class="tiny muted" style="display:block;font-weight:600">${esc(w.url)}</span></a>`;
}

// Read aloud. iPhones load their voice list late, so warm it up and never assume a voice is missing
// just because the list is still empty. Only suggest adding a voice when the phone truly has none for that language.
let voices = [];
try { const load = () => { voices = speechSynthesis.getVoices() || []; }; load(); speechSynthesis.addEventListener?.('voiceschanged', load); } catch {}
let voiceTipShown = false;
export function speak(text, lang, rate = 0.9, cb = {}) {
  try {
    if (!window.speechSynthesis) return toast('Reading aloud is not available on this phone');
    speechSynthesis.cancel();
    if (!voices.length) voices = speechSynthesis.getVoices() || [];
    const base = lang.slice(0, 2).toLowerCase();
    const match = voices.filter(v => (v.lang || '').toLowerCase().replace('_', '-').startsWith(base));
    const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = rate;
    const best = match.find(v => /enhanced|premium|natural/i.test(v.name)) || match.find(v => v.localService) || match[0];
    if (best) u.voice = best;
    else if (voices.length && !voiceTipShown) { voiceTipShown = true; toast(base === 'ar' ? 'No Arabic voice found. iPhone: Settings → Accessibility → Read & Speak (or Spoken Content) → Voices → Arabic.' : 'Tip: add a voice for this language in your phone settings.'); }
    u.onstart = () => cb.onstart?.(); u.onend = u.onerror = () => cb.onend?.();
    speechSynthesis.speak(u);
  } catch { toast('Reading aloud is not available on this phone'); cb.onend?.(); }
}
