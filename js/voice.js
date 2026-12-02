// Friendly read-aloud: Dad's own recording first, then a neural voice (Azure, chosen by Taym), then the phone's voice.
import { sb, state, esc, render, toast, speak } from './core.js';
import { ic } from './icons.js';

export const VOICES = {
  ar: [['layla', 'Layla', 'Lebanese · warm'], ['rami', 'Rami', 'Lebanese · calm']],
  fr: [['denise', 'Denise', 'French · soft'], ['henri', 'Henri', 'French · friendly']],
  en: [['jenny', 'Jenny', 'English · cheerful'], ['guy', 'Guy', 'English · calm']]
};
const SAMPLE = { ar: 'أَهْلًا يا تَيْم! هَيّا نَتَعَلَّمُ مَعًا.', fr: 'Bonjour Taym ! On apprend ensemble ?', en: "Hi Taym! Let's learn together." };
const LANGNAME = { ar: 'Arabic', fr: 'French', en: 'English' };
const PHONE = { ar: 'ar-SA', fr: 'fr-FR', en: 'en-US' };
const KEY = l => 'brave-voice-' + l;
export const voiceFor = l => { try { return localStorage.getItem(KEY(l)) || VOICES[l]?.[0]?.[0]; } catch { return VOICES[l]?.[0]?.[0]; } };

const audio = typeof Audio !== 'undefined' ? new Audio() : null;
let unlocked = false, cloudOff = false, playing = null;
const urls = new Map();
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
// iPhones only allow sound that starts from a tap: prime the player during the tap, then play the real audio when it arrives
function unlock() { if (!audio || unlocked) return; try { audio.src = SILENT; audio.play().then(() => { unlocked = true; }).catch(() => {}); } catch {} }
// ── show on the tapped button whether the voice is loading or playing ──
const SPEAK_ACTS = new Set(['studySpeakCard', 'studySpeak', 'memoSpeak', 'memoSpeakWord', 'memoSpeakText', 'voiceTry', 'memoEditListen']);
let tapped = null, btn = null, btnHTML = '', btnSel = '', shown = 'idle';
const selOf = b => '[data-act="' + b.dataset.act + '"]' + ['c', 'w', 'what', 'v', 'l', 'i', 'id', 'side'].filter(k => b.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(b.dataset[k])}"]`).join('');
// the screen can redraw while a sound plays: find the same button again
const liveBtn = () => (btn && btn.isConnected) ? btn : (btnSel ? (btn = document.querySelector(btnSel)) : null);
if (typeof document !== 'undefined') document.addEventListener('click', e => { const b = e.target.closest?.('[data-act]'); if (b && SPEAK_ACTS.has(b.dataset.act)) tapped = b; }, true);
function btnState(st) {
  shown = st;
  if (st === 'idle') { const b = liveBtn(); if (b) { b.innerHTML = btnHTML; b.classList.remove('voice-on', 'voice-wait'); b.removeAttribute('aria-busy'); } btn = null; btnSel = ''; return; }
  if (!btnSel) { if (!tapped || !tapped.isConnected) return; btn = tapped; btnHTML = btn.innerHTML; btnSel = selOf(btn); }
  if (!liveBtn()) return;
  const wide = btn.textContent.replace(/[^\p{L}]/gu, '').length > 0 || btn.offsetWidth > 60;
  btn.classList.toggle('voice-wait', st === 'loading'); btn.classList.toggle('voice-on', st === 'playing');
  btn.setAttribute('aria-busy', st === 'loading' ? 'true' : 'false');
  btn.innerHTML = st === 'loading' ? (wide ? '⏳ Loading…' : '⏳') : (wide ? '⏹ Stop' : '⏹');
}
let phase = 'idle'; // idle | loading | playing (audio file)
if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') new MutationObserver(() => {
  if (shown !== 'idle' && btnSel && !(btn && btn.isConnected)) { const b = document.querySelector(btnSel); if (b) { btn = b; btnState(shown); } }
}).observe(document.documentElement, { childList: true, subtree: true });
if (audio) {
  audio.addEventListener('playing', () => { if (phase === 'loading' && !audio.src.startsWith('data:')) { phase = 'playing'; btnState('playing'); } });
  ['ended', 'pause', 'error'].forEach(ev => audio.addEventListener(ev, () => { if (phase === 'playing') { phase = 'idle'; btnState('idle'); } }));
}
export function stopVoice() { phase = 'idle'; try { audio && audio.pause(); } catch {} try { speechSynthesis.cancel(); } catch {} playing = null; btnState('idle'); }

async function play(url) {
  if (!audio) return false;
  try { audio.src = url; audio.currentTime = 0; await audio.play(); return true; } catch { return false; }
}

// text: what to read; lang: 'ar'|'fr'|'en'; opts.dad: storage path of Dad's recording; opts.slow: slower (single words)
export async function say(text, lang = 'en', opts = {}) {
  unlock();
  lang = PHONE[lang] ? lang : 'en';
  const key = `${opts.dad || ''}|${voiceFor(lang)}|${opts.slow ? 1 : 0}|${text}`;
  const busy = shown !== 'idle' && tapped && btnSel && tapped.matches(btnSel);
  if (busy) { stopVoice(); tapped = null; return; } // tap again to stop
  stopVoice(); playing = key; phase = 'loading'; btnState('loading');
  if (opts.dad) {
    let u = urls.get('dad:' + opts.dad);
    if (!u) { const { data } = await sb.storage.from('recitations').createSignedUrl(opts.dad, 3600); u = data?.signedUrl; if (u) urls.set('dad:' + opts.dad, u); }
    if (u && await play(u)) return;
  }
  const v = voiceFor(lang);
  if (!cloudOff && v !== 'phone' && text.trim()) {
    let u = urls.get(key);
    if (!u) {
      const { data, error } = await sb.functions.invoke('tts', { body: { text, lang, voice: v, rate: opts.slow ? -25 : -10 } });
      if (error) {
        let code = ''; try { code = (await error.context.json()).error; } catch {}
        if (code === 'not_configured') cloudOff = true;
        else if (code === 'limit') toast('Voice limit reached for today; using the phone voice.');
      } else if (data?.url) { u = data.url; urls.set(key, u); }
    }
    if (playing !== key) return; // another sound was asked for meanwhile
    if (u && await play(u)) return;
  }
  phase = 'speech';
  speak(text, PHONE[lang], opts.slow ? 0.75 : 0.9, { onstart: () => btnState('playing'), onend: () => { if (phase === 'speech') { phase = 'idle'; btnState('idle'); } } });
}

// ───────── voice picker ─────────
export function voiceSheet() {
  if (!state.ui.voiceSheet) return '';
  return `<div class="sheet-bg" data-act="voiceClose"></div><section class="card sheet" role="dialog" aria-label="Choose a voice" style="gap:12px;max-height:80vh;overflow:auto">
    <div class="row between"><span class="h2">🗣️ Choose your voice</span><button class="icon-btn" style="background:var(--soft)" data-act="voiceClose" aria-label="Close">${ic.close(18)}</button></div>
    ${Object.keys(VOICES).map(l => `<div class="col" style="gap:8px"><span class="small bold muted">${LANGNAME[l]}</span>
      ${[...VOICES[l], ['phone', 'Phone voice', 'built into the phone']].map(([k, n, d]) => `<div class="row" style="gap:8px">
        <button class="list-item grow" style="text-align:left;border:2px solid ${voiceFor(l) === k ? 'var(--primary)' : 'transparent'};cursor:pointer" data-act="voicePick" data-l="${l}" data-v="${k}" aria-pressed="${voiceFor(l) === k}">
          <span class="grow col tight"><span class="bold">${esc(n)}${voiceFor(l) === k ? ' ✓' : ''}</span><span class="tiny muted">${esc(d)}</span></span></button>
        <button class="icon-btn" style="background:var(--soft);width:44px;height:44px" data-act="voiceTry" data-l="${l}" data-v="${k}" aria-label="Listen to ${esc(n)}">▶️</button></div>`).join('')}</div>`).join('')}
    <span class="tiny muted">Lessons you or Dad recorded always play in Dad's voice first.</span></section>`;
}
export const voiceActions = {
  voiceOpen: () => { state.ui.voiceSheet = true; render(); },
  voiceClose: () => { state.ui.voiceSheet = false; stopVoice(); render(); },
  voicePick: el => { try { localStorage.setItem(KEY(el.dataset.l), el.dataset.v); } catch {} urls.clear(); render(); voiceActions.voiceTry(el); },
  voiceTry: el => {
    const l = el.dataset.l, prev = voiceFor(l);
    try { localStorage.setItem(KEY(l), el.dataset.v); } catch {}
    say(SAMPLE[l], l).finally(() => { if (el.dataset.act === 'voiceTry') try { localStorage.setItem(KEY(l), prev); } catch {} });
  }
};
