// Short, original motifs for the two halves of the final voyage.
type Voice = [frequency: number, offset: number, seconds: number, volume: number, endFrequency?: number];
// Four notes recur as the star ignites, then resolve softly at the lake.
const chord = (notes:number[], at:number, sustain:number, gain:number):Voice[] =>
  notes.flatMap((hz,i):Voice[] => [
    [hz,at+i*.045,sustain,gain/(1+i*.45)],
    [hz*2.003,at+i*.045,sustain*.9,gain*.19],
  ]);
const score:Record<string, Voice[]>={
  finis:[[98,0,2.5,.052,46],[442,.85,.41,.013,120],[329.6,1.43,.53,.012,110],[74,2.3,1.1,.11,37],...chord([73.42,110,146.83,155.56],3.35,2.2,.047)],
  incipit:[[392,0,2.6,.025],[440,.88,1.6,.023],[493.88,1.47,1.25,.024],[65.4,2.35,.9,.08,49],...chord([130.81,196,293.66,392],3.39,2.1,.045)],
  collapse:[[92,0,2.43,.085,33],[220,.08,2.24,.025,740],[221,.08,2.24,.025,746],[82,.55,.36,.086,46],[80,1.41,.34,.086,46],[110,2.1,.32,.079,31]],
  creation:[...chord([73.42,110,220],1.14,4.68,.03),[440,2.8,2.8,.013,587],[443,2.8,2.8,.012,588],[1760,5.06,.92,.008]],
  expansion:[[137,0,1.55,.17,33],[64,.04,3.4,.082,48],...chord([98,196,293.66,392,493.88],.14,4.9,.059),[587.33,.86,3.3,.03],[659.25,2.13,2.91,.034],[880,3.23,1.83,.02]],
  stars:[...chord([98,196,246.94,392],0,2.46,.04)],
  sever:[[1670,0,.37,.039,440],[123,.045,.48,.136,34],[65,.5,1.74,.079,39], ...chord([110,164.81,220,329.63],.84,1.48,.046)],
  ignition:[...chord([65.41,130.81,196,261.63,329.63,392],0,5.69,.058),
    [392,.19,3,.041],[440,1.21,3,.038],[493.88,1.86,3.3,.037],[659.25,2.62,3.8,.028],...chord([98,146.83,220,293.66],3.8,2.9,.045)],
  shelter:[[73.42,0,1.74,.09,55],[293.66,.14,1.9,.032],[440,.39,1.73,.032],[587.33,.69,1.71,.033],[880,1.02,1.5,.019],[1174.66,1.48,1.1,.013]],
  valley:[...chord([98,196,246.94,293.66],0,5,.041),[392,.23,2.9,.029],[440,1.19,2.9,.023],[493.88,1.85,2.9,.023],[392,2.63,2.54,.028]],
};

const wind:Record<string,[number,number,number,number,number]>={
  light:[.38,4.7,95,620,.065],waters:[.12,5.83,1450,220,.065],life:[.1,6.9,990,210,.04],
  finis:[0,2.7,2800,125,.078],incipit:[0,2.6,250,2100,.057],collapse:[0,2.37,90,1600,.089],
  creation:[3.44,2.65,180,2600,.07],expansion:[0,4.38,3800,80,.21],sever:[0,1.85,6200,240,.17],
  shelter:[0,2.59,1800,270,.116], valley:[0,5.17,730,438,.023],
};
const tones: Record<string, Voice[]> = {
  gather: [[196,.14,1.8,.021],[294,.42,1.56,.019],[392,.76,1.24,.018],[587.33,1.12,.93,.014]],
  light: [[73.42,.8,4.2,.041],[146.83,1.3,4.7,.038],[293.66,2.25,4,.046],[587.33,3.04,2.8,.013]],
  waters: [...chord([110,164.81,220],.08,5.9,.053),[329.63,.8,4.2,.027,440],[220,.8,4.2,.034,110]],
  earth: [...chord([98,146.83,196],.08,6.5,.055),[293.66,2.9,4.5,.032],[392,4.3,3,.03],[493.88,5.1,2.87,.021]],
  lights: [...chord([130.81,196,261.63,329.63],.2,5.8,.042),[392,.9,4.5,.025],[493.88,3.24,3.4,.029],[784,4.52,2.25,.026]],
  life: [...chord([98,146.83,246.94],.1,7,.042),[392,1.75,3.94,.025],[440,3,3.05,.025],[493.88,4.25,2.84,.034]],
  human: [...chord([73.42,110,146.83,220],0,6.2,.043),...chord([98,196,293.66,392,493.88],3.92,5.25,.067),[659.25,5.3,4,.028]],
  sowing: [[293.66,.55,1.85,.017],[196,1.56,1.39,.021],[98,2.25,.64,.032,73.42]],
  decree: [[49,0,3.1,.055],[73.42,.1,2.9,.029],[110,.22,2.9,.018],[155.56,.37,2.65,.013],[587.33,.6,2.5,.014],[1177,.61,1.9,.004]],
  witness: [[55,0,6,.034],[82.41,.25,5.6,.023],[220,.7,4.8,.008],[221,.7,4.8,.008],[659,1.3,2.7,.008],[55,3.3,2.1,.019,49]],
  deliver: [[65.4,0,2.5,.041],[130.81,.1,2.35,.022],[196,.27,2.26,.021],[261.63,.45,2.1,.017],[329.63,.72,1.82,.015],[523.25,1,1.54,.011],[1046.5,1.04,1.28,.004]],
  lost: [[392,.18,.24,.016],[494,.56,.22,.02],[587,1.15,.52,.023,136],[65,1.4,.9,.031,38]],
  warning: [[82,0,1.8,.045,55], [123,.36,1.4,.021,110]],
  extinction: [[82,0,4.8,.024,48],[123,.35,4.5,.014,59],[176,.8,3.5,.012,74]],
  fracture: [[52,0,2.65,.048,27],[94,.18,1.8,.025,43],[68,1.22,3.25,.035,26],[137,1.28,1.5,.013,66]],
  knock: [[390,.75,.12,.043,165],[740,.75,.065,.013,415],[399,1.03,.13,.043,168],[748,1.03,.066,.014,419],[196,1.53,3.65,.021],[294,2.35,3.35,.012]],
  seed: [[220,.75,.19,.045],[247,1.03,.18,.041],[196,1.53,3.65,.021],[294,2.35,3.35,.012]],
  farewell: [[147,0,3.8,.023], [196,.9,3.4,.018], [185,2.1,3.9,.016]],
  archive: [[98,0,2.7,.029], [147,.7,2.8,.018], [196,1.36,2.4,.013]],
  redshift: [[117,0,5,.045,43], [176,.18,4.8,.021,55], [235,.35,4.6,.011,63]],
  dawn: [[196,0,4.6,.022], [247,.46,4.65,.018], [294,.9,4.6,.014], [392,1.65,4,.01]],
  answer: [[98,0,3.85,.013],[740,.95,.1,.018,415],[390,.95,.16,.037,165],[748,1.23,.10,.017,415],[399,1.23,.16,.036,168],[196,1.88,2.34,.018],[294,2.3,1.95,.014],[392,2.75,1.54,.01]],
  touchdown: [[65,0,.65,.035,34],[110,.21,1.2,.012,73],[196,1.1,2.95,.018],[294,1.6,2.5,.016],[493.88,2.03,2.08,.008]],
  carrier: [[392,.18,.55,.022], [494,.87,.7,.027], [587,1.56,1.5,.024]],
  crossing: [[147,0,2.8,.018], [220,.44,2.9,.014], [294,1.3,1.9,.012]],
  orchard: [[147,0,5.4,.019], [196,.38,5.1,.023], [247,.81,4.9,.017], [294,1.7,4.5,.015], [392,2.4,3.5,.012]],
};
export type RouteCue = keyof typeof tones;
export function startRouteAudio() {
  try {
    const audio = new AudioContext();
    void audio.resume().catch(() => {});
    return audio;
  } catch {
    return undefined;
  }
}

export function cue(audio: BaseAudioContext, key: RouteCue, level = 1) {
  const mix = audio.createGain();
  mix.gain.value = level;
  mix.connect(audio.destination);
  const voices: AudioScheduledSourceNode[] = (score[key] ?? tones[key]).map(([frequency, offset, seconds, volume, endFrequency]) => {
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();
    const start = audio.currentTime + offset;
    oscillator.type = frequency < 100 ? "sine" : "triangle";
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + seconds);
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + Math.min(.6, seconds / 4));
    envelope.gain.exponentialRampToValueAtTime(.0001, start + seconds);
    oscillator.connect(envelope).connect(mix);
    oscillator.start(start);
    oscillator.stop(start + seconds);
    return oscillator;
  });
  const rush=wind[key];
  if (rush) {
    const [at,length,from,to,volume]=rush;
    const buffer=audio.createBuffer(1,audio.sampleRate,audio.sampleRate);
    const data=buffer.getChannelData(0);
    let seed=827;
    for(let i=0;i<data.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      data[i]=seed/2147483648-1;
    }
    const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),env=audio.createGain();
    const start=audio.currentTime+at;
    source.buffer=buffer;source.loop=true;
    filter.type="lowpass";
    filter.frequency.setValueAtTime(from,start);
    filter.frequency.exponentialRampToValueAtTime(to,start+length);
    env.gain.setValueAtTime(0,start);
    env.gain.linearRampToValueAtTime(volume,start+(from > to ? .052 : length * .84));
    env.gain.exponentialRampToValueAtTime(.0001,start+length);
    source.connect(filter).connect(env).connect(mix);
    source.start(start);source.stop(start+length);voices.push(source);
  }
  return () => {
    if (audio.state === 'closed') { mix.disconnect(); return; }
    const now = audio.currentTime;
    mix.gain.cancelScheduledValues(now);
    mix.gain.setTargetAtTime(0, now, .025);
    for (const voice of voices) voice.stop(now + .14);
    voices.at(-1)?.addEventListener("ended", () => mix.disconnect(), { once: true });
  };
}
