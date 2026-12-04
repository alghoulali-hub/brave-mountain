// Learn by heart: a text split into small parts, learned step by step with vanishing words,
// friendly word meanings, chain practice, spaced review, full recital and recordings for Dad.
import { speak, sb, state, esc, P, today, addDays, localDay, render, toast, run, loadAll } from './core.js';
import { ic } from './icons.js';
import { say, stopVoice } from './voice.js';

const REVIEW = [1, 2, 4, 7, 14, 30];             // days between reviews of a learned part / the whole text
const LEVELS = ['Listen & read', 'Some words hidden', 'I start, you finish', 'First letters', 'By heart'];
const HIDE = [0, 0.3, 0.6, 1, 1];
const LANG = { ar: 'ar-SA', fr: 'fr-FR', en: 'en-US' };
const MOVES = ['Stretch up high', 'Take 3 slow breaths', 'Shake your hands', 'Drink some water'];
const ui = () => (state.ui.study ||= { view: 'list' });
const memos = () => state.d.memos || [];
const memo = id => memos().find(m => m.id === id);
const isParent = () => state.profile?.role === 'parent';
const reload = async () => { await loadAll(); render(); };
const prog = (m, i) => (m.progress || {})[i] || { lv: 0 };
const DONE = 5; // levels 0–4 are steps; 5 = learned by heart
// After the first "by heart" success a part waits until the next day (p.wait) to be locked in:
// saying it again from memory after a night's sleep is what makes it stick. Skipped when the test is today or tomorrow.
const waiting = p => !!p.wait && p.wait > today() && (p.lv || 0) < DONE;
const lockIn = p => !!p.wait && p.wait <= today() && (p.lv || 0) === 4;
const rushTest = m => !!m.test_date && daysTo(m.test_date) <= 1;
const learnedCount = m => (m.chunks || []).filter((_, i) => prog(m, i).lv >= DONE).length;
export const memoPct = m => { const n = (m.chunks || []).length; return n ? Math.round(100 * (m.chunks.reduce((s, _, i) => s + Math.min(DONE, prog(m, i).lv || 0), 0)) / (DONE * n)) : 0; };
const STRIP = t => String(t || '').replace(/[ً-ْٓ-ٰٕـ]/g, '');
const fullOn = m => { try { return localStorage.getItem('brave-full-tashkeel-' + m.id) !== '0'; } catch { return true; } };
// what Taym sees: the fully vowelled copy for Arabic (unless he switched to the book version)
const normL = x => STRIP(x).replace(/\s+/g, ' ').trim();
const vmSame = c => !!c.vm && normL(c.vm) === normL(c.t);      // Dad only changed marks
const voweled = c => (vmSame(c) ? c.vm : c.v) || '';            // what is SHOWN (letters always as in the book)
const heard = c => c.vm || c.v || c.t;                          // what is HEARD (Dad's version wins, even with changed letters)
const dt = (m, c) => (m.language === 'ar' && fullOn(m) && voweled(c)) ? voweled(c) : c.t;
const fmtD = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const daysTo = d => Math.round((new Date(d + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 864e5);
const bar = (v, color = 'var(--primary)') => `<div style="height:10px;border-radius:5px;background:var(--soft);overflow:hidden"><div style="height:100%;width:${v}%;background:${color};border-radius:5px"></div></div>`;

// what is waiting today for one text
export function memoToday(m) {
  if (m.status !== 'ready') return { reviews: 0, next: null, recite: false };
  const cs = m.chunks || [];
  const reviews = cs.filter((_, i) => prog(m, i).lv >= DONE && (prog(m, i).due || today()) <= today()).length;
  const locks = cs.filter((_, i) => lockIn(prog(m, i))).length;
  const next = cs.findIndex((_, i) => prog(m, i).lv < DONE && !waiting(prog(m, i)) && !lockIn(prog(m, i)));
  const allDone = cs.every((_, i) => prog(m, i).lv >= DONE);
  const recite = allDone && (!m.due || m.due <= today());
  return { reviews, locks, next: next === -1 ? null : next, recite };
}
export const memoDueCount = () => memos().reduce((s, m) => { const t = memoToday(m); return s + t.reviews + t.locks + (t.next != null ? 1 : 0) + (t.recite ? 1 : 0); }, 0);
const perDay = m => { // how many new parts a session should take on, to be ready for the test
  const left = (m.chunks || []).filter((_, i) => prog(m, i).lv < DONE && !prog(m, i).wait).length;
  if (!m.test_date || m.test_date <= today()) return Math.min(2, left);
  return Math.max(1, Math.min(4, Math.ceil(left / Math.max(1, daysTo(m.test_date) - 1))));
};

// ───────── word display ─────────
const WORD = /^([^\p{L}\p{N}]*)([\p{L}\p{N}\p{M}'’\-]*)([\s\S]*)$/u;
function hash(n) { let x = (n + 1) * 2654435761 % 4294967296; x ^= x >>> 13; return x; }
function rank(count, seed) { return [...Array(count).keys()].sort((a, b) => hash(a * 31 + seed) - hash(b * 31 + seed)); }
function marked(m, ci) {
  const c = m.chunks[ci]; const text = dt(m, c);
  const book = c.t.split(/\s+/).filter(Boolean);
  const known = new Set((c.words || []).map(w => STRIP(w.w)));
  let wi = 0;
  return text.split(/(\s+)/).map((p, pi) => {
    if (pi % 2 === 1) return p.includes('\n') ? '<br>' : ' ';
    if (!p) return '';
    const i = wi++; const [, lead, core, trail] = WORD.exec(p) || ['', '', p, ''];
    if (!core) return esc(p);
    const bw = book[i] ? (WORD.exec(book[i]) || [])[2] || core : core;
    const has = known.has(STRIP(core)) || known.has(STRIP(bw)) || (c.words || []).some(w => STRIP(w.w).split(/\s+/).includes(STRIP(core)));
    return `${esc(lead)}<button class="mw${has ? '' : ' plain'}" data-act="memoWord" data-c="${ci}" data-w="${esc(bw)}">${esc(core)}</button>${esc(trail)}`;
  }).join('');
}
// level 1–4 rendering with hidden words; peeked = set of word indexes shown; reveal = show all with hidden ones highlighted
// hard = { wordIndex: times missed } → those words are hidden first (his own tricky words)
// level 2 = "I start, you finish": the start stays, the end is hidden
function hideSet(text, level, seed, hard = {}) {
  const words = text.split(/\s+/).filter(Boolean);
  if (level >= 3) return new Set(words.map((_, i) => i));
  if (level === 2) { const nl = text.indexOf('\n'); const from = nl > 0 ? text.slice(0, nl).split(/\s+/).filter(Boolean).length : Math.ceil(words.length / 2); return new Set(words.map((_, i) => i).filter(i => i >= Math.max(1, from))); }
  const ok = i => (WORD.exec(words[i])?.[2] || '').length >= 2;
  const mine = Object.keys(hard).map(Number).filter(i => i < words.length && ok(i) && hard[i] > 0).sort((a, b) => hard[b] - hard[a]);
  const rest = rank(words.length, seed).filter(i => ok(i) && !mine.includes(i));
  return new Set([...mine, ...rest].slice(0, Math.ceil(words.length * HIDE[level])));
}
const cueOf = (m, c) => { // the start of a part, for "I start, you finish"
  const shown = dt(m, c).split(/\s+/).filter(Boolean); const hs = hideSet(dt(m, c), 2, 0); const n = shown.length - hs.size;
  const h = heard(c).split(/\s+/).filter(Boolean); return (h.length === shown.length ? h : shown).slice(0, n).join(' ');
};
function hidden(text, level, seed, peeked = [], reveal = false, hard = {}, missed = null) {
  const parts = text.split(/(\s+)/);
  const hide = hideSet(text, level, seed, hard);
  let wi = 0;
  return parts.map((p, pi) => {
    if (pi % 2 === 1) return p.includes('\n') ? '<br>' : ' ';
    if (!p) return '';
    const i = wi++; const [, lead, core, trail] = WORD.exec(p) || ['', '', p, ''];
    if (!hide.has(i) || !core) return esc(p);
    if (reveal && missed && !peeked.includes(i)) return `${esc(lead)}<button class="was-hidden${missed.includes(i) ? ' missed' : ''}" data-act="memoMissWord" data-w="${i}" aria-pressed="${missed.includes(i)}">${esc(core)}</button>${esc(trail)}`;
    if (reveal || peeked.includes(i)) return `${esc(lead)}<span class="${reveal && !peeked.includes(i) ? 'was-hidden' : 'peeked'}">${esc(core)}</span>${esc(trail)}`;
    const ar = /[؀-ۿ]/.test(core);
    const face = level === 3 ? esc([...core][0]) + (ar ? 'ـ'.repeat(Math.min(5, [...core].length - 1)) : '·'.repeat(Math.min(6, [...core].length - 1))) : '&nbsp;'.repeat(Math.min(10, [...core].length + 1));
    return `${esc(lead)}<button class="gap${level === 3 ? ' fl' : ''}" data-act="memoPeek" data-w="${i}" aria-label="Hidden word, tap to peek">${face}</button>${esc(trail)}`;
  }).join('');
}

// ───────── lists ─────────
export function memoListSection() {
  const ms = memos();
  if (!ms.length) return '';
  return `<section class="col" style="gap:10px"><h2 class="h2">🧠 Learn by heart</h2>
    ${ms.map(m => {
      if (m.status === 'reading') return `<div class="list-item"><span class="spin" aria-hidden="true">⏳</span><span class="grow col tight"><span class="bold">Getting your text ready…</span><span class="tiny muted">Usually under a minute.</span></span></div>`;
      if (m.status === 'error') return `<div class="list-item" style="align-items:flex-start"><span aria-hidden="true">⚠️</span><span class="grow col tight wrap-any"><span class="bold">Couldn't prepare this text</span><span class="small">${esc(m.error || '')}</span></span><button class="icon-btn" style="background:var(--soft);width:36px;height:36px" data-act="memoDelete" data-m="${m.id}" aria-label="Remove">${ic.close(16)}</button></div>`;
      const t = memoToday(m), n = (m.chunks || []).length, pct = memoPct(m);
      const todo = [t.locks ? `🔒 lock in ${t.locks} part${t.locks === 1 ? '' : 's'}` : '', t.reviews ? `${t.reviews} to repeat` : '', t.next != null ? `learn part ${t.next + 1}` : '', t.recite ? 'say it all' : ''].filter(Boolean).join(' · ');
      return `<button class="list-item" style="text-align:left;width:100%;border:none;cursor:pointer" data-act="memoOpen" data-m="${m.id}">
        <span style="font-size:26px" aria-hidden="true">${m.kind === 'poem' ? '📜' : m.kind === 'definition' || m.kind === 'rule' ? '📐' : '🧠'}</span>
        <span class="grow col tight wrap-any" style="gap:4px"><span class="bold" dir="auto">${esc(m.title || 'By heart')}</span>
          <span class="tiny muted bold">${learnedCount(m)} of ${n} parts by heart${m.test_date && m.test_date >= today() ? ` · 📅 ${fmtD(m.test_date)}` : ''}</span>
          ${bar(pct, pct === 100 ? 'var(--teal)' : 'var(--primary)')}
          <span class="tiny bold" style="color:${todo ? 'var(--primary)' : 'var(--teal)'}">${todo ? 'Today: ' + todo : '✓ Done for today'}</span></span></button>`;
    }).join('')}</section>`;
}

// ───────── one text ─────────
export function memoView() {
  const u = ui(); const m = memo(u.memoId);
  if (!m) { u.view = 'list'; return ''; }
  if (m.status === 'reading') return `<section class="card" style="align-items:center;text-align:center;gap:12px;padding:28px 16px"><span class="spin" style="font-size:44px">🧠</span><span class="h2">Getting your text ready…</span><span class="small muted">I'm cutting it into small parts and finding the hard words. Usually under a minute.</span></section>`;
  if (m.status === 'error') return `<section class="card" style="gap:10px"><span class="h3">Couldn't prepare this text</span><span>${esc(m.error || '')}</span><button class="btn primary" data-act="studyNew">Try again</button></section>`;
  const tab = u.mtab || 'practice'; const cs = m.chunks || []; const t = memoToday(m);
  const tabs = [['practice', 'Practice'], ['meaning', 'Meaning'], ['text', 'Whole text'], ['record', isParent() ? 'Recordings' : 'Record']];
  let body = '';
  if (tab === 'practice') {
    const pd = perDay(m);
    body = `<section class="card" style="gap:12px">
        <div class="row between"><span class="h3">Today</span><span class="small bold muted">${learnedCount(m)} / ${cs.length} by heart</span></div>
        ${t.locks || t.reviews || t.next != null || t.recite ? `<span class="small">${[t.locks ? `🔒 Lock in ${t.locks} part${t.locks === 1 ? '' : 's'} you said by heart yesterday` : '', t.reviews ? `🔁 Repeat ${t.reviews} part${t.reviews === 1 ? '' : 's'} you learned` : '', t.next != null ? `🆕 Learn part ${t.next + 1}${pd > 1 ? ` and ${pd - 1} more` : ''}, step by step` : '', t.recite ? '🎤 Say the whole text by heart' : ''].filter(Boolean).join('<br>')}</span>
          <button class="btn primary block" style="min-height:58px" data-act="memoStart">${t.recite && t.next == null && !t.reviews && !t.locks ? '🎤 Say it all' : '▶️ Start today\'s practice'}</button>`
        : `<span class="small">✅ All done for today. ${cs.some((_, i) => waiting(prog(m, i))) ? 'Tomorrow you lock in what you said by heart today. ' : ''}Your parts come back in a few days so you don't forget them.</span>`}
        ${m.test_date && m.test_date >= today() ? `<span class="tiny bold" style="color:var(--sun-ink, #8a5a00)">📅 Test ${daysTo(m.test_date) === 0 ? 'today' : daysTo(m.test_date) === 1 ? 'tomorrow' : 'in ' + daysTo(m.test_date) + ' days'}. ${t.next != null ? `Learn about ${pd} part${pd === 1 ? '' : 's'} a day to be ready.` : 'Keep repeating to stay sharp!'}</span>` : ''}
      </section>
      <section class="card" style="gap:8px"><span class="h3">Your parts</span>
        ${cs.map((c, i) => { const p = prog(m, i); return `<div class="row" style="gap:10px;align-items:flex-start"><span class="tag ${p.lv >= DONE ? 'teal' : p.lv > 0 ? 'primary' : ''}" style="flex-shrink:0;min-width:34px;justify-content:center">${i + 1}</span>
          <span class="grow col tight wrap-any"><span class="small" dir="auto">${esc(dt(m, c).length > 80 ? dt(m, c).slice(0, 78) + '…' : dt(m, c))}</span>
          <span class="row" style="gap:3px" aria-label="Step ${Math.min(DONE, p.lv || 0)} of ${DONE}">${[1, 2, 3, 4, 5].map(k => `<i style="width:14px;height:6px;border-radius:3px;background:${(p.lv || 0) >= k ? (p.lv >= DONE ? 'var(--teal)' : 'var(--primary)') : 'var(--soft)'}"></i>`).join('')}${waiting(p) ? '<span class="tiny bold muted" style="margin-left:6px">🔒 lock in tomorrow</span>' : lockIn(p) ? '<span class="tiny bold" style="margin-left:6px;color:var(--primary)">🔒 lock in today</span>' : ''}</span></span>
          ${(m.dad_audio || {})[i] ? `<span class="tag" style="flex-shrink:0" title="${esc(P())}'s voice">👨</span>` : ''}
          <button class="icon-btn" style="background:var(--soft);width:34px;height:34px;flex-shrink:0" data-act="memoSpeak" data-c="${i}" aria-label="Listen to part ${i + 1}">🔊</button>
          ${isParent() ? (ui().rec?.on && ui().rec.target?.part === i ? `<button class="btn sm" style="background:var(--rose);color:#fff;flex-shrink:0" data-act="memoRecStop">⏹ <span id="rec-time">0:00</span></button>`
            : `<button class="icon-btn" style="background:var(--soft);width:34px;height:34px;flex-shrink:0" data-act="memoDadRec" data-c="${i}" aria-label="Record part ${i + 1} in your voice" ${ui().rec?.on ? 'disabled' : ''}>🎙️</button>${(m.dad_audio || {})[i] ? `<button class="icon-btn" style="background:var(--soft);width:34px;height:34px;flex-shrink:0" data-act="memoDadDel" data-c="${i}" aria-label="Remove your recording of part ${i + 1}">${ic.close(14)}</button>` : ''}`) : ''}</div>`; }).join('')}
        ${isParent() ? `<span class="tiny muted">🎙️ Record a part in your own voice: ${esc(state.d.profiles?.find(p => p.role === 'child')?.display_name || 'Taym')} will hear you instead of the computer voice. Tap ⏹ when done.</span>` : ''}
        ${learnedCount(m) === cs.length && !t.recite ? `<button class="btn ghost" data-act="memoRecite">🎤 Say it all again (practice)</button>` : ''}
      </section>`;
  }
  if (tab === 'meaning') body = `<section class="card" style="gap:10px"><div class="row between"><span class="h3">What it means</span><button class="btn sm ghost" data-act="memoSpeakText" data-what="explain">🔊 Listen</button></div>
      <p style="margin:0;font-size:17px;line-height:1.6" dir="auto">${esc(m.explain || '')}</p>
      ${m.explain_en ? `<p class="small muted" style="margin:0;line-height:1.5">🇬🇧 ${esc(m.explain_en)}</p>` : ''}</section>
    ${cs.some(c => c.line) ? `<section class="card" style="gap:12px"><span class="h3">Line by line</span>
      ${cs.map((c, i) => `<div class="col tight" style="gap:4px"><span class="bold wrap-any" dir="auto" style="font-size:17px;line-height:1.8">${i + 1}. ${esc(dt(m, c))}</span>${c.line ? `<span class="small wrap-any" dir="auto" style="line-height:1.6">💡 ${esc(c.line)}</span>` : ''}${c.line_en ? `<span class="tiny muted">🇬🇧 ${esc(c.line_en)}</span>` : ''}</div>`).join('')}</section>` : ''}
    ${cs.some(c => (c.words || []).length) ? `<section class="card" style="gap:10px"><span class="h3">Words to know</span><span class="tiny muted">Tap 🔊 to hear the word.</span>
      ${cs.flatMap((c, ci) => (c.words || []).map((w, k) => `<div class="list-item" style="align-items:flex-start;background:var(--soft)"><span class="grow col tight wrap-any" dir="auto"><span class="bold" style="font-size:18px">${esc(w.w)}</span><span class="small">${esc(w.m)}</span>${w.en ? `<span class="tiny muted">${esc(w.en)}</span>` : ''}</span>
        <button class="icon-btn" style="background:#fff;width:36px;height:36px;flex-shrink:0" data-act="memoSpeakWord" data-c="${ci}" data-w="${esc(w.w)}" aria-label="Listen">🔊</button></div>`)).join('')}</section>` : ''}
    ${!m.enriching ? `<button class="btn ghost sm" style="align-self:center" data-act="memoImprove">✨ Redo ${m.language === 'ar' ? 'tashkeel and ' : ''}meanings</button>` : ''}`;
  if (tab === 'text' && ui().parts) body = partsEditor(m);
  else if (tab === 'text') body = `${isParent() ? `<button class="btn ghost block" data-act="memoPartsOpen">🧩 Fix the text and parts</button>` : ''}<section class="card" style="gap:10px"><div class="row between"><span class="h3">The whole text</span><button class="btn sm ghost" data-act="memoSpeakText" data-what="all">🔊 Listen</button></div>
      ${tashkeelToggle(m)}
      ${cs.map((c, i) => ui().editPart === i ? editor(m, i) : `<div class="row" style="gap:10px;align-items:flex-start"><span class="tag" style="flex-shrink:0">${i + 1}</span><span class="grow wrap-any" dir="auto" style="font-size:18px;line-height:1.9">${marked(m, i)}${c.vm ? ' <span class="tag" style="font-size:11px">' + (vmSame(c) ? '✏️ ' : '🔊 ') + esc(P()) + '</span>' : ''}</span>
        ${isParent() && m.language === 'ar' ? `<button class="icon-btn" style="background:var(--soft);width:36px;height:36px;flex-shrink:0" data-act="memoEditPart" data-c="${i}" aria-label="Edit the tashkeel of part ${i + 1}">✏️</button>` : ''}</div>`).join('')}
      ${isParent() && m.language === 'ar' ? `<span class="tiny muted">✏️ If a word is read wrong, fix its tashkeel here. Your version is used on screen and for listening.</span>` : ''}
      <span class="tiny muted">Tap any word to see what it means. Underlined words are the hard ones.</span></section>`;
  if (tab === 'record') body = recordTab(m);
  const needs = cs.some(c => !c.line) || (m.language === 'ar' && cs.some(c => !voweled(c)));
  const improve = m.enriching ? `<section class="card soft" style="flex-direction:row;align-items:center;gap:10px"><span class="spin">✨</span><span class="small bold">Adding full tashkeel and meanings… about a minute.</span></section>`
    : needs ? `<section class="card soft" style="gap:8px"><span class="small bold">✨ Make this text better: ${m.language === 'ar' ? 'complete tashkeel, ' : ''}the meaning of every line and more word meanings.</span><button class="btn sm primary" data-act="memoImprove">✨ Improve this text</button></section>` : '';
  return `<section class="col tight"><span class="h2 wrap-any" dir="auto">${esc(m.title || 'By heart')}</span><span class="small muted bold">🧠 ${memoPct(m)}% · ${learnedCount(m)} of ${cs.length} parts by heart</span>${bar(memoPct(m), memoPct(m) === 100 ? 'var(--teal)' : 'var(--primary)')}</section>
    <div class="seg" style="overflow-x:auto">${tabs.map(([k, l]) => `<button data-act="memoTab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${improve}
    ${body}
    <section class="card" style="gap:8px"><span class="small bold">📅 Test date ${isParent() ? '' : '(ask ' + esc(P()) + ')'}</span>
      <div class="row" style="gap:8px"><input class="input grow" type="date" id="mm-test" value="${m.test_date || ''}" min="${today()}" aria-label="Test date"><button class="btn sm ghost" data-act="memoTestDate">Save</button></div>
      <span class="tiny muted">The app plans how many parts to learn each day, and repeats everything before the test.</span></section>
    <button class="btn ghost sm" style="align-self:center;color:var(--rose)" data-act="memoDelete" data-m="${m.id}">${ic.trash(14)} Delete this text</button>
    ${wordSheet(m)}`;
}

function findWord(c, w) { const k = STRIP(w); return (c.words || []).find(x => STRIP(x.w) === k) || (c.words || []).find(x => STRIP(x.w).split(/\s+/).includes(k)); }
function wordSheet(m) {
  const w = ui().word; if (!w || w.m !== m.id) return '';
  const c = m.chunks[w.c]; if (!c) return '';
  const x = findWord(c, w.w);
  return `<div class="sheet-bg" data-act="memoWordClose"></div><section class="card sheet" role="dialog" aria-label="Word meaning" dir="auto">
    <div class="row between"><span class="display" style="font-size:28px">${esc(w.d || (x ? x.w : w.w))}</span><button class="icon-btn" style="background:var(--soft)" data-act="memoWordClose" aria-label="Close">${ic.close(18)}</button></div>
    ${x ? `<span style="font-size:17px;line-height:1.5">${esc(x.m)}</span>${x.en ? `<span class="small muted">🇬🇧 ${esc(x.en)}</span>` : ''}`
      : w.loading ? `<span class="small muted"><span class="spin">💭</span> Finding the meaning…</span>` : `<span class="small muted">Couldn't find the meaning right now. Try again later.</span>`}
    <button class="btn ghost" data-act="memoSpeakWord" data-c="${w.c}" data-w="${esc(x ? x.w : w.w)}">🔊 Listen</button></section>`;
}

// ───────── practice session ─────────
function buildSession(m) {
  const cs = m.chunks || []; const q = [];
  cs.forEach((_, i) => { if (lockIn(prog(m, i))) q.push({ type: 'learn', i }); });          // 🔒 yesterday's parts, from memory
  cs.forEach((_, i) => { const p = prog(m, i); if (p.lv >= DONE && (p.due || today()) <= today()) q.push({ type: 'review', i }); });
  let added = 0; const pd = perDay(m);
  for (let i = 0; i < cs.length && added < pd; i++) { const p = prog(m, i); if (p.lv < DONE && !p.wait) { q.push({ type: 'learn', i }); added++; } }
  if (!q.length && memoToday(m).recite) q.push({ type: 'recite' });
  return { q, done: 0, steps: 0, learned: 0, half: 0, misses: {}, peek: [], missW: [], reveal: false, brk: false };
}
// put an item back a little later, so another part comes in between (spacing beats repeating straight away)
const later = (s, it, gap) => s.q.splice(Math.min(gap, s.q.length), 0, it);
const cueText = (m, it) => {
  if (!it) return '';
  if (it.type === 'learn' && Math.min(4, prog(m, it.i).lv || 0) === 2) return cueOf(m, m.chunks[it.i]);
  if ((it.type === 'review' || it.type === 'link') && it.i > 0) return heard(m.chunks[it.i - 1]);
  return '';
};
const sayCue = m => { const t = cueText(m, ui().ms?.q[0]); if (t && !ui().ms?.brk) setTimeout(() => say(t, m.language || 'en'), 250); };
export function memoPractice() {
  const u = ui(); const m = memo(u.memoId); const s = u.ms;
  if (!m || !s) { u.view = 'memo'; return memoView(); }
  if (s.brk === 'half') return `<section class="card" style="align-items:center;text-align:center;gap:12px;padding:26px 16px"><span style="font-size:48px">⭐</span><span class="h2">You said it by heart!</span>
      <span class="small">Tomorrow you'll say it once more to 🔒 lock it in. Sleep does the rest.</span>
      <span class="small">Mini break: <b>${MOVES[s.done % MOVES.length]}</b></span><button class="btn primary block" data-act="memoGoOn">Keep going</button></section>`;
  if (s.brk) return `<section class="card" style="align-items:center;text-align:center;gap:12px;padding:26px 16px"><span style="font-size:48px">🌟</span><span class="h2">Part learned!</span>
      <span class="small">Mini break: <b>${MOVES[s.done % MOVES.length]}</b></span><button class="btn primary block" data-act="memoGoOn">Keep going</button></section>`;
  const it = s.q[0];
  if (!it) return `<section class="card" style="align-items:center;text-align:center;gap:12px;padding:26px 16px"><span style="font-size:52px">🎉</span><span class="h2">Great memory work!</span>
      <span class="bold">${s.learned ? `${s.learned} part${s.learned === 1 ? '' : 's'} locked in 🔒 · ` : ''}${s.half ? `${s.half} said by heart (lock in tomorrow) · ` : ''}${s.steps} step${s.steps === 1 ? '' : 's'}</span>
      <span class="small muted">Sleep helps memory. Tomorrow you'll repeat what you learned today.</span>
      ${memoToday(m).recite ? `<button class="btn primary block" data-act="memoRecite">🎤 Say the whole text</button>` : ''}
      <button class="btn ghost block" data-act="memoFinish">Finish</button></section>`;
  if (it.type === 'recite') return recitePanel(m);
  const cs = m.chunks;
  const lang = LANG[m.language] || 'en-US';
  if (it.type === 'chain') it.type = 'link'; // older sessions
  const c = cs[it.i]; const p = prog(m, it.i); const lv = it.type === 'review' ? 4 : it.type === 'link' ? 3 : Math.min(4, p.lv || 0);
  if ((it.type === 'review' || it.type === 'link') && it.i > 0) return `${top(m, s, it.type === 'link' ? `Link part ${it.i} → ${it.i + 1}` : `Repeat part ${it.i + 1}`)}
    <section class="card" style="gap:12px"><span class="tiny bold muted">🔗 WHAT COMES NEXT?</span>
      <div class="card soft wrap-any" dir="auto" style="font-size:18px;line-height:1.9;padding:10px 12px">${esc(dt(m, cs[it.i - 1]))}</div>
      <button class="btn ghost sm" style="align-self:center" data-act="memoSayCue">🔊 Hear it</button>
      <span class="tiny bold muted">${it.type === 'link' ? 'SAY THE NEXT PART (FIRST LETTERS HELP)' : 'SAY THE NEXT PART BY HEART'}</span>
      <div class="wrap-any" dir="auto" style="font-size:22px;line-height:2;font-weight:700">${hidden(dt(m, c), lv, it.i * 13 + 3, s.peek, s.reveal, p.hw, s.missW)}</div>
      ${!s.reveal ? `<span class="tiny muted">Stuck? Tap a gap to peek at one word.</span>` : `<span class="tiny muted">Tap any word you missed, so it comes back more often.</span>`}
      ${gradeButtons(s)}</section>${wordSheet(m)}`;
  const lock = it.type === 'learn' && lockIn(p);
  const head = it.type === 'review' || it.type === 'link' ? `Repeat part ${it.i + 1}` : lock ? `🔒 Lock in part ${it.i + 1}` : `Part ${it.i + 1} · ${LEVELS[lv]}`;
  if (lv === 0) return `${top(m, s, head)}
    <section class="card" style="gap:12px"><span class="tiny bold muted">1. LISTEN · 2. READ IT OUT LOUD TWICE</span>
      <div class="wrap-any" dir="auto" style="font-size:22px;line-height:1.9;font-weight:700">${marked(m, it.i)}</div>
      <span class="tiny muted">Tap any word to see what it means.</span>
      ${lineMeaning(m, it.i)}
      <button class="btn ghost" data-act="memoSpeak" data-c="${it.i}">🔊 Listen</button>
      <button class="btn primary block" style="min-height:58px" data-act="memoGrade" data-v="1">✅ I read it out loud</button></section>${wordSheet(m)}`;
  return `${top(m, s, head)}
    <section class="card" style="gap:12px"><span class="tiny bold muted">${lock ? 'YESTERDAY YOU LEARNED THIS. SAY IT FROM MEMORY' : lv === 4 ? 'SAY IT BY HEART' : lv === 2 ? 'I START, YOU FINISH: SAY THE REST' : 'SAY IT OUT LOUD, FILL THE GAPS'}</span>
      <div class="wrap-any" dir="auto" style="font-size:22px;line-height:2;font-weight:700">${hidden(dt(m, c), lv, it.i * 13 + 3, s.peek, s.reveal, p.hw, s.missW)}</div>
      ${!s.reveal ? `<span class="tiny muted">Stuck? Tap a gap to peek at one word.</span>` : `<span class="tiny muted">Tap any word you missed, so it comes back more often.</span>`}
      ${gradeButtons(s)}
      ${lv === 2 && !s.reveal ? `<button class="btn ghost sm" style="align-self:center" data-act="memoSayCue">🔊 Hear the start</button>` : s.reveal || lv < 4 ? `<button class="btn ghost sm" style="align-self:center" data-act="memoSpeak" data-c="${it.i}">🔊 Listen</button>` : ''}</section>${wordSheet(m)}`;
}
function lineMeaning(m, i) {
  const c = m.chunks[i]; if (!c.line) return '';
  return `<div class="card soft" style="gap:4px;padding:10px 12px"><span class="tiny bold muted">💡 WHAT IT MEANS</span><span dir="auto" style="font-size:16px;line-height:1.6">${esc(c.line)}</span>${c.line_en ? `<span class="tiny muted">🇬🇧 ${esc(c.line_en)}</span>` : ''}</div>`;
}
const MARKS = [['َ', 'Fatha'], ['ُ', 'Damma'], ['ِ', 'Kasra'], ['ْ', 'Sukun'], ['ّ', 'Shadda'], ['ً', 'Tanween fath'], ['ٌ', 'Tanween damm'], ['ٍ', 'Tanween kasr']];
function editor(m, i) {
  const c = m.chunks[i];
  return `<section class="card soft" style="gap:10px"><span class="small bold">Part ${i + 1}: fix the marks, or change letters so it sounds right</span>
    <textarea class="input" id="mm-vm" dir="rtl" rows="2" style="font-size:24px;line-height:1.9;font-family:inherit">${esc(heard(c))}</textarea>
    <div class="row wrap" style="gap:6px" dir="rtl">${MARKS.map(([k, n]) => `<button class="btn sm ghost" style="min-width:46px;font-size:24px;line-height:1" data-act="memoMark" data-k="${k}" onpointerdown="event.preventDefault()" aria-label="Add ${n}">◌${k}</button>`).join('')}
      <button class="btn sm ghost" data-act="memoMarkDel" onpointerdown="event.preventDefault()" aria-label="Remove the marks before the cursor">⌫ mark</button></div>
    <div class="row wrap" style="gap:8px"><button class="btn sm ghost" data-act="memoEditListen">🔊 Listen</button><button class="btn sm primary" data-act="memoEditSave" data-c="${i}">Save</button><button class="btn sm ghost" data-act="memoEditPart" data-c="">Cancel</button>
      ${c.vm ? `<button class="btn sm ghost" data-act="memoEditReset" data-c="${i}">Use the AI version again</button>` : ''}</div>
    <span class="tiny muted">Tap after a letter and use the mark keys, or type with the keyboard. If you only change marks, Taym sees and hears your version. If you change letters, Taym still sees the book's words but hears your spelling (🔊 tag).</span></section>`;
}
const tashkeelToggle = m => m.language !== 'ar' || !(m.chunks || []).some(c => voweled(c)) ? '' :
  `<div class="seg" style="align-self:flex-start"><button data-act="memoTashkeel" data-v="1" class="${fullOn(m) ? 'on' : ''}">حَرَكاتٌ كامِلَة</button><button data-act="memoTashkeel" data-v="0" class="${fullOn(m) ? '' : 'on'}">Book version</button></div>`;
const top = (m, s, label) => `<div class="row between"><span class="small bold" dir="auto">${esc(label)}</span><span class="small bold muted">${s.done} done · ${s.q.length} left</span></div>${bar(Math.round(100 * s.done / Math.max(1, s.done + s.q.length)), 'var(--teal)')}`;
const gradeButtons = s => !s.reveal ? `<button class="btn primary block" style="min-height:58px" data-act="memoCheck">👀 Check</button>`
  : `<div class="row" style="gap:10px"><button class="btn ghost grow" style="min-height:58px" data-act="memoGrade" data-v="0">🔁 Not yet</button><button class="btn teal grow" style="min-height:58px" data-act="memoGrade" data-v="1">✅ I said it right</button></div>`;

// whole text by heart
function recitePanel(m) {
  const u = ui(); const s = u.ms; const r = (s.rc ||= { hints: false, missed: [] });
  const cs = m.chunks;
  return `<div class="row between"><span class="small bold">🎤 The whole text</span><span class="small bold muted">${cs.length} parts</span></div>
    <section class="card" style="gap:12px">
      ${!s.reveal ? `<span class="small">Say the whole text by heart. ${recBtn()}</span>
        <label class="row small bold" style="gap:8px"><input type="checkbox" data-change="memoHints" ${r.hints ? 'checked' : ''} style="width:20px;height:20px"> Show first letters as hints</label>
        <div dir="auto" style="font-size:18px;line-height:1.9">${cs.map((c, i) => `<div>${hidden(dt(m, c), r.hints ? 3 : 4, i + 7, [], false)}</div>`).join('')}</div>
        <button class="btn primary block" style="min-height:58px" data-act="memoCheck">👀 Check</button>`
      : `<span class="small bold">Tap any part you missed or mixed up:</span>
        ${cs.map((c, i) => `<button class="list-item" style="width:100%;text-align:start;border:2px solid ${r.missed.includes(i) ? 'var(--rose)' : 'transparent'};background:${r.missed.includes(i) ? '#FBE6EF' : 'var(--soft)'}" data-act="memoMiss" data-c="${i}" dir="auto">
          <span class="tag" style="flex-shrink:0">${i + 1}</span><span class="grow wrap-any">${esc(dt(m, c))}</span>${r.missed.includes(i) ? '🔁' : '✅'}</button>`).join('')}
        ${u.rec?.blob ? `<audio controls src="${u.rec.url}" style="width:100%"></audio>` : ''}
        <button class="btn teal block" style="min-height:58px" data-act="memoReciteDone">${r.missed.length ? `Done: practise ${r.missed.length} part${r.missed.length === 1 ? '' : 's'} again` : '🏆 I said it all!'}</button>`}
    </section>`;
}
function recBtn() {
  const u = ui();
  if (u.rec?.on) return `<button class="btn sm" style="background:var(--rose);color:#fff" data-act="memoRecStop">⏹ Stop recording <span id="rec-time">0:00</span></button>`;
  return `<button class="btn sm ghost" data-act="memoRecStart">🎙️ Record myself</button>`;
}

function recordTab(m) {
  const u = ui(); const recs = (state.d.memoRecs || []).filter(r => r.memo_id === m.id);
  return `${!isParent() ? `<section class="card" style="gap:10px"><span class="h3">Record for ${esc(P())}</span><span class="small muted">Say the text and record it. ${esc(P())} can listen to it later.</span>
      <div class="row" style="gap:10px;flex-wrap:wrap">${recBtn()}${u.rec?.blob && !u.rec.on ? `<button class="btn sm primary" data-act="memoRecSave">Send to ${esc(P())}</button>` : ''}</div>
      ${u.rec?.blob && !u.rec.on ? `<audio controls src="${u.rec.url}" style="width:100%"></audio>` : ''}</section>` : ''}
    <section class="card" style="gap:10px"><span class="h3">${isParent() ? `${esc(state.d.profiles?.find(p => p.role === 'child')?.display_name || 'Taym')}'s recordings` : 'My recordings'}</span>
      ${recs.map(r => `<div class="col tight" style="gap:6px"><span class="small bold">${fmtD(localDay(r.created_at))} · ${new Date(r.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}${r.seconds ? ` · ${Math.floor(r.seconds / 60)}:${String(r.seconds % 60).padStart(2, '0')}` : ''}${r.missed ? ` · missed ${r.missed} part${r.missed === 1 ? '' : 's'}` : ' · no parts missed'}</span>
        ${u.recUrls?.[r.id] ? `<audio controls preload="none" src="${u.recUrls[r.id]}" style="width:100%"></audio>` : `<button class="btn sm ghost" data-act="memoLoadRecs">▶️ Load to listen</button>`}</div>`).join('') || '<div class="empty">No recordings yet</div>'}</section>`;
}

// ───────── speech ─────────

// ───────── recording ─────────
let rec = null, chunksRec = [], recTimer = null;
async function startRec(target = 'recite') {
  const u = ui();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'].find(t => window.MediaRecorder?.isTypeSupported?.(t)) || '';
    rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); chunksRec = [];
    rec.ondataavailable = e => e.data.size && chunksRec.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(chunksRec, { type: rec.mimeType || mime || 'audio/webm' });
      clearInterval(recTimer);
      if (u.rec?.target?.part != null) { const part = u.rec.target.part; u.rec = null; saveDadPart(part, blob); return; }
      if (u.rec?.url) URL.revokeObjectURL(u.rec.url);
      u.rec = { blob, url: URL.createObjectURL(blob), seconds: Math.round((Date.now() - u.rec.start) / 1000), on: false, mime: blob.type };
      render();
    };
    rec.start(); u.rec = { on: true, start: Date.now(), target }; render();
    recTimer = setInterval(() => { const el = document.getElementById('rec-time'); if (el && u.rec?.on) { const s = Math.round((Date.now() - u.rec.start) / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; } if (u.rec?.on && Date.now() - u.rec.start > 10 * 60000) rec.stop(); }, 500);
  } catch { toast('Allow the microphone to record'); }
}
async function saveDadPart(i, blob) {
  const m = memo(ui().memoId); if (!m) return;
  const ext = /mp4|aac/.test(blob.type) ? 'm4a' : 'webm';
  const path = `${state.profile.family_id}/${m.id}/dad-${i}-${Date.now()}.${ext}`;
  const up = await sb.storage.from('recitations').upload(path, blob, { contentType: blob.type || 'audio/webm' });
  if (up.error) { toast('Could not save your recording'); return render(); }
  const old = (m.dad_audio || {})[i];
  m.dad_audio = { ...(m.dad_audio || {}), [i]: path };
  await sb.from('memo_texts').update({ dad_audio: m.dad_audio }).eq('id', m.id);
  if (old) sb.storage.from('recitations').remove([old]).then(() => {}, () => {});
  toast(`Part ${i + 1} saved in your voice 🎙️`); await reload();
}
async function saveRec(missed = 0) {
  const u = ui(); const m = memo(u.memoId); if (!u.rec?.blob || !m) return;
  const ext = /mp4|aac/.test(u.rec.mime) ? 'm4a' : 'webm';
  const path = `${state.profile.family_id}/${m.id}/${Date.now()}.${ext}`;
  const up = await sb.storage.from('recitations').upload(path, u.rec.blob, { contentType: u.rec.mime || 'audio/webm' });
  if (up.error) return toast('Could not save the recording');
  await sb.from('memo_recordings').insert({ family_id: state.profile.family_id, memo_id: m.id, path, seconds: u.rec.seconds, missed, mime: u.rec.mime });
  URL.revokeObjectURL(u.rec.url); u.rec = null;
  toast(`Sent to ${P()} 🎧`);
}

// ───────── fixing the text and the parts (Dad) ─────────
// Each box is one part. Enter inside a box cuts it in two; ⬆️ joins it with the part above; 🗑 deletes it.
// Parts whose words didn't change keep their progress, tashkeel, meanings and Dad's recording.
function partsEditor(m) {
  const list = ui().parts;
  return `<section class="card" style="gap:12px"><span class="h3">🧩 Fix the text and parts</span>
    <span class="tiny muted">Fix any wrong word. Press Enter inside a part to cut it in two. ⬆️ joins a part with the one above, 🗑 deletes it.</span>
    ${list.map((p, i) => `<div class="col" style="gap:6px;background:var(--soft);border-radius:14px;padding:10px">
      <div class="row between"><span class="tag">${i + 1}${p.o != null && p.t === (m.chunks[p.o] || {}).t ? '' : ' · new'}</span><span class="row" style="gap:6px">
        ${i > 0 ? `<button class="icon-btn" style="background:#fff;width:34px;height:34px" data-act="memoPartJoin" data-c="${i}" aria-label="Join part ${i + 1} with part ${i}">⬆️</button>` : ''}
        <button class="icon-btn" style="background:#fff;width:34px;height:34px" data-act="memoPartDel" data-c="${i}" aria-label="Delete part ${i + 1}">🗑</button></span></div>
      <textarea class="input mp-t" data-c="${i}" rows="${Math.max(2, Math.ceil(p.t.length / 34))}" dir="auto" maxlength="600" style="font-size:18px;line-height:1.8">${esc(p.t)}</textarea></div>`).join('')}
    <button class="btn ghost" data-act="memoPartAdd">+ Add a part</button>
    <div class="row" style="gap:8px"><button class="btn primary grow" data-act="memoPartsSave">Save</button><button class="btn ghost" data-act="memoPartsCancel">Cancel</button></div>
    <span class="tiny muted">Changed or new parts start again from step 1, and get new tashkeel and meanings.</span></section>`;
}
const grabParts = () => { const list = ui().parts; document.querySelectorAll('.mp-t').forEach(t => { const p = list[+t.dataset.c]; if (p) p.t = t.value; }); return list; };

// ───────── saving progress ─────────
async function saveProgress(m, patch = {}) {
  await sb.from('memo_texts').update({ progress: m.progress, ...patch }).eq('id', m.id);
}
const event = (m, kind, chunk = null) => sb.from('memo_events').insert({ family_id: state.profile.family_id, memo_id: m.id, kind, chunk }).then(r => r, () => null); // .then() makes the request actually run
function reviewDue(m, k) { let d = addDays(today(), REVIEW[Math.min(k, REVIEW.length - 1)]); if (m.test_date && m.test_date > today() && d >= m.test_date) d = addDays(m.test_date, -1) > today() ? addDays(m.test_date, -1) : addDays(today(), 1); return d; }

export const memoActions = {
  memoOpen: el => { Object.assign(ui(), { view: 'memo', parts: null, memoId: el.dataset.m, mtab: 'practice', word: null }); render(); window.scrollTo(0, 0); },
  memoTab: el => { ui().mtab = el.dataset.v; ui().word = null; ui().parts = null; render(); if (el.dataset.v === 'record' && isParent()) memoActions.memoLoadRecs(); },
  async memoWord(el) {
    const u = ui(); const m = memo(u.memoId); const ci = +el.dataset.c; const w = el.dataset.w;
    u.word = { m: m.id, c: ci, w, d: el.textContent, loading: false }; render();
    if (findWord(m.chunks[ci], w)) return;
    u.word.loading = true; render();
    const { data } = await sb.functions.invoke('study-pack', { body: { mode: 'word', memo_id: m.id, chunk: ci, word: w } });
    if (data?.word) { m.chunks[ci].words = [...(m.chunks[ci].words || []), data.word]; }
    if (u.word) u.word.loading = false; render();
  },
  memoEditPart: el => { const u = ui(); u.editPart = el.dataset.c === '' ? null : +el.dataset.c; render(); setTimeout(() => document.getElementById('mm-vm')?.focus(), 50); },
  memoMark: el => {
    const ta = document.getElementById('mm-vm'); if (!ta) return;
    const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a;
    ta.value = ta.value.slice(0, a) + el.dataset.k + ta.value.slice(b); ta.focus(); ta.setSelectionRange(a + 1, a + 1);
  },
  memoMarkDel: () => {
    const ta = document.getElementById('mm-vm'); if (!ta) return;
    let a = ta.selectionStart ?? ta.value.length; let st = a;
    while (st > 0 && /[ً-ْٰ]/.test(ta.value[st - 1])) st--;
    if (st === a) return; ta.value = ta.value.slice(0, st) + ta.value.slice(a); ta.focus(); ta.setSelectionRange(st, st);
  },
  memoEditListen: () => { const ta = document.getElementById('mm-vm'); if (ta) say(ta.value, 'ar'); },
  async memoEditSave(el) {
    const m = memo(ui().memoId); const i = +el.dataset.c; const ta = document.getElementById('mm-vm'); if (!m || !ta) return;
    const v = ta.value.replace(/\s+/g, ' ').trim(); if (!v) return toast('The part can’t be empty.');
    const same = normL(v) === normL(m.chunks[i].t);
    const cs = m.chunks.map((c, k) => k === i ? { ...c, vm: v } : c);
    await run(sb.from('memo_texts').update({ chunks: cs }).eq('id', m.id), same ? 'Tashkeel saved ✓' : 'Saved ✓ Taym will hear your spelling');
    m.chunks = cs; ui().editPart = null; await reload();
  },
  async memoEditReset(el) {
    const m = memo(ui().memoId); const i = +el.dataset.c; if (!m) return;
    const cs = m.chunks.map((c, k) => { if (k !== i) return c; const { vm, ...rest } = c; return rest; });
    await run(sb.from('memo_texts').update({ chunks: cs }).eq('id', m.id), 'Back to the AI version');
    m.chunks = cs; ui().editPart = null; await reload();
  },
  memoPartsOpen: () => { const m = memo(ui().memoId); if (!m) return; ui().parts = m.chunks.map((c, i) => ({ t: c.t, o: i })); ui().editPart = null; render(); },
  memoPartsCancel: () => { ui().parts = null; render(); },
  memoPartJoin: el => { const l = grabParts(); const i = +el.dataset.c; l[i - 1] = { t: (l[i - 1].t.trim() + ' ' + l[i].t.trim()).trim(), o: null }; l.splice(i, 1); render(); },
  memoPartDel: el => { const l = grabParts(); const i = +el.dataset.c; if (l.length <= 1) return toast('A text needs at least one part'); const gone = l[i]; l.splice(i, 1); render(); toast(`Part ${i + 1} deleted (not saved yet)`); void gone; },
  memoPartAdd: () => { grabParts().push({ t: '', o: null }); render(); setTimeout(() => { const all = document.querySelectorAll('.mp-t'); all[all.length - 1]?.focus(); }, 50); },
  async memoPartsSave() {
    const m = memo(ui().memoId); if (!m) return;
    // a box with line breaks becomes several parts
    const list = grabParts().flatMap(p => { const ls = p.t.split(/\n+/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean); return ls.length === 1 ? [{ t: ls[0], o: p.o }] : ls.map(t => ({ t, o: null })); });
    if (!list.length) return toast('A text needs at least one part');
    if (list.length > 40) return toast('Up to 40 parts. Join some short ones.');
    const old = m.chunks || []; const prog0 = m.progress || {}; const audio0 = m.dad_audio || {};
    const chunks = [], progress = {}, audio = {}; let changed = false;
    list.forEach((p, i) => {
      const c = p.o != null ? old[p.o] : null;
      if (c && c.t === p.t) { chunks.push(c); if (prog0[p.o]) progress[i] = prog0[p.o]; if (audio0[p.o]) audio[i] = audio0[p.o]; if (p.o !== i) changed = changed || false; }
      else { changed = true; const src = c || old.find(x => x.t && p.t.includes(x.t)); chunks.push({ t: p.t, words: ((c || src)?.words || []).filter(w => p.t.includes(w.w)) }); }
    });
    const same = !changed && chunks.length === old.length && chunks.every((c, i) => c === old[i]);
    if (same) { ui().parts = null; return render(); }
    const kept = new Set(Object.values(audio)); const dropped = Object.values(audio0).filter(x => !kept.has(x));
    const ok = await run(sb.from('memo_texts').update({ chunks, progress, dad_audio: audio, full_text: chunks.map(c => c.t).join('\n') }).eq('id', m.id), 'Saved ✓');
    if (ok === false) return;
    if (dropped.length) sb.storage.from('recitations').remove(dropped).then(() => {}, () => {});
    ui().parts = null;
    if (changed) { await sb.functions.invoke('study-pack', { body: { mode: 'enrich', memo_id: m.id } }).then(() => {}, () => {}); toast('Saved ✓ Adding tashkeel and meanings for the changed parts…'); }
    await reload();
  },
  memoTashkeel: el => { try { localStorage.setItem('brave-full-tashkeel-' + ui().memoId, el.dataset.v); } catch {} render(); },
  async memoImprove() {
    const m = memo(ui().memoId); if (!m) return;
    m.enriching = true; render();
    const { error } = await sb.functions.invoke('study-pack', { body: { mode: 'enrich', memo_id: m.id } });
    if (error) { m.enriching = false; toast('Could not start. Try again.'); render(); return; }
    toast('Improving… it updates by itself in about a minute.');
  },
  memoWordClose: () => { ui().word = null; render(); },
  memoSpeak: el => { const m = memo(ui().memoId); const i = +el.dataset.c; const c = m?.chunks[i]; if (c) say(heard(c), m.language || 'en', { dad: (m.dad_audio || {})[i] }); },
  memoSpeakWord: el => { const m = memo(ui().memoId); const c = m?.chunks[+el.dataset.c]; if (!c) return; const x = findWord(c, el.dataset.w); const i = c.t.split(/\s+/).findIndex(t => STRIP(t).includes(STRIP(el.dataset.w))); const hw = heard(c).split(/\s+/); const full = m.language === 'ar' && i >= 0 && hw.length === c.t.split(/\s+/).length ? hw[i] : (m.language === 'ar' && voweled(c) && i >= 0 ? voweled(c).split(/\s+/)[i] : (x?.w || el.dataset.w)); say(full, m.language || 'en', { slow: true }); },
  memoSpeakText: el => { const m = memo(ui().memoId); if (!m) return; if (el.dataset.what === 'explain') say(m.explain || '', m.language || 'en'); else say(m.chunks.map(heard).join('\n'), m.language || 'en'); },
  memoStart: () => { const u = ui(); const m = memo(u.memoId); u.ms = buildSession(m); u.view = 'mpractice'; render(); window.scrollTo(0, 0); sayCue(m); },
  memoSayCue: () => { const m = memo(ui().memoId); const t = cueText(m, ui().ms?.q[0]); if (t) say(t, m.language || 'en'); },
  memoMissWord: el => { const s = ui().ms; if (!s) return; const i = +el.dataset.w; s.missW = s.missW.includes(i) ? s.missW.filter(x => x !== i) : [...s.missW, i]; render(); },
  memoRecite: () => { const u = ui(); u.ms = { q: [{ type: 'recite' }], done: 0, steps: 0, learned: 0, half: 0, misses: {}, peek: [], missW: [], reveal: false }; u.view = 'mpractice'; render(); window.scrollTo(0, 0); },
  memoGoOn: () => { ui().ms.brk = false; render(); sayCue(memo(ui().memoId)); },
  memoFinish: () => { const u = ui(); u.view = 'memo'; u.ms = null; stopVoice(); render(); window.scrollTo(0, 0); },
  memoPeek: el => { const s = ui().ms; if (!s || s.reveal) return; s.peek.push(+el.dataset.w); s.peeked = true; render(); },
  memoCheck: () => { const s = ui().ms; s.reveal = true; render(); },
  memoMiss: el => { const r = ui().ms.rc; const i = +el.dataset.c; r.missed = r.missed.includes(i) ? r.missed.filter(x => x !== i) : [...r.missed, i]; render(); },
  memoHints: el => { ui().ms.rc.hints = el.checked; render(); },
  async memoGrade(el) {
    const u = ui(); const m = memo(u.memoId); const s = u.ms; const it = s.q.shift(); const ok = el.dataset.v === '1';
    m.progress = { ...(m.progress || {}) };
    // remember his tricky words: peeked words, and words he tapped as missed
    const tricky = [...new Set([...s.peek, ...(s.missW || [])])];
    if (it.i != null && tricky.length) { const p0 = { ...prog(m, it.i) }; const hw = { ...(p0.hw || {}) }; tricky.forEach(w => { hw[w] = Math.min(9, (hw[w] || 0) + 1); }); p0.hw = hw; m.progress[it.i] = p0; }
    if (it.i != null && ok && !tricky.length && prog(m, it.i).hw && (it.type === 'review' || lockIn(prog(m, it.i)))) { const p0 = { ...prog(m, it.i) }; const hw = {}; Object.entries(p0.hw).forEach(([k, v]) => { if (v > 1) hw[k] = v - 1; }); p0.hw = hw; m.progress[it.i] = p0; } // fades once he gets them right on a later day
    s.reveal = false; s.peek = []; s.missW = []; const peeked = s.peeked; s.peeked = false;
    if (it.type === 'chain' || it.type === 'link') {
      s.done++;
      if (ok) { s.steps++; event(m, 'step', it.i ?? null); } else if (!it.again) later(s, { ...it, again: true }, 2);
    } else if (it.type === 'review') {
      const p = { ...prog(m, it.i) }; s.done++;
      if (ok && !peeked) { p.r = (p.r || 0) + 1; p.due = reviewDue(m, p.r); s.steps++; event(m, 'review', it.i); }
      else { p.lv = 2; p.r = 0; p.due = today(); delete p.wait; later(s, { type: 'learn', i: it.i }, 1); }
      m.progress[it.i] = p;
    } else { // learn
      const p = { ...prog(m, it.i) }; p.lv = p.lv || 0;
      if (ok && !(peeked && p.lv >= 3)) {
        s.steps++; s.misses[it.i] = 0;
        if (p.lv === 4 && !lockIn(p) && !rushTest(m)) { // first time by heart → lock in tomorrow
          p.wait = addDays(today(), 1); s.half++; s.done++; event(m, 'step', it.i);
          if (it.i > 0) later(s, { type: 'link', i: it.i }, 0);
          s.brk = 'half';
        } else if (p.lv >= 4) { // locked in (or no time before the test)
          p.lv = DONE; delete p.wait; p.r = 0; p.due = reviewDue(m, 0); s.learned++; s.done++; event(m, 'learned', it.i);
          if (it.i > 0) later(s, { type: 'link', i: it.i }, 0);
          s.brk = true;
        } else { p.lv++; event(m, 'step', it.i); later(s, it, 1); }
      } else {
        s.misses[it.i] = (s.misses[it.i] || 0) + 1;
        if (s.misses[it.i] >= 2 && p.lv > 1) { p.lv--; s.misses[it.i] = 0; if (p.lv < 4) delete p.wait; toast("Let's make it a bit easier"); }
        later(s, it, 2);
      }
      m.progress[it.i] = { ...p, hw: (m.progress[it.i] || {}).hw ?? p.hw };
    }
    render(); window.scrollTo(0, 0); sayCue(m);
    await saveProgress(m);
  },
  async memoReciteDone() {
    const u = ui(); const m = memo(u.memoId); const r = u.ms.rc;
    m.progress = { ...(m.progress || {}) };
    if (u.rec?.blob) await saveRec(r.missed.length);
    if (!r.missed.length) {
      const box = (m.box || 0) + 1; const due = reviewDue(m, box - 1);
      Object.assign(m, { box, due });
      await saveProgress(m, { box, due }); await event(m, 'recite');
      u.ms = { q: [], done: m.chunks.length, steps: 1, learned: 0, misses: {}, peek: [], reveal: false };
      toast('🏆 By heart! +15 points');
    } else {
      r.missed.forEach(i => { m.progress[i] = { ...prog(m, i), lv: 2, r: 0, due: today() }; });
      await saveProgress(m);
      u.ms = { q: r.missed.map(i => ({ type: 'learn', i })), done: 0, steps: 0, learned: 0, misses: {}, peek: [], reveal: false };
    }
    render(); window.scrollTo(0, 0); loadAll().then(render);
  },
  memoRecStart: () => startRec(),
  memoDadRec: el => startRec({ part: +el.dataset.c }),
  async memoDadDel(el) {
    const m = memo(ui().memoId); const i = +el.dataset.c; const path = (m.dad_audio || {})[i]; if (!path) return;
    const d = { ...(m.dad_audio || {}) }; delete d[i]; m.dad_audio = d;
    await run(sb.from('memo_texts').update({ dad_audio: d }).eq('id', m.id), 'Recording removed');
    sb.storage.from('recitations').remove([path]).then(() => {}, () => {}); await reload();
  },
  memoRecStop: () => { try { rec?.stop(); } catch {} },
  async memoRecSave() { await saveRec(0); await reload(); },
  async memoLoadRecs() {
    const u = ui(); const recs = (state.d.memoRecs || []).filter(r => r.memo_id === u.memoId); u.recUrls ||= {};
    for (const r of recs) if (!u.recUrls[r.id]) { const { data } = await sb.storage.from('recitations').createSignedUrl(r.path, 3600); if (data?.signedUrl) u.recUrls[r.id] = data.signedUrl; }
    render();
  },
  async memoTestDate() {
    const v = document.getElementById('mm-test')?.value || null; const m = memo(ui().memoId);
    if (v && m) { // bring learned parts forward so all are repeated before the test
      const before = addDays(v, -1) > today() ? addDays(v, -1) : today();
      m.progress = { ...(m.progress || {}) }; Object.keys(m.progress).forEach(k => { if (m.progress[k].lv >= DONE && m.progress[k].due > before) m.progress[k] = { ...m.progress[k], due: before }; });
    }
    await run(sb.from('memo_texts').update({ test_date: v, progress: m.progress, ...(v && m.due && m.due > v ? { due: addDays(v, -1) } : {}) }).eq('id', m.id), v ? 'Test date saved' : 'Test date removed');
    await reload();
  },
  async memoDelete(el) {
    if (!confirm('Delete this text and its progress?')) return;
    const recs = (state.d.memoRecs || []).filter(r => r.memo_id === el.dataset.m).map(r => r.path);
    if (recs.length) await sb.storage.from('recitations').remove(recs);
    await run(sb.from('memo_texts').delete().eq('id', el.dataset.m), 'Deleted');
    Object.assign(ui(), { view: 'list', memoId: null }); await reload();
  }
};

// for Dad's Today card and the report
export function memoSummaryLine() {
  const ms = memos().filter(m => m.status === 'ready'); if (!ms.length) return '';
  const newRecs = (state.d.memoRecs || []).filter(r => localDay(r.created_at) >= addDays(today(), -2)).length;
  return `<span class="tiny muted bold">🧠 ${ms.map(m => `<span dir="auto">${esc(m.title || 'Text')}</span> ${memoPct(m)}%`).slice(0, 3).join(' · ')}${newRecs ? ` · 🎧 ${newRecs} new recording${newRecs === 1 ? '' : 's'}` : ''}</span>`;
}
