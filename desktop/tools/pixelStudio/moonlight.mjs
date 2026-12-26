/**
 * Ludwig van BEETHOVEN  Sonata quasi una fantasia, op. 27 no. 2.
 * Adagio sostenuto, bars 1–9. Vienna, Gio. Cappi e Comp., 1802, plate 879,
 * printed page 2. Public-domain first edition, Sibley Music Library 150569.
 * https://sibleydigitalscores.lib.rochester.edu/s/sibley-digital-scores/item/470179
 *
 * Winter memory scene for Calix. No sound samples or external modules.
 * Run node desktop/tools/pixelStudio/moonlight.mjs <scratch output directory>.
 * The PCM master stays in the scratch directory. Only the MP3 is packaged.
 */
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";

const rate=48000;
const out=process.argv[2];
if (!out) throw new Error("Pass the output directory for the PCM master.");
mkdirSync(out,{recursive:true});
const TAU=Math.PI*2;
// One group per crotchet. Each pulse group describes the triplet on that beat.
// The triangle plays the upper bass octave.
const I=[56,61,64], VI=[57,61,64], iv=[57,62,66];
const v=[56,60,66], sus=[56,61,63], V=[54,60,63];
const sharpV=[56,63,66], lift=[57,61,66], ret=[56,59,64], seven=[57,59,63];
const bell=[[0,2,68],[3,.75,68],[3.75,.25,68]];
const bars={
  1:[[49],[I,I,I,I],[]],
  2:[[47],[I,I,I,I],[]],
  3:[[45,42],[VI,VI,iv,iv],[]],
  4:[[44],[v,I,sus,V],[]],
  5:[[49],[I,I,I,I],bell.slice(1)],
  6:[[48],[sharpV,sharpV,sharpV,sharpV],bell],
  7:[[52,42],[I,I,lift,lift],[[0,2,68],[2,2,69]]],
  8:[[47,47],[ret,ret,seven,seven],[[0,2,68],[2,1,66],[3,1,71]]],
  9:[[40],[ret,ret,ret,ret],[[0,1,64]]],
  // Turnaround derived from the opening. No repeat splice in the middle
  // of a lead note. A thinner pulse answers on the repeat.
  turn:[[45,44],[VI,VI,sus,V],[]],
};
function clock(note,divisor) {
  const chip=1789773;
  return chip/(divisor*Math.round(chip/(divisor*440*2**((note-69)/12))));
}
const ease=t=>Math.min(1,Math.max(0,t));
function perform(name,form,tempo) {
  const beat=60/tempo;
  const length=Math.round(4*form.length*beat*rate);
  const left=new Float32Array(length), right=new Float32Array(length);

  // Three fixed voices with tiny stereo offsets. The pulse gates step at
  // 60 Hz, the edge interpolators keep clicks out of dialogue headphones.
  function note(lane,at,beats,midi,amp,answer=false) {
    const bass=lane===0, melody=lane===2;
    const hz=clock(midi,bass?32:16);
    const pan=bass?0:melody?.15:-.16;
    const width=melody?.5:answer?.125:.25;
    const from=Math.round(at*beat*rate);
    const n=Math.min(length-from,Math.floor(beats*beat*rate));
    const attack=bass?.039:melody?.023:.008;
    const release=Math.min(n/rate*.28,bass?.14:melody?.124:.044);
    let phase=0,ampGate=0,vibrato=0;
    let filter=0,second=0;
    const cutoff=bass?1250:melody?2180:2120;
    const lp=1-Math.exp(-TAU*cutoff/(2*rate));
    for(let i=0;i<n;i++) {
      const time=i/rate, pulse=Math.floor(time*60)/60;
      const depth=melody?ease((pulse-.22)/.29)*(answer?.0038:.0026):0;
      vibrato=1+depth*Math.sin(TAU*4.6*time);
      const target=bass?.98-.35*(i/n):melody?.82*Math.exp(-time*.55)+.18:
          .84*Math.exp(-time*6.35)+.16;
      ampGate+=(Math.round(target*15)/15-ampGate)*.06;
      const envelope=ampGate*ease(time/attack)*ease((n-i)/(rate*release));
      for(let over=0;over<2;over++) {
        phase=(phase+hz*vibrato/(2*rate))%1;
        const raw=bass ? (Math.abs((Math.floor(phase*32)+.5)-16)-8)/7.5
          : (phase<width?1:0)-width;
        filter+=lp*(raw-filter);
        second+=lp*(filter-second);
      }
      const value=second*amp*envelope;
      left[from+i]+=value*(1-pan);
      right[from+i]+=value*(1+pan);
    }
  }
  form.forEach(([bar,colour=0,strength=1],k)=>{
    const when=k*4;
    const [bass,roll,melody]=bars[bar];
    const answering=colour>0;
    bass.forEach((midi,j)=>{
      note(0,when+4*j/bass.length,4/bass.length,midi-12,.42*strength);
    });
    roll.forEach((triplet,i)=>{
      triplet.forEach((midi,j)=>{
        const power=[1,.76,.83][j]*(i===0?1.04:i===2?.98:.9);
        note(1,when+i+j/3,1/3,midi,(melody.length?.39:.48)*power*strength,answering);
        // The second pulse echoes the empty triplets. It yields to the melody.
        if(answering && !melody.length && i<3 && j===2)
          note(2,when+i+5/6,.67,midi,.082*strength);
      });
    });
    melody.forEach(([at,dur,n],j)=>{
      const power=(dur<.5?.62:j===0?.94:.83);
      note(2,when+at,dur,n,.55*power*strength,answering);
    });
  });
  // A low, narrow echo, like the reflections from a tiled platform. Written
  // circularly on loops so that headphones hear the same decay across wraps.
  const count=length;
  const mix=new Int16Array(count*2);
  let peak=0;
  function tap(arr,t) {
    return arr[(t+length)%length];
  }
  const delay=Math.round(beat*rate/2);
  const width=.23;
  for (let i=0;i<count;i++) {
    for(let side=0;side<2;side++){
      const src=side?right:left,other=side?left:right;
      const val=(tap(src,i)+width*tap(other,i-delay)+.068*tap(src,i-2*delay)+.043*tap(other,i-3*delay));
      peak=Math.max(peak,Math.abs(val));
      mix[2*i+side]=Math.round(23500*Math.tanh(val*1.24));
    }
  }
  const header=Buffer.alloc(44);
  header.write("RIFF");header.writeUInt32LE(36+mix.byteLength,4);header.write("WAVEfmt ",8);
  header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(2,22);
  header.writeUInt32LE(rate,24);header.writeUInt32LE(4*rate,28);
  header.writeUInt16LE(4,32);header.writeUInt16LE(16,34);
  header.write("data",36);header.writeUInt32LE(mix.byteLength,40);
  writeFileSync(resolve(out,name+".wav"),Buffer.concat([header,Buffer.from(mix.buffer)]));
  console.log(name,(count/rate).toFixed(3),"s",peak.toFixed(2));
}
perform("moonlight",[[1,0,.79],[2,0,.75],[3],[4,0,.85],[5],[6],[7,0,1.1],[8],[9,0,.7],
  ["turn",0,.64],[5,1,.84],[6,1,.86],[7,1,.99],[8,1,.93],[9,0,.66],["turn",0,.58]],56);
