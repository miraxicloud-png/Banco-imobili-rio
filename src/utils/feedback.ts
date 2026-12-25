let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(freq: number, durationSec: number, type: OscillatorType = 'sine', gainVal = 0.04, delaySec = 0): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  } catch {
    // Audio playback blocked or unavailable
  }
}

export function triggerFeedback(
  kind: 'tap' | 'success' | 'error' | 'notify',
  opts: { soundEnabled: boolean; hapticsEnabled: boolean }
): void {
  if (opts.hapticsEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      if (kind === 'tap') navigator.vibrate(10);
      else if (kind === 'success') navigator.vibrate([18, 40, 24]);
      else if (kind === 'error') navigator.vibrate([45, 35, 45]);
      else if (kind === 'notify') navigator.vibrate([16, 30, 16]);
    } catch {
      // Vibration ignored
    }
  }

  if (opts.soundEnabled) {
    if (kind === 'tap') {
      playTone(1150, 0.035, 'triangle', 0.025);
    } else if (kind === 'success') {
      playTone(880, 0.08, 'sine', 0.04, 0);
      playTone(1318.5, 0.14, 'sine', 0.045, 0.075);
    } else if (kind === 'error') {
      playTone(220, 0.11, 'sawtooth', 0.03, 0);
      playTone(175, 0.15, 'sawtooth', 0.03, 0.11);
    } else if (kind === 'notify') {
      playTone(740, 0.07, 'sine', 0.035, 0);
      playTone(987.8, 0.09, 'sine', 0.035, 0.08);
    }
  }
}
