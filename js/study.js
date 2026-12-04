// Study Pack: photo of a book page → lesson pack (summary, key points, flashcards, quiz) + spaced review.
import { speak, sb, state, esc, kid, P, today, addDays, localDay, render, toast, run, loadAll } from './core.js';
import { ic } from './icons.js';
import { say, voiceSheet } from './voice.js';
import { focusCard } from './focus.js';
import { memoListSection, memoView, memoPractice, memoDueCount, memoSummaryLine } from './memorize.js';

const INTERVAL = [0, 1, 2, 4, 7, 14];          // days until the card comes back, by box
const SESSION = 10;                             // cards per review round (short rounds for focus)
const SUBJECTS = ['Math', 'Science', 'Arabic', 'French', 'English', 'Social studies', 'Other'];
const LANG = { ar: 'ar-SA', fr: 'fr-FR', en: 'en-US' };
const ui = () => (state.ui.study ||= { view: 'list' });
const packs = () => state.d.packs || [];
const cards = () => state.d.cards || [];
const pack = id => packs().find(p => p.id === id);
const cardsOf = id => cards().filter(c => c.pack_id === id).sort((a, b) => a.sort - b.sort);
const due = () => cards().filter(c => c.due <= today() && pack(c.pack_id)?.status === 'ready');
const learned = cs => cs.filter(c => c.box >= 3).length;
const reload = async () => { await loadAll(); render(); };
const isParent = () => state.profile?.role === 'parent';
const fmtD = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const daysTo = d => Math.round((new Date(d + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 864e5);

function mastery(p) {
  const cs = cardsOf(p.id); if (!cs.length) return 0;
  return Math.round(100 * cs.reduce((s, c) => s + Math.min(c.box, 3), 0) / (cs.length * 3));
}
const bar = (v, color = 'var(--primary)') => `<div style="height:10px;border-radius:5px;background:var(--soft);overflow:hidden"><div style="height:100%;width:${v}%;background:${color};border-radius:5px"></div></div>`;
const timerPill = () => { try { const t = JSON.parse(localStorage.getItem('brave-focus-timer') || 'null'); if (t && (t.mode === 'sprint' || t.mode === 'break') && t.end > Date.now()) { const s = Math.ceil((t.end - Date.now()) / 1000); return `<span class="tag ${t.mode === 'sprint' ? 'primary' : 'teal'}">⏱ <span id="focus-time">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</span></span>`; } } catch {} return ''; };

// ───────── entry points ─────────
export function studyEntryCard() {
  const d = due().length + memoDueCount(), n = packs().filter(p => p.status === 'ready').length + (state.d.memos || []).filter(m => m.status === 'ready').length;
  return `<section class="card" style="flex-direction:row;align-items:center;gap:14px">
    <span style="font-size:34px" aria-hidden="true">📸</span>
    <div class="col tight grow"><span class="bold">Study a lesson</span>
      <span class="small muted bold">${d ? `${d} thing${d === 1 ? '' : 's'} to practise today` : n ? `${n} lesson${n === 1 ? '' : 's'} · all done for today ✓` : 'Cards, quizzes and learning by heart'}</span></div>
    <button class="btn sm ${d ? 'primary' : 'ghost'}" data-act="studyOpen">${d ? 'Review' : 'Open'}</button></section>`;
}
export const dueCount = () => due().length + memoDueCount();

export function studyView(inParent = false) {
  const u = ui();
  const back = isParent() ? 'today' : 'focus';
  const views = { list, new: newPack, pack: packView, review, quiz, memo: memoView, mpractice: memoPractice };
  const inner = (views[u.view] || list)();
  const top = `<header class="row between"><div class="row">${u.view === 'list' ? '' : `<button class="icon-btn" data-act="studyBack" aria-label="Back">${ic.back()}</button>`}<span class="h1">${u.view === 'review' ? 'Review' : u.view === 'new' ? 'New lesson' : u.view === 'memo' || u.view === 'mpractice' ? 'Learn by heart' : 'Study'}</span></div><span class="row" style="gap:8px">${timerPill()}<button class="icon-btn" style="background:var(--soft)" data-act="voiceOpen" aria-label="Choose the reading voice">🗣️</button></span></header>`;
  return inParent ? top + inner + voiceSheet() : `<div class="screen">${top}${inner}${voiceSheet()}</div>`;
}

// ───────── list ─────────
function list() {
  const d = due();
  const ps = packs();
  const focusTop = isParent() ? parentStudyLine() : focusCard();
  const tests = ps.filter(p => p.test_date && p.test_date >= today()).sort((a, b) => a.test_date.localeCompare(b.test_date));
  return `
    ${focusTop}
    ${d.length ? `<section class="card tint" style="align-items:center;text-align:center;gap:8px"><span class="display" style="font-size:40px">${d.length}</span>
      <span class="bold">card${d.length === 1 ? '' : 's'} to review today</span><span class="small muted">Short rounds of up to ${SESSION}. +1 point for each card.</span>
      <button class="btn primary block" data-act="studyReview">Start review</button></section>`
    : ps.some(p => p.status === 'ready') ? `<section class="card soft center" style="align-items:center"><span style="font-size:30px">✅</span><span class="bold">All reviewed for today!</span><span class="small muted">Your cards come back in a few days so you don't forget them.</span></section>` : ''}
    ${tests.length ? `<section class="card" style="background:#FFF6E3;box-shadow:none">${tests.map(p => `<span class="small bold">📅 Test ${daysTo(p.test_date) === 0 ? 'today' : daysTo(p.test_date) === 1 ? 'tomorrow' : 'on ' + fmtD(p.test_date)}: <span dir="auto">${esc(p.title || p.subject || 'Lesson')}</span></span>`).join('')}</section>` : ''}
    <div class="row" style="gap:10px"><button class="btn ${d.length ? 'ghost' : 'primary'} grow" data-act="studyNew" data-mode="cards">🃏 New lesson</button><button class="btn ${d.length ? 'ghost' : 'primary'} grow" data-act="studyNew" data-mode="memorize">🧠 Learn by heart</button></div>
    ${memoListSection()}
    <section class="col" style="gap:10px"><h2 class="h2">🃏 My lessons</h2>
      ${ps.map(p => p.status === 'reading' ? `<div class="list-item"><span class="spin" aria-hidden="true">⏳</span><span class="grow col tight"><span class="bold">Reading your page…</span><span class="tiny muted">Usually under a minute. You can leave this screen.</span></span></div>`
        : p.status === 'error' ? `<div class="list-item" style="align-items:flex-start"><span aria-hidden="true">⚠️</span><span class="grow col tight wrap-any"><span class="bold">Couldn't make this lesson</span><span class="small">${esc(p.error || '')}</span></span><button class="icon-btn" style="background:var(--soft);width:36px;height:36px" data-act="studyDelPack" data-p="${p.id}" aria-label="Remove">${ic.close(16)}</button></div>`
        : `<button class="list-item" style="text-align:left;width:100%;border:none;cursor:pointer" data-act="studyPack" data-p="${p.id}">
            <span style="font-size:26px" aria-hidden="true">${subjectEmoji(p.subject)}</span>
            <span class="grow col tight wrap-any" style="gap:4px"><span class="bold" dir="auto">${esc(p.title || 'My lesson')}</span>
              <span class="tiny muted bold">${esc(p.subject || '')}${p.subject ? ' · ' : ''}${fmtD(localDay(p.created_at))} · ${cardsOf(p.id).length} cards${p.test_date && p.test_date >= today() ? ` · 📅 ${fmtD(p.test_date)}` : ''}</span>
              ${bar(mastery(p), mastery(p) >= 80 ? 'var(--teal)' : 'var(--primary)')}<span class="tiny bold" style="color:${mastery(p) >= 80 ? 'var(--teal)' : 'var(--muted)'}">${mastery(p)}% learned</span></span></button>`).join('') || '<div class="empty">No lessons yet. Take a photo of a page from your book to start.</div>'}
    </section>`;
}
const subjectEmoji = s => ({ Math: '➗', Science: '🔬', Arabic: '📗', French: '📘', English: '📕', 'Social studies': '🌍' })[s] || '📚';

// ───────── new pack ─────────
// Three ways in: a photo (printed or handwritten), pasted text, or a website link.
// For Learn by heart the text is always shown for checking first, and each line becomes one part.
const linesOf = t => String(t || '').split(/\n/).map(x => x.trim()).filter(Boolean);
function partsNote(u) {
  const n = linesOf(u.typed).length;
  return u.lineParts !== false && n > 1 ? `🧩 ${n} parts: one per line` : '🧩 The app will cut it into small parts';
}
function newPack() {
  const u = ui(); const imgs = u.imgs || [];
  if (u.sending) return `<section class="card" style="align-items:center;text-align:center;gap:12px;padding:28px 16px"><span class="spin" style="font-size:44px">📖</span><span class="h2">${u.sending === 'read' ? 'Reading the page…' : u.sending === 'url' ? 'Opening the page…' : 'Sending…'}</span><span class="small muted">${u.sending === 'read' ? 'About 30 seconds. Then you can check every word.' : u.sending === 'url' ? 'Looking for the text on that page.' : 'Then it takes about a minute to get it ready.'}</span></section>`;
  const memo = u.mode === 'memorize'; const src = u.src || 'photo';
  const srcTabs = `<div class="seg">${[['photo', '📷 Photo'], ['paste', '📋 Paste text'], ['link', '🔗 Web link']].map(([k, l]) => `<button data-act="studySrc" data-v="${k}" class="${src === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  let step1 = '';
  if (src === 'photo') step1 = `<span class="small muted">Flat page, good light, the whole page inside the photo. Up to 4 pages. A screenshot of a website works too (🖼️ Gallery).</span>
      <div class="row" style="gap:10px">
        <label class="btn primary grow" style="cursor:pointer">📷 Camera<input type="file" accept="image/*" capture="environment" data-change="studyPhoto" hidden></label>
        <label class="btn ghost grow" style="cursor:pointer">🖼️ Gallery<input type="file" accept="image/*" multiple data-change="studyPhoto" hidden></label>
      </div>
      <label class="row small bold" style="gap:8px;cursor:pointer"><input type="checkbox" data-change="studyHand" ${u.hand ? 'checked' : ''} style="width:20px;height:20px"> ✍️ It's handwritten</label>
      ${imgs.length ? `<div class="row wrap" style="gap:10px">${imgs.map((im, i) => `<div style="position:relative;width:84px;height:110px;border-radius:12px;overflow:hidden;background:var(--soft)"><img src="data:${im.media_type};base64,${im.data}" alt="Page ${i + 1}" style="width:100%;height:100%;object-fit:cover">
        <button class="icon-btn" style="position:absolute;top:4px;right:4px;width:28px;height:28px;background:rgba(255,255,255,.9)" data-act="studyRmPhoto" data-i="${i}" aria-label="Remove page ${i + 1}">${ic.close(14)}</button>
        <span class="tiny bold" style="position:absolute;bottom:4px;left:6px;background:rgba(255,255,255,.9);border-radius:6px;padding:0 5px">${i + 1}</span></div>`).join('')}</div>` : ''}
      ${memo ? `<span class="tiny muted">You'll see the text first, to fix any word before it's cut into parts.</span>` : ''}`;
  if (src === 'paste') step1 = `${u.checkNote ? `<div class="card soft" style="gap:4px;padding:12px"><span class="small bold">👀 Check it against the book</span><span class="tiny">Fix any wrong word, delete what he doesn't need to learn.${memo ? ' Each line becomes one part: press Enter to cut a part, join two lines to make one part.' : ''}${/\[\?\]/.test(u.typed || '') ? ' <b>[?]</b> marks a word that couldn\'t be read.' : ''}</span></div>` : `<span class="small muted">Paste text you copied, or type it. ${memo ? 'Each line becomes one part.' : ''}</span>`}
      <textarea class="input" id="study-typed" rows="${Math.min(16, Math.max(6, linesOf(u.typed).length + 2))}" dir="auto" maxlength="8000" data-change="studyTyped" data-input="studyTypedLive" placeholder="Paste or type the text here" style="font-size:17px;line-height:1.8">${esc(u.typed || '')}</textarea>
      <div class="row wrap" style="gap:8px"><button class="btn sm ghost" data-act="studyPasteClip">📋 Paste</button>${u.typed ? `<button class="btn sm ghost" data-act="studyClearText">Clear</button>` : ''}</div>
      ${memo ? `<label class="row small bold" style="gap:8px;cursor:pointer"><input type="checkbox" data-change="studyLineParts" ${u.lineParts !== false ? 'checked' : ''} style="width:20px;height:20px"> Each line is one part</label><span class="tiny muted bold" id="study-parts">${partsNote(u)}</span>` : ''}`;
  if (src === 'link') step1 = `<span class="small muted">For a website where you can't copy the text: paste its address (in the browser, tap Share → Copy link).</span>
      <div class="row" style="gap:8px"><input class="input grow" id="study-url" type="url" inputmode="url" placeholder="https://…" value="${esc(u.url || '')}" aria-label="Web page address"><button class="btn sm ghost" data-act="studyPasteUrl" aria-label="Paste the address">📋</button></div>
      <button class="btn primary" data-act="studyFetchUrl">🔗 Get the text</button>
      <span class="tiny muted">If a page doesn't work, take a screenshot and use 📷 Photo → 🖼️ Gallery.</span>`;
  const label = src === 'link' ? '' : memo && src === 'photo' ? `📖 Read the text${imgs.length > 1 ? ` (${imgs.length} pages)` : ''}` : `✨ ${memo ? 'Prepare it to learn by heart' : 'Make my lesson cards'}${src === 'photo' && imgs.length > 1 ? ` (${imgs.length} pages)` : ''}`;
  return `<div class="seg"><button data-act="studyMode" data-v="cards" class="${memo ? '' : 'on'}">🃏 Understand it</button><button data-act="studyMode" data-v="memorize" class="${memo ? 'on' : ''}">🧠 Learn by heart</button></div>
    <span class="small muted" style="margin-top:-8px">${memo ? 'For poems, definitions, rules or texts you must say word for word. It gets cut into small parts, with the meaning of hard words.' : 'For lessons to understand: a short summary, flashcards and a quiz.'}</span>
    <section class="card" style="gap:12px"><span class="bold">1. Where is the text?</span>${srcTabs}${step1}</section>
    <section class="card" style="gap:10px"><span class="bold">2. Which subject? <span class="muted small">(optional)</span></span>
      <div class="row wrap" style="gap:8px">${SUBJECTS.map(s => `<button class="pill ${u.subject === s ? 'on' : ''}" data-act="studySubject" data-v="${s}">${subjectEmoji(s)} ${s}</button>`).join('')}</div></section>
    ${label ? `<button class="btn primary block" data-act="studySend">${label}</button>` : ''}
    <span class="tiny muted center">Photos and pages are read by an AI. Only the school text is used, and photos aren't saved.</span>`;
}

async function resize(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return { media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.82).split(',')[1] };
}

// ───────── one pack ─────────
function packView() {
  const u = ui(); const p = pack(u.packId);
  if (!p) { u.view = 'list'; return list(); }
  if (p.status === 'reading') return `<section class="card" style="align-items:center;text-align:center;gap:12px;padding:28px 16px"><span class="spin" style="font-size:44px">📖</span><span class="h2">Reading your page…</span><span class="small muted">Usually under a minute. Your cards will appear here.</span></section>`;
  if (p.status === 'error') return `<section class="card" style="gap:10px"><span class="h3">Couldn't make this lesson</span><span>${esc(p.error || '')}</span><button class="btn primary" data-act="studyNew">Try another photo</button></section>`;
  const tab = u.tab || 'learn';
  const cs = cardsOf(p.id);
  const lang = LANG[p.language] || 'en-US';
  const tabs = [['learn', 'Learn'], ['cards', `Cards (${cs.length})`], ['quiz', 'Quiz'], ['text', 'Page text']];
  let body = '';
  if (tab === 'learn') body = `<section class="card" style="gap:10px" dir="auto"><div class="row between"><span class="h3">In short</span><button class="btn sm ghost" data-act="studySpeak" data-what="summary">🔊 Listen</button></div>
      <p style="margin:0;font-size:17px;line-height:1.6" dir="auto">${esc(p.summary || '')}</p></section>
    <section class="card" style="gap:8px"><div class="row between"><span class="h3">Remember these</span><button class="btn sm ghost" data-act="studySpeak" data-what="points">🔊 Listen</button></div>
      ${(p.key_points || []).map((k, i) => `<div class="row" style="align-items:flex-start;gap:10px"><span class="tag primary" style="flex-shrink:0">${i + 1}</span><span class="bold wrap-any" dir="auto" style="font-size:16px">${esc(k)}</span></div>`).join('')}</section>
    <div class="row" style="gap:10px"><button class="btn primary grow" data-act="studyPractice">🃏 Practise</button><button class="btn ghost grow" data-act="studyQuiz">⭐ Quiz</button></div>`;
  if (tab === 'cards') body = `<button class="btn primary block" data-act="studyPractice">🃏 Practise all ${cs.length} cards</button>
    ${cs.map(c => u.edit === c.id ? `<section class="card" style="gap:8px"><input class="input" id="sc-q" value="${esc(c.q)}" dir="auto" aria-label="Question"><textarea class="input" id="sc-a" rows="2" dir="auto" aria-label="Answer">${esc(c.a)}</textarea>
        <div class="row" style="gap:8px"><button class="btn sm primary" data-act="studySaveCard" data-c="${c.id}">Save</button><button class="btn sm ghost" data-act="studyEditCard" data-c="">Cancel</button><span class="grow"></span><button class="btn sm ghost" data-act="studyDelCard" data-c="${c.id}">${ic.trash(14)} Delete</button></div></section>`
      : `<div class="list-item" style="align-items:flex-start"><span class="grow col tight wrap-any" dir="auto"><span class="bold">${esc(c.q)}</span><span class="small muted">${esc(c.a)}</span></span>
        <span class="tag ${c.box >= 3 ? 'teal' : ''}" style="flex-shrink:0">${c.box >= 3 ? '✓' : '·'.repeat(c.box + 1)}</span><button class="icon-btn" style="background:var(--soft);width:34px;height:34px;flex-shrink:0" data-act="studyEditCard" data-c="${c.id}" aria-label="Edit card">✏️</button></div>`).join('')}
    <section class="card" style="gap:8px"><span class="small bold">Add your own card</span><input class="input" id="sc-newq" placeholder="Question" dir="auto"><input class="input" id="sc-newa" placeholder="Answer" dir="auto"><button class="btn sm ghost" data-act="studyAddCard">Add card</button></section>`;
  if (tab === 'quiz') body = `<section class="card" style="align-items:center;text-align:center;gap:10px"><span style="font-size:40px">⭐</span><span class="h3">${(p.quiz || []).length} questions</span>
      <span class="small muted">+5 points for finishing, +3 more if you get them all right.</span>${quizBest(p)}
      <button class="btn primary block" data-act="studyQuiz">Start the quiz</button></section>`;
  if (tab === 'text') body = `<section class="card" style="gap:8px"><div class="row between"><span class="h3">Text from the page</span><button class="btn sm ghost" data-act="studySpeak" data-what="text">🔊 Listen</button></div>
      <textarea class="input" id="sp-text" rows="12" dir="auto" style="font-size:15px;line-height:1.5">${esc(p.source_text || '')}</textarea>
      <button class="btn sm ghost" data-act="studySaveText">Save changes</button><span class="tiny muted">If a word was read wrong, fix it here.</span></section>`;
  return `<section class="col tight"><span class="h2 wrap-any" dir="auto">${esc(p.title || 'My lesson')}</span><span class="small muted bold">${subjectEmoji(p.subject)} ${esc(p.subject || '')} · ${mastery(p)}% learned</span>${bar(mastery(p))}</section>
    <div class="seg" style="overflow-x:auto">${tabs.map(([k, l]) => `<button data-act="studyTab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${body}
    <section class="card" style="gap:8px"><span class="small bold">📅 Test date ${isParent() ? '' : '(ask ' + esc(P()) + ')'}</span>
      <div class="row" style="gap:8px"><input class="input grow" type="date" id="sp-test" value="${p.test_date || ''}" min="${today()}" aria-label="Test date"><button class="btn sm ghost" data-act="studyTestDate">Save</button></div>
      <span class="tiny muted">Cards are planned so every card is reviewed again before the test.</span></section>
    <button class="btn ghost sm" style="align-self:center;color:var(--rose)" data-act="studyDelPack" data-p="${p.id}">${ic.trash(14)} Delete this lesson</button>`;
}
function quizBest(p) {
  const qs = (state.d.quizzes || []).filter(q => q.pack_id === p.id);
  if (!qs.length) return '';
  const best = qs.reduce((a, q) => q.score / q.total > a.score / a.total ? q : a);
  return `<span class="small bold">Best so far: ${best.score} of ${best.total}${best.score === best.total ? ' 🏆' : ''}</span>`;
}

// ───────── flashcard review ─────────
function review() {
  const u = ui(); const r = u.rev;
  if (!r) { u.view = 'list'; return list(); }
  if (!r.queue.length) return `<section class="card" style="align-items:center;text-align:center;gap:12px;padding:26px 16px"><span style="font-size:52px">🎉</span><span class="h2">Round done!</span>
      <span class="bold">${r.done} card${r.done === 1 ? '' : 's'} · ${r.knew} you knew</span><span class="small muted">Great memory work. The cards you knew come back in a few days.</span>
      ${r.more && due().length ? `<button class="btn primary block" data-act="studyReview">Do another round (${Math.min(SESSION, due().length)} cards)</button>` : ''}
      <button class="btn ghost block" data-act="studyBack">Finish</button></section>`;
  const c = cards().find(x => x.id === r.queue[0]);
  if (!c) { r.queue.shift(); return review(); }
  const p = pack(c.pack_id);
  const total = r.done + r.queue.length;
  return `<div class="row between"><span class="small bold muted">${subjectEmoji(p?.subject)} <span dir="auto">${esc(p?.title || '')}</span></span><span class="small bold muted">${r.done + 1} / ${total}</span></div>
    ${bar(Math.round(100 * r.done / Math.max(1, total)))}
    <button class="card" data-act="studyFlip" style="min-height:260px;align-items:center;justify-content:center;text-align:center;border:none;cursor:pointer;${r.flipped ? 'background:var(--primary-soft)' : ''}" aria-live="polite">
      <span class="tiny bold muted">${r.flipped ? 'ANSWER' : 'QUESTION'}</span>
      <span class="display wrap-any" dir="auto" style="font-size:${(r.flipped ? c.a : c.q).length > 80 ? 20 : 26}px;line-height:1.3">${esc(r.flipped ? c.a : c.q)}</span>
      ${r.flipped ? `<span class="small muted wrap-any" dir="auto">${esc(c.q)}</span>` : '<span class="small muted">Say the answer out loud, then tap to check</span>'}
    </button>
    ${r.flipped ? `<div class="row" style="gap:10px"><button class="btn ghost grow" style="min-height:60px" data-act="studyGrade" data-v="0">🔁 Again</button><button class="btn teal grow" style="min-height:60px" data-act="studyGrade" data-v="1">✅ I knew it</button></div>`
      : `<button class="btn primary block" style="min-height:60px" data-act="studyFlip">Show answer</button>`}
    <button class="btn ghost sm" style="align-self:center" data-act="studySpeakCard">🔊 Listen</button>`;
}

// ───────── quiz ─────────
function quiz() {
  const u = ui(); const z = u.qz; const p = z && pack(z.packId);
  if (!p) { u.view = 'list'; return list(); }
  const qs = p.quiz || [];
  if (z.i >= qs.length) return `<section class="card" style="align-items:center;text-align:center;gap:12px;padding:26px 16px"><span style="font-size:52px">${z.score === qs.length ? '🏆' : '⭐'}</span>
      <span class="h2">${z.score} of ${qs.length}</span><span class="bold">${z.score === qs.length ? 'Perfect! +8 points' : z.score >= qs.length / 2 ? 'Great job! +5 points' : 'Well done for finishing! +5 points'}</span>
      <span class="small muted">${z.score < qs.length ? 'The cards will help with the ones you missed.' : 'You really know this lesson.'}</span>
      <button class="btn primary block" data-act="studyQuiz">Try again</button><button class="btn ghost block" data-act="studyBack">Back to the lesson</button></section>`;
  const q = qs[z.i];
  return `<div class="row between"><span class="small bold muted" dir="auto">${esc(p.title || '')}</span><span class="small bold muted">Question ${z.i + 1} of ${qs.length}</span></div>
    ${bar(Math.round(100 * z.i / qs.length), 'var(--sun)')}
    <section class="card" style="gap:12px"><span class="h3 wrap-any" dir="auto" style="font-size:19px;line-height:1.4">${esc(q.q)}</span>
      ${q.options.map((o, i) => { const chosen = z.pick === i, right = i === q.answer, show = z.pick != null;
        return `<button class="list-item" style="width:100%;text-align:start;border:2px solid ${show && right ? 'var(--teal)' : show && chosen ? 'var(--rose)' : 'transparent'};background:${show && right ? 'var(--teal-bg, #E3F4F2)' : show && chosen ? '#FBE6EF' : 'var(--soft)'};cursor:pointer" data-act="studyPick" data-i="${i}" ${show ? 'disabled' : ''} dir="auto">
          <span class="tag" style="flex-shrink:0">${'ABCD'[i]}</span><span class="grow bold wrap-any">${esc(o)}</span>${show && right ? '✅' : show && chosen ? '❌' : ''}</button>`; }).join('')}
      ${z.pick != null ? `<div class="card soft" style="gap:4px"><span class="bold">${z.pick === q.answer ? 'Yes! 🎉' : 'Not quite. Good try!'}</span><span class="small wrap-any" dir="auto">${esc(q.why || '')}</span></div>
        <button class="btn primary block" data-act="studyNextQ">${z.i + 1 < qs.length ? 'Next question' : 'See my score'}</button>` : ''}
    </section>`;
}

// ───────── parent: summary on Today ─────────
// Dad's summary at the top of the Study tab
export function parentStudyLine() {
  const ps = packs().filter(p => p.status === 'ready');
  const ms = (state.d.memos || []).filter(m => m.status === 'ready');
  if (!ps.length && !ms.length) return `<section class="card soft"><span class="small">📚 Here you'll see ${esc(state.d.profiles?.find(x => x.role === 'child')?.display_name || 'Taym')}'s lessons, flashcards and texts to learn by heart. Make one with the buttons below, or let him do it from his phone.</span></section>`;
  const reviewed = cards().filter(c => c.last_review && localDay(c.last_review) === today()).length;
  const d = due().length;
  return `<section class="card" style="gap:6px"><span class="h3">Today</span>
    <span class="small bold">${reviewed} card${reviewed === 1 ? '' : 's'} reviewed · ${d} still due · ${ps.length} lesson${ps.length === 1 ? '' : 's'} · ${ms.length} text${ms.length === 1 ? '' : 's'} by heart</span>
    ${memoSummaryLine()}</section>`;
}
export function studyStats(from, to) {
  const inR = ts => { const d = localDay(ts); return d >= from && d <= to; };
  const ev = state.d.events.filter(e => e.category === 'study' && inR(e.created_at));
  const quizzes = (state.d.quizzes || []).filter(q => inR(q.created_at));
  return { cardsReviewed: ev.filter(e => (e.ref || '').startsWith('card:')).length, quizzes, newPacks: packs().filter(p => p.status === 'ready' && inR(p.created_at)), packs: packs().filter(p => p.status === 'ready'), mastery };
}

// ───────── speech ─────────

// ───────── actions ─────────
function startRound(ids) {
  ui().rev = { queue: ids.slice(0, SESSION), done: 0, knew: 0, flipped: false, more: ids.length > SESSION };
  ui().view = 'review';
}
export const studyActions = {
  studyOpen: () => { state.tab = 'study'; state.ui.study = { view: 'list' }; render(); window.scrollTo(0, 0); },
  studyBack: () => { const u = ui(); try { speechSynthesis.cancel(); } catch {} u.view = u.view === 'mpractice' ? 'memo' : (u.view === 'quiz' || (u.view === 'review' && u.fromPack)) && u.packId ? 'pack' : 'list'; if (u.view === 'memo') u.ms = null; u.fromPack = false; render(); window.scrollTo(0, 0); },
  studyNew: el => { Object.assign(ui(), { view: 'new', imgs: [], subject: null, sending: false, typed: '', url: '', src: el?.dataset?.src || 'photo', hand: false, lineParts: true, checkNote: false, mode: el?.dataset?.mode || ui().mode || 'cards' }); render(); },
  studySrc: el => { const u = ui(); u.typed = document.getElementById('study-typed')?.value ?? u.typed; u.url = document.getElementById('study-url')?.value ?? u.url; u.src = el.dataset.v; render(); },
  studyHand: el => { ui().hand = el.checked; },
  studyLineParts: el => { ui().lineParts = el.checked; const n = document.getElementById('study-parts'); if (n) n.textContent = partsNote(ui()); },
  studyTypedLive: el => { ui().typed = el.value; const n = document.getElementById('study-parts'); if (n) n.textContent = partsNote(ui()); },
  studyClearText: () => { Object.assign(ui(), { typed: '', checkNote: false }); render(); },
  async studyPasteClip() {
    try { const t = await navigator.clipboard.readText(); if (!t?.trim()) return toast('Nothing copied yet'); const u = ui(); const cur = document.getElementById('study-typed')?.value || ''; u.typed = (cur ? cur + '\n' : '') + t.trim(); render(); }
    catch { toast('Tap and hold inside the box, then choose Paste'); document.getElementById('study-typed')?.focus(); }
  },
  async studyPasteUrl() {
    try { const t = (await navigator.clipboard.readText() || '').trim(); if (t) { ui().url = t; const i = document.getElementById('study-url'); if (i) i.value = t; } else toast('Nothing copied yet'); }
    catch { toast('Tap and hold inside the box, then choose Paste'); document.getElementById('study-url')?.focus(); }
  },
  async studyFetchUrl() {
    const u = ui(); const v = (document.getElementById('study-url')?.value || '').trim(); u.url = v;
    if (!v) return toast('Paste the web address first');
    const url = /^https?:\/\//i.test(v) ? v : 'https://' + v;
    u.sending = 'url'; render();
    const r = await callFn({ mode: 'url', url });
    u.sending = false;
    if (r?.ok) Object.assign(u, { src: 'paste', typed: r.text, checkNote: true, lineParts: true, ...(r.title && !u.title ? { title: r.title } : {}) });
    else if (r?.message) toast(r.message);
    render();
  },
  studyMode: el => { ui().mode = el.dataset.v; render(); },
  studyTyped: el => { ui().typed = el.value; },
  studySubject: el => { const u = ui(); u.subject = u.subject === el.dataset.v ? null : el.dataset.v; render(); },
  async studyPhoto(el) {
    const u = ui(); u.imgs ||= [];
    const files = [...(el.files || [])].slice(0, 4 - u.imgs.length);
    if (!files.length) return toast('Up to 4 pages for one lesson');
    try { for (const f of files) u.imgs.push(await resize(f)); } catch { toast('Could not open that photo'); }
    el.value = ''; render();
  },
  studyRmPhoto: el => { ui().imgs.splice(+el.dataset.i, 1); render(); },
  async studySend() {
    const u = ui(); if (u.sending) return;
    const memo = u.mode === 'memorize'; const src = u.src || 'photo';
    const typed = src === 'paste' ? (document.getElementById('study-typed')?.value ?? u.typed ?? '').trim() : '';
    if (src === 'photo' && !u.imgs?.length) return toast('Take a photo of the page first');
    if (src === 'paste' && typed.length < 3) return toast('Paste or type the text first');
    u.typed = typed || u.typed;
    if (memo && src === 'photo') { // read it first, so every word can be checked before it's cut into parts
      u.sending = 'read'; render();
      const r = await callFn({ mode: 'read', images: u.imgs, handwritten: !!u.hand });
      u.sending = false;
      if (r?.ok) Object.assign(u, { src: 'paste', typed: r.text, checkNote: true, lineParts: true, imgs: [] });
      else if (r?.message) toast(r.message);
      render(); return;
    }
    if (memo && /\[\?\]/.test(typed)) return toast('Fix the [?] words first (check the book).');
    const parts = memo && u.lineParts !== false && linesOf(typed).length > 1 ? linesOf(typed) : undefined;
    u.sending = 'make'; render();
    const data = await callFn({ images: typed ? [] : u.imgs, text: typed, parts, subject: u.subject || '', mode: memo ? 'memorize' : 'cards' });
    u.sending = false;
    if (!data?.id) { render(); return; }
    if (data.mode === 'memorize') Object.assign(u, { view: 'memo', memoId: data.id, mtab: 'practice', imgs: [], typed: '' });
    else Object.assign(u, { view: 'pack', packId: data.id, tab: 'learn', imgs: [], typed: '' });
    await reload();
  },
  studyPack: el => { Object.assign(ui(), { view: 'pack', packId: el.dataset.p, tab: 'learn', edit: null }); render(); window.scrollTo(0, 0); },
  studyTab: el => { ui().tab = el.dataset.v; ui().edit = null; render(); },
  studyReview: () => { const ids = due().sort((a, b) => a.due.localeCompare(b.due) || a.box - b.box).map(c => c.id); if (!ids.length) return toast('Nothing to review right now 🎉'); startRound(ids); ui().fromPack = false; render(); window.scrollTo(0, 0); },
  studyPractice: () => { const u = ui(); const ids = cardsOf(u.packId).sort((a, b) => a.box - b.box).map(c => c.id); if (!ids.length) return; startRound(ids); u.fromPack = true; render(); window.scrollTo(0, 0); },
  studyFlip: () => { const r = ui().rev; if (r) { r.flipped = !r.flipped; render(); } },
  async studyGrade(el) {
    const r = ui().rev; const id = r.queue.shift(); const c = cards().find(x => x.id === id); if (!c) return render();
    const knew = el.dataset.v === '1';
    let box = knew ? Math.min(5, c.box + 1) : 0;
    let next = addDays(today(), knew ? INTERVAL[box] : 0);
    const p = pack(c.pack_id);
    if (knew && p?.test_date && p.test_date > today() && next >= p.test_date) next = addDays(p.test_date, -1) > today() ? addDays(p.test_date, -1) : addDays(today(), 1);
    r.done++; if (knew) r.knew++; else r.queue.push(id); // missed cards come back at the end of the round
    r.flipped = false;
    Object.assign(c, { box, due: next, reviews: c.reviews + 1, knew: c.knew + (knew ? 1 : 0), last_review: new Date().toISOString() });
    render();
    await sb.from('study_cards').update({ box, due: next, reviews: c.reviews, knew: c.knew, last_review: c.last_review }).eq('id', id);
  },
  studySpeakCard: () => { const r = ui().rev; const c = r && cards().find(x => x.id === r.queue[0]); if (c) say(r.flipped ? c.a : c.q, pack(c.pack_id)?.language || 'en'); },
  studySpeak: el => { const p = pack(ui().packId); if (!p) return; const t = el.dataset.what === 'summary' ? p.summary : el.dataset.what === 'points' ? (p.key_points || []).join('. ') : p.source_text; say(t || '', p.language || 'en'); },
  studyQuiz: () => { const u = ui(); if (!(pack(u.packId)?.quiz || []).length) return toast('No quiz for this lesson'); u.qz = { packId: u.packId, i: 0, score: 0, pick: null }; u.view = 'quiz'; render(); window.scrollTo(0, 0); },
  async studyPick(el) {
    const z = ui().qz; const q = pack(z.packId).quiz[z.i]; if (z.pick != null) return;
    z.pick = +el.dataset.i; if (z.pick === q.answer) { z.score++; try { navigator.vibrate?.(40); } catch {} }
    render();
  },
  async studyNextQ() {
    const z = ui().qz; const qs = pack(z.packId).quiz;
    z.i++; z.pick = null;
    if (z.i >= qs.length) await sb.from('quiz_attempts').insert({ family_id: state.profile.family_id, pack_id: z.packId, score: z.score, total: qs.length });
    render(); window.scrollTo(0, 0);
    if (z.i >= qs.length) loadAll().then(render);
  },
  studyEditCard: el => { ui().edit = el.dataset.c || null; render(); },
  async studySaveCard(el) {
    const q = (document.getElementById('sc-q')?.value || '').trim(), a = (document.getElementById('sc-a')?.value || '').trim();
    if (!q || !a) return toast('Write a question and an answer');
    await run(sb.from('study_cards').update({ q, a }).eq('id', el.dataset.c), 'Saved'); ui().edit = null; await reload();
  },
  async studyDelCard(el) { await run(sb.from('study_cards').delete().eq('id', el.dataset.c), 'Card removed'); ui().edit = null; await reload(); },
  async studyAddCard() {
    const q = (document.getElementById('sc-newq')?.value || '').trim(), a = (document.getElementById('sc-newa')?.value || '').trim();
    if (!q || !a) return toast('Write a question and an answer');
    const id = ui().packId;
    await run(sb.from('study_cards').insert({ family_id: state.profile.family_id, pack_id: id, q, a, sort: cardsOf(id).length }), 'Card added'); await reload();
  },
  async studySaveText() { await run(sb.from('study_packs').update({ source_text: document.getElementById('sp-text')?.value || '' }).eq('id', ui().packId), 'Saved'); await reload(); },
  async studyTestDate() {
    const v = document.getElementById('sp-test')?.value || null; const id = ui().packId;
    await run(sb.from('study_packs').update({ test_date: v }).eq('id', id), v ? 'Test date saved' : 'Test date removed');
    if (v) { // bring cards due after the test forward so all are reviewed before it
      const before = addDays(v, -1) > today() ? addDays(v, -1) : today();
      const late = cardsOf(id).filter(c => c.due > before);
      for (const c of late) await sb.from('study_cards').update({ due: before }).eq('id', c.id);
    }
    await reload();
  },
  async studyDelPack(el) {
    if (!confirm('Delete this lesson and its cards?')) return;
    await run(sb.from('study_packs').delete().eq('id', el.dataset.p), 'Lesson deleted');
    Object.assign(ui(), { view: 'list', packId: null }); await reload();
  }
};

// calls the study-pack function; shows a kind message on errors and returns null
async function callFn(body) {
  const { data, error } = await sb.functions.invoke('study-pack', { body });
  if (!error) return data;
  let msg = 'Could not send. Check the internet and try again.';
  try { const j = await error.context.json(); if (j.error === 'not_configured') msg = `Study packs are not switched on yet. ${isParent() ? 'Add the Claude API key in Supabase (see the guide).' : 'Ask ' + P() + '.'}`; else if (j.message) msg = j.message; } catch {}
  toast(msg); return null;
}
