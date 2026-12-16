// Áudio ambiente gerado em tempo real (Web Audio, sem arquivos) + efeitos sutis
const KEY = 'office.audio';
export const MODES = { sync: 'Sincronizar com o clima', vivo: 'Escritório Vivo', lofi: 'Lo-Fi Relax', chuva: 'Chuva na Cobertura', floresta: 'Noite na Floresta' };
export const st = Object.assign({ mute: false, vol: 0.5, mode: 'sync' }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
let ac, master, nb, stopFn = null, timers = [], ctxFn = () => ({ rain: false, night: false }), running = '';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* ignore */ } };
export const setContext = (f) => (ctxFn = f);

export function init() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); master = ac.createGain(); master.gain.value = st.mute ? 0 : st.vol; master.connect(ac.destination);
  nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  apply(true); setInterval(() => apply(false), 30000);
}
export function set(patch) { Object.assign(st, patch); save(); if (!ac) return; master.gain.setTargetAtTime(st.mute ? 0 : st.vol, ac.currentTime, 0.05); apply(false); }

const noise = (type, freq, gain, q = 0.7) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ac.createGain(); g.gain.value = gain; s.connect(f); f.connect(g); g.connect(master); s.start(); return () => { try { s.stop(); } catch { /* ignore */ } g.disconnect(); }; };
const tone = (freq, t, dur, type = 'sine', vol = 0.08, dest) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.05); };
const every = (fn, ms) => { const id = setInterval(fn, ms); timers.push(id); fn(); };

const BUILD = {
  chuva: () => [noise('bandpass', 1400, 0.22, 0.5), noise('highpass', 5000, 0.05)],
  vivo: () => { const st1 = noise('lowpass', 220, 0.06); const kb = () => { if (Math.random() < 0.7) tone(1800 + Math.random() * 900, ac.currentTime, 0.025, 'square', 0.012); }; const id = setInterval(kb, 140); timers.push(id); return [st1]; },
  lofi: () => { const ch = [[174.6, 220, 261.6, 329.6], [164.8, 196, 246.9, 329.6], [146.8, 174.6, 220, 261.6], [130.8, 164.8, 196, 246.9]]; let i = 0; every(() => { const t = ac.currentTime; for (const f of ch[i++ % 4]) tone(f, t, 3.6, 'triangle', 0.035); tone(ch[(i - 1) % 4][0] / 2, t, 0.35, 'sine', 0.07); tone(ch[(i - 1) % 4][0] / 2, t + 2, 0.35, 'sine', 0.05); }, 4000); return [noise('highpass', 6000, 0.012)]; },
  floresta: () => { every(() => { const t = ac.currentTime; for (let k = 0; k < 4; k++) tone(4300 + Math.random() * 300, t + k * 0.09, 0.05, 'sine', 0.012); }, 1100); return [noise('bandpass', 380, 0.05, 0.4), noise('lowpass', 140, 0.03)]; },
};
function apply(force) {
  let m = st.mode; if (m === 'sync') { const c = ctxFn(); m = c.rain ? 'chuva' : c.night ? 'floresta' : 'vivo'; }
  if (!force && m === running) return; if (stopFn) stopFn(); timers.forEach(clearInterval); timers = []; running = m;
  const stops = BUILD[m]?.() || []; stopFn = () => stops.forEach((f) => f());
}
export const sfx = (kind) => { if (!ac || st.mute) return; const t = ac.currentTime;
  if (kind === 'knock') { tone(170, t, 0.12, 'sine', 0.2); tone(150, t + 0.18, 0.12, 'sine', 0.2); tone(165, t + 0.36, 0.14, 'sine', 0.22); }
  else if (kind === 'bell') { tone(880, t, 1.2, 'sine', 0.09); tone(1320, t, 0.9, 'sine', 0.05); tone(1760, t, 0.6, 'sine', 0.025); }
  else if (kind === 'chat') { tone(660, t, 0.18, 'sine', 0.08); tone(880, t + 0.1, 0.25, 'sine', 0.08); } };
