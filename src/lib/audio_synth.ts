/**
 * Programmatic Audio Synthesizer using Web Audio API.
 * Provides high-quality, distinctive alert sounds and ringtones without any external file dependencies.
 */

export type MessageToneType = 'chime' | 'echo' | 'melody' | 'marimba' | 'retro' | 'cosmic';
export type CallToneType = 'classic_ring' | 'modern_ring' | 'celestial';

export const MESSAGE_TONES = [
  { id: 'chime', name: 'الرنين الافتراضي (Chime)', description: 'نغمة ثنائية هادئة وناعمة' },
  { id: 'echo', name: 'الصدى الإلكتروني (Echo)', description: 'نبضة تقنية مع صدى متلاشي' },
  { id: 'melody', name: 'اللحن الصاعد (Melody)', description: 'ثلاث نغمات متناغمة صاعدة' },
  { id: 'marimba', name: 'ماريمبا خشبية (Marimba)', description: 'نقر عضوي دافئ وسريع' },
  { id: 'retro', name: 'الهاتف الكلاسيكي (Retro)', description: 'تغريد ريترو عالي النبرة' },
  { id: 'cosmic', name: 'الموجة الفضائية (Cosmic)', description: 'سحب ترددي مستقبلي وناعم' },
];

export const CALL_TONES = [
  { id: 'classic_ring', name: 'رنين الهاتف التقليدي (Classic)', description: 'نغمة رنين الهاتف القياسية المزدوجة' },
  { id: 'modern_ring', name: 'إيقاع إلكتروني حديث (Modern)', description: 'نمط إيقاعي من نغمات متتابعة مشرقة' },
  { id: 'celestial', name: 'القيثارة الأثيرية (Celestial)', description: 'أوتار هادئة متلاشية تشبه الموسيقى السماوية' },
];

let activeAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!activeAudioContext) {
    activeAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  if (activeAudioContext.state === 'suspended') {
    activeAudioContext.resume();
  }
  return activeAudioContext;
}

/**
 * Play a specific message notification tone
 */
export function playMessageTone(type: MessageToneType) {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;

    switch (type) {
      case 'chime': {
        // Original Dual-tone chime: F5 (698.46 Hz) to A5 (880.00 Hz)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(698.46, now);
        osc.frequency.exponentialRampToValueAtTime(880.00, now + 0.15);

        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);

        osc.start(now);
        osc.stop(now + 0.45);
        break;
      }

      case 'echo': {
        // High beep with echoing decay
        const frequencies = [1100, 950, 800, 650];
        frequencies.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.08);

          const volume = 0.1 * Math.pow(0.5, i);
          gain.gain.setValueAtTime(volume, now + i * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.25);

          osc.start(now + i * 0.08);
          osc.stop(now + i * 0.08 + 0.3);
        });
        break;
      }

      case 'melody': {
        // Ascending major chord (C5 - E5 - G5 - C6)
        const notes = [523.25, 659.25, 783.99, 1046.50];
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.07);

          gain.gain.setValueAtTime(0.06, now + i * 0.07);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.35);

          osc.start(now + i * 0.07);
          osc.stop(now + i * 0.07 + 0.4);
        });
        break;
      }

      case 'marimba': {
        // Plucky woodblock/marimba double strike
        const notes = [880.00, 1174.66]; // A5 and D6
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);

          // Use triangle wave for a wood-like plucky sound
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + i * 0.09);

          gain.gain.setValueAtTime(0.12, now + i * 0.09);
          // Very fast decay for pluckiness
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.15);

          osc.start(now + i * 0.09);
          osc.stop(now + i * 0.09 + 0.18);
        });
        break;
      }

      case 'retro': {
        // Fast dual chirp
        for (let i = 0; i < 2; i++) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.type = 'square'; // Buzzier square wave for retro feel
          osc.frequency.setValueAtTime(1400 + i * 200, now + i * 0.1);
          osc.frequency.linearRampToValueAtTime(1800 + i * 200, now + i * 0.1 + 0.06);

          gain.gain.setValueAtTime(0.02, now + i * 0.1);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.07);

          osc.start(now + i * 0.1);
          osc.stop(now + i * 0.1 + 0.08);
        }
        break;
      }

      case 'cosmic': {
        // Spacey low-to-high filter-swept sound
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.exponentialRampToValueAtTime(1300, now + 0.35);

        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

        osc.start(now);
        osc.stop(now + 0.45);
        break;
      }
    }
  } catch (e) {
    console.warn('Audio message tone failed:', e);
  }
}

/**
 * Creates and starts a looping or single ringtone oscillator/gain chain.
 * Returns an array of active nodes/contexts so that they can be stopped on demand.
 */
export function playCallRingtone(type: CallToneType): { stop: () => void } {
  try {
    const ctx = getAudioContext();
    const stopCallbacks: (() => void)[] = [];

    let isStopped = false;

    if (type === 'classic_ring') {
      // Classic ring-ring: Rapid dual-tone oscillation
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(440, ctx.currentTime);
      osc2.frequency.setValueAtTime(480, ctx.currentTime);

      // Tremolo effect using a low frequency oscillator (LFO)
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 16; // 16Hz vibration
      lfoGain.gain.value = 15; // frequency deviation in Hz

      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);
      lfoGain.connect(osc2.frequency);

      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.07, ctx.currentTime + 0.1);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      lfo.start();
      osc1.start();
      osc2.start();

      const stop = () => {
        if (isStopped) return;
        isStopped = true;
        try { lfo.stop(); } catch {}
        try { osc1.stop(); } catch {}
        try { osc2.stop(); } catch {}
      };
      return { stop };
    } 
    
    if (type === 'modern_ring') {
      // Modern rhythmic pattern: ascending Bright Marimba pattern, repeated.
      const intervalId = setInterval(() => {
        if (isStopped) return;
        const now = ctx.currentTime;
        const notes = [659.25, 783.99, 880.00, 1046.50]; // E5, G5, A5, C6
        notes.forEach((freq, index) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + index * 0.12);
          gain.gain.setValueAtTime(0.08, now + index * 0.12);
          gain.gain.exponentialRampToValueAtTime(0.001, now + index * 0.12 + 0.22);
          
          osc.connect(gain);
          gain.connect(ctx.destination);
          
          osc.start(now + index * 0.12);
          osc.stop(now + index * 0.12 + 0.25);
        });
      }, 1500);

      const stop = () => {
        if (isStopped) return;
        isStopped = true;
        clearInterval(intervalId);
      };
      return { stop };
    }

    if (type === 'celestial') {
      // Celestial Harp: cascading ambient major 7 chord
      const intervalId = setInterval(() => {
        if (isStopped) return;
        const now = ctx.currentTime;
        const chord = [523.25, 659.25, 783.99, 987.77, 1046.50]; // C5, E5, G5, B5, C6
        chord.forEach((freq, index) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + index * 0.15);
          
          gain.gain.setValueAtTime(0.05, now + index * 0.15);
          gain.gain.exponentialRampToValueAtTime(0.001, now + index * 0.15 + 0.9);
          
          osc.connect(gain);
          gain.connect(ctx.destination);
          
          osc.start(now + index * 0.15);
          osc.stop(now + index * 0.15 + 1.0);
        });
      }, 2500);

      const stop = () => {
        if (isStopped) return;
        isStopped = true;
        clearInterval(intervalId);
      };
      return { stop };
    }

    return { stop: () => {} };
  } catch (e) {
    console.warn('Failed to start call ringtone:', e);
    return { stop: () => {} };
  }
}
