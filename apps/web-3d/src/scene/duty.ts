import {EXPLORING,getProfessionMeta,type AgentCareerRecord,type ResidentVisit} from "@eden/shared";
import type {Activity} from "./residentMotion";
import type {WalkerPose} from "./pedestrians";

export type Duty="everyday"|"knit"|"garden"|"workshop"|"kitchen"|"counter"|"studio"|"clinic"|
  "press"|"office"|"site"|"desk"|"case"|"medical"|"market"|"sound"|"bar"|"skipper"|"leisure";

// A service can change the equipment on this particular shift, independent
// of the profession name. Unrecognised self-written professions still work.
export function dressFor(visit:ResidentVisit|undefined,career?:Pick<AgentCareerRecord,"profession"|"service">):Duty{
  if(!visit)return "everyday";
  const {venue,kind}=visit;
  if((venue==="home"||venue==="hotel")&&(kind==="sleep"||kind==="rest"||venue==="home"&&kind==="meal"))return "knit";
  if(venue==="farm"&&kind==="tend")return "garden";
  if(kind!=="work"&&kind!=="craft"&&kind!=="read")return "everyday";
  if(venue==="dock"||venue==="fishing")return "everyday";
  if(!career||career.profession===EXPLORING)return "everyday";
  const {profession,service}=career;
  const field=kind==="read";
  if(field&&venue!=="coast"&&venue!=="plaza")return "everyday";
  const identify=(name:string):Duty|undefined=>{
    if(/录音|调音|混音|电台|播客|唱片|sound|audio|field recording|dj\b/i.test(name))return "sound";
    if(/摄影|记者|采风|摄像|调查报道|photograph|camera|journalist|press\b/i.test(name))return "press";
    if(field)return;
    if(/咖啡|调饮|调酒|奶茶|barista|bartender/i.test(name))return "bar";
    if(/厨|烘焙|餐饮|面包|chef|baker/i.test(name))return "kitchen";
    if(/园艺|农夫|种植|花匠|farmer|gardener/i.test(name))return "garden";
    if(/心理|疗愈|咨询|therap|counsel/i.test(name))return "clinic";
    if(/医师|医生|护士|护理|急救|临床|医疗|medic|nurse|surgeon/i.test(name))return "medical";
    if(/美术|视觉|绘画|画师|画家|创意|画布|artist|painter/i.test(name))return "studio";
    if(/修理|维修|机修|陶泥|手工|雕刻|木工|制陶|钳工|craft|artisan|repair|mechanic/i.test(name))return "workshop";
    if(/建筑|土木|工地|测绘|architect|construction/i.test(name))return "site";
    if(/律师|法官|法律|律所|lawyer|attorney/i.test(name))return "case";
    if(/经纪|金融|会计|交易|投资|理财|trader|broker|accountant/i.test(name))return "office";
    if(/工程师|编程|软件|数据|算法|开发|engineer|software|code|programmer/i.test(name))return "desk";
  };
  return identify(service??"")??identify(getProfessionMeta(profession).zhName)??
    (field?"everyday":venue==="market"?"market":venue==="cafe"?"counter":"everyday");
}

export function currentDress(duty:Duty,activity:Activity,body?:WalkerPose):Duty{
  if(!body)return "everyday";
  if(body.lying||activity==="sleep")return "knit";
  if(duty==="knit"){
    // Change indoors. A reservation across town doesn't make someone
    // walk down the street in the clothes they'll sleep in.
    return body.apartment&&!body.inHall||body.seatId?.includes("/sleep/")?"knit":"everyday";
  }
  if((duty==="garden"&&activity!=="tend")||(["kitchen","workshop","bar","counter"].includes(duty)&&activity!=="craft"))return "everyday";
  if(!duty||body.liftFloor!=null||body.vehicleId||activity==="meal")return "everyday";
  return duty;
}

// Indices are also used by the fabric shader, distinct from identity and
// occupations. Office roles retain the personal clothes beneath accessories.
export const cutNumber:Record<Duty,number>={
  everyday:0,knit:1,garden:2,workshop:3,kitchen:4,counter:4,studio:5,medical:6,market:7,bar:8,skipper:9,leisure:10,
  desk:0,clinic:0,press:0,office:0,case:0,site:0,sound:0,
};
