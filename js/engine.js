// 동물 합치기 — 게임 규칙 (화면 없음, node 시험 가능)
// 칸: { a: 동물 단계(0=없음), ob: null|'bush'|'shell'|'ice'|'cloud'|'boss', hp }
//  - bush/shell/boss 칸은 동물이 없다(a=0).
//  - ice/cloud 칸은 안에 동물이 있을 수 있고, 걷히기 전엔 움직이거나 합칠 수 없다.

export const MAX_LV = 12;
export const OB_HP = { bush: 1, shell: 2, ice: 1, cloud: 1 };

// ---------- 난수 (판마다 같은 순서) ----------
export function rngNext(state) {
  // mulberry32: state(정수) → [다음 state, 0~1 값]
  let t = (state + 0x6d2b79f5) | 0;
  let r = Math.imul(t ^ (t >>> 15), 1 | t);
  r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
  return [t, ((r ^ (r >>> 14)) >>> 0) / 4294967296];
}
function rand(g) {
  const [s, v] = rngNext(g.rng);
  g.rng = s;
  return v;
}
function pickWeighted(g, table) {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let x = rand(g) * total;
  for (const [lv, w] of table) {
    if ((x -= w) < 0) return lv;
  }
  return table[table.length - 1][0];
}

// ---------- 만들기 ----------
// def: { id, w, h, moves, cells:[문자열 줄...], spawn:[[lv,w]...], goals:[{type,lv,n}], seed, star2, star3 }
// cells 문자: '.' 빈칸, '1'~'9','a'(10),'b'(11),'c'(12) 동물, 'B' 덤불, 'S' 조개상자, 'I' 얼음(안에 다음 문자 동물→ 아래 규칙),
//            'C' 구름(빈), 'X' 보스. 얼음·구름 안 동물은 def.inside[idx]=lv 로 준다.
export function createGame(def) {
  const g = {
    id: def.id,
    w: def.w,
    h: def.h,
    cells: [],
    moves: def.moves,
    movesMax: def.moves,
    goals: def.goals.map((x) => ({ ...x, have: 0 })),
    spawn: def.spawn,
    rng: def.seed >>> 0,
    score: 0,
    status: 'play', // play | win | lose
    extraUsed: false,
    undo: null,
    made: [], // 이 판에서 처음 만든 단계(도감용)
    star2: def.star2,
    star3: def.star3,
    bossMax: 0,
    hz: def.hazard ? { type: def.hazard.type, every: def.hazard.every, left: def.hazard.every, target: null, added: 0, ...(def.hazard.ob ? { ob: def.hazard.ob } : {}) } : null,
  };
  const L = def.cells.join('');
  for (let i = 0; i < def.w * def.h; i++) {
    const ch = L[i] || '.';
    const c = { a: 0, ob: null, hp: 0 };
    if (ch === 'B') { c.ob = 'bush'; c.hp = OB_HP.bush; }
    else if (ch === 'S') { c.ob = 'shell'; c.hp = OB_HP.shell; }
    else if (ch === 'I') { c.ob = 'ice'; c.hp = 1; c.a = (def.inside && def.inside[i]) || 1; }
    else if (ch === 'C') { c.ob = 'cloud'; c.hp = 1; c.a = (def.inside && def.inside[i]) || 0; }
    else if (ch === 'X') { c.ob = 'boss'; c.hp = def.bossHp || 20; g.bossMax = c.hp; }
    else if (ch !== '.') c.a = parseInt(ch, 36);
    g.cells.push(c);
  }
  for (const goal of g.goals) {
    if (goal.type === 'clear') goal.n = countObstacles(g);
    if (goal.type === 'boss') goal.n = g.bossMax;
  }
  refillIfStuck(g);
  return g;
}

export function countObstacles(g) {
  return g.cells.filter((c) => c.ob && c.ob !== 'boss').length;
}

// ---------- 조회 ----------
export const isFree = (c) => c.a > 0 && !c.ob; // 움직이고 합칠 수 있는 동물
export const isEmpty = (c) => c.a === 0 && !c.ob;

export function neighbors(g, i) {
  const x = i % g.w, y = Math.floor(i / g.w), out = [];
  if (x > 0) out.push(i - 1);
  if (x < g.w - 1) out.push(i + 1);
  if (y > 0) out.push(i - g.w);
  if (y < g.h - 1) out.push(i + g.w);
  return out;
}

export function canMerge(g, from, to) {
  if (g.status !== 'play' || from === to) return false;
  const A = g.cells[from], B = g.cells[to];
  return !!A && !!B && isFree(A) && isFree(B) && A.a === B.a;
}

export function hasPair(g) {
  const seen = new Set();
  for (const c of g.cells) {
    if (!isFree(c)) continue;
    if (seen.has(c.a)) return true;
    seen.add(c.a);
  }
  return false;
}

export function allPairs(g) {
  const out = [];
  for (let i = 0; i < g.cells.length; i++) {
    if (!isFree(g.cells[i])) continue;
    for (let j = 0; j < g.cells.length; j++) {
      if (i !== j && canMerge(g, i, j)) out.push([i, j]);
    }
  }
  return out;
}

// ---------- 되돌리기용 사진 ----------
function snap(g) {
  return JSON.stringify({ cells: g.cells, moves: g.moves, goals: g.goals, rng: g.rng, score: g.score, made: g.made, hz: g.hz || null });
}
function restore(g, s) {
  Object.assign(g, JSON.parse(s));
}

// ---------- 합치기 ----------
// 돌려주는 값: 일어난 일 목록(화면 효과·소리용)
export function merge(g, from, to) {
  if (!canMerge(g, from, to)) return null;
  const ev = [];
  g.undo = snap(g);
  const lv = g.cells[to].a;
  g.cells[from].a = 0;
  g.moves -= 1;
  if (lv >= MAX_LV) {
    // 용 + 용 = 별빛 폭발
    g.cells[to].a = 0;
    g.score += 500;
    ev.push({ type: 'burst', at: to });
  } else {
    const nl = lv + 1;
    g.cells[to].a = nl;
    g.score += nl * 10;
    ev.push({ type: 'merge', at: to, from, lv: nl });
    if (!g.made.includes(nl)) g.made.push(nl);
    for (const goal of g.goals) {
      if (goal.type === 'make' && goal.lv === nl) goal.have = Math.min(goal.n, goal.have + 1);
    }
  }
  // 이웃 방해물·보스 때리기
  const dmg = Math.max(1, lv >= MAX_LV ? MAX_LV : lv + 1);
  const hitObs = new Set();
  const fresh = new Set(); // 이번 차례에 금 간 상자(타이머를 이번엔 줄이지 않음)
  for (const n of neighbors(g, to)) { const ob = g.cells[n].ob; if (ob) hitObs.add(ob); hit(g, n, dmg, ev, fresh); }
  updateGoals(g);
  // 새 동물
  if (!goalsDone(g)) {
    const at = spawnOne(g);
    if (at >= 0) ev.push({ type: 'spawn', at, lv: g.cells[at].a });
    hazardStep(g, ev, hitObs, fresh);
    updateGoals(g);
    const r = refillIfStuck(g);
    if (r.length) ev.push({ type: 'refill', cells: r });
  }
  judge(g, ev);
  return ev;
}

function hit(g, i, dmg, ev, fresh) {
  const c = g.cells[i];
  if (!c.ob) return;
  if (c.ob === 'boss') {
    c.hp = Math.max(0, c.hp - dmg);
    ev.push({ type: 'boss', at: i, hp: c.hp, max: g.bossMax });
    if (c.hp === 0) { c.ob = null; ev.push({ type: 'break', at: i, ob: 'boss' }); }
    return;
  }
  c.hp -= 1;
  if (c.hp <= 0) {
    const ob = c.ob;
    c.ob = null;
    c.hp = 0;
    delete c.t;
    g.score += 20;
    ev.push({ type: 'break', at: i, ob });
  } else {
    if (c.ob === 'shell' && g.hz && g.hz.type === 'regen') { c.t = g.hz.every; fresh && fresh.add(i); }
    ev.push({ type: 'crack', at: i, ob: c.ob });
  }
}

// ---------- 움직이는 방해 (2026-12-04) ----------
// hz: { type: grow|regen|freeze|drift|throw, every, left, target:[칸...]|null, added }
//  - left는 판 시작 때 every. 합치기마다(이긴 차례 빼고) 1 줄고, 1이 되면 대상을 정해 예고, 0이면 발동 후 every로.
//  - grow: 발동 차례에 덤불을 때렸으면 안 자람. regen: 금 간 상자마다 칸 타이머 t(every) — 0이면 다시 단단해짐.
//  - 새로 생긴 방해물(grow·freeze·throw)은 판마다 최대 HZ_MAX개, clear 목표 n도 하나씩 늘림. drift·regen은 생성 아님.
export const HZ_MAX = 8;
export const HZ_OB = { grow: 'bush', regen: 'shell', freeze: 'ice', drift: 'cloud' };
const isObAt = (g, i, ob) => g.cells[i].ob === ob;

function hzCandidates(g) {
  const h = g.hz, out = [];
  if (h.type === 'grow') {
    if (h.added >= HZ_MAX) return out;
    g.cells.forEach((c, i) => { if (isEmpty(c) && neighbors(g, i).some((n) => isObAt(g, n, 'bush'))) out.push([i]); });
  } else if (h.type === 'freeze') {
    if (h.added >= HZ_MAX) return out;
    g.cells.forEach((c, i) => { if (isFree(c) && neighbors(g, i).some((n) => isObAt(g, n, 'ice'))) out.push([i]); });
  } else if (h.type === 'drift') {
    g.cells.forEach((c, i) => {
      if (c.ob !== 'cloud') return;
      for (const n of neighbors(g, i)) if (isFree(g.cells[n])) out.push([i, n]); // 동물 위로만 옮겨 가림
    });
  } else if (h.type === 'throw') {
    if (h.added >= HZ_MAX || !g.cells.some((c) => c.ob === 'boss')) return out;
    const ob = h.ob || 'bush';
    g.cells.forEach((c, i) => { if (isEmpty(c) || ((ob === 'ice' || ob === 'cloud') && isFree(c))) out.push([i]); });
  }
  return out;
}
function hzValid(g, t) {
  return !!t && hzCandidates(g).some((x) => x.length === t.length && x.every((v, k) => v === t[k]));
}
function hzPick(g) {
  const c = hzCandidates(g);
  return c.length ? c[Math.floor(rand(g) * c.length)] : null;
}
function addOb(g, i, ob) {
  const c = g.cells[i];
  c.ob = ob;
  c.hp = ob === 'shell' ? OB_HP.shell : 1;
  if (ob === 'bush' || ob === 'shell') c.a = 0;
  g.hz.added++;
  for (const goal of g.goals) if (goal.type === 'clear') goal.n += 1;
}
function hazardStep(g, ev, hitObs, fresh) {
  // 상자 타이머(모든 금 간 상자 동시에)
  g.cells.forEach((c, i) => {
    if (!(c.t > 0) || fresh.has(i)) return;
    if (c.ob !== 'shell') { delete c.t; return; }
    c.t -= 1;
    if (c.t <= 0) { delete c.t; c.hp = OB_HP.shell; ev.push({ type: 'heal', at: i }); }
  });
  const h = g.hz;
  if (!h || h.type === 'regen') return;
  if (h.type === 'throw' && !g.cells.some((c) => c.ob === 'boss')) { h.target = null; return; } // 대장 없으면 멈춤
  h.left -= 1;
  if (h.left > 1) return;
  if (h.left === 1) { h.target = hzPick(g); if (h.target) ev.push({ type: 'warn', hz: h.type, cells: h.target }); return; }
  // 발동
  if (h.type === 'grow' && hitObs.has('bush')) { h.left = h.every; h.target = null; ev.push({ type: 'blocked', hz: 'grow' }); return; }
  const t = hzValid(g, h.target) ? h.target : hzPick(g);
  h.left = h.every;
  h.target = null;
  if (!t) return;
  if (h.type === 'grow') {
    addOb(g, t[0], 'bush'); ev.push({ type: 'grow', at: t[0] });
  } else if (h.type === 'freeze') {
    addOb(g, t[0], 'ice'); ev.push({ type: 'freeze', at: t[0] });
  } else if (h.type === 'drift') {
    const [from, to] = t, a = g.cells[from], b = g.cells[to];
    b.ob = 'cloud'; b.hp = a.hp;
    a.ob = null; a.hp = 0;
    ev.push({ type: 'drift', from, at: to });
  } else if (h.type === 'throw') {
    const boss = g.cells.findIndex((c) => c.ob === 'boss');
    addOb(g, t[0], h.ob || 'bush'); ev.push({ type: 'throw', from: boss, at: t[0], ob: h.ob || 'bush' });
  }
}
// 아이템을 쓴 뒤: 예고 대상이 무효면 다시 고름(카운터는 그대로)
export function hazardRecheck(g) {
  const h = g.hz;
  if (!h || h.type === 'regen' || h.left !== 1) return;
  if (!hzValid(g, h.target)) h.target = hzPick(g);
}

function updateGoals(g) {
  for (const goal of g.goals) {
    if (goal.type === 'clear') goal.have = goal.n - countObstacles(g);
    if (goal.type === 'boss') {
      const b = g.cells.find((c) => c.ob === 'boss');
      goal.have = g.bossMax - (b ? b.hp : 0);
    }
    if (goal.type === 'score') goal.have = Math.min(goal.n, g.score);
  }
}
export function goalsDone(g) {
  return g.goals.every((x) => x.have >= x.n);
}

function judge(g, ev) {
  if (goalsDone(g)) { g.status = 'win'; ev && ev.push({ type: 'win' }); }
  else if (g.moves <= 0 || !hasPair(g)) { g.status = 'lose'; ev && ev.push({ type: 'lose' }); }
}

function emptyCells(g) {
  const out = [];
  g.cells.forEach((c, i) => isEmpty(c) && out.push(i));
  return out;
}

function spawnOne(g) {
  let empty = emptyCells(g);
  // 예고한 칸(덤불·던지기 자리)에는 되도록 새 동물을 놓지 않는다 — 예고가 그대로 맞게
  const h = g.hz;
  if (h && h.left === 1 && h.target && (h.type === 'grow' || h.type === 'throw')) {
    const rest = empty.filter((i) => !h.target.includes(i));
    if (rest.length) empty = rest;
  }
  if (!empty.length) return -1;
  const at = empty[Math.floor(rand(g) * empty.length)];
  g.cells[at].a = pickWeighted(g, g.spawn);
  return at;
}

// 합칠 짝이 없으면 1단계 동물 2마리를 무료로 놓는다(이동 소모 없음)
export function refillIfStuck(g) {
  if (hasPair(g) || g.status !== 'play') return [];
  let empty = emptyCells(g);
  const freeCount = g.cells.filter(isFree).length;
  if (empty.length + freeCount < 2) return []; // 보충할 자리를 만들 수 없음 → 아무것도 지우지 않음(뒤에서 실패 처리)
  while (empty.length < 2) {
    // 가장 낮은 단계 일반 동물부터 치움
    let low = -1;
    g.cells.forEach((c, i) => {
      if (isFree(c) && (low < 0 || c.a < g.cells[low].a)) low = i;
    });
    if (low < 0) return [];
    g.cells[low].a = 0;
    empty = emptyCells(g);
  }
  const placed = [];
  for (let k = 0; k < 2; k++) {
    const idx = Math.floor(rand(g) * empty.length);
    const at = empty.splice(idx, 1)[0];
    g.cells[at].a = 1;
    placed.push(at);
  }
  return placed;
}

// ---------- 도움 아이템 (이동 소모 없음) ----------
export function useShuffle(g) {
  if (g.status !== 'play') return false;
  const idx = [], vals = [];
  g.cells.forEach((c, i) => { if (isFree(c) || isEmpty(c)) { idx.push(i); vals.push(c.a); } });
  for (let i = vals.length - 1; i > 0; i--) {
    const j = Math.floor(rand(g) * (i + 1));
    [vals[i], vals[j]] = [vals[j], vals[i]];
  }
  idx.forEach((ci, k) => (g.cells[ci].a = vals[k]));
  g.undo = null;
  refillIfStuck(g);
  hazardRecheck(g);
  return true;
}

export function useUndo(g) {
  if (!g.undo || g.status !== 'play') return false;
  try { restore(g, g.undo); } catch (e) { g.undo = null; return false; }
  g.undo = null;
  return true;
}

export function useHammer(g, i) {
  if (g.status !== 'play') return null;
  const c = g.cells[i];
  if (!c) return null;
  const ev = [];
  if (isFree(c)) { c.a = 0; ev.push({ type: 'smash', at: i }); }
  else if (c.ob) { hit(g, i, 3, ev); if (c.ob === 'shell' && c.hp > 0) hit(g, i, 3, ev); }
  else return null;
  g.undo = null;
  updateGoals(g);
  const r = refillIfStuck(g);
  if (r.length) ev.push({ type: 'refill', cells: r });
  hazardRecheck(g);
  judge(g, ev);
  return ev;
}

// 실패 뒤 한 판에 한 번 +5 이동
export function addExtraMoves(g) {
  if (g.status !== 'lose' || g.extraUsed) return false;
  g.extraUsed = true;
  g.moves += 5;
  g.status = 'play';
  refillIfStuck(g);
  return true;
}

// ---------- 별·동전 ----------
export function starsOf(g) {
  if (g.status !== 'win') return 0;
  if (g.extraUsed) return 1;
  if (g.moves >= g.star3) return 3;
  if (g.moves >= g.star2) return 2;
  return 1;
}

// 처음 깰 때 20+별x10, 다시 깨서 별이 늘면 늘어난 별x10
export function coinsFor(prevStars, stars) {
  if (stars <= 0) return 0;
  if (!prevStars) return 20 + stars * 10;
  return Math.max(0, stars - prevStars) * 10;
}

// ---------- 자동 플레이 봇 (판 난이도 확인용) ----------
export function botMove(g) {
  const pairs = allPairs(g);
  if (!pairs.length) return null;
  let best = null, bestScore = -1e9;
  const need = g.goals.filter((x) => x.have < x.n);
  for (const [f, t] of pairs) {
    const lv = g.cells[t].a;
    let s = -lv; // 낮은 단계부터
    for (const n of neighbors(g, t)) if (g.cells[n].ob) s += 30;
    for (const goal of need) if (goal.type === 'make' && goal.lv === lv + 1) s += 50;
    for (const goal of need) if (goal.type === 'make' && goal.lv > lv + 1) s += lv * 2;
    // 조금 결정적인 무작위로 같은 점수 깨기
    s += ((f * 7 + t * 13) % 5) * 0.1;
    if (s > bestScore) { bestScore = s; best = [f, t]; }
  }
  return best;
}

export function botPlay(def, extraMoves = 999) {
  const g = createGame({ ...def, moves: extraMoves });
  let used = 0;
  while (g.status === 'play' && used < extraMoves) {
    const m = botMove(g);
    if (!m) break;
    merge(g, m[0], m[1]);
    used++;
  }
  return { win: g.status === 'win', used };
}
