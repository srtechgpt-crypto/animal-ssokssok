// 동물 쏙쏙 — 화면과 입력
import * as E from './engine.js';
import { LEVELS } from './levels.js';
import { REGIONS, makeDaily } from './levelgen.js';
import { ANIMALS, OB_IMG, BOSS_IMG, BOSS_NAMES, DECOS, ITEMS, ATTEND, FACES } from './content.js';
import * as SV from './save.js';
import { sfx, unlockAudio, setAudio, vibrate } from './audio.js';

const VERSION = '1.1.0';
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const A = (lv) => `assets/pieces/a${lv}.png`;

// ---------- 상태 ----------
let D, P; // 저장 자료, 지금 프로필
let G = null; // 지금 판
let play = null; // { level, daily, startDate }
let tool = null; // 'hammer'
let sel = -1; // 눌러서 고른 칸
let busy = false;
let shownAttend = ''; // 출석 창을 자동으로 띄운 날짜+프로필
let readOnly = false; // 옛 기록을 보관 못 했으면 덮어쓰지 않음
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function boot() {
  const r = SV.load(localStorage);
  D = r.data;
  P = D.profiles[D.current];
  if (r.notice) setTimeout(() => toast(r.notice), 600);
  if (r.broken) { readOnly = true; $('#savebar').classList.add('on'); }
  setAudio({ sfx: D.settings.sfx, music: D.settings.music });
  $('#ver').textContent = 'v' + VERSION;
  $('#parade').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => `<img src="${A(i)}" alt="">`).join('');
  $('#btn-start').onclick = () => { unlockAudio(); sfx('tap'); start(); };
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  $('#btn-next').onclick = () => { sfx('tap'); startLevel(SV.nextLevel(P)); };
  $$('.dock-btn[data-go]').forEach((b) => (b.onclick = () => { sfx('tap'); go(b.dataset.go); }));
  $('#map-who').onclick = () => { sfx('tap'); openMore(); };
  $('#btn-exit').onclick = () => { sfx('tap'); exitGame(); };
  $$('[data-back]').forEach((b) => (b.onclick = () => { sfx('tap'); showMap(); }));
  setupBoard();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  window.__game = { get G() { return G; }, get P() { return P; }, get D() { return D; } }; // 시험용
}

function persist() {
  const ok = !readOnly && SV.save(localStorage, D);
  $('#savebar').classList.toggle('on', !ok);
}

function show(id) {
  $$('.screen').forEach((s) => s.classList.toggle('on', s.id === id));
}

function start() {
  // 처음이면 1판으로 바로
  if (!D.started) { D.started = true; persist(); startLevel(1); return; }
  if (P.play && P.play.state) { resumeGame(); return; }
  showMap();
}

// ---------- 지도 ----------
function showMap() {
  closeModal();
  show('s-map');
  $('#who-face').src = A(P.face);
  $('#who-name').textContent = P.name; // textContent라 안전
  $('#map-coins').textContent = P.coins;
  $('#map-stars').textContent = Object.values(P.cleared).reduce((a, b) => a + b, 0);
  const next = SV.nextLevel(P);
  const allDone = Object.keys(P.cleared).length >= 60;
  $('#next-label').textContent = P.play && P.play.state ? '이어 하기' : allDone ? '다시 하기' : `${next}판 하기`;
  $('#btn-next').onclick = () => { sfx('tap'); P.play && P.play.state ? resumeGame() : startLevel(next); };
  const day = SV.today();
  $('#attend-dot').classList.toggle('on', SV.canAttend(P, day));
  $('#daily-dot').classList.toggle('on', P.dailyWin !== day);
  drawMap(next);
  const key = day + '#' + D.current;
  if (shownAttend !== key && SV.canAttend(P, day) && D.started && Object.keys(P.cleared).length > 0) {
    shownAttend = key;
    setTimeout(() => { if ($('#s-map').classList.contains('on') && !$('#modal').classList.contains('on') && SV.canAttend(P, SV.today())) openAttend(); }, 350);
  }
}

function drawMap(next) {
  const box = $('#map-scroll');
  box.innerHTML = '';
  const W = Math.min(480, window.innerWidth);
  REGIONS.forEach((rg, r) => {
    const sec = document.createElement('div');
    sec.className = 'region';
    sec.style.backgroundImage = `url(assets/bg/r${r}.png)`;
    const H = 860;
    let html = `<h3>${r + 1}. ${rg.name}</h3>`;
    const pts = [];
    for (let k = 0; k < 15; k++) {
      const no = r * 15 + k + 1;
      const y = H - 60 - k * ((H - 110) / 14);
      const x = W / 2 + Math.sin(k * 0.9 + r) * (W * 0.3);
      pts.push([x, y]);
      const st = P.cleared[no] || 0;
      const open = SV.isUnlocked(P, no);
      const cls = ['node', st ? 'done' : '', !open ? 'lock' : '', no === next && !st ? 'cur' : '', no % 15 === 0 ? 'boss' : ''].join(' ');
      const bossImg = no % 15 === 0 ? `<img src="assets/deco/${BOSS_IMG[r]}.png" alt="">` : '';
      const stars = st ? `<span class="st">${'<img src="assets/ui/star.png" alt="">'.repeat(st)}</span>` : '';
      html += `<button class="${cls}" data-no="${no}" style="left:${x}px;top:${y}px">${bossImg}${no}${stars}</button>`;
    }
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(0) + ' ' + p[1].toFixed(0)).join(' ');
    html = `<svg class="path" width="${W}" height="${H}"><path d="${d}" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-dasharray="2 20" opacity=".9"/></svg>` + html;
    sec.innerHTML = html;
    sec.style.height = H + 'px';
    box.appendChild(sec);
  });
  box.querySelectorAll('.node').forEach((n) => {
    n.onclick = () => {
      const no = +n.dataset.no;
      if (!SV.isUnlocked(P, no)) { sfx('bad'); toast('앞 판을 먼저 깨요!'); return; }
      sfx('tap');
      startLevel(no);
    };
  });
  // 지금 판으로 스크롤
  requestAnimationFrame(() => {
    const cur = box.querySelector(`.node[data-no="${next}"]`);
    if (cur) cur.scrollIntoView({ block: 'center' });
  });
}

function go(where) {
  if (where === 'farm') openFarm();
  else if (where === 'dex') openDex();
  else if (where === 'daily') startDaily();
  else if (where === 'more') openMore();
}

// ---------- 판 시작 ----------
function levelDef(no) { return LEVELS[no - 1]; }

function startLevel(no) {
  if (P.play && P.play.state && P.play.level === no && !P.play.daily && P.play.state.status === 'play') { resumeGame(); return; }
  if (P.play && P.play.state && (P.play.level !== no || P.play.daily)) {
    // 다른 판을 하던 중이면 버린다(되묻지 않음: 판은 언제든 다시 할 수 있음)
    P.play = null;
  }
  const def = levelDef(no);
  G = E.createGame(def);
  play = { level: no, daily: false, startDate: SV.today() };
  enterGame();
}

function startDaily() {
  const day = SV.today();
  if (P.play && P.play.daily && P.play.state) { resumeGame(); return; }
  const def = makeDaily(day);
  if (!def) { toast('오늘 도전을 만들지 못했어요'); return; }
  G = E.createGame(def);
  play = { level: 'daily', daily: true, startDate: day };
  enterGame();
  if (P.dailyWin === day) toast('오늘 보상은 받았어요. 연습해 봐요!');
}

function resumeGame() {
  if (!SV.validPlay(P.play)) { P.play = null; persist(); toast('이어 하던 판을 열 수 없어요'); showMap(); return; }
  G = P.play.state;
  play = { level: P.play.level, daily: P.play.daily, startDate: P.play.startDate };
  if (G.status !== 'play') { finishShown = false; }
  enterGame();
}

function enterGame() {
  closeModal();
  hideHand();
  tool = null; sel = -1; busy = false; finishShown = false; gameToken++;
  show('s-game');
  const region = play.daily ? 3 : LEVELS[play.level - 1].region;
  $('#game-bg').style.backgroundImage = `url(assets/bg/r${play.daily ? new Date().getDay() % 4 : region}.png)`;
  $('#g-level').textContent = play.daily ? '오늘의 도전' : `${play.level}판` + (play.level % 15 === 0 ? ' 대장전!' : '');
  savePlay();
  render();
  intro();
}

function savePlay() {
  P.play = { level: play.level, daily: play.daily, startDate: play.startDate, state: G };
  persist();
}

function intro() {
  // 판 시작 안내
  const goals = G.goals.map(goalText).join(', ');
  const HZ_INTRO = { grow: '이 판은 덤불이 자라요!', regen: '이 판은 금 간 상자가 다시 단단해져요!', freeze: '이 판은 얼음이 번져요!', drift: '이 판은 구름이 움직여요!', throw: '대장이 방해물을 던져요!' };
  hint(G.hz && G.status === 'play' ? `${HZ_INTRO[G.hz.type]} ${goals}` : goals);
  const tk = gameToken;
  if (play.level === 1 && !play.daily && !P.tutorialDone) handDelay = setTimeout(() => { if (tk === gameToken && $('#s-game').classList.contains('on')) showHand(); }, 500);
  else if (play.level % 15 === 0 && !play.daily) toast(BOSS_NAMES[LEVELS[play.level - 1].region] + ' 등장!', `assets/deco/${BOSS_IMG[LEVELS[play.level - 1].region]}.png`);
  if (G.status !== 'play') setTimeout(() => endCheck(), 300);
}

function goalText(g) {
  if (g.type === 'make') return `${ANIMALS[g.lv].kind} ${g.n}마리 만들기`;
  if (g.type === 'clear') return '방해물 모두 치우기';
  if (g.type === 'boss') return '대장 물리치기';
  return `점수 ${g.n}`;
}

// ---------- 판 그리기 ----------
let cellEls = [];
function cellSize() {
  const wrap = $('.board-wrap');
  const maxW = Math.min(window.innerWidth, 480) - 28;
  const maxH = (wrap.clientHeight || window.innerHeight * 0.55) - 20;
  return Math.max(40, Math.floor(Math.min((maxW - (G.w - 1) * 4) / G.w, (maxH - (G.h - 1) * 4) / G.h, 72)));
}

function render(fx = {}) {
  const b = $('#board');
  const cs = cellSize();
  b.style.gridTemplateColumns = `repeat(${G.w}, ${cs}px)`;
  b.style.gridAutoRows = cs + 'px';
  if (cellEls.length !== G.cells.length) {
    b.innerHTML = '';
    cellEls = G.cells.map((_, i) => { const d = document.createElement('div'); d.className = 'cell'; d.dataset.i = i; b.appendChild(d); return d; });
  }
  const warnSet = new Set(G.hz && G.status === 'play' && G.hz.left === 1 && G.hz.target ? G.hz.target : []);
  renderHazard();
  G.cells.forEach((c, i) => {
    const el = cellEls[i];
    let html = '';
    if (c.a) html += `<img src="${A(c.a)}" alt="${ANIMALS[c.a].kind}">`;
    if (c.ob === 'boss') {
      const r = play.daily ? 0 : LEVELS[play.level - 1].region;
      html += `<img src="assets/deco/${BOSS_IMG[r]}.png" alt="대장"><span class="bhp"><i style="width:${(100 * c.hp) / (G.bossMax || 1)}%"></i></span>`;
    } else if (c.ob) {
      html += `<img class="cover" src="assets/pieces/${OB_IMG[c.ob]}.png" alt="">`;
      if (c.ob === 'shell' && c.t > 0) html += `<span class="tmr" title="${c.t}번 뒤 다시 단단해져요">${c.t}</span>`;
    }
    if (c.ob === 'boss' && G.hz && G.hz.type === 'throw') html += `<span class="bcount">${G.hz.left}</span>`;
    if (warnSet.has(i)) html += '<span class="warnmark">!</span>';
    el.innerHTML = html;
    el.className = 'cell' + (c.ob ? ' ' + c.ob : '') + (i === sel ? ' sel' : '') + (warnSet.has(i) ? ' warn' : '');
    if (sel >= 0 && i !== sel && E.canMerge(G, sel, i)) el.classList.add('can');
    const f = fx[i];
    if (f) { void el.offsetWidth; el.classList.add(f); if (f === 'pop' || f === 'hitfx') addPuff(el); }
  });
  // 목표
  $('#g-goals').innerHTML = G.goals.map((g) => {
    const ok = g.have >= g.n;
    if (g.type === 'make') return `<div class="goal ${ok ? 'ok' : ''}"><img src="${A(g.lv)}" alt="">${Math.min(g.have, g.n)}/${g.n}</div>`;
    if (g.type === 'clear') {
      const types = [...new Set(LEVEL_OBS())];
      return `<div class="goal ${ok ? 'ok' : ''}">${types.map((t) => `<img src="assets/pieces/${OB_IMG[t]}.png" alt="">`).join('')}${Math.max(0, g.n - g.have)}</div>`;
    }
    if (g.type === 'boss') {
      const r = play.daily ? 0 : LEVELS[play.level - 1].region;
      return `<div class="goal ${ok ? 'ok' : ''}"><img src="assets/deco/${BOSS_IMG[r]}.png" alt=""><span class="hp"><i style="width:${100 - (100 * g.have) / g.n}%"></i></span></div>`;
    }
    return `<div class="goal">${g.have}/${g.n}</div>`;
  }).join('');
  $('#g-moves').textContent = G.moves;
  $('.moves').classList.toggle('low', G.moves <= 3 && G.status === 'play');
  // 아이템
  $('#g-items').innerHTML = Object.entries(ITEMS).map(([k, it]) => {
    const n = P.items[k];
    const dis = n <= 0 || G.status !== 'play' || (k === 'undo' && !G.undo);
    return `<button class="item ${tool === k ? 'on' : ''}" data-item="${k}" ${dis ? 'disabled' : ''} aria-label="${it.name}"><img src="assets/ui/${it.img}.png" alt=""><b>${n}</b></button>`;
  }).join('');
  $$('#g-items .item').forEach((b) => (b.onclick = () => useItem(b.dataset.item)));
}

// 움직이는 방해 알림 줄
const HZ_TEXT = {
  grow: (n) => (n === 1 ? '다음 번에 덤불이 자라요! 덤불 옆에서 합치면 막아요' : `${n}번 뒤 덤불이 자라요`),
  freeze: (n) => (n === 1 ? '다음 번에 친구가 얼어요! 얼음을 먼저 깨요' : `${n}번 뒤 얼음이 번져요`),
  drift: (n) => (n === 1 ? '다음 번에 구름이 옮겨 가요!' : `${n}번 뒤 구름이 움직여요`),
  throw: (n) => (n === 1 ? '다음 번에 대장이 방해물을 던져요!' : `${n}번 뒤 대장이 방해물을 던져요`),
};
const HZ_ICON = { grow: 'bush', freeze: 'ice', drift: 'cloud', regen: 'shell' };
function renderHazard() {
  const bar = $('#g-hz');
  const h = G.hz;
  if (!h || G.status !== 'play' || (h.type === 'throw' && !G.cells.some((c) => c.ob === 'boss'))) { bar.hidden = true; return; }
  if (h.type === 'regen') {
    const n = G.cells.filter((c) => c.ob === 'shell' && c.t > 0).length;
    bar.hidden = n === 0;
    bar.className = 'hzbar';
    bar.innerHTML = `<img src="assets/pieces/${OB_IMG.shell}.png" alt="">금 간 상자는 숫자만큼 움직이면 다시 단단해져요`;
    return;
  }
  bar.hidden = false;
  bar.className = 'hzbar' + (h.left === 1 ? ' soon' : '');
  const ob = h.type === 'throw' ? h.ob || 'bush' : HZ_ICON[h.type];
  bar.innerHTML = `<img src="assets/pieces/${OB_IMG[ob]}.png" alt=""><span>${HZ_TEXT[h.type](h.left)}</span>`;
}

let obsCache = null;
function LEVEL_OBS() {
  // 판에 처음 있던 방해물 종류
  if (obsCache && obsCache.g === G) return obsCache.list;
  const list = G.cells.filter((c) => c.ob && c.ob !== 'boss').map((c) => c.ob);
  const def = play.daily ? null : LEVELS[play.level - 1];
  const fromDef = def ? def.cells.join('').split('').map((ch) => ({ B: 'bush', S: 'shell', I: 'ice', C: 'cloud' })[ch]).filter(Boolean) : list;
  obsCache = { g: G, list: fromDef.length ? fromDef : list };
  return obsCache.list;
}

function addPuff(el) {
  const p = document.createElement('i');
  p.className = 'puff';
  el.appendChild(p);
  setTimeout(() => p.remove(), 520);
}

// ---------- 입력: 끌어서 놓기 + 눌러서 고르기 ----------
let drag = null;
function setupBoard() {
  const b = $('#board');
  b.addEventListener('pointerdown', (e) => {
    if (!G || G.status !== 'play' || busy) return;
    const el = e.target.closest('.cell');
    if (!el) return;
    const i = +el.dataset.i;
    if (tool === 'hammer') { doHammer(i); return; }
    const c = G.cells[i];
    if (!E.isFree(c)) {
      if (c.ob) { sfx('bad'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); hint(c.ob === 'boss' ? '대장 옆에서 합쳐서 공격해요!' : '옆에서 합치면 없어져요!'); }
      return;
    }
    // 이미 고른 칸이 있고 짝이면 바로 합치기(눌러서 하기)
    if (sel >= 0 && sel !== i && E.canMerge(G, sel, i)) { doMerge(sel, i); return; }
    sfx('pick');
    const cs = el.getBoundingClientRect().width;
    drag = { from: i, x0: e.clientX, y0: e.clientY, moved: false, cs };
    const dv = $('#drag');
    dv.innerHTML = `<img src="${A(c.a)}" alt="">`;
    dv.style.width = dv.style.height = cs * 1.25 + 'px';
    moveDrag(e);
    b.setPointerCapture(e.pointerId);
  });
  b.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) {
      drag.moved = true;
      sel = drag.from;
      $('#drag').style.display = 'block';
      cellEls[drag.from].classList.add('lift');
      render();
      cellEls[drag.from].classList.add('lift');
    }
    if (drag.moved) moveDrag(e);
  });
  const end = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    $('#drag').style.display = 'none';
    cellEls[d.from] && cellEls[d.from].classList.remove('lift');
    if (!d.moved) {
      // 눌러서 고르기
      sel = sel === d.from ? -1 : d.from;
      render();
      if (sel >= 0) hint('같은 친구를 눌러도 합쳐져요');
      return;
    }
    // 끄는 동물 그림은 손가락보다 조금 위에 보인다 → 그림 아래 칸이 짝이면 그 칸, 아니면 손가락 아래 칸
    const cellAt = (x, y) => { const t = document.elementFromPoint(x, y); const el = t && t.closest && t.closest('.cell'); return el ? +el.dataset.i : -1; };
    const up = cellAt(e.clientX, e.clientY - d.cs * 0.35), real = cellAt(e.clientX, e.clientY);
    const to = up >= 0 && up !== d.from && E.canMerge(G, d.from, up) ? up : real >= 0 ? real : up;
    sel = -1;
    if (to >= 0 && to !== d.from && E.canMerge(G, d.from, to)) doMerge(d.from, to);
    else {
      if (to >= 0 && to !== d.from) {
        sfx('bad'); vibrate(30, D.settings.vib);
        hint('같은 친구끼리만 합쳐져요');
      }
      render();
      if (to >= 0 && to !== d.from) { cellEls[d.from].classList.add('shake'); }
    }
  };
  b.addEventListener('pointerup', end);
  b.addEventListener('pointercancel', () => {
    if (!drag) return;
    const d = drag; drag = null;
    $('#drag').style.display = 'none';
    cellEls[d.from] && cellEls[d.from].classList.remove('lift');
    sel = -1; render();
  });
  window.addEventListener('resize', () => { if (G && $('#s-game').classList.contains('on')) render(); });
}
function moveDrag(e) {
  const dv = $('#drag'), s = parseFloat(dv.style.width);
  dv.style.left = e.clientX - s / 2 + 'px';
  dv.style.top = e.clientY - s * 0.85 + 'px';
}

function doMerge(from, to) {
  sel = -1;
  hideHand();
  const ev = E.merge(G, from, to);
  if (!ev) return;
  if (play.level === 1 && !P.tutorialDone) { P.tutorialDone = true; }
  handleEvents(ev);
}

function handleEvents(ev) {
  const fx = {};
  let newDex = 0, hzMsg = '';
  for (const e of ev) {
    if (e.type === 'merge') {
      fx[e.at] = 'pop'; sfx('merge', e.lv); vibrate(20, D.settings.vib);
      if (!P.dex.includes(e.lv)) { P.dex.push(e.lv); newDex = Math.max(newDex, e.lv); }
    } else if (e.type === 'burst') { fx[e.at] = 'pop'; sfx('burst'); vibrate([40, 30, 40], D.settings.vib); toast('별빛 폭발! +500점', 'assets/ui/star.png'); }
    else if (e.type === 'spawn') { fx[e.at] = fx[e.at] || 'born'; setTimeout(() => sfx('spawn'), 180); }
    else if (e.type === 'refill') { e.cells.forEach((c) => (fx[c] = 'born')); hint('짝이 없어서 병아리 둘이 왔어요!'); }
    else if (e.type === 'break') { fx[e.at] = 'hitfx'; setTimeout(() => sfx('break'), 120); }
    else if (e.type === 'crack') { fx[e.at] = 'hitfx'; setTimeout(() => sfx('break'), 120); }
    else if (e.type === 'boss') { fx[e.at] = 'hitfx'; setTimeout(() => sfx('boss'), 150); }
    else if (e.type === 'smash') { fx[e.at] = 'hitfx'; sfx('break'); }
    else if (e.type === 'warn') { setTimeout(() => sfx('warn'), 300); }
    else if (e.type === 'grow' || e.type === 'freeze' || e.type === 'throw') { fx[e.at] = 'born'; setTimeout(() => sfx('hz'), 320); vibrate(30, D.settings.vib); hzMsg = { grow: '덤불이 자랐어요!', freeze: '친구가 얼어 버렸어요!', throw: '대장이 방해물을 던졌어요!' }[e.type]; }
    else if (e.type === 'drift') { fx[e.at] = 'born'; setTimeout(() => sfx('hz'), 320); hzMsg = '구름이 옮겨 갔어요!'; }
    else if (e.type === 'heal') { fx[e.at] = 'born'; setTimeout(() => sfx('hz'), 320); hzMsg = '상자가 다시 단단해졌어요!'; }
    else if (e.type === 'blocked') { hzMsg = '덤불이 못 자랐어요. 잘했어요!'; setTimeout(() => sfx('coin'), 300); }
  }
  render(fx);
  if (newDex) setTimeout(() => { sfx('new'); toast(`새 친구 ${ANIMALS[newDex].name}(${ANIMALS[newDex].kind})!`, A(newDex)); }, 380);
  if (G.status === 'play' && hzMsg) hint(hzMsg);
  else if (G.status === 'play' && !ev.some((e) => e.type === 'refill')) hint(G.goals.filter((g) => g.have < g.n).map(goalText).join(', '));
  if (G.status === 'win') finalizeWin(); // 깬 순간 바로 기록(결과 창보다 먼저)
  else savePlay(); // 진 판도 저장 → 다시 켜면 결과 창부터
  if (G.status !== 'play') endCheck();
}

// ---------- 아이템 ----------
function useItem(k) {
  if (!G || G.status !== 'play' || P.items[k] <= 0) return;
  sfx('tap');
  if (k === 'hammer') {
    tool = tool === 'hammer' ? null : 'hammer';
    hint(tool ? '없앨 칸을 눌러요 (동물·방해물·대장)' : '');
    render();
    return;
  }
  tool = null;
  if (k === 'shuffle') {
    if (E.useShuffle(G)) { P.items.shuffle--; sfx('spawn'); const fx = {}; G.cells.forEach((c, i) => { if (E.isFree(c)) fx[i] = 'born'; }); render(fx); hint('섞었어요!'); savePlay(); }
  } else if (k === 'undo') {
    if (E.useUndo(G)) { P.items.undo--; sfx('tap'); render(); hint('되돌렸어요!'); savePlay(); }
    else toast('되돌릴 게 없어요');
  }
}

function doHammer(i) {
  const ev = E.useHammer(G, i);
  tool = null;
  if (!ev) { sfx('bad'); hint('여기엔 쓸 수 없어요'); render(); return; }
  P.items.hammer--;
  vibrate(40, D.settings.vib);
  handleEvents(ev);
}

// ---------- 끝 ----------
let finishShown = false;
let gameToken = 0, handDelay = null, lastWin = null;
// 판을 깬 순간: 별·동전 기록, 진행 중 판 지움, 저장 (한 번만)
function finalizeWin() {
  if (lastWin && lastWin.g === G) return lastWin;
  const stars = E.starsOf(G);
  let coins = 0;
  if (play.daily) coins = SV.recordDailyWin(P, play.startDate);
  else coins = SV.recordWin(P, play.level, stars);
  P.play = null;
  persist();
  lastWin = { g: G, stars, coins, daily: play.daily, level: play.level };
  return lastWin;
}

function endCheck() {
  if (finishShown) return;
  finishShown = true;
  const tk = gameToken, isWin = G.status === 'win';
  setTimeout(() => {
    if (tk !== gameToken || !$('#s-game').classList.contains('on')) return; // 그사이 나갔거나 다른 판
    isWin ? showWin() : showLose();
  }, 650);
}

function showWin() {
  const w = finalizeWin();
  const stars = w.stars, coins = w.coins;
  const extra = play.daily ? (coins ? '<p>오늘의 도전 성공! 망치 +1</p>' : '<p>오늘 보상은 이미 받았어요</p>') : '';
  sfx('win'); vibrate([30, 40, 60], D.settings.vib);
  const last = play.level === 60;
  const nextNo = play.daily ? null : Math.min(60, play.level + 1);
  openModal(`
    <h2>${play.daily ? '도전 성공!' : last ? '모든 판을 깼어요!' : '성공!'}</h2>
    <div class="stars3">${[1, 2, 3].map((s) => `<img src="assets/ui/star.png" class="${s <= stars ? 'in' : 'off'}" style="animation-delay:${s * 0.18}s" alt="">`).join('')}</div>
    ${coins ? `<div class="coins-got"><img src="assets/ui/coin.png" alt="">+${coins}</div>` : '<p>별을 더 모으면 동전을 받아요</p>'}
    ${extra}
    <div class="row">${nextNo && !last ? `<button class="btn big go" id="m-next"><img src="assets/ui/play.png" alt="">${nextNo}판 하기</button>` : `<button class="btn big go" id="m-map">지도로</button>`}</div>
    ${nextNo && !last ? '<div class="row"><button class="btn ghost" id="m-map">지도로</button></div>' : ''}
  `);
  if (coins) setTimeout(() => sfx('coin'), 700);
  $('#m-next') && ($('#m-next').onclick = () => { sfx('tap'); startLevel(nextNo); });
  $('#m-map').onclick = () => { sfx('tap'); showMap(); };
}

function showLose() {
  sfx('lose');
  const canExtra = !G.extraUsed;
  openModal(`
    <h2>아쉬워요!</h2>
    <img class="bigpet" src="${A(2)}" alt="">
    <p>${G.goals.filter((g) => g.have < g.n).map(goalText).join(', ')}까지 조금 남았어요</p>
    <div class="row">${canExtra ? '<button class="btn big orange" id="m-extra">+5번 더 하기</button>' : '<button class="btn big go" id="m-retry">다시 하기</button>'}</div>
    <div class="row">${canExtra ? '<button class="btn ghost" id="m-retry">처음부터</button>' : ''}<button class="btn ghost" id="m-map">지도로</button></div>
  `);
  $('#m-extra') && ($('#m-extra').onclick = () => { sfx('tap'); E.addExtraMoves(G); finishShown = false; closeModal(); savePlay(); render(); hint('5번 더! 힘내요'); });
  $('#m-retry').onclick = () => { sfx('tap'); P.play = null; play.daily ? (P.play = null, startDaily()) : startLevel(play.level); };
  $('#m-map').onclick = () => { sfx('tap'); P.play = null; persist(); showMap(); };
}

function exitGame() {
  hideHand();
  gameToken++;
  if (G.status === 'win') { finalizeWin(); showMap(); return; }
  savePlay();
  showMap();
  toast('이어서 할 수 있게 저장했어요');
}

// ---------- 손가락 안내 ----------
let handTimer = null;
function showHand() {
  const pairs = E.allPairs(G);
  if (!pairs.length) return;
  const [f, t] = pairs[0];
  const h = $('#hand'), wrap = $('.board-wrap').getBoundingClientRect();
  const a = cellEls[f].getBoundingClientRect(), b = cellEls[t].getBoundingClientRect();
  h.style.display = 'block';
  hint('병아리를 끌어서 다른 병아리 위에 놓아요!');
  let k = 0;
  const step = () => {
    const p = (k % 60) / 45, q = Math.min(1, p);
    const x = a.left + (b.left - a.left) * q - wrap.left + a.width * 0.3;
    const y = a.top + (b.top - a.top) * q - wrap.top + a.height * 0.4;
    h.style.left = x + 'px'; h.style.top = y + 'px';
    h.style.opacity = p > 1 ? 0.3 : 1;
    k++;
  };
  clearInterval(handTimer);
  handTimer = setInterval(step, 30);
}
function hideHand() { clearTimeout(handDelay); handDelay = null; clearInterval(handTimer); handTimer = null; $('#hand').style.display = 'none'; }

// ---------- 도감 ----------
function openDex() {
  const n = new Set([1, ...P.dex]).size;
  openModal(`
    <h2>동물 도감 ${n}/12</h2>
    <p>같은 친구 둘을 합치면 다음 친구가 돼요</p>
    <div class="dex-grid">${ANIMALS.slice(1).map((a, i) => {
      const lv = i + 1, has = P.dex.includes(lv) || lv === 1;
      return `<button class="dex ${has ? '' : 'no'}" data-lv="${lv}"><img src="${A(lv)}" alt="">${has ? a.name : '???'}<small>${lv}단계</small></button>`;
    }).join('')}</div>
    <div class="row"><button class="btn go" id="m-close">닫기</button></div>`);
  $$('.dex').forEach((b) => (b.onclick = () => {
    const lv = +b.dataset.lv, has = P.dex.includes(lv) || lv === 1;
    sfx('tap');
    toast(has ? `${ANIMALS[lv].name}: ${ANIMALS[lv].say}` : `${lv - 1}단계 친구 둘을 합쳐 봐요!`, has ? A(lv) : null);
  }));
  $('#m-close').onclick = () => { sfx('tap'); closeModal(); };
}

// ---------- 농장 ----------
function openFarm() {
  show('s-farm');
  drawFarm();
}
function drawFarm() {
  $('#farm-coins').textContent = P.coins;
  const f = $('#farm');
  const pets = [1, ...P.dex.filter((x) => x !== 1)].sort((a, b) => a - b);
  let html = '';
  DECOS.filter((d) => P.farm.includes(d.id)).forEach((d) => { html += `<img class="deco" src="assets/deco/${d.id}.png" style="left:${d.x}%;top:${d.y}%" alt="${d.name}">`; });
  pets.forEach((lv, i) => {
    const x = 16 + ((i * 37) % 68), y = 58 + ((i * 23) % 34);
    html += `<img class="pet" src="${A(lv)}" style="left:${x}%;top:${y}%;animation-delay:${-i * 0.7}s;animation-duration:${4 + (i % 3)}s" alt="">`;
  });
  if (!P.farm.length) html += '<div class="empty">판을 깨서 동전을 모으고<br>아래에서 농장을 꾸며요!</div>';
  f.innerHTML = html;
  const shop = $('#shop');
  shop.innerHTML = `<h4>꾸미기</h4><div class="shop-grid">${DECOS.map((d) => {
    const own = P.farm.includes(d.id), poor = !own && P.coins < d.price;
    return `<button class="ware ${own ? 'own' : ''} ${poor ? 'poor' : ''}" data-deco="${d.id}"><img src="assets/deco/${d.id}.png" alt="">${d.name}<br>${own ? '있어요' : `<span class="price"><img src="assets/ui/coin.png" alt="">${d.price}</span>`}</button>`;
  }).join('')}</div>
  <h4>도움 아이템</h4><div class="shop-grid">${Object.entries(ITEMS).map(([k, it]) => `<button class="ware ${P.coins < it.price ? 'poor' : ''}" data-item="${k}"><img src="assets/ui/${it.img}.png" alt="">${it.name} (${P.items[k]})<br><span class="price"><img src="assets/ui/coin.png" alt="">${it.price}</span></button>`).join('')}</div>`;
  shop.querySelectorAll('[data-deco]').forEach((b) => (b.onclick = () => buyDeco(b.dataset.deco)));
  shop.querySelectorAll('[data-item]').forEach((b) => (b.onclick = () => buyItem(b.dataset.item)));
}
function buyDeco(id) {
  const d = DECOS.find((x) => x.id === id);
  if (P.farm.includes(id)) { sfx('tap'); toast(`${d.name}이(가) 농장에 있어요`, `assets/deco/${id}.png`); return; }
  if (P.coins < d.price) { sfx('bad'); toast(`동전이 ${d.price - P.coins}개 모자라요`); return; }
  P.coins -= d.price; P.farm.push(id); persist();
  sfx('coin'); toast(`${d.name} 놓았어요!`, `assets/deco/${id}.png`);
  drawFarm();
}
function buyItem(k) {
  const it = ITEMS[k];
  if (P.coins < it.price) { sfx('bad'); toast(`동전이 ${it.price - P.coins}개 모자라요`); return; }
  if (P.items[k] >= 99) { toast('더 가질 수 없어요'); return; }
  P.coins -= it.price; P.items[k]++; persist();
  sfx('coin'); toast(`${it.name} +1`, `assets/ui/${it.img}.png`);
  drawFarm();
}

// ---------- 출석 ----------
function openAttend() {
  const day = SV.today();
  const can = SV.canAttend(P, day);
  const rewardImg = (r) => (r.item ? `assets/ui/${ITEMS[r.item].img}.png` : 'assets/ui/coin.png');
  const rewardTxt = (r) => [r.coins ? `동전 ${r.coins}` : '', r.item ? `${ITEMS[r.item].name} ${r.n}` : ''].filter(Boolean).join(' + ');
  openModal(`
    <h2>매일 선물</h2>
    <p>하루에 한 번 선물을 받아요</p>
    <div class="att">${ATTEND.map((r, i) => {
      const now = can && i === P.attend.idx;
      const doneAll = !can && P.attend.idx === 0 && P.attend.last; // 7일째를 오늘 받음
      return `<div class="day ${i < P.attend.idx || doneAll ? 'got' : ''} ${now ? 'now' : ''} ${i === 6 ? 'd7' : ''}">${i + 1}일<img src="${i === 6 ? 'assets/ui/chest.png' : rewardImg(r)}" alt="">${rewardTxt(r)}</div>`;
    }).join('')}</div>
    <div class="row">${can ? '<button class="btn big go" id="m-claim"><img src="assets/ui/gift.png" alt="">받기</button>' : '<p>내일 또 와요!</p>'}</div>
    ${can ? '' : '<div class="row"><button class="btn go" id="m-close">닫기</button></div>'}`);
  $('#m-claim') && ($('#m-claim').onclick = () => {
    const r = SV.claimAttend(P, day);
    persist();
    sfx('coin'); vibrate(30, D.settings.vib);
    toast(rewardTxt(r) + ' 받았어요!', rewardImg(r));
    showMap();
  });
  $('#m-close') && ($('#m-close').onclick = () => { sfx('tap'); closeModal(); });
}

// ---------- 더 보기(설정·프로필) ----------
function openMore() {
  const day = SV.today();
  openModal(`
    <h2>더 보기</h2>
    <div class="more-list">
      <button id="mm-attend"><img src="assets/ui/calendar.png" alt="">매일 선물${SV.canAttend(P, day) ? '<i class="dot on"></i>' : ''}</button>
      <button id="mm-dex"><img src="assets/ui/dex.png" alt="">동물 도감</button>
    </div>
    <h2 style="font-size:20px;margin-top:14px">누가 할까요?</h2>
    <div class="profiles">${D.profiles.map((p, i) => `<button class="prof ${i === D.current ? 'on' : ''}" data-p="${i}"><img src="${A(p.face)}" alt="">${esc(p.name)}<small>${Object.keys(p.cleared).length}판 · 동전 ${p.coins}</small></button>`).join('')}</div>
    <div class="row"><button class="btn small" id="mm-name">이름 바꾸기</button><button class="btn small" id="mm-face">얼굴 바꾸기</button></div>
    <div class="opt"><span><img src="assets/ui/sound.png" alt="">효과음</span><button class="sw ${D.settings.sfx ? 'on' : ''}" data-set="sfx" aria-label="효과음"></button></div>
    <div class="opt"><span><img src="assets/ui/music.png" alt="">배경 음악</span><button class="sw ${D.settings.music ? 'on' : ''}" data-set="music" aria-label="배경 음악"></button></div>
    <div class="opt"><span><img src="assets/ui/heart.png" alt="">진동</span><button class="sw ${D.settings.vib ? 'on' : ''}" data-set="vib" aria-label="진동"></button></div>
    <div class="row"><button class="btn go" id="m-close">닫기</button></div>
    <div class="row"><button class="btn ghost" id="mm-reset">${esc(P.name)} 기록 처음부터</button></div>
    <p style="font-size:12px">아이마다 기록·동전·매일 선물을 따로 가져요. 기록은 이 기기에만 저장돼요. v${VERSION}</p>`);
  $('#mm-attend').onclick = () => { sfx('tap'); openAttend(); };
  $('#mm-dex').onclick = () => { sfx('tap'); openDex(); };
  $$('.prof').forEach((b) => (b.onclick = () => {
    sfx('tap');
    D.current = +b.dataset.p; P = D.profiles[D.current]; persist();
    toast(`${esc(P.name)} 차례!`, A(P.face));
    openMore();
  }));
  $('#mm-name').onclick = () => {
    const v = prompt('이름 (8글자까지)', P.name);
    if (v && v.trim()) { P.name = v.trim().slice(0, 8); persist(); openMore(); }
  };
  $('#mm-face').onclick = () => {
    sfx('tap');
    const opts = FACES.filter((f) => f === 1 || P.dex.includes(f));
    P.face = opts[(opts.indexOf(P.face) + 1) % opts.length] || 1; persist(); openMore();
  };
  $$('[data-set]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.set;
    D.settings[k] = !D.settings[k]; persist();
    setAudio({ sfx: D.settings.sfx, music: D.settings.music });
    if (D.settings[k]) unlockAudio();
    sfx('tap'); b.classList.toggle('on', D.settings[k]);
  }));
  $('#mm-reset').onclick = () => {
    if (!confirm(`${P.name}의 판·동전·도감·농장을 모두 지울까요?`)) return;
    if (!confirm('정말 지울까요? 되돌릴 수 없어요.')) return;
    const keepName = P.name, keepFace = P.face;
    D.profiles[D.current] = Object.assign(SV.newProfile(D.current), { name: keepName, face: 1 });
    P = D.profiles[D.current]; persist(); toast('처음부터 시작해요'); showMap();
    void keepFace;
  };
  $('#m-close').onclick = () => { sfx('tap'); showMap(); };
}

// ---------- 공통 ----------
function openModal(html) { $('#sheet').innerHTML = html; $('#modal').classList.add('on'); }
function closeModal() { $('#modal').classList.remove('on'); }
let toastT = null;
function toast(msg, img) {
  const t = $('#toast');
  t.innerHTML = (img ? `<img src="${img}" alt="">` : '') + `<span>${msg}</span>`;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), 2200);
}
function hint(msg) { $('#g-hint').textContent = msg || ''; }

boot();
