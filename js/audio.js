// 소리: 파일 없이 WebAudio로 만든다. 첫 터치 뒤에만 소리가 난다.
let ctx = null, master = null, musicGain = null, musicTimer = null;
const S = { sfx: true, music: true };

export function setAudio(opts) {
  Object.assign(S, opts);
  if (!S.music) stopMusic();
  else if (ctx) startMusic();
}

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.18;
    musicGain.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
  if (S.music) startMusic();
}

function tone(freq, t0, dur, type = 'sine', vol = 0.3, dest) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(dest || master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export function sfx(name, lv = 1) {
  if (!ctx || !S.sfx) return;
  const t = ctx.currentTime;
  switch (name) {
    case 'pick': tone(NOTE(76), t, 0.08, 'triangle', 0.18); break;
    case 'merge': {
      const base = 60 + Math.min(lv, 12) * 2;
      tone(NOTE(base), t, 0.12, 'triangle', 0.3);
      tone(NOTE(base + 4), t + 0.07, 0.12, 'triangle', 0.3);
      tone(NOTE(base + 7), t + 0.14, 0.22, 'triangle', 0.3);
      break;
    }
    case 'new': [72, 76, 79, 84].forEach((n, i) => tone(NOTE(n), t + i * 0.09, 0.25, 'sine', 0.3)); break;
    case 'bad': tone(NOTE(48), t, 0.15, 'square', 0.12); tone(NOTE(46), t + 0.1, 0.18, 'square', 0.1); break;
    case 'break': tone(NOTE(55), t, 0.1, 'sawtooth', 0.15); tone(NOTE(67), t + 0.05, 0.12, 'triangle', 0.2); break;
    case 'boss': tone(NOTE(40), t, 0.2, 'square', 0.18); break;
    case 'spawn': tone(NOTE(84), t, 0.06, 'sine', 0.12); break;
    case 'coin': tone(NOTE(88), t, 0.08, 'square', 0.12); tone(NOTE(93), t + 0.07, 0.15, 'square', 0.12); break;
    case 'win': [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(NOTE(n), t + i * 0.1, 0.35, 'triangle', 0.28)); break;
    case 'lose': [67, 64, 60, 55].forEach((n, i) => tone(NOTE(n), t + i * 0.18, 0.3, 'sine', 0.25)); break;
    case 'burst': for (let i = 0; i < 10; i++) tone(NOTE(72 + ((i * 5) % 24)), t + i * 0.05, 0.3, 'sine', 0.2); break;
    case 'hz': tone(NOTE(43), t, 0.18, 'sawtooth', 0.14); tone(NOTE(50), t + 0.12, 0.2, 'triangle', 0.16); break;
    case 'warn': tone(NOTE(81), t, 0.07, 'square', 0.08); tone(NOTE(81), t + 0.14, 0.07, 'square', 0.08); break;
    case 'tap': tone(NOTE(70), t, 0.05, 'sine', 0.15); break;
    default: break;
  }
}

// 배경 음악: 짧은 동요풍 반복 (C장조)
const MELODY = [72, 74, 76, 72, 76, 77, 79, null, 79, 81, 79, 77, 76, 72, 74, null, 72, 74, 76, 77, 79, 77, 76, 74, 72, 74, 76, 74, 72, null, null, null];
const BASS = [48, 55, 52, 55, 53, 57, 55, 50];
function startMusic() {
  if (!ctx || musicTimer) return;
  let step = 0;
  const beat = 0.24;
  let next = ctx.currentTime + 0.1;
  musicTimer = setInterval(() => {
    while (next < ctx.currentTime + 0.5) {
      const m = MELODY[step % MELODY.length];
      if (m) tone(NOTE(m), next, beat * 0.9, 'triangle', 0.22, musicGain);
      if (step % 4 === 0) tone(NOTE(BASS[(step / 4) % BASS.length]), next, beat * 3.5, 'sine', 0.25, musicGain);
      step++;
      next += beat;
    }
  }, 120);
}
export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}

export function vibrate(ms, on) {
  if (on && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* 무시 */ }
}
