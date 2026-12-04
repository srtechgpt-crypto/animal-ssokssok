// 저장: 이 폰 브라우저(localStorage)에만. 깨진 값은 따로 옮기고 새로 시작.
import { ATTEND, DAILY_COINS } from './content.js';
import { coinsFor } from './engine.js';

export const KEY = 'animalMerge.v1';
export const VER = 1;

export function newProfile(i) {
  return {
    name: ['첫째', '둘째', '셋째'][i] || '친구',
    face: [3, 2, 1][i] || 1,
    cleared: {}, // 판번호: 별
    coins: 0,
    items: { shuffle: 3, undo: 3, hammer: 3 },
    dex: [1],
    farm: [],
    attend: { last: '', idx: 0 },
    dailyWin: '',
    dailyWins: [],
    play: null, // { level, daily, startDate, state }
    tutorialDone: false,
  };
}

export function newData() {
  return { ver: VER, settings: { sfx: true, music: true, vib: true }, current: 0, started: false, profiles: [0, 1, 2].map(newProfile) };
}

const num = (v, d, lo = 0, hi = 1e9) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : d);
const str = (v, d) => (typeof v === 'string' ? v : d);

// 모양·범위 정리
export function normalize(raw) {
  const d = newData();
  if (!raw || typeof raw !== 'object') return d;
  const s = raw.settings || {};
  d.settings = { sfx: s.sfx !== false, music: s.music !== false, vib: s.vib !== false };
  d.current = num(raw.current, 0, 0, 2);
  d.started = !!raw.started;
  const ps = Array.isArray(raw.profiles) ? raw.profiles : [];
  d.profiles = [0, 1, 2].map((i) => {
    const p = ps[i] || {}, n = newProfile(i);
    const cleared = {};
    if (p.cleared && typeof p.cleared === 'object')
      for (const [k, v] of Object.entries(p.cleared)) { const lv = num(+k, 0, 1, 60), st = num(v, 0, 0, 3); if (lv && st) cleared[lv] = st; }
    const it = p.items || {};
    return {
      name: str(p.name, n.name).slice(0, 8) || n.name,
      face: num(p.face, n.face, 1, 12),
      cleared,
      coins: num(p.coins, 0),
      items: { shuffle: num(it.shuffle, 3, 0, 99), undo: num(it.undo, 3, 0, 99), hammer: num(it.hammer, 3, 0, 99) },
      dex: [...new Set([1, ...(Array.isArray(p.dex) ? p.dex.map((x) => num(x, 0, 0, 12)).filter(Boolean) : [])])],
      farm: Array.isArray(p.farm) ? p.farm.filter((x) => typeof x === 'string') : [],
      attend: { last: str(p.attend && p.attend.last, ''), idx: num(p.attend && p.attend.idx, 0, 0, 6) },
      dailyWin: str(p.dailyWin, ''),
      dailyWins: Array.isArray(p.dailyWins) ? p.dailyWins.filter((x) => typeof x === 'string').slice(-60) : [],
      play: validPlay(p.play) ? p.play : null,
      tutorialDone: !!p.tutorialDone,
    };
  });
  return d;
}

// 진행 중 판이 쓸 만한지 확인
export function validPlay(pl) {
  if (!pl || typeof pl !== 'object') return false;
  if (!(pl.daily === true || (Number.isInteger(pl.level) && pl.level >= 1 && pl.level <= 60))) return false;
  if (pl.daily && typeof pl.startDate !== 'string') return false;
  const g = pl.state;
  if (!g || typeof g !== 'object') return false;
  if (!Number.isInteger(g.w) || !Number.isInteger(g.h) || g.w < 2 || g.h < 2 || g.w > 10 || g.h > 10) return false;
  if (!Array.isArray(g.cells) || g.cells.length !== g.w * g.h) return false;
  if (!g.cells.every((c) => c && Number.isInteger(c.a) && c.a >= 0 && c.a <= 12 && (c.ob === null || ['bush', 'shell', 'ice', 'cloud', 'boss'].includes(c.ob)))) return false;
  if (!Array.isArray(g.goals) || !g.goals.length || !g.goals.every((x) => x && typeof x.n === 'number' && typeof x.have === 'number')) return false;
  if (typeof g.moves !== 'number' || !['play', 'win', 'lose'].includes(g.status) || !Array.isArray(g.spawn) || typeof g.rng !== 'number') return false;
  // 움직이는 방해(없으면 옛 판 — 방해 없이 이어 함)
  const N = g.w * g.h, int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (!validHz(g.hz, g.cells, N)) return false;
  // 되돌리기 사진: 망가졌으면 판은 살리고 사진만 버림
  if (g.undo != null) {
    let u = null;
    try { u = typeof g.undo === 'string' ? JSON.parse(g.undo) : null; } catch (e) { u = null; }
    const ok = u && Array.isArray(u.cells) && u.cells.length === N && u.cells.every(okCell) && Array.isArray(u.goals) && typeof u.moves === 'number' && typeof u.rng === 'number' && validHz(u.hz, u.cells, N);
    if (!ok) g.undo = null;
  }
  return true;
}
const OBS = ['bush', 'shell', 'ice', 'cloud', 'boss'];
const okCell = (c) => c && Number.isInteger(c.a) && c.a >= 0 && c.a <= 12 && (c.ob === null || OBS.includes(c.ob));
// 움직이는 방해 상태 검사(없으면 옛 판 — 방해 없이 이어 함). 고칠 수 있는 예고 대상은 지우고(다음 차례에 다시 고름), 나머지 이상은 거절
function validHz(h, cells, N) {
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const regen = h && h.type === 'regen';
  // 상자 타이머 t는 regen 판의 금 간 상자에만
  if (!cells.every((c) => c.t === undefined || (regen && c.ob === 'shell' && c.hp === 1 && int(c.t, 1, 9)))) return false;
  if (h == null) return true;
  if (typeof h !== 'object' || !['grow', 'regen', 'freeze', 'drift', 'throw'].includes(h.type)) return false;
  if (!int(h.every, 1, 9) || !int(h.left, 1, h.every) || !int(h.added, 0, 8)) return false;
  if (h.ob !== undefined && !['bush', 'shell', 'ice', 'cloud'].includes(h.ob)) return false;
  if (h.target != null) {
    const len = h.type === 'drift' ? 2 : 1;
    const good = h.left === 1 && h.type !== 'regen' && Array.isArray(h.target) && h.target.length === len && h.target.every((v) => int(v, 0, N - 1));
    if (!good) h.target = null;
  }
  return true;
}

// store: localStorage 같은 것(getItem/setItem). 돌려줌: { data, notice }
export function load(store) {
  let txt = null;
  try { txt = store.getItem(KEY); } catch (e) { return { data: newData(), notice: '저장 공간을 열 수 없어요. 이번엔 저장 없이 놀아요.', broken: true }; }
  if (!txt) return { data: newData(), notice: '' };
  try {
    const raw = JSON.parse(txt);
    if (raw && typeof raw.ver === 'number' && raw.ver > VER) {
      return backup(store, txt)
        ? { data: newData(), notice: '더 새로운 게임 기록이 있어 따로 보관했어요.' }
        : { data: newData(), notice: '옛 기록을 보관하지 못해 이번엔 저장 없이 놀아요.', broken: true };
    }
    const data = normalize(raw);
    const lost = (raw.profiles || []).some((p, i) => p && p.play && !data.profiles[i].play);
    return { data, notice: lost ? '이어 하던 판을 열 수 없어 지도로 왔어요.' : '' };
  } catch (e) {
    return backup(store, txt)
      ? { data: newData(), notice: '기록이 망가져서 처음부터 시작해요. (옛 기록은 따로 보관)' }
      : { data: newData(), notice: '기록이 망가졌고 보관도 못 해서 이번엔 저장 없이 놀아요.', broken: true };
  }
}
// 백업: 이름에 시각을 붙여 앞 백업을 덮지 않는다. 성공 여부를 돌려줌
function backup(store, txt) {
  try { store.setItem(KEY + '.broken.' + Date.now(), txt); return true; } catch (e) { return false; }
}

export function save(store, data) {
  try { store.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
}

// ---------- 날짜 ----------
export function today(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function canAttend(p, day) { return p.attend.last !== day; }

// 출석 받기 → 받은 보상
export function claimAttend(p, day) {
  if (!canAttend(p, day)) return null;
  const r = ATTEND[p.attend.idx];
  if (r.coins) p.coins += r.coins;
  if (r.item) p.items[r.item] = Math.min(99, p.items[r.item] + r.n);
  p.attend.last = day;
  p.attend.idx = (p.attend.idx + 1) % ATTEND.length;
  return r;
}

// 판을 깼을 때 기록·동전 (한 번에)
export function recordWin(p, levelNo, stars) {
  const prev = p.cleared[levelNo] || 0;
  const coins = coinsFor(prev, stars);
  p.cleared[levelNo] = Math.max(prev, stars);
  p.coins += coins;
  return coins;
}

// 매일 도전: 시작한 날짜 기준 하루 한 번
export function recordDailyWin(p, startDate) {
  if (p.dailyWin === startDate || p.dailyWins.includes(startDate)) return 0;
  p.dailyWin = startDate;
  p.dailyWins = [...p.dailyWins, startDate].slice(-60);
  p.coins += DAILY_COINS;
  p.items.hammer = Math.min(99, p.items.hammer + 1);
  return DAILY_COINS;
}

export function nextLevel(p) {
  let n = 1;
  while (p.cleared[n] && n < 60) n++;
  return n;
}
export function isUnlocked(p, no) { return no === 1 || !!p.cleared[no - 1] || !!p.cleared[no]; }
