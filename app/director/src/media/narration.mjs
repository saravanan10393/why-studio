// Narration: a scene's words spoken into a WAV file (`say` on a Mac, `espeak-ng`
// elsewhere), with the time of each sentence.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { run } from "../util.mjs";

/** The sound data and format of a WAV file written by `say`. */
function readWav(file) {
  const bytes = readFileSync(file);
  let format = null;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const id = bytes.toString("latin1", at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (id === "fmt ") format = { channels: bytes.readUInt16LE(at + 10), rate: bytes.readUInt32LE(at + 12), bits: bytes.readUInt16LE(at + 22) };
    if (id === "data" && format) return { ...format, data: bytes.subarray(at + 8, Math.min(at + 8 + size, bytes.length)) };
    at += 8 + size + (size % 2);
  }
  throw new Error(`Not a WAV file: ${file}`);
}

const SENTENCE_GAP = 0.28;

/**
 * Narration as a WAV file. Returns { seconds, cues }: one cue per sentence, { text, start,
 * end }, kept next to the file. Sentence times are exact; the renderer spreads the words
 * of a sentence across it by their length.
 */
export async function speak(text, file) {
  const cuesFile = file.replace(/\.wav$/, ".json");
  if (existsSync(file) && existsSync(cuesFile)) return JSON.parse(readFileSync(cuesFile, "utf8"));
  const result = await speakBySentence(text, file);
  writeFileSync(cuesFile, JSON.stringify(result));
  return result;
}

/** One sentence into a WAV file: `say` on a Mac, `espeak-ng` elsewhere. */
function speakSentence(sentence, part) {
  const voice = process.env.WHY_VIDEOS_VOICE;
  if (process.platform === "darwin") return run("say", [...(voice ? ["-v", voice] : []), "-o", part, "--data-format=LEI16@44100", ` ${sentence}`]);
  return run("espeak-ng", [...(voice ? ["-v", voice] : []), "-w", part, sentence]);
}

/** One sentence at a time, joined with a short pause: that is what makes sentence times exact. */
async function speakBySentence(text, file) {
  const sentences = text.match(/[^.!?…]+[.!?…]+["')\]]*|[^.!?…]+$/g)?.map((part) => part.trim()).filter(Boolean) ?? [text];
  const parts = await Promise.all(
    sentences.map(async (sentence, i) => {
      const part = `${file}.${i}.wav`;
      await speakSentence(sentence, part);
      const wav = readWav(part);
      rmSync(part, { force: true });
      return wav;
    }),
  );
  const { channels, rate, bits } = parts[0];
  const bytesPerSecond = (rate * channels * bits) / 8;
  const frame = (channels * bits) / 8;
  const gap = Buffer.alloc(Math.round(SENTENCE_GAP * rate) * frame);
  const cues = [];
  const chunks = [];
  let at = 0;
  parts.forEach((part, i) => {
    if (i > 0) {
      chunks.push(gap);
      at += gap.length;
    }
    cues.push({ text: sentences[i], start: at / bytesPerSecond, end: (at + part.data.length) / bytesPerSecond });
    chunks.push(part.data);
    at += part.data.length;
  });
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "latin1");
  header.writeUInt32LE(36 + at, 4);
  header.write("WAVEfmt ", 8, "latin1");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(bytesPerSecond, 28);
  header.writeUInt16LE(frame, 32);
  header.writeUInt16LE(bits, 34);
  header.write("data", 36, "latin1");
  header.writeUInt32LE(at, 40);
  writeFileSync(file, Buffer.concat([header, ...chunks]));
  return { seconds: at / bytesPerSecond, cues };
}
