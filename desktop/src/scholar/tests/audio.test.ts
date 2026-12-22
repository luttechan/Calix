import { expect, test, describe } from "vitest";
import {
  parsePCM,
  fft,
  spectrum,
  welch,
  waveFile,
  resampleBandlimited,
} from "../math/signal";
import {
  analyse,
  defaultVoice,
  pitch,
  envelopePeaks,
  pitchStats,
} from "../linguistics/acoustics";
import {
  serializeGrid,
  blankGrid,
  parseGrid,
  captions,
  updateSpan,
} from "../linguistics/textgrid";
import {
  alignGloss,
  baseGloss,
  ipaSegments,
  minimalPairs,
} from "../linguistics/gloss";
const tone = (n = 16000, fs = 16000, f = 220, a = 0.6) =>
  Float32Array.from(
    { length: n },
    (_, i) => a * Math.sin((2 * Math.PI * f * i) / fs),
  );
describe("신호와 음성 분석", () => {
  test("FFT 왕복과 주기 신호의 전력", () => {
    const re = Float64Array.from(tone(4096)),
      im = new Float64Array(4096),
      orig = re.slice();
    fft(re, im);
    fft(re, im, true);
    expect(Math.max(...re.map((x, i) => Math.abs(x - orig[i])))).toBeLessThan(
      1e-10,
    );
    const r = spectrum(tone(1024, 1024, 65), 1024);
    expect(r.bins[r.peak].freq).toBe(65);
    expect(r.bins[r.peak].amplitude).toBeCloseTo(0.6, 7);
    expect(r.total).toBeCloseTo(0.18, 7);
    expect(r.enbw).toBeCloseTo(1.5, 10);
    const w = welch(tone(4096, 1024, 65), 1024, "hann", true, 1024, 512);
    expect(w.count).toBe(7);
    expect(w.bins[65].psd).toBeCloseTo(0.12, 7);
  });
  test("정현파와 무음", () => {
    for (const f of [95, 130, 214, 340, 420])
      expect(pitch(tone(800, 16000, f), 16000, 75, 450).f0).toBeCloseTo(f, 1);
    expect(pitch(new Float32Array(1600), 16000, 75, 450).f0).toBeNull();
    const a = analyse(tone(), 16000, defaultVoice);
    expect(pitchStats(a.points).median).toBeCloseTo(220, 1);
    expect(a.rms).toBeCloseTo(20 * Math.log10(0.6 / Math.sqrt(2)), 5);
    expect(a.clip).toBe(0);
    const b = analyse(new Float32Array(3200), 16000, defaultVoice);
    expect(b.points[0].f0).toBeNull();
    expect(b.rms).toBeNull();
  });
  test("리샘플링의 안티에일리어싱", () => {
    const x = resampleBandlimited(tone(4800, 48000, 15000), 48000, 10000);
    expect(x.length).toBe(1000);
    expect(Math.max(...x.slice(50, -50))).toBeLessThan(0.001);
  });
  test("스펙트럼 봉우리와 LPC", () => {
    const fs = 10000,
      x = tone(500, fs, 600),
      y = tone(500, fs, 1300);
    const peaks = envelopePeaks(
      x.map((v, i) => v + y[i]),
      fs,
      10,
    );
    expect(peaks.some((p) => Math.abs(p - 600) < 60)).toBe(true);
    expect(peaks.some((p) => Math.abs(p - 1300) < 60)).toBe(true);
  });
  test("WAV 원본 표본 주파수와 샘플", () => {
    const a = tone(3000, 44100),
      r = parsePCM(waveFile(a, 44100).buffer)!;
    expect(r.sr).toBe(44100);
    expect(r.channels.length).toBe(1);
    expect(
      Math.max(...r.channels[0].map((n, i) => Math.abs(n - a[i]))),
    ).toBeLessThan(1 / 32768);
  });
});
describe("TextGrid와 전사", () => {
  test("구간과 점, 따옴표, 오프셋", () => {
    let g = blankGrid(1, 3);
    g.tiers.push({
      name: "단추",
      point: true,
      items: [{ a: 3.2, b: 3.2, label: "onset" }],
    });
    g = updateSpan(g, 0, { a: 3.2, b: 3.8, label: '그는 "봄"이라고 했다.' });
    const s = serializeGrid(g),
      r = parseGrid(s);
    expect(serializeGrid(r)).toBe(s);
    expect(r.tiers[0].items[1].label).toBe('그는 "봄"이라고 했다.');
    expect(r.tiers[2].items[0].b).toBe(3.2);
    expect(captions(g, 0)).toContain("00:00:00,200 --> 00:00:00,800");
    expect(() => updateSpan(g, 0, { a: 3.1, b: 3.3, label: "중첩" })).toThrow();
  });
  test("짧은 형식", () => {
    const r = parseGrid(
      'File type = "ooTextFile short"\n"TextGrid"\n0\n1\n<exists>\n1\n"IntervalTier"\n"말소리"\n0\n1\n1\n0\n1\n"a"',
    );
    expect(r.tiers[0].items[0]).toEqual({ a: 0, b: 1, label: "a" });
  });
  test("글로스와 분절 경계", () => {
    expect(alignGloss(baseGloss).errors).toBe(0);
    expect(
      alignGloss({ ...baseGloss, gloss: "student=NOM book-ACC read-PST-DECL" })
        .errors,
    ).toBe(1);
    expect(ipaSegments("/t͡ʃiːp/", false, false)).toEqual(["t͡ʃ", "iː", "p"]);
    expect(ipaSegments("æ̃ n", false, false)).toHaveLength(2);
    expect(
      minimalPairs("chip,t͡ʃɪp\nship,ʃɪp\nsheep,ʃiːp", false, false).results,
    ).toHaveLength(2);
  });
});
