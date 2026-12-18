'use strict';
/* ================================= 8. UI ================================= */
const $ = id => document.getElementById(id);
const el = (tag, props={}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k,v] of Object.entries(props)) k in n && k !== 'list' ? n[k] = v : n.setAttribute(k, v);
  n.append(...kids); return n;
};
const NS = 'http://www.w3.org/2000/svg';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let stored = load();          // { lap, countedLap, stats }
let lap = null;               // the lap as the server last described it
let clockOffset = 0;          // server clock minus device clock
let segEls = [], underEls = [], pinEls = [], ticker = null, countdown = null, suggestTimer = null;
let busy = false, shownAt = 0, run = 0;   // run invalidates stale async work

const announce = (msg, id='announce') => { $(id).textContent = ''; setTimeout(() => $(id).textContent = msg, 30); };
const freshInput = () => performance.now() - shownAt > 350;   // swallows double taps
function show(...nodes){ shownAt = performance.now(); $('view').replaceChildren(...nodes); }
const button = (text, onClick, cls='') => el('button', { type:'button', textContent:text, className:cls, onclick:() => freshInput() && onClick() });

/* The puzzle is the local calendar day, so the player's day is theirs even across time zones. */
function puzzleNumber(d = new Date()){
  return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026,0,1)) / 86400000);
}
const localDeadline = () => lap.deadline == null ? null : lap.deadline - clockOffset;
function setLap(data){ lap = data; clockOffset = data.serverNow - Date.now(); }

async function boot(){
  run++; busy = false;
  clearInterval(ticker); clearInterval(countdown);
  const token = run, puzzle = puzzleNumber();
  try {
    let data = null;
    if (stored.lap && stored.lap.puzzle === puzzle) {
      const r = await api(`/laps/${stored.lap.id}`);
      if (r.status === 200) data = r.data;
    }
    if (!data) {
      const r = await api('/laps', { method:'POST', body:{ puzzle } });
      if (r.status !== 200) throw new Error(r.data.error || 'Could not start today’s lap.');
      data = r.data;
    }
    if (token !== run) return;
    stored.lap = { id:data.id, puzzle:data.puzzle }; save();
    setLap(data);
  } catch (err) {
    return problem(err.message || 'Could not reach the server. Check your connection and try again.');
  }
  render();
}

function problem(message){
  show(el('section', { className:'panel' },
    el('p', { className:'note warn', textContent:message }),
    button('Try again', () => boot(), 'primary')));
  announce(message);
}

/* Decides what to show from the server's view of the lap. */
function render(){
  drawTrack();
  const name = lap.circuit.name;
  $('meta').textContent = name;
  $('meta').className = 'circuit' + (name.length > 15 ? ' s' : name.length > 10 ? ' m' : '');
  $('country').textContent = lap.circuit.country;
  $('num').textContent = `#${lap.puzzle}`;
  paint();
  if (lap.finished) return summary();
  if (lap.deadline) return question();
  if (lap.sectors.length) return between();
  startScreen();
}

function drawTrack(){
  segEls = lap.circuit.segments.map(d => { const p = document.createElementNS(NS,'path'); p.setAttribute('d', d); return p; });
  underEls = lap.circuit.segments.map(d => { const p = document.createElementNS(NS,'path'); p.setAttribute('d', d); p.setAttribute('class','under hide'); return p; });
  $('under').replaceChildren(...underEls);
  $('segs').replaceChildren(...segEls);
  /* a numbered pin where each sector after the first begins */
  pinEls = segEls.map((p,i) => {
    const q = p.getPointAtLength(0), g = document.createElementNS(NS,'g');
    g.setAttribute('transform', `translate(${q.x} ${q.y})`);
    g.innerHTML = `<circle r="6.2"/><text>${i+1}</text>`;
    g.style.display = i ? '' : 'none';
    return g;
  });
  $('pins').replaceChildren(...pinEls);
  $('track').setAttribute('aria-label', `Simplified outline of ${lap.circuit.name} in ${SECTORS} sectors`);
  const a = segEls[0].getPointAtLength(0), b = segEls[0].getPointAtLength(2);
  const ang = Math.atan2(b.y-a.y, b.x-a.x) + Math.PI/2, dx = Math.cos(ang)*9, dy = Math.sin(ang)*9;
  for (const [k,v] of Object.entries({ x1:a.x-dx, y1:a.y-dy, x2:a.x+dx, y2:a.y+dy })) $('startline').setAttribute(k,v);
}

/* Colours sectors. `upto` hides a result while its animation is still running. */
function paint(upto){
  const done = lap.sectors;
  const n = upto ?? done.length, playing = !lap.finished && n < SECTORS;
  segEls.forEach((s,i) => {
    const c = i < n ? done[i].color : '';
    s.setAttribute('class', 'seg ' + (c ? c + (c==='R' ? ' offtrack' : '') : playing && i===n ? 'current' : playing ? 'todo' : ''));
  });
  underEls.forEach((u,i) => u.setAttribute('class', 'under' + (i < n && done[i].color !== 'R' ? '' : ' hide')));
  sheet(n, done, playing);
  pinEls.forEach((g,i) => g.setAttribute('class', 'pin' + (i < n ? ' done' : playing && i === n ? ' now' : '')));
  $('strip').replaceChildren(...segEls.map((_,i) => el('li', { className: i < n ? done[i].color : playing && i === n ? 'now' : '' })));
  $('liveTime').textContent = fmt(done.slice(0, n).reduce((t,x) => t + x.ms, 0));
  $('liveSector').innerHTML = lap.finished && n >= SECTORS ? 'Done' : `${Math.min(n + 1, SECTORS)}<small>/${SECTORS}</small>`;
  if (n === 0 || n >= SECTORS) place(segEls[0], 0); else place(segEls[n-1], segEls[n-1].getTotalLength());
}

/* The timing sheet: seven rows, filled in as the lap goes. It is the progress, the results and the summary. */
function sheet(n, done, playing){
  const cell = (cls, role, ...kids) => el('div', { className:cls, role }, ...kids);
  const rows = segEls.map((_,i) => {
    const r = i < n ? done[i] : null, now = playing && i === n;
    return el('div', { className:'r' + (now ? ' now' : ''), role:'row', ...(now ? { 'aria-current':'step' } : {}) },
      cell('n', 'cell', `S${i+1}`),
      cell('a', 'cell', r ? (r.text || 'No answer') : now ? 'Answering' : '', ...(r && r.why ? [el('small', { textContent:r.why })] : [])),
      r ? el('div', { className:`t ${r.color}`, role:'cell', 'aria-label':`${LABEL[r.color]}, ${fmtS(r.ms)}` },
            el('span', { className:'k', textContent:r.color, 'aria-hidden':'true' }), fmtS(r.ms))
        : cell('t empty', 'cell', '–'));
  });
  if (lap.finished && n >= SECTORS && lap.total != null)
    rows.push(el('div', { className:'r total', role:'row' }, cell('n', 'cell', ''), cell('a', 'cell', 'Lap time'), cell('t', 'cell', fmt(lap.total))));
  $('sheet').replaceChildren(...rows);
}

function place(path, len, spin=0){
  const total = path.getTotalLength();
  const p = path.getPointAtLength(len);
  const a = path.getPointAtLength(Math.max(0, len-1.5)), b = path.getPointAtLength(Math.min(total, len+1.5));
  const deg = Math.atan2(b.y-a.y, b.x-a.x) * 180 / Math.PI + spin;
  $('car').setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${deg}) scale(1.25)`);
}

function animate(i, result, token){
  return new Promise(resolve => {
    const path = segEls[i], total = path.getTotalLength();
    if (reduced.matches || document.hidden) { place(path, total); return resolve(); }
    const dur = Math.min(2, Math.max(0.8, result.ms/1000/lap.circuit.baseSectorTime * CONFIG.animSecondsAtBaseTime)) * 1000;
    const off = result.color === 'R';
    if (off) path.setAttribute('class', 'seg R offtrack');
    let start = null, finished = false;
    const finish = () => { if (finished) return; finished = true; if (token === run) place(path, total); resolve(); };
    setTimeout(finish, dur + 250);            // in case frames stop (tab hidden)
    requestAnimationFrame(function frame(now){
      if (finished || token !== run) return finish();
      start ??= now;
      const t = Math.min(1, (now-start)/dur);
      const k = off ? 1 - (1-t) ** 3 : t;     // spin: decelerate
      place(path, total*k, off ? 720*k : 0);
      t < 1 ? requestAnimationFrame(frame) : finish();
    });
  });
}

function startScreen(){
  const tile = (big, small) => el('li', {}, el('b', { textContent:big }), el('span', { textContent:small }));
  show(el('section', { className:'panel start' },
    el('h2', { textContent:'Run a lap in seven answers' }),
    el('ul', { className:'how' }, tile('7', 'prompts, one for each sector'), tile(`${CONFIG.secondsPerPrompt}s`, 'to answer each one'), tile('Rare', 'answers are faster')),
    el('p', { className:'fine', textContent:'You can’t use an answer twice. A wrong answer or a timeout spins you off and adds 5 seconds.' }),
    button('Start lap', () => advance(), 'primary wide')));
}

/* Starts the clock for the next sector. The server sets the deadline. */
async function advance(){
  const token = run;
  const r = await api(`/laps/${lap.id}/continue`, { method:'POST' }).catch(() => null);
  if (token !== run) return;
  if (!r || r.status !== 200) return problem('Could not start the next sector. Check your connection and try again.');
  setLap(r.data);
  question();
}

/* Inline completion comes from the server. */
function question(){
  const i = lap.sectors.length, prompt = lap.current.prompt, token = run;
  busy = false;
  let cands = [], pick = 0, timedOutSent = false, seq = 0;

  const input = el('input', { id:'answer', type:'text', autocomplete:'off', autocapitalize:'off', autocorrect:'off', spellcheck:false,
    enterKeyHint:'go', 'aria-labelledby':'question', 'aria-describedby':'sugg hint', placeholder:'Type your answer' });
  const typedEl = el('span', { className:'typed' }), restEl = el('span', { className:'rest' });
  const field = el('div', { className:'field' }, el('div', { className:'ghost', 'aria-hidden':'true' }, typedEl, restEl), input);
  const sugg = el('span', { id:'sugg', className:'sr' });
  const hint = el('p', { id:'hint', role:'status' });
  const submit = el('button', { type:'submit', className:'primary', textContent:'Lock in' });
  const say = (text, warn=false) => { hint.textContent = text; hint.classList.toggle('warn', warn); };

  const draw = () => {
    const c = input.selectionStart === input.value.length ? cands[pick] : null;
    typedEl.textContent = input.value;
    restEl.textContent = c ? c.text.slice(input.value.length) + (c.text === c.label ? '' : ` (${c.label})`) : '';
    sugg.textContent = c ? `Suggestion: ${c.label}. Press Tab to accept.` : '';
  };
  const lock = (on) => { busy = on; input.readOnly = on; submit.disabled = on; };

  const refresh = () => {
    cands = []; pick = 0; draw();
    const q = input.value, mine = ++seq;
    clearTimeout(suggestTimer);
    if (!q.trim()) return say('');
    suggestTimer = setTimeout(async () => {
      try {
        const r = await api(`/laps/${lap.id}/suggest?q=${encodeURIComponent(q)}`);
        if (mine !== seq || token !== run || r.status !== 200) return;
        cands = r.data.items || []; pick = 0; draw();
        say(!cands.length && r.data.near ? `Will count as ${r.data.near}` : '');
      } catch {}
    }, 120);
  };
  const accept = () => { const c = cands[pick]; if (!c) return false; input.value = c.label; refresh(); return true; };
  const close = () => { cands = []; draw(); };

  input.oninput = refresh;
  input.onclick = draw;
  input.onkeydown = e => {
    const atEnd = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
    if ((e.key === 'Tab' && !e.shiftKey || e.key === 'ArrowRight' && atEnd) && cands.length) { e.preventDefault(); accept(); }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && cands.length > 1) {
      e.preventDefault(); pick = (pick + (e.key === 'ArrowDown' ? 1 : cands.length - 1)) % cands.length; draw();
    } else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) form.requestSubmit(); }
  };

  const form = el('form', { novalidate:'', onsubmit:e => {
    e.preventDefault();
    if (busy || !freshInput()) return;
    if (!input.value.trim()) { say('Type an answer first.', true); input.focus(); return; }
    send({ text: input.value, choice: cands[pick] ? cands[pick].label : undefined });
  }}, field, submit);

  /* One round trip per press. The server decides: lock, complete, ambiguous, or no match. */
  async function send(body){
    if (busy || token !== run) return;
    clearTimeout(suggestTimer);
    lock(true); close();
    let r;
    try { r = await api(`/laps/${lap.id}/answer`, { method:'POST', body }); }
    catch { if (token === run) { lock(false); say('Connection problem. Press Go to try again.', true); } return; }
    if (token !== run) return;
    if (r.status === 200 && r.data.status === 'locked') return afterLock(r.data.lap, i, token);
    if (r.status === 200 && r.data.status === 'complete') { lock(false); input.value = r.data.text; refresh(); input.focus(); return; }
    if (r.status === 200 && r.data.status === 'ambiguous') { lock(false); say('More than one match. Type the full name.', true); return; }
    if (r.status === 200 && r.data.status === 'early') { lock(false); return setTimeout(() => { if (token === run) sendTimeoutCheck(); }, 300); }
    if (r.status === 409 && r.data.lap) return afterLock(r.data.lap, i, token);   // the sector already closed
    lock(false); say(r.data.error || 'Something went wrong. Try again.', true);
  }

  /* The clock ran out. Send one timeout. The server is the judge of the time. */
  async function sendTimeoutCheck(){
    if (busy || token !== run) return;
    timedOutSent = true;
    lock(true);
    let r;
    try { r = await api(`/laps/${lap.id}/answer`, { method:'POST', body:{ timeout:true } }); }
    catch { if (token === run) { lock(false); timedOutSent = false; } return; }
    if (token !== run) return;
    if (r.status === 200 && r.data.status === 'locked') return afterLock(r.data.lap, i, token);
    if (r.status === 200 && r.data.status === 'early') { lock(false); setTimeout(() => { timedOutSent = false; }, 300); return; }
    lock(false); timedOutSent = false;
  }

  /* Shows the server's result: time it, then the pause before the next sector. */
  async function afterLock(data, sector, token){
    if (token !== run) return;
    clearInterval(ticker);
    setLap(data);
    const result = lap.sectors[sector];
    if (!result) return boot();
    input.blur(); close();
    paint(sector);
    $('track').scrollIntoView({ block:'nearest' });
    busy = true;
    await animate(sector, result, token);
    if (token !== run) return;
    paint();
    between();
  }

  const ring = el('div', { className:'clock', role:'timer', 'aria-label':'Time remaining' });
  ring.innerHTML = '<i id="ringfg"></i>';

  const timer = el('div', { className:'timer' }, el('span', { id:'secs' }), el('small', { textContent:'sec' }));
  show(el('section', { className:'panel' },
    el('div', { className:'qtop' }, el('span', { className:'tag', textContent:`Sector ${i+1} of ${SECTORS}` }), timer),
    el('h2', { id:'question', textContent:prompt.text }),
    ring, form, hint, sugg));
  announce(`Sector ${i+1}. ${prompt.text} ${CONFIG.secondsPerPrompt} seconds.`);

  let spoken = null;
  const tick = () => {
    if (token !== run || busy) return;
    const dl = localDeadline();
    if (dl == null) return;
    const left = dl - Date.now();              // clock comes from the server, corrected for this device
    const s = Math.max(0, Math.ceil(left/1000));
    $('secs').textContent = s;
    $('ringfg').style.transform = `scaleX(${Math.max(0, left) / (CONFIG.secondsPerPrompt*1000)})`;
    ring.classList.toggle('low', s <= 5);
    timer.classList.toggle('low', s <= 5);
    if ((s === 10 || s === 5) && spoken !== s) { spoken = s; announce(`${s} seconds left`, 'timerSay'); }
    if (left <= 0 && !timedOutSent) sendTimeoutCheck();
  };
  clearInterval(ticker); ticker = setInterval(tick, 100); tick();
  input.focus({ preventScroll:true });
}

/* The pause between sectors. The next clock starts only when the player continues. */
function between(){
  const n = lap.sectors.length, r = lap.sectors[n-1];
  if (!r) return startScreen();
  const done = lap.finished;
  const next = button(done ? 'See lap time' : 'Next sector', () => done ? summary() : advance(), 'primary wide');
  const label = r.why || LABEL[r.color];
  const [secs, thou] = fmtS(r.ms).split('.');
  const kids = [
    el('div', { className:'rtop' }, el('span', { className:`badge ${r.color}` }, el('i', { textContent:r.color }), r.color === 'R' ? 'Red sector' : label)),
    el('div', { className:`big ${r.color}` }, `${secs}.${thou}`, el('small', { textContent:'s' })),
    el('p', { className:'ans', textContent:r.text || 'No answer' })
  ];
  if (r.share === null) kids.push(el('p', { className:'why', textContent:`${r.why}. Includes a 5.000 second penalty.` }));
  else {
    const rare = rarityOf(r.share);
    kids.push(el('div', { className:'meter' },
      el('div', { className:'rail' }, el('i', { className:'mark', style:`left:${Math.max(1, Math.min(99, rare * 100))}%` })),
      el('div', { className:'ends' }, el('span', { textContent:'Common' }), el('span', { textContent:'Rare' })),
      el('p', { textContent:`About ${Math.max(1, Math.round(r.share*100))}% of players gave this answer (estimate).` })));
  }
  show(el('section', { className:'panel res' }, ...kids, next));
  announce(`Sector ${n}: ${fmtS(r.ms)} seconds. ${label}.${r.share === null ? '' : ` About ${Math.round(r.share*100)} percent of players gave this answer.`}`);
  next.focus({ preventScroll:true });
}

/* Counts this lap once on this device. */
function recordStats(){
  if (stored.countedLap === lap.id) return;
  const s = stored.stats;
  s.played++;
  s.streak = s.last === lap.puzzle-1 ? s.streak+1 : 1;
  s.last = lap.puzzle;
  s.best = s.best === null ? lap.total : Math.min(s.best, lap.total);
  s.ranks[lap.rank] = (s.ranks[lap.rank] || 0) + 1;
  stored.countedLap = lap.id; save();
}

const shareText = () => `${CONFIG.gameName} #${lap.puzzle} · ${lap.circuit.name}\n${fmt(lap.total)}\n${lap.sectors.map(s => EMOJI[s.color]).join('')}`;

async function copy(text){
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const t = el('textarea', { value:text, readOnly:true, className:'sr' });
  document.body.append(t); t.select(); t.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch {}
  t.remove(); return ok;
}

function summary(){
  paint();
  recordStats();
  const note = el('p', { role:'status', className:'dim' });
  const share = button('Share lap', async () => {
    const text = shareText();
    if (await copy(text)) note.textContent = 'Copied to clipboard';
    else note.replaceChildren('Copy this:', el('br'), el('span', { textContent:text, style:'white-space:pre-wrap;user-select:all' }));
  }, 'primary');
  const next = el('b');
  const at = RANKS.findIndex(([name]) => name === lap.rank);
  show(el('section', { className:'panel final' },
    el('span', { className:'tag', textContent:'Lap complete' }),
    el('div', { className:'big', textContent:fmt(lap.total) }),
    el('div', { className:'rank' }, el('h2', { textContent:lap.rank }),
      el('ol', { className:'ladder', 'aria-hidden':'true' }, ...RANKS.map((_,i) => el('li', { className: i === at ? 'on' : '' }))),
      el('div', { className:'ladder-l', 'aria-hidden':'true' }, el('span', { textContent:'Pole' }), el('span', { textContent:'Backmarker' }))),
    el('div', { className:'row' }, share), note,
    el('p', { className:'next' }, 'Next circuit in', next)));
  announce(`Lap complete. ${fmt(lap.total)}. ${lap.rank}.`);
  const update = () => {
    if (puzzleNumber() !== lap.puzzle) return boot();
    const now = new Date(), s = Math.max(0, Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate()+1) - now)/1000));
    next.textContent = [s/3600, s/60%60, s%60].map(v => String(Math.floor(v)).padStart(2,'0')).join(':');
  };
  clearInterval(countdown); countdown = setInterval(update, 1000); update();
}

function renderStats(){
  const s = stored.stats, today = puzzleNumber();
  const streak = s.last !== null && s.last >= today-1 ? s.streak : 0;
  const max = Math.max(1, ...Object.values(s.ranks));
  const fact = (k,v) => el('tr', {}, el('td', { textContent:k }), el('td', { textContent:v }));
  $('stats').replaceChildren(el('section', { className:'panel' },
    el('h2', { textContent:'Your stats' }),
    el('table', { className:'facts' }, el('tbody', {}, fact('Laps played', s.played), fact('Current streak', streak), fact('Best lap', s.best === null ? '–' : fmt(s.best)))),
    ...RANKS.map(([name]) => el('div', { className:'bar' }, el('span', { textContent:name }),
      el('span', {}, el('i', { style:`width:${(s.ranks[name]||0)/max*100}%` })), el('span', { textContent:s.ranks[name]||0 })))));
}
$('statsBtn').onclick = () => {
  const open = $('stats').hidden;
  if (open) renderStats();
  $('stats').hidden = !open;
  $('statsBtn').setAttribute('aria-expanded', String(open));
  if (open) $('stats').scrollIntoView({ block:'nearest' });
};

const checkDate = () => { if (!busy && lap && puzzleNumber() !== lap.puzzle) boot(); };
setInterval(checkDate, 1000);
document.addEventListener('visibilitychange', () => !document.hidden && checkDate());
addEventListener('pageshow', e => e.persisted && boot());

document.title = CONFIG.gameName;
$('title').textContent = CONFIG.gameName;
boot();
