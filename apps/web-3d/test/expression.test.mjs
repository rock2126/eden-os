import {expect,it} from "vitest";
import {expression} from "../src/scene/expression";
import {returnSmile} from "../src/scene/tennis/session";

it("lets the players smile in response to each other during the changeover",()=>{
  const a=returnSmile(1,19.34),b=returnSmile(0,19.34);
  expect(a).toBeGreaterThan(.9);
  expect(b).toBeLessThan(.1);
  expect(returnSmile(0,20.39)).toBeGreaterThan(.98);
  for(const t of [0,14,27,34])for(const id of [0,1])expect(returnSmile(id,t)).toBe(0);
});

it("keeps expression timing stable without holding the jaw open at a cup or in sleep",()=>{
  const values=[24,60,120].map(hz=>{
    const face=expression(651);
    const reaction={mood:96,responseSmile:1,interest:1,speaking:0};
    for(let i=0;i<hz;i++)face.update(i/hz,1/hz,"talk",0,reaction,0,undefined,.18);
    const grin=face.delight.value;
    expect(grin).toBeGreaterThan(.41);
    expect(face.jaw(0,0)).toBeGreaterThan(.14);
    face.update(1,1/hz,"talk",0,reaction,0,undefined,.92);
    expect(face.jaw(0,0)).toBe(0);
    face.update(1.1,1/hz,"sleep",0,{...reaction,lying:1});
    expect(face.blink.value).toBe(1);
    expect(face.jaw(0,0)).toBe(0);
    return grin;
  });
  expect(values[0]).toBeCloseTo(values[2],5);
});
