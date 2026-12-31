import type { Line, Speaker } from "./script";
import type { Fx, Music } from "./stageDirections";
import { startRouteAudio } from "../routeScore";
import { DialogueTrack } from "../companion/dialogueAudio";
import { physicalCue, sequential } from "./physicalCues";

const clips = import.meta.glob<string>("../assets/orchard-film-*.mp3", {
  query: "?url", eager: true, import: "default",
});
const tracks = Object.fromEntries(Object.entries(clips).map(([path, url]) => [
  path.split("orchard-film-")[1].slice(0, -4), url,
]));
type Clip = [string, number?, number?, number?]; // name, level, play rate, delay
const design: Record<Fx, Clip[]> = {
  metal: [["metal", .67], ["weight", .58, .71]],
  alarm: [["boot", .24, .81], ["boot", .2, .81, 2.3]],
  shock: [["shock", .68]],
  click: [["radio", .36, 1.53]],
  radio: [["radio", .45]],
  signal: [["radio", .35, 1.1], ["boot", .12, 1.32, .63]],
  boost: [["weight", .97, .82], ["breeze", .85, 3]],
  gun: [["metal", .73, 1.27], ["shock", .57, 1.25, .09]],
  crack: [["crack", .62]],
  impact: [["metal", .55, 1.66], ["book", .48, .66]],
  bell: [["boot", .32, .68]],
  book: [["book", .74]],
  weight: [["weight", .71]],
  breeze: [["breeze", .75]],
  doors: [["doors", .55]],
  steps: [["steps", .81]],
  boot: [["boot", .66]],
  chicks: [["chicks", .8]],
  train: [["station", .79]],
};
type Playing = { source: AudioBufferSourceNode; envelope: GainNode; name: string; event: number };

// The reader, not a fixed timer, cues the last chip arpeggio. Two matching
// beats in the middle of the theme form a short loop until the ship dives.
const ascent = { from:6.18, to:29.594, blend:.067, finale:31.85 };
export function prepareAscent(audio:AudioBuffer) {
  if(audio.duration < ascent.finale+5) return;
  const a=Math.round(audio.sampleRate*ascent.from);
  const b=Math.round(audio.sampleRate*ascent.to);
  const blend=Math.round(audio.sampleRate*ascent.blend);
  for(let ch=0;ch<audio.numberOfChannels;ch++){
    const data=audio.getChannelData(ch);
    for(let i=1;i<=blend;i++){
      const x=Math.cos((i-1)*Math.PI/(2*blend));
      data[b-i]=data[a-i]*x+data[b-i]*Math.sqrt(Math.max(0,1-x*x));
    }
  }
}
export const soundtrack = ["winter", "moonlight", "credits", "return", "sun", "string", "rescue", "fight", "pierce", "crown"] satisfies Exclude<Music,"silence">[];
const songNames:ReadonlySet<string>=new Set(soundtrack);
export const soundKeys = [...soundtrack, ...new Set(Object.values(design).flat().map(v=>v[0]))];
export function checkTrackNames() {
  return soundKeys.filter(key=>!tracks[key]);
}

type Miss = () => void;
// One bus per presentation, started by a gesture. The reader never waits for
// the network or audio. The active track continues through lines and mute.
export class ProjectionAudio {
  private readonly context: AudioContext;
  private readonly bus: GainNode;
  private readonly props: DialogueTrack;
  private previous?: Line;
  private paused = false;
  private readonly buffers = new Map<string, Promise<AudioBuffer | undefined>>();
  private readonly abort = new AbortController();
  private readonly voices = new Set<Playing>();
  private score?: Playing;
  private song: Music = "silence";
  private diving = false;
  private songChange = 0;
  private generation = 0;
  private lastTick = 0;
  private nextSyllable = 0;
  private quiet = false;
  private disposed = false;
  private missing: Miss = () => {};

  static begin(level: number, context = startRouteAudio()) {
    if (!context) return;
    try { return new ProjectionAudio(context, level); }
    catch { void context.close().catch(()=>{}); return; }
  }
  private constructor(ctx: AudioContext, level: number) {
    this.context = ctx;
    this.bus = ctx.createGain();
    this.props = new DialogueTrack(ctx, this.bus);
    const safety=ctx.createDynamicsCompressor();
    safety.threshold.value=-9;
    safety.ratio.value=5;
    safety.knee.value=5;
    safety.release.value=.14;
    this.bus.connect(safety).connect(ctx.destination);
    this.bus.gain.value=level;
    this.quiet=level===0;
  }
  onMissing(notify:Miss) { this.missing=notify; }
  private async decode(key:string) {
    try {
      const res = await fetch(tracks[key], {signal: this.abort.signal, credentials: "omit"});
      if (!res.ok || this.disposed) throw new Error();
      const data=await res.arrayBuffer();
      if (this.disposed) return;
      const buffer=await this.context.decodeAudioData(data);
      if (key==="pierce") prepareAscent(buffer);
      return buffer;
    } catch {
      this.buffers.delete(key);
      if (!this.disposed) this.missing();
    }
  }
  private buffer(key:string) {
    if (this.disposed || !tracks[key]) return Promise.resolve(undefined);
    if (this.buffers.has(key)) return this.buffers.get(key)!;
    // 20s of stereo PCM is ~7MiB. Retain only short effects. Decoded music
    // lives with the source node and is released after a crossfade.
    const pending=this.decode(key);
    if (!songNames.has(key)) this.buffers.set(key,pending);
    return pending;
  }
  private start(key:string, buffer:AudioBuffer, level:number, rate=1, delay=0, music=false, finale=false) {
    const c=this.context, start=c.currentTime+delay;
    const source=c.createBufferSource();
    source.buffer=buffer;
    source.playbackRate.value=rate;
    source.loop=music && !finale && key!=="credits";
    if (key==="pierce" && buffer.duration>=ascent.finale+5 && !finale){
      source.loopStart=ascent.from;
      source.loopEnd=ascent.to;
    }
    const envelope=c.createGain();
    envelope.gain.setValueAtTime(0,start);
    envelope.gain.linearRampToValueAtTime(level,start+(music ? .28:.005));
    source.connect(envelope).connect(this.bus);
    const item={source,envelope,name:key,event:this.generation};
    this.voices.add(item);
    source.onended=()=>{
      this.voices.delete(item);
      source.disconnect();
      envelope.disconnect();
    };
    source.start(start,finale && buffer.duration>=ascent.finale+5 ? ascent.finale : 0);
    return item;
  }
  private fade(item:Playing, time:number) {
    if (!this.voices.has(item) || this.context.state==="closed") return;
    const t=this.context.currentTime;
    item.envelope.gain.cancelAndHoldAtTime(t);
    item.envelope.gain.linearRampToValueAtTime(0,t+time);
    item.source.stop(t+time+.008);
  }
  private changeSong(name:Music, finale:boolean) {
    if (this.disposed || (this.song===name && this.diving===finale)) return;
    this.song=name;
    this.diving=finale;
    const revision=++this.songChange;
    const reuse=this.score?.name===name ? this.score.source.buffer : null;
    if (this.score) this.fade(this.score,finale ? .32 : name==="silence" ? .34:.68);
    this.score=undefined;
    if (name==="silence") return;
    const enter=(buffer:AudioBuffer|undefined)=>{
      if (this.disposed || revision!==this.songChange || !buffer) return;
      this.score=this.start(name,buffer,name==="fight" ? .65:.79,1,0,true,finale);
    };
    if(reuse) enter(reuse);
    else void this.buffer(name).then(enter);
  }
  apply(line:Line) {
    const epoch=++this.generation;
    if (this.disposed) return;
    this.changeSong(line.music,line.art==="dive"||line.art==="lr-descend");
    if (!this.quiet && !this.paused && sequential(this.previous, line)) {
      this.props.next(physicalCue(line));
    } else this.props.silence();
    this.previous = line;
    if (line.card==="blackout" || line.cue.some(c=>c.motion==="silence") || (line.art==="white" && line.music==="silence")) {
      for (const shot of this.voices) this.fade(shot,.22);
    }
    const cues=line.cue.flatMap(v=>v.fx??[]).flatMap(key=>design[key]);
    if (this.quiet || !cues.length) return;
    const at=this.context.currentTime;
    for(const [key,volume=1,rate,delay] of cues) {
      void this.buffer(key).then(buffer=>{
        if (!buffer || this.disposed || epoch!==this.generation || this.quiet || this.context.currentTime-at>.85) return;
        for (const shot of this.voices) if (shot!==this.score && shot.name===key && shot.event!==epoch) this.fade(shot,.1);
        this.start(key,buffer,volume,rate,delay);
      });
    }
  }
  // Brief, different mechanical key clicks; punctuation and silences have no voice.
  tick(speaker:Speaker) {
    const c=this.context;
    if(!speaker || this.disposed || this.quiet || c.state!=="running" || c.currentTime-this.lastTick<.082) return;
    this.lastTick=c.currentTime;
    const osc=c.createOscillator(), gain=c.createGain();
    osc.type="triangle";
    const f=speaker==="클로네"?710:speaker==="리제트"?635:speaker==="가나"?510:speaker==="나"?376:246;
    osc.frequency.value=f*[1,.97,1.05,1.02,.94][this.nextSyllable++%5];
    const t=c.currentTime;
    osc.frequency.exponentialRampToValueAtTime(f*.62,t+.027);
    gain.gain.value=.0001;
    gain.gain.exponentialRampToValueAtTime(.019,t+.004);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.031);
    osc.connect(gain).connect(this.bus);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
    osc.start(t);osc.stop(t+.036);
  }
  volume(level:number) {
    if(this.disposed) return;
    this.quiet=level===0;
    if (this.quiet) this.props.silence();
    this.bus.gain.setTargetAtTime(level,this.context.currentTime,.022);
  }
  pause(value:boolean) {
    if (this.disposed || this.context.state==="closed") return;
    this.paused=value;
    if (value) this.props.silence();
    void (value ? this.context.suspend() : this.context.resume()).catch(()=>{});
  }
  stop() {
    if (this.disposed) return;
    this.disposed=true;
    this.props.dispose();
    this.abort.abort();
    this.buffers.clear();
    this.missing=()=>{};
    const c=this.context;
    if(c.state==="closed") return;
    this.bus.gain.setTargetAtTime(0,c.currentTime,.012);
    window.setTimeout(()=>{
      if(c.state!=="closed") void c.close().catch(()=>{});
      this.bus.disconnect();
      this.voices.clear();
    },70);
  }
}
