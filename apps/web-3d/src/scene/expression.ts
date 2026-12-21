import * as THREE from "three";
import {blinkAt} from "./facialShape";
import type {Activity} from "./residentMotion";
import type {WalkerPose} from "./pedestrians";
const {clamp,damp,smoothstep}=THREE.MathUtils;

/** Facial actions are relative to the fitted face's own eye spacing.
 * A speaker holds the other person's gaze and glances aside to think.
 * Eyelids and cheeks settle more slowly than an eye movement. */
export function expression(seed:number){
  const values=new THREE.Vector4();
  const eyes=new THREE.Vector2();
  const blink={value:0},vergence={value:0},delight={value:0};
  let reaction=0;
  const phase=(seed%309)*.73;
  const reserve=((seed>>>13)%101)/101;
  function update(t:number,dt:number,activity:Activity,speed:number,body?:Partial<WalkerPose>&{responseSmile?:number},angle?:number,focus?:THREE.Vector3,sipping=0,framing=0){
    const close=activity==="portrait";
    const mood=clamp(((body?.mood??68)-54)/46,-1,1);
    const effort=body?.effort??0;
    const energy=body?.energy??79;
    const fatigue=Math.max(smoothstep(57-energy,0,49),activity==="rest"?.41:0);
    const reading=activity==="read"||activity==="computer"||activity==="craft";
    const focused=reading||activity==="drive"||activity==="tend";
    const watch=body?.wait==="signal"||body?.wait==="car"||body?.crossingChoice?.entered;
    const speech=body?.speaking??(activity==="talk"?.66:0);
    const listener=(body?.interest??0)*(1-speech);
    const chat=angle!=null||activity==="talk";
    const asleep=body?.lying??0;
    const time=t+phase;
    const emphasis=smoothstep(Math.sin(3.71*time+.3*Math.sin(time)),-.54,.85);
    const ease=(.83+.17*Math.sin(time*1.84))*(1-asleep);
    // A listener reacts between phrases. Do not hold a grin through an
    // entire conversation or open the mouth around the rim of a cup.
    const beat=Math.sin(1.163*time+.74*Math.sin(.493*time)+reserve);
    const response=body?.responseSmile??smoothstep(beat,.406,.986)*(.43+.55*listener);
    const warmth=chat?smoothstep(mood,.211,.874)*clamp(response,0,1):0;
    const target=warmth*(1-fatigue)*(1-asleep)*(1-.793*effort);
    reaction=damp(reaction,target,target>reaction?5.7:3.52,dt);
    delight.value=reaction*(1-smoothstep(sipping,.034,.512))*(1-asleep);
    const grin=delight.value;
    const smile=(close?.285:chat?.38+.241*listener+.19*speech*emphasis:
      watch?-.05:focused?.025:activity==="meal"?.248:.082)+
      (.26+.15*reserve)*mood-.195*effort-.152*fatigue+.169*grin;
    const brow=.154*listener+speech*(emphasis*.342-.069)+(watch?.183:0)-
      .212*effort-(focused?.122:0)-.156*fatigue+.041*Math.sin(time*1.371);
    const narrow=clamp(.107*effort+(focused?.081+.14*framing:0)+.257*fatigue+
      Math.max(0,smile)*.087+.041*speed+.074*grin,0,.45);
    values.x=damp(values.x,clamp(smile,-.55,.9)*ease,5.17,dt);
    values.y=damp(values.y,brow*ease,9.75,dt);
    values.z=damp(values.z,narrow,6.55,dt);
    values.w=damp(values.w,speech*emphasis,14,dt);

    // A new fixation every few beats, with occasional longer looks.
    const tick=Math.floor(time*(.96+.147*reserve)+.27*Math.sin(time*1.31));
    const glance=Math.sin(tick*4.331+phase);
    const glanceY=Math.cos(tick*2.457-phase);
    const lookAt=body?.looking??0;
    const x=watch?lookAt*.361:angle!=null?clamp(angle*.318,-.293,.293):
      reading?.086*glance*(1-framing):activity==="drive"?lookAt*.48:.088*glance;
    const y=reading?-.134*(1-framing):activity==="tend"?-.203:chat?.03:.037*glanceY;
    // Gaze leads a head turn and briefly leaves the partner to check
    // the rising cup. Each eye converges by half the optical baseline.
    const glanceAway=focus?speech*smoothstep(Math.sin(time*1.33),.9,.98):0;
    const inspect=THREE.MathUtils.smoothstep(sipping,.045,.71);
    const seek=inspect*(1-.67*smoothstep(sipping,.726,1));
    const xGoal=THREE.MathUtils.lerp(focus?.x??x,-.142*glance,glanceAway);
    const yGoal=THREE.MathUtils.lerp(focus?.y??y,-.107,glanceAway);
    eyes.x=damp(eyes.x,(xGoal*(1-inspect)+.016*glance)*(1-asleep),29,dt);
    eyes.y=damp(eyes.y,(THREE.MathUtils.lerp(yGoal,-.347,seek)+.012*glanceY)*(1-asleep),31,dt);
    vergence.value=damp(vergence.value,THREE.MathUtils.lerp(focus?.z??(reading?.058-.055*framing:.003),.092,inspect),25,dt);
    const natural=blinkAt(t,seed);
    const second=reserve>.65?blinkAt(t-.274,seed)*smoothstep(Math.cos(time*.37),.248,.991):0;
    blink.value=Math.max(asleep,natural,second);
  }
  // A smile can part the lips in a silent reaction. Keep consonant
  // closures during speech and preserve the animation of the lower teeth.
  function jaw(speech:number,purse:number){
    const open=delight.value*(1-purse)*(.535-.402*values.w);
    return speech+(1-speech)*open;
  }
  return {values,eyes,vergence,blink,delight,jaw,update};
}
