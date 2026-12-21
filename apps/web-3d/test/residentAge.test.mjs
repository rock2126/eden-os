import {describe,expect,it} from "vitest";
import {wardrobe} from "@eden/shared";
import {ageLabel,currentLook,currentPace,genderOf,stageOf} from "../src/residents";
import {makeSample,sampleCycle} from "../src/scene/locomotion";
import {portraitKey} from "../src/residentPortraits";

const base=Object.freeze(wardrobe(163756,"artist","#af3f11","#defdef"));
const legacy={traits:{appearance:base}};

describe("resident lifecycle in the renderer",()=>{
  it("keeps pre-migration snapshots usable without fabricating gender or eligibility",()=>{
    for(const old of [legacy,{...legacy,ageYears:NaN,lifeStage:"missing"}]){
      const look=currentLook(old),speed=currentPace(old);
      expect(look).toBe(base);
      expect(ageLabel(old)).toBe("年龄未同步");
      expect(genderOf(old).symbol).toBe("");
      expect(stageOf(old).shortLabel).toBe("待同步");
      expect(speed).toBe(base.pace);
      const frame=makeSample();
      sampleCycle(frame,speed*.27,speed,.44,0);
      expect(frame.every(Number.isFinite)).toBe(true);
    }
    expect(legacy.ageYears).toBeUndefined();
  });
  it("ages the visible family consistently and leaves inherited traits untouched",()=>{
    const series=[0,8,17,18,38,60,77].map(ageYears=>({...legacy,ageYears,gender:"female"}));
    const looks=series.map(currentLook);
    expect(looks[0].height).toBeCloseTo(base.height*.78,3);
    expect(looks[1].height).toBeLessThan(looks[2].height);
    expect(looks[3].height).toBe(base.height);
    expect(currentPace(series[1])).toBeGreaterThan(currentPace(series[3]));
    expect(currentPace(series[4])).toBeGreaterThan(currentPace(series[5]));
    expect(currentPace(series[5])).toBeGreaterThan(currentPace(series[6]));
    expect(portraitKey(looks[3])).toBe(portraitKey(looks[4]));
    expect(portraitKey(looks[1])).not.toBe(portraitKey(looks[3]));
    expect(currentLook({...series[1],traits:{...legacy.traits,isHumanAvatar:true}}).height).toBe(base.height);
  });
});
