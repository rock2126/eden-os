import * as THREE from "three";
import { MeshBuilder, randomStream, TAU, type XYZ } from "./geometry";

const top = 5.25;
const trunk = (f: number): XYZ => [f * f * .51 - .24 * f, top * f, .45 * f * f];

/** Continuous bark around the curve. Lower rings flare into the root ball,
 * and the oldest leaf bases shelter the fruit at the foot of the crown. */
export function palmTrunk() {
  const b = new MeshBuilder();
  const rand = randomStream(730);
  const sides = 13;
  function ring(f: number, radius: number) {
    const [x, y, z] = trunk(f);
    return Array.from({length:sides}, (_, i): XYZ => {
      const a = i * TAU / sides;
      const r = radius * (1 + .034*Math.cos(a*5 + f*4) + .023*rand());
      return [x + r*Math.cos(a), y + .009*Math.sin(a*3 + f*2), z + r*Math.sin(a)];
    });
  }
  let previous = ring(-.045, .28);
  const tint = new THREE.Color();
  for (let k = 0; k <= 28; ++k) {
    const f = k/28;
    const radius = .176 - .064*f + .097*Math.exp(-f*23) + .048*f**9;
    const lip = k % 2 ? .004 : -.002;
    const next = ring(f, radius + lip);
    const c = tint.set("#9e836b").multiplyScalar((.83+.23*rand())*(k===0?.49:k===1?.79:1));
    for (let i = 0; i < sides; i++) {
      const j = (i+1) % sides;
      b.quad(previous[i], next[i], next[j], previous[j], c);
    }
    previous = next;
  }
  const [x,y,z] = trunk(1);
  for(let i=0;i<26;i++) {
    const t=i*2.4, c=Math.cos(t), s=Math.sin(t);
    const h=y-.44+i*.019;
    const base: XYZ = [x+.08*c-.028,h,z+.08*s-.023];
    const edge = (a:number,r:number,dy:number): XYZ => [x+r*Math.cos(t+a),h+dy,z+r*Math.sin(t+a)];
    const outer = .208+rand()*.093;
    const dark = i<19?"#6d5035":"#797239";
    b.quad(base,edge(.49,.19,.09),edge(.08,outer,.21),edge(-.49,.19,.099),dark);
    b.quad(edge(-.49,.19,.099),edge(.08,outer,.21),edge(.49,.19,.09),edge(0,.124,.3),"#57412a");
  }
  for(let i=0;i<7;i++) {
    const t=.8+i*.73, h=y-.18-(i%2)*.13;
    b.ellipsoid([x+.334*Math.cos(t),h,z+.334*Math.sin(t)],[.104,.145,.11],
      ["#898435","#a89041","#616f31"][i%3],[Math.sin(t)*-.55,t,.43]);
  }
  return b.build();
}

/** Each leaflet pair comes from a single cutout in the frond map. Indexed
 * strips share normals across the arc, with a fold along the midrib. */
export function palmCrown() {
  const rand = randomStream(136);
  const [x, y, z] = trunk(1);
  const positions:number[] = [], colors:number[] = [], uv:number[] = [], indices:number[] = [];
  const count = 26, columns = 4, rows = 12;
  for (let i=0; i<count; ++i) {
    const age = i/(count-1);
    const angle = i*2.4+rand()*.23;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const length = 3.04 + .42*rand() + .58*Math.sin(Math.PI*age) - .83*age**4;
    const tilt = -.24 + 1.72 * age ** 1.38 + .17 * rand();
    const bend = .82 + .37*rand() - .39*age;
    const twist = .66*(rand()-.5), drift = .75*(rand()-.5);
    const width = (.52 + .2*rand())*(1-.48*age**5);
    const height = y-.205+.34*age;
    const tint = new THREE.Color(i<2 ? "#f3b263" : i<10 ? "#a7c271" : i<22 ? "#abc879" : "#cfe796");
    tint.multiplyScalar(.72 + .58*rand());
    const offset = positions.length/3;
    for (let j=0;j<=rows;++j) {
      const f = j / rows;
      // Integrate a changing tangent, preserving the length even for the spears at the top.
      const reach = length * (Math.sin(tilt)-Math.sin(tilt-f*bend))/bend;
      const lift = length * (Math.cos(tilt-f*bend)-Math.cos(tilt))/bend;
      const side = drift*Math.sin(f*2.22)*f;
      const flex = .37+.21*Math.sin(f*3+i);
      const angle = twist*f + .055*Math.cos(7*f+i);
      for(let k=0;k<=columns;++k) {
        const u=k / columns;
        const lateral=(2*u-1)*width;
        const drop=(Math.abs(lateral)*flex+lateral*lateral*.29)*(.28+.72*f);
        const w=lateral*Math.cos(angle)+side;
        positions.push(x + cos*reach + sin*w, height+lift-drop+lateral*Math.sin(angle), z+sin*reach-cos*w);
        const gain=.47+.44*Math.min(1,3*f)+.17*f;
        colors.push(tint.r*gain,tint.g*gain,tint.b*gain);
        uv.push(u,f);
        if (j<rows && k<columns) {
          const a=offset+j*(columns+1)+k, b=a+columns+1;
          indices.push(a,b,a+1, b,b+1,a+1);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 1.3; // longest possible wind displacement
  return g;
}
