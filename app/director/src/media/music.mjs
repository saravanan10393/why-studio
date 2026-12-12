// Background music, synthesised here so every video has a bed that is exactly as long as
// it is and that nobody else owns: a soft pad, a bass note and a plucked pattern over four
// chords, with an echo. No samples, no downloads.
import { writeFileSync } from "node:fs";

const RATE = 32000;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Chords are MIDI notes, one bar each; `pluck` is the chord tones played per bar (indexes
// into the chord, null for a rest); `pulse` adds a soft low beat.
export const MOODS = {
  calm: { bpm: 66, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67]], pluck: [0, null, 2, null, 3, null, 2, null], pad: 1, pulse: 0 },
  wonder: { bpm: 84, chords: [[57, 60, 64, 69], [53, 57, 60, 65], [60, 64, 67, 72], [55, 59, 62, 67]], pluck: [0, 1, 2, 3, 2, 1, 2, 3], pad: 0.9, pulse: 0 },
  upbeat: { bpm: 112, chords: [[60, 64, 67, 72], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]], pluck: [0, 2, 1, 2, 3, 2, 1, 2], pad: 0.6, pulse: 0.5 },
  dramatic: { bpm: 72, chords: [[50, 53, 57, 62], [46, 50, 53, 58], [53, 57, 60, 65], [48, 52, 55, 60]], pluck: [0, null, null, 2, null, null, 1, null], pad: 1.1, pulse: 0.35, tremolo: 5 },
};

/** Writes `seconds` of music in the given mood to a WAV file. */
export function synthMusic(mood, seconds, file) {
  const { bpm, chords, pluck, pad, pulse, tremolo = 0 } = MOODS[mood] ?? MOODS.calm;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const length = Math.ceil(seconds * RATE);
  const out = new Float32Array(length);

  /** Adds a tone from `start` (seconds) with an attack, a hold and a release. */
  const tone = (frequency, start, attack, hold, release, gain, partials = [1]) => {
    const from = Math.max(0, Math.floor(start * RATE));
    const to = Math.min(length, Math.ceil((start + attack + hold + release) * RATE));
    for (let i = from; i < to; i++) {
      const t = i / RATE - start;
      const envelope = t < attack ? t / attack : t < attack + hold ? 1 : Math.exp((-(t - attack - hold) * 4) / release);
      let sample = 0;
      partials.forEach((level, n) => (sample += level * Math.sin(2 * Math.PI * frequency * (n + 1) * t)));
      out[i] += sample * envelope * gain;
    }
  };

  for (let b = 0; b * bar < seconds; b++) {
    const chord = chords[b % chords.length];
    const start = b * bar;
    // Pad: each chord tone twice, slightly detuned, swelling in and overlapping the next bar.
    for (const note of chord) {
      tone(hz(note) * 1.003, start, bar * 0.35, bar * 0.65, bar * 0.6, 0.05 * pad, [1, 0.25]);
      tone(hz(note) * 0.997, start, bar * 0.35, bar * 0.65, bar * 0.6, 0.05 * pad, [1, 0.25]);
    }
    tone(hz(chord[0] - 24), start, 0.08, bar * 0.8, bar * 0.4, 0.16, [1, 0.3]);
    // Plucked pattern in eighth notes, an octave up.
    pluck.forEach((index, step) => {
      if (index !== null) tone(hz(chord[index] + 12), start + step * (beat / 2), 0.005, 0, beat * 1.6, 0.07, [1, 0.4, 0.15]);
    });
    if (pulse) {
      for (let k = 0; k < 4; k++) tone(55, start + k * beat, 0.004, 0, 0.22, 0.3 * pulse);
    }
  }

  // Echo, then a slow tremolo for the moods that ask for one.
  const delay = Math.round(beat * 0.75 * RATE);
  for (let i = delay; i < length; i++) out[i] += out[i - delay] * 0.32;
  let peak = 0;
  for (let i = 0; i < length; i++) {
    if (tremolo) out[i] *= 0.82 + 0.18 * Math.sin((2 * Math.PI * tremolo * i) / RATE);
    peak = Math.max(peak, Math.abs(out[i]));
  }

  const fadeIn = 1.2 * RATE;
  const fadeOut = Math.min(3, seconds / 3) * RATE;
  const data = Buffer.alloc(length * 2);
  for (let i = 0; i < length; i++) {
    const fade = Math.min(1, i / fadeIn, (length - 1 - i) / fadeOut);
    data.writeInt16LE(Math.round((out[i] / (peak || 1)) * 0.7 * fade * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  writeFileSync(file, Buffer.concat([header, data]));
}
