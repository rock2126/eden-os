import {Vector3} from "three";
import {contacts,court,rallyDuration,toCity} from "./rally";
import {sessionLength,interval,pauseAt,practicePosition,practiceTime,feedBounce,basketTime,nextBall} from "./session";

export type Sound="racket"|"ground"|"sole"|"step"|"swing";
type Cue={time:number;kind:Sound;position:Vector3;level:number;rate:number};
export const sampleRate=44100;

// Generate only when the listener enables court sound. Noise supplies
// the short transients. Strings, frame and compressed rubber ring out at
// different frequencies with a short reflection from the backstop.
export function waveform(kind:Sound){
  const n=Math.ceil(.346*sampleRate);
  const samples=new Float32Array(n);
  let seed=39114,low=0,air=0,phase=0;
  const {PI,sin,exp}=Math;
  for(let i=0;i<n;i++){
    const t=i/sampleRate;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const white=seed/2147483648-1;
    low+=(white-low)*.093;
    air+=(white-air)*.478;
    const tap=(f:number,r:number)=>sin(2*PI*f*t)*exp(-r*t);
    let x=0;
    switch(kind){
      case "racket":
        x=.51*tap(181,77)+.338*tap(424,61)+.316*tap(538,44)+.134*tap(801,59)+
          .084*tap(1165,43)+(.792*air+.369*white)*exp(-t*159)+.169*low*exp(-t*21);
        break;
      case "ground":
        x=.563*tap(135,54)+.228*tap(259,77)+.198*tap(512,68)+.345*air*exp(-t*77);
        break;
      case "sole":
        phase+=2*PI*(743+187*sin(52*t)+12*white+83*low)/sampleRate;
        x=(sin(phase)*.351+.298*sin(phase*2)+.124*sin(phase*3)+air*.642)*
          exp(-(((t-.047)*24)**2))*(.64+.36*sin(164*t))+.815*low*exp(-t*19);
        break;
      case "step":
        x=.33*tap(91,49)+(.863*low+.217*air)*exp(-t*32);
        break;
      case "swing":
        x=1.09*low*exp(-(((t-.091)*26)**2));
    }
    samples[i]=Math.tanh(x)*Math.min(1,t*1700);
  }
  for(const seconds of [.0411,.0674,.1213]){
    const lag=Math.floor(seconds*sampleRate);
    for(let i=n-1;i>=lag;i--)samples[i]+=samples[i-lag]*(.174-seconds);
  }
  return samples;
}

function timeline(){
  const list:Cue[]=[];
  const cue=(time:number,kind:Sound,at:Vector3,level:number,rate:number)=>
    list.push({time:(time+sessionLength)%sessionLength,kind,position:toCity(at.clone()),level,rate});
  for(let round=0;round<3;round++)for(const s of contacts){
    const t=s.time+round*rallyDuration+(round===2?interval:0);
    const pitch=(s.player?.942:1.043)+.041*Math.sin(s.i*15.15);
    cue(t,"racket",s.impact,.721,pitch);
    cue(t-.114,"swing",s.impact,.199,pitch);
    cue(t+s.inAir,"ground",s.bounce,.429,pitch*.974);
    cue(t-.194,s.i%3===0?"sole":"step",s.position,.163,pitch);
    cue(t+.329,"step",s.position,.136,1.21-pitch*.15);
  }
  cue(pauseAt,"racket",contacts[0].impact,.483,1.165);
  cue(pauseAt+basketTime,"ground",new Vector3(court.basketX,.965,court.basketZ),.246,1.296);
  const feed=nextBall(new Vector3(),feedBounce,practicePosition(0,practiceTime(pauseAt+feedBounce)));
  cue(pauseAt+feedBounce,"ground",feed,.32,.961);
  for(const id of [0,1] as const){
    let metres=0;
    for(let i=1;i<interval*50;i++){
      const t=i/50;
      const p=practicePosition(id,practiceTime(t+pauseAt));
      metres+=p.speed/50;
      if(metres<(id?.738:.659))continue;
      metres=0;
      cue(t+pauseAt,"step",new Vector3(p.x,.024,p.z),.12,.914+.14*Math.cos(i*3.763));
    }
  }
  return list.sort((a,b)=>a.time-b.time);
}
let cues:Cue[]|undefined;
export function soundsBetween(previous:number,now:number,play:(event:Cue)=>void){
  cues??=timeline();
  for(let lap=Math.floor(previous/sessionLength);lap<=Math.floor(now/sessionLength);lap++){
    const base=lap*sessionLength;
    for(const cue of cues){
      const time=base+cue.time;
      if(time>now)break;
      if(time>previous)play(cue);
    }
  }
}
export function acousticGain(distance:number){
  return 1/Math.sqrt(1+(distance*.144)**2);
}

let listening:AudioContext|undefined;
const samples=new Map<Sound,AudioBuffer>();
const observers=new Set<()=>void>();
export function subscribeAudio(fn:()=>void){
  observers.add(fn);
  return ()=>{observers.delete(fn)};
}
export const courtSoundOn=()=>listening?.state==="running";
export function silenceCourt(){
  const audio=listening;
  listening=undefined;
  samples.clear();
  if(audio){
    void audio.close();
    observers.forEach(fn=>fn());
  }
}

export async function listenToCourt(){
  if(listening||!window.AudioContext)return false;
  let audio:AudioContext|undefined;
  try{
    audio=new AudioContext();
    listening=audio;
    await audio.resume();
    if(audio===listening&&audio.state!=="running")silenceCourt();
    if(audio===listening)observers.forEach(fn=>fn());
    return audio===listening&&audio.state==="running";
  }catch{
    if(audio===listening)silenceCourt();
    return false;
  }
}

const direction=new Vector3();
export function soundFrame(previous:number,now:number,ear:Vector3,right:Vector3){
  const audio=listening;
  if(!audio||audio.state!=="running"||document.hidden||now-previous>.18||now<=previous)return;
  soundsBetween(previous,now,event=>{
    const {kind,position,level,rate}=event;
    let buffer=samples.get(kind);
    if(!buffer){
      const pcm=waveform(kind);
      buffer=audio.createBuffer(1,pcm.length,sampleRate);
      buffer.copyToChannel(pcm,0);
      samples.set(kind,buffer);
    }
    const source=audio.createBufferSource(),volume=audio.createGain(),stereo=audio.createStereoPanner();
    const d=direction.subVectors(position,ear).length();
    stereo.pan.value=.81*direction.normalize().dot(right);
    volume.gain.value=level*acousticGain(d);
    source.buffer=buffer;
    source.playbackRate.value=rate;
    source.connect(volume).connect(stereo).connect(audio.destination);
    source.start(audio.currentTime+d/343);
  });
}
