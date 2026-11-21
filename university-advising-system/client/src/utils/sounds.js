/**
 * Sounds for the app: the bell chime for a live notification and short tones for success and error
 * messages. Web Audio, created lazily and reused. Audio is a progressive enhancement: any failure
 * (no audio support, a browser that has not had a user gesture yet) is silent and never breaks the page.
 */
let audioContext = null;

function getAudioContext() {
  if (!audioContext) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioContext = new Ctx();
  }
  return audioContext;
}

// Prime the AudioContext on the first real user gesture. Chrome/Safari start the context 'suspended' on a
// fresh page, which means every scheduled oscillator never actually plays. Awaiting resume() after the
// user has touched the page makes the sounds audible.
if (typeof document !== 'undefined') {
  const unlock = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (ctx.state === 'running') {
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
    }
  };
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
}

/** Plays a list of tones: { frequency, delay, length, volume, type } (seconds). */
async function playTones(tones) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') await ctx.resume();
    if (ctx.state !== 'running') return;

    const now = ctx.currentTime;
    tones.forEach(({ frequency, delay, length, volume, type = 'sine' }) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      const startAt = now + delay;
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + length);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + length + 0.05);
    });
  } catch {
    // Silent on purpose.
  }
}

/** Three-note bell chime for a live notification. */
export function playBellSound() {
  return playTones([880, 660, 880].map((frequency, index) => ({
    frequency, delay: index * 0.12, length: 0.9, volume: 0.22,
  })));
}

/** Short, soft rising two-note chime for a success message. */
export function playSuccessSound() {
  return playTones([
    { frequency: 660, delay: 0, length: 0.28, volume: 0.14 },
    { frequency: 880, delay: 0.11, length: 0.4, volume: 0.14 },
  ]);
}

/** Short, lower falling two-note tone for an error message. */
export function playErrorSound() {
  return playTones([
    { frequency: 330, delay: 0, length: 0.3, volume: 0.16, type: 'triangle' },
    { frequency: 247, delay: 0.13, length: 0.45, volume: 0.16, type: 'triangle' },
  ]);
}
