// Tiny synthesized sounds (WebAudio oscillators, no audio files): a thunk for
// chopping, a pop for picking something up, a low thud for taking a hit, a
// warm chord for building. Silent when audio is unavailable.
let ctx = null;
function audio() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  } catch {
    return null;
  }
}
function blip(freq, dur, type, vol, slide) {
  const ac = audio();
  if (!ac) return;
  try {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ac.currentTime + dur);
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + dur);
  } catch {
    // Sound is garnish; a failure here never breaks the game.
  }
}
export const sounds = {
  chop() { blip(140, 0.08, 'square', 0.08, -60); },
  pickup() { blip(660, 0.09, 'sine', 0.09, 220); },
  build() { blip(220, 0.16, 'triangle', 0.1, 110); blip(330, 0.16, 'triangle', 0.07, 110); },
  eat() { blip(520, 0.1, 'sine', 0.09, 160); },
  hurt() { blip(110, 0.25, 'sawtooth', 0.12, -50); },
};
