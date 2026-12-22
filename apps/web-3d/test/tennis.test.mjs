import {matchFrame} from "../src/scene/tennis/match";
import {readFileSync} from "node:fs";
import {beforeAll,describe,expect,it} from "vitest";
import {Object3D,Quaternion,MeshStandardMaterial,PerspectiveCamera,Vector3 as V} from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {soundsBetween,waveform} from "../src/scene/tennis/courtAudio";
import {tieMotion} from "../src/scene/ponytail";
import {Bone} from "three";
import {courtCamera,playerCamera} from "../src/scene/tennis/broadcast";
import {court,contacts,after,pointAt,ballRadius,toCity,netHeight,playerFrame,tennisBall,rallyDuration} from "../src/scene/tennis/rally";
import {sweetSpot,plant} from "../src/scene/tennis/footwork";
import {continuousPlay,practicePosition,practiceTime,sessionLength,pauseAt,interval,release,fromPlayer,nextBall,drillBall} from "../src/scene/tennis/session";
import {createGait} from "../src/scene/residentMotion";
import {createAthlete} from "../src/scene/tennis/pose";

describe("West Bay tennis",()=>{
  const actors=[];
  beforeAll(async()=>{
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      .register(()=>({name:"test",loadMaterial:async()=>new MeshStandardMaterial()}));
    for(const name of ["mei","shawn"]){
      const glb=readFileSync(new URL("../public/anime/"+name+".glb",import.meta.url));
      const {scene}=await loader.parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),"");
      const mesh=scene.getObjectByName("Citizen");
      const gait=createGait(mesh,name==="mei"?8075268:3307117);
      actors.push({mesh,scene,gait,body:createAthlete(mesh),racket:new Object3D()});
    }
  });

  it("reaches every contact after one legal bounce and clears the actual net tape",()=>{
    const ball=new V();
    for(const hit of contacts){
      expect(Math.abs(hit.bounce.x)+ballRadius).toBeLessThan(court.singles);
      expect(hit.direction*hit.bounce.z).toBeGreaterThan(0);
      expect(Math.abs(hit.bounce.z)+ballRadius).toBeLessThan(court.halfLength);
      expect(tennisBall(ball,hit,hit.inAir).distanceTo(hit.bounce)).toBeLessThan(1e-6);
      expect(tennisBall(ball,hit,hit.inAir+hit.outAir).distanceTo(after(hit).impact)).toBeLessThan(1e-6);
      let lo=0,hi=hit.inAir;
      for(let j=0;j<24;j++){
        const t=(lo+hi)/2;
        if(hit.direction*tennisBall(ball,hit,t).z<0)lo=t;
        else hi=t;
      }
      expect(ball.y-ballRadius).toBeGreaterThan(netHeight(ball.x));
      expect(Math.abs(ball.x)).toBeLessThan(court.post);
    }
    expect(pointAt(ball,rallyDuration).distanceTo(contacts[0].impact)).toBeLessThan(1e-6);
  });

  it("places both fitted rackets under the ball on both faces of the strings",()=>{
    const strokes=new Set();
    for(const hit of contacts){
      const {body,racket}=actors[hit.player];
      body.pose(playerFrame(hit.player,hit.time),racket);
      const center=new V(0,sweetSpot,hit.hand*ballRadius).applyQuaternion(racket.quaternion).add(racket.position);
      center.multiply(new V(hit.direction,1,hit.direction)).add(hit.position);
      expect(center.distanceTo(hit.impact),String(hit.i)).toBeLessThan(.001);
      strokes.add(hit.player+"/"+hit.hand);
    }
    expect(strokes.size).toBe(4);
    for(const {scene} of actors){
      for(const name of ["Citizen","Distant"]){
        const props=scene.getObjectByName(name).geometry.attributes;
        for(const field of ["skinIndex","skinWeight"]){
          expect(props[field].count).toBe(props.position.count);
          expect(props[field].itemSize).toBe(4);
          expect(props[field].array.every(Number.isFinite)).toBe(true);
        }
      }
    }
  });

  it("releases the seated skin constraint when a frame jumps straight back to a stroke",()=>{
    for(const id of [0,1]){
      const {gait,body,racket}=actors[id];
      const sit=practiceTime(pauseAt+16);
      body.recover(practicePosition(id,sit),sit,racket,gait,.21);
      expect(gait.seat.y).toBe(1);
      const stroke=practiceTime(contacts[id].time-.237);
      body.recover(practicePosition(id,stroke),stroke,racket,gait,.21);
      expect(gait.seat.y).toBe(0);
    }
  });

  it("keeps the support foot planted and has no crossed legs or airborne frames",()=>{
    const fps=120;
    for(const id of [0,1]){
      const last=[];
      let slide=0,lift=0,spread=Infinity;
      for(let i=0;i<rallyDuration*fps;i++){
        const p=playerFrame(id,i/fps);
        const feet=[-1,1].map(side=>plant(p,side));
        spread=Math.min(spread,feet[1].x-feet[0].x);
        lift=Math.max(lift,Math.min(feet[0].lift,feet[1].lift));
        feet.forEach((f,j)=>{
          const at=new V(p.x+f.x*p.direction,0,p.z+f.z*p.direction);
          if(last[j]&&f.lift<1e-8)slide=Math.max(slide,at.distanceTo(last[j]));
          last[j]=f.lift<1e-8?at:null;
        });
      }
      expect(lift).toBeLessThan(.0001);
      expect(slide).toBeLessThan(.002);
      expect(spread).toBeGreaterThan(.066);
    }
  });

  it("plants the real match footsteps across wide serves, misses and changes of point",()=>{
    let slip=0,gap=Infinity,air=0,headTurn=0;
    const hz=60;
    for(const [id,{mesh,body,racket}] of actors.entries()){
      const last=[],history=[0,0],head=mesh.skeleton.getBoneByName("Head"),prior=new Quaternion();
      for(let frame=0;frame<120*hz;frame++){
        const clock=continuousPlay(frame/hz);
        const actor=practicePosition(id,clock),{p}=actor;
        const feet=[plant(p,-1),plant(p,1)];
        gap=Math.min(gap,feet[1].x-feet[0].x);
        feet.forEach((foot,j)=>{
          const standing=foot.lift<.0001;
          const at=new V(actor.x+foot.x*p.direction,0,actor.z+foot.z*p.direction);
          if(standing&&last[j])slip=Math.max(slip,at.distanceTo(last[j]));
          last[j]=standing?at:null;
          history[j]=standing?0:history[j]+1;
          air=Math.max(air,history[j]);
        });
        body.pose(p,racket,clock.match);
        if(frame)headTurn=Math.max(headTurn,prior.angleTo(head.quaternion));
        prior.copy(head.quaternion);
      }
    }
    expect(slip).toBeLessThan(.001);
    expect(gap).toBeGreaterThan(.07);
    expect(air/hz).toBeLessThan(.42);
    expect(headTurn).toBeLessThan(.22);
  });

  it("meets each scored contact, never swings through a miss, and frames the return",()=>{
    const cameras=[new PerspectiveCamera(46,16/9,.14,2200),new PerspectiveCamera(58,390/844,.14,2200)];
    const aim=new V();
    let error=0,edge=0;
    for(let a=matchFrame(0).a;a.start<240;a=matchFrame(a.end).next){
      for(const hit of a.hits){
        const id=hit.stroke.player,clock=continuousPlay(hit.at);
        const {body,racket}=actors[id],actor=practicePosition(id,clock);
        body.pose(actor.p,racket,clock.match);
        const center=new V(0,sweetSpot,hit.stroke.hand*ballRadius).applyQuaternion(racket.quaternion).add(racket.position);
        error=Math.max(error,fromPlayer(center,actor).distanceTo(hit.impact));
        for(const cam of cameras){
          playerCamera(clock,id,cam.aspect,cam.position,aim);
          cam.lookAt(aim);cam.updateMatrixWorld(true);
          for(const point of [hit.impact.clone(),new V(actor.x,.01,actor.z),new V(actor.x,1.8,actor.z)]){
            toCity(point).project(cam);
            edge=Math.max(edge,Math.abs(point.x),Math.abs(point.y));
          }
        }
      }
      const missed=1-a.hits.at(-1).stroke.player;
      const pose=practicePosition(missed,continuousPlay(a.finish));
      expect(Math.abs(pose.p.phase)).toBeGreaterThan(.75);
    }
    expect(error).toBeLessThan(.001);
    expect(edge).toBeLessThan(.96);
  });

  it("keeps clear of the post and carts and shares one handoff point before the next feed",()=>{
    const fps=120,ball=new V();
    let minGap=10,post=10,cart=10,maxErr=0,turn=0,feed=10;
    for(const [id,{mesh,body,racket,gait}] of actors.entries()){
      const hands=["Left","Right"].map(side=>mesh.skeleton.getBoneByName(side+"ForeArm"));
      const angles=hands.map(()=>new Quaternion());
      for(let i=0;i<=interval*fps;i++){
        const time=i/fps;
        const clock=practiceTime(pauseAt+time);
        const mei=practicePosition(0,clock),shawn=practicePosition(1,clock);
        const current=id?shawn:mei;
        body.recover(current,clock,racket,gait,1/fps);
        hands.forEach((hand,j)=>{
          if(i)turn=Math.max(turn,hand.quaternion.angleTo(angles[j]));
          angles[j].copy(hand.quaternion);
        });
        if(clock.rest>0){
          minGap=Math.min(minGap,Math.hypot(mei.x-shawn.x,mei.z-shawn.z));
          post=Math.min(post,Math.hypot(shawn.x+court.post,shawn.z));
          cart=Math.min(cart,Math.hypot(current.x-court.basketX,Math.abs(current.z)-court.basketZ));
        }
        if(id?time>=15.85&&time<=17.91:time>=17.812&&time<=release){
          nextBall(ball,time,mei);
          maxErr=Math.max(maxErr,fromPlayer(body.handPoint.clone(),current).distanceTo(ball));
        }
        if(time>release)feed=Math.min(feed,nextBall(ball,time,mei).y);
      }
    }
    expect(minGap).toBeGreaterThan(.94);
    expect(post).toBeGreaterThan(.57);
    expect(cart).toBeGreaterThan(.81);
    expect(turn).toBeLessThan(.28);
    expect(maxErr).toBeLessThan(.001);
    expect(feed).toBeGreaterThanOrEqual(ballRadius-.0001);
    expect(feed).toBeLessThan(ballRadius+.022);
    const end=practiceTime(pauseAt+interval);
    expect(nextBall(ball,interval,practicePosition(0,end)).distanceTo(drillBall(new V(),end))).toBeLessThan(.001);
  },15000);

  it("keeps the palm aligned during the rally and the radius continuous on both sides of the handoff",()=>{
    const hz=120;
    for(const [id,{mesh,body,gait,racket}] of actors.entries()){
      const get=name=>mesh.skeleton.getBoneByName(name);
      const sides=["Right","Left"].map(side=>{
        const hand=get(side+"Hand");
        const ray=hand.position.clone().normalize(),palm=get(side+"HandMiddle1").position.clone().normalize();
        const joints=["Arm","ForeArm","Radius0","Radius1","Radius2","Hand"].map(k=>get(side+k));
        return {hand,ray,palm,joints,prior:joints.map(()=>new Quaternion())};
      });
      let bend=0,delta=0;
      const dir=new V();
      for(let i=0;i<rallyDuration*hz;i++){
        const p=playerFrame(id,i/hz);
        body.pose(p,racket);
        for(const {hand,palm,ray} of sides)
          bend=Math.max(bend,dir.copy(palm).applyQuaternion(hand.quaternion).angleTo(ray));
      }
      // The forearm itself can be continuous while the intermediate
      // radius bones change branches during a turn through 180 degrees.
      for(let i=0;i<=13*hz;i++){
        const session=practiceTime(pauseAt+12+i/hz);
        body.recover(practicePosition(id,session),session,racket,gait,1/hz);
        for(const {joints,prior} of sides)joints.forEach((b,k)=>{
          if(i)delta=Math.max(delta,b.quaternion.angleTo(prior[k]));
          prior[k].copy(b.quaternion);
        });
      }
      expect(bend*180/Math.PI).toBeLessThan(48);
      expect(delta).toBeLessThan(.23);
    }
  });

  it("schedules a single hit per contact even across the loop boundary",()=>{
    const all=[];
    soundsBetween(-.001,sessionLength-.001,c=>all.push(c));
    const strikes=all.filter(c=>c.kind==="racket");
    const expected=[pauseAt,pauseAt+interval];
    for(let a=matchFrame(0).a;a.start<sessionLength-interval;a=matchFrame(a.end).next)
      for(const hit of a.hits)expected.push(hit.at+(hit.at>=pauseAt?interval:0));
    expect(strikes.map(c=>c.time).sort((a,b)=>a-b)).toEqual(expected.sort((a,b)=>a-b));
    expect(all.filter(c=>c.kind==="ground")).toHaveLength(strikes.length);
    expect(new Set(all.map(c=>c.kind))).toEqual(new Set(["racket","swing","ground","step","sole","highEffort","lowEffort"]));
    const streamed=[];
    for(let i=0;i<sessionLength+.1;i+=.05)soundsBetween(i-.05,i,c=>{
      if(c.kind==="racket"&&c.time<sessionLength)streamed.push(c.time);
    });
    expect(streamed).toEqual(expected);
    for(const name of new Set(all.map(c=>c.kind))){
      const pcm=waveform(name);
      expect(pcm.every(Number.isFinite)).toBe(true);
      expect(pcm.some(x=>Math.abs(x)>.01)).toBe(true);
    }
  });

  it("lets the ponytail settle after a turn and resets it across a teleport",()=>{
    const head=new Bone(),motion=tieMotion(head),dt=1/60;
    motion.advance(dt,2);
    head.rotation.y=.62;
    motion.advance(dt,2);
    expect(motion.bend.length()).toBeGreaterThan(.001);
    for(let i=0;i<200;i++)motion.advance(dt,2);
    expect(motion.bend.length()).toBeLessThan(.001);
    head.position.x=9;
    motion.advance(dt,2);
    expect(motion.bend.length()).toBe(0);
  });

  it.each([[320,780,58],[393,852,58],[1440,864,46]])("frames both players through the changeover at %i by %i",(width,height,fov)=>{
    const aspect=width/height,camera=new PerspectiveCamera(fov,aspect,.14,2200);
    const lens={selected:"pair",start:0},target=new V();
    let across=0,top=0,feet=0;
    for(let i=0;i<sessionLength*24;i++){
      const t=i/24;
      courtCamera(t,aspect<.86,aspect,camera.position,target,lens);
      camera.lookAt(target);
      camera.updateMatrixWorld(true);
      for(const id of [0,1]){
        const actor=practicePosition(id,practiceTime(t));
        for(const dx of [-.25,.25]){
          const upper=toCity(new V(actor.x+dx,1.37-.23*actor.sit,actor.z)).project(camera);
          const foot=toCity(new V(actor.x+dx,.01,actor.z)).project(camera);
          across=Math.max(across,Math.abs(upper.x));
          top=Math.max(top,upper.y);
          feet=Math.min(feet,foot.y);
        }
      }
    }
    expect(across).toBeLessThan(.91);
    expect(top).toBeLessThan(.76);
    expect(feet).toBeGreaterThan(aspect<.86?-.68:-.82);
  });
});
