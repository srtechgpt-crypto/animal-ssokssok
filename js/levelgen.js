// 판 만들기 규칙 — 60판(미리 구워 levels.js에 저장)과 매일 도전(그날 만듦)이 같이 쓴다.
import { rngNext, createGame, merge, allPairs, neighbors } from './engine.js';

export const REGIONS = [
  { key: 'forest', name: '숲', ob: 'B', spawn: [[1, 80], [2, 20]] },
  { key: 'sea', name: '바다', ob: 'S', spawn: [[1, 62], [2, 30], [3, 8]] },
  { key: 'snow', name: '눈나라', ob: 'I', spawn: [[1, 52], [2, 30], [3, 14], [4, 4]] },
  { key: 'sky', name: '하늘섬', ob: 'C', spawn: [[1, 44], [2, 34], [3, 16], [4, 6]] },
];

// 높은 단계 동물을 도감에 넣을 수 있게, 정해진 판에 그 아래 단계 동물 2마리를 미리 놓는다.
export const SPECIAL = { 12: 5, 20: 6, 25: 6, 33: 7, 39: 8, 44: 9, 50: 10, 55: 11, 58: 11 };

function R(seed) {
  let s = seed >>> 0;
  return () => { const [n, v] = rngNext(s); s = n; return v; };
}

// 움직이는 방해(2026-12-04 대표님 「방해요소가 좀 약하달까?」→「진행해」)
// 1~5판 없음. 지역 판 순서 k: 1~2 느리게(+2), 3~7(+1), 8~14 기본. 대장판(k=15)은 던지기만.
const HZ_BY_REGION = [
  { type: 'grow', base: 4 },
  { type: 'regen', base: 3 }, // 상자 타이머
  { type: 'freeze', base: 5 },
  { type: 'drift', base: 3 },
];
const OB_NAME = { B: 'bush', S: 'shell', I: 'ice', C: 'cloud' };
export function hazardFor(no) {
  if (!Number.isInteger(no) || no <= 5 || no > 60) return null;
  const r = Math.min(3, Math.floor((no - 1) / 15)), k = ((no - 1) % 15) + 1;
  if (k === 15) return { type: 'throw', every: r === 0 ? 4 : 3, ob: OB_NAME[REGIONS[r].ob] };
  const h = HZ_BY_REGION[r];
  return { type: h.type, every: h.base + (k <= 2 ? 2 : k <= 7 ? 1 : 0) };
}

// 판 모양만 만든다(이동 수·별 기준은 봇으로 정함)
export function shapeLevel(no, seedOverride) {
  const r = Math.min(3, Math.floor((no - 1) / 15));
  const k = ((no - 1) % 15) + 1;
  const region = REGIONS[r];
  const seed = seedOverride ?? (no * 7919 + 12345);
  const rnd = R(seed ^ 0x5bd1e995);
  const small = no <= 5;
  const w = small ? 5 : 6, h = small ? 6 : 7, N = w * h;
  const cells = new Array(N).fill('.');
  const inside = {};
  const goals = [];
  const boss = k === 15;
  let bossHp = 0;

  if (no === 1) {
    // 첫 판: 병아리 몇 마리, 방해물 없음
    const L = ['.....', '.11..', '.....', '..1.1', '.....', '.1...'];
    return { id: no, region: r, w, h, cells: L, inside, spawn: [[1, 100]], goals: [{ type: 'make', lv: 2, n: 3 }], seed, bossHp: 0 };
  }

  // 방해물 종류: 지역 것 + 앞 지역 것 섞기(뒤로 갈수록)
  const obTypes = [region.ob];
  if (r >= 1 && k >= 6) obTypes.push(REGIONS[r - 1].ob);
  if (r >= 3 && k >= 10) obTypes.push(REGIONS[0].ob);
  let obCount = r === 0 && k <= 3 ? 0 : Math.min(3 + Math.floor(k / 2) + r, 13);
  if (boss) obCount = Math.min(obCount, 6 + r);

  const free = [...Array(N).keys()];
  const take = (i) => { const j = free.indexOf(i); if (j >= 0) free.splice(j, 1); };
  const takeRandom = () => free.splice(Math.floor(rnd() * free.length), 1)[0];

  if (boss) {
    const at = 2 + Math.floor(w / 2) - 1 + w; // 위쪽 가운데
    cells[at] = 'X';
    take(at);
    bossHp = 14 + r * 8;
    goals.push({ type: 'boss', n: bossHp });
  }
  for (let i = 0; i < obCount; i++) {
    const at = takeRandom();
    const t = obTypes[Math.floor(rnd() * obTypes.length)];
    cells[at] = t;
    if (t === 'I') inside[at] = 1 + Math.floor(rnd() * 2);
    if (t === 'C') inside[at] = rnd() < 0.5 ? 1 + Math.floor(rnd() * 2) : 0;
  }
  // 특별 판: 높은 단계 2마리
  if (SPECIAL[no]) {
    const lv = SPECIAL[no];
    for (let q = 0; q < 2; q++) cells[takeRandom()] = lv.toString(36);
    goals.push({ type: 'make', lv: lv + 1, n: 1 });
  }
  // 처음 동물: 빈칸의 약 45%
  const fill = Math.floor(free.length * 0.45);
  for (let i = 0; i < fill; i++) {
    const at = takeRandom();
    const tbl = region.spawn;
    const tot = tbl.reduce((s, [, x]) => s + x, 0);
    let x = rnd() * tot, lv = 1;
    for (const [l, wgt] of tbl) { if ((x -= wgt) < 0) { lv = l; break; } }
    cells[at] = lv.toString(36);
  }
  // 목표
  if (!boss && !SPECIAL[no]) {
    const makeLv = Math.min(2 + Math.ceil(k / 4) + r, r === 0 ? 5 : 6);
    const n = k <= 4 ? 2 : k <= 9 ? 2 : 3;
    const kind = k % 3;
    if (kind === 1 || obCount === 0) goals.push({ type: 'make', lv: makeLv, n: obCount === 0 ? n : 1 + (n > 2 ? 1 : 0) });
    if (obCount > 0 && kind !== 1) goals.push({ type: 'clear', n: obCount });
    if (kind === 0 && obCount > 0) goals.push({ type: 'make', lv: Math.max(3, makeLv - 1), n: 2 });
  } else if (SPECIAL[no] && obCount > 0) {
    goals.push({ type: 'clear', n: obCount });
  }
  // 만들기 목표는 처음 판에 있는 동물보다 2단계 이상 높게(바로 끝나지 않게)
  const maxInit = Math.max(0, ...cells.filter((c) => /^[1-9a-c]$/.test(c)).map((c) => parseInt(c, 36)).filter((v) => !SPECIAL[no] || v < SPECIAL[no]));
  for (const gl of goals) if (gl.type === 'make' && !(SPECIAL[no] && gl.lv === SPECIAL[no] + 1)) gl.lv = Math.min(Math.max(gl.lv, maxInit + 2), r === 0 ? 5 : 6);
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(cells.slice(y * w, y * w + w).join(''));
  return { id: no, region: r, w, h, cells: rows, inside, spawn: region.spawn, goals, seed, bossHp, hazard: hazardFor(no) };
}

// 봇: tie 랜덤(noise)로 여러 번 돌려 이동 수를 잰다
export function botRun(def, cap, noiseSeed) {
  const g = createGame({ ...def, moves: cap, star2: 1, star3: 2 });
  const rnd = R(noiseSeed);
  let used = 0;
  while (g.status === 'play') {
    const pairs = allPairs(g);
    if (!pairs.length) break;
    const need = g.goals.filter((x) => x.have < x.n);
    let best = null, bs = -1e9;
    for (const [f, t] of pairs) {
      const lv = g.cells[t].a;
      let s = -lv + rnd() * 2.5;
      for (const n of neighbors(g, t)) if (g.cells[n].ob) s += need.some((x) => x.type !== 'make') ? 25 : 2;
      for (const goal of need) {
        if (goal.type === 'make' && goal.lv === lv + 1) s += 40;
        if (goal.type === 'make' && goal.lv > lv + 1) s += lv * 3;
      }
      if (s > bs) { bs = s; best = [f, t]; }
    }
    merge(g, best[0], best[1]);
    used++;
  }
  return { win: g.status === 'win', used };
}

export function botWindow(no) {
  if (no <= 2) return [2, 8];
  const lo = Math.min(6 + Math.floor(no * 0.35), 24);
  const hi = Math.min(14 + Math.floor(no * 0.45), 40);
  return [lo, hi];
}

// 난이도: 판 종류·번호 → 이동 수 여유(봇이 이긴 시행의 80% 분위 × 배수 + 덤). 한곳에서만 정한다.
// 2026-12-04 대표님 「조금 더 어려워도 되겠는데?」 → 6판부터 여유를 줄임(예전 1.6/1.45배+2).
// 봇 이동 수가 두 갈래(운 좋으면 아주 빨리 끝남)인 판이 있어, 승률을 직접 맞추지 않고 80% 분위에 배수를 곱한다.
export function difficultyFor(kind, no) {
  if (kind === 'daily') return { mul: 1.2, pad: 1, trials: 24 };
  if (kind !== 'level' || !Number.isInteger(no) || no < 1 || no > 60) throw new Error('difficultyFor: 잘못된 판 ' + kind + ' ' + no);
  if (no <= 3) return { mul: 1.9, pad: 2, trials: 40 }; // 배우는 판: 예전 그대로
  if (no <= 5) return { mul: 1.6, pad: 2, trials: 40 };
  if (no <= 15) return { mul: 1.3, pad: 1, trials: 40 };
  if (no <= 30) return { mul: 1.2, pad: 1, trials: 40 };
  return { mul: 1.12, pad: 1, trials: 40 };
}

export const BOT_CAP = 200; // 이 안에 못 깨면 실패로 센다

// 봇을 trials번 돌려 사용 이동 수 목록(실패는 Infinity)
export function botUses(shape, trials, seedBase) {
  const out = [];
  for (let t = 0; t < trials; t++) { const r = botRun(shape, BOT_CAP, seedBase + t * 977); out.push(r.win ? r.used : Infinity); }
  return out.sort((a, b) => a - b);
}
function movesFrom(shape, d) {
  const uses = botUses(shape, d.trials, shape.seed * 31);
  const wins = uses.filter((u) => u !== Infinity);
  if (wins.length < d.trials * 0.9) return null; // 이동 제한 없이도 자주 못 깨면 판이 잘못됨
  const p80 = wins[Math.min(wins.length - 1, Math.floor(wins.length * 0.8))];
  return { p80, moves: Math.max(5, Math.ceil(p80 * d.mul) + d.pad) };
}
// 정해진 이동 안에 봇이 이기는 비율(판 정할 때 쓰는 시드 — 시험 시드와 다름)
export function botRateAt(shape, moves, trials) {
  let w = 0;
  for (let t = 0; t < trials; t++) if (botRun(shape, moves, shape.seed * 53 + 11 + t * 613).win) w++;
  return w / trials;
}
export const HZ_CAP = 1.15; // 방해 있는 판의 이동 수는 방해 없을 때의 1.15배까지
export const HZ_MIN_RATE = 0.72; // 그래도 봇이 72%는 깨게

// opts: { kind:'level'|'daily', no } — 이동 수·별 기준을 정한다(판 모양은 그대로)
// 방해가 있으면 방해 때문에 늘어나는 이동 수를 그대로 주지 않고(쉬워짐) 방해 없을 때의 1.15배로 묶되, 봇 72% 이상은 지킴.
export function finishLevel(shape, opts) {
  const d = difficultyFor(opts.kind, opts.no);
  const m = movesFrom(shape, d);
  if (!m) return null;
  let moves = m.moves;
  if (shape.hazard) {
    const base = movesFrom({ ...shape, hazard: null }, d);
    if (!base) return null;
    moves = Math.min(moves, Math.ceil(base.moves * HZ_CAP));
    // 묶은 뒤에도 봇 72%는 지킨다(필요하면 1.15배를 넘겨서라도). 끝까지 안 되면 판을 버림
    while (moves < BOT_CAP && botRateAt(shape, moves, d.trials) < HZ_MIN_RATE) moves++;
    if (moves >= BOT_CAP) return null;
  }
  // 별: 남은 이동 15%면 2개, 30%면 3개(예전과 같음), 범위 보정 1 ≤ star2 < star3 < moves
  let star2 = Math.max(1, Math.round(moves * 0.15));
  let star3 = Math.max(star2 + 1, Math.round(moves * 0.3));
  star2 = Math.min(star2, moves - 2);
  star3 = Math.min(star3, moves - 1);
  return { ...shape, moves, star2, star3, botP80: m.p80 };
}

export function makeDaily(dateStr) {
  // 날짜 → 씨앗, 지역은 요일마다 바뀜
  let h = 2166136261;
  for (const ch of dateStr) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const base = 20 + (Math.abs(h) % 40); // 20~59판 틀(특별 판·보스 판 피함)
  let no = base;
  while (SPECIAL[no] || no % 15 === 0) no++;
  for (let tries = 0; tries < 6; tries++) {
    const shape = shapeLevel(no, (h >>> 0) + tries);
    const lv = finishLevel({ ...shape, id: 1000 }, { kind: 'daily' });
    if (lv) return { ...lv, id: 'daily', daily: dateStr };
  }
  return null;
}
