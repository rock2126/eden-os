import {trainCushion} from "./seating";
import {MeshBuilder,type XYZ} from "./geometry";
import {carriage,doorX,opening,platform,railTop} from "./metro";

// Local y = 0 is the cabin floor. Both ends are driving cabs so terminal
// reversals change the running lights without rotating the entire consist.
const white="#ede9dd",black="#172631",ankle="#29333d",seal="#273641",rubber="#222729",
  silver="#b6bdbf",pine="#286068",red="#b83f32",saffron="#efa94a",teal="#03948a";
const half=carriage/2-.173;
export const nose=carriage+half;
const glass="#548091";
const yAxle=railTop-platform+.301;
export const doorInset=1.342;

function bogie(m:MeshBuilder,x:number){
  m.box([x,-.362,0],[2.048,.332,1.384],black);
  for(const a of [-1,1]){
    const u=x+.65*a;
    m.beam([u,yAxle,-.769],[u,yAxle,.769],.108,ankle);
    for(const s of [-1,1]){
      m.beam([u,yAxle,s*.65],[u,yAxle,s*.788],.301,"#373a3f");
      m.beam([u,yAxle,s*.796],[u,yAxle,s*.823],.214,"#6b7172");
      m.beam([u,yAxle,s*.825],[u,yAxle,s*.883],.115,black);
      m.box([u,-.437,s*.886],[.206,.21,.043],silver);
      m.box([u,-.33,s*.934],[.077,.153,.078],ankle);
    }
  }
  for(const s of [-1,1])m.box([x,-.382,s*.895],[1.417,.127,.077],black);
}

function cab(m:MeshBuilder,pane:MeshBuilder,x:number,side:number){
  const at=(dx:number,h:number,z:number):XYZ=>[x+side*(half+dx),h,z];
  m.cushion(at(-.442,.333,0),[.972,.936,2.667],.205,teal);
  m.cushion(at(-.528,.704,0),[1.026,.287,2.623],.108,black);
  m.cushion(at(-.418,2.365,0),[.879,.435,2.598],.14,teal);
  // Raked laminated windscreen, wiper arms and a sun visor.
  pane.box(at(-.111,1.524,0),[.035,1.475,2.347],glass,[0,0,.126*side]);
  for(const s of [-1,1]){
    m.box(at(-.137,1.512,s*1.182),[.151,1.549,.154],black,[0,0,.126*side]);
    m.beam(at(.007,.847,s*.878),at(-.034,1.139,s*.279),.016,rubber);
    m.beam(at(-.033,1.127,s*.731),at(-.036,1.14,s*.071),.022,seal);
    m.cushion(at(.048,.467,s*.86),[.038,.188,.584],.017,black,undefined,2);
  }
  m.cushion(at(-.149,2.006,0),[.098,.344,2.37],.043,black,undefined,2);
  m.box(at(-.071,2.168,0),[.059,.032,2.115],silver);
  m.box(at(-.085,1.867,0),[.078,.027,2.208],seal);
  m.cushion(at(.021,.457,0),[.057,.322,2.493],.025,pine,undefined,2);
  m.cushion(at(.055,.451,0),[.027,.243,.938],.013,seal,undefined,2);
  for(const s of [-1,1]){
    // Headlamp reflectors, front indicator, windshield pivots and bumper.
    m.cushion(at(.059,.474,s*.865),[.038,.168,.556],.017,silver,undefined,2);
    m.cushion(at(.078,.472,s*.868),[.027,.137,.525],.012,black,undefined,2);
    m.box(at(.089,.473,s*1.087),[.024,.093,.028],saffron);
    m.box(at(.063,.268,s*.773),[.033,.032,.827],silver);
    m.beam(at(.024,.842,s*.878),at(-.023,.842,s*.878),.046,ankle);
    m.beam(at(-.027,1.14,s*.063),at(-.049,1.111,s*.826),.012,silver);
    m.box(at(-.978,1.513,s*.869),[.082,.895,.572],seal);
    m.box(at(-.929,1.521,s*.887),[.026,.694,.458],glass);
    m.box(at(-.491,1.075,s*.54),[.241,.076,.329],black);
    m.box(at(-.491,1.118,s*.54),[.202,.019,.308],teal);
    m.box(at(.031,-.192,s*.582),[.232,.158,.43],ankle);
    m.box(at(.159,-.18,s*.582),[.035,.066,.368],silver);
  }
  for(let j=-4;j<=4;j++)m.box(at(.073,.45,j*.093),[.014,.173,.025],black);
  m.ellipsoid(at(.061,.667,0),[.022,.102,.109],silver);
  m.ellipsoid(at(.067,.667,0),[.024,.076,.081],pine);
  for(const a of [-1,1])m.box(at(.094,.663,a*.024),[.007,.092,.021],white,[a*.521,0,0]);
  m.cushion(at(-.517,.917,0),[.631,.265,2.104],.087,seal,undefined,2);
  m.box(at(-.762,1.037,0),[.176,.112,1.153],ankle,[0,0,side*-.162]);
  m.box(at(-.996,.717,0),[.049,1.442,2.584],pine);
  m.box(at(.03,.14,0),[.096,.219,.61],silver);
  m.box(at(.082,.141,0),[.024,.147,.483],black);
  m.box(at(-.017,-.172,0),[.177,.195,1.691],rubber);
}

function seats(m:MeshBuilder,x:number,s:number,rail:MeshBuilder){
  const base=trainCushion-.057;
  m.box([x,base*.5,.986*s],[3.229,base,.563],pine);
  for(let i=-2;i<=2;i++){
    const u=x+i*.636;
    const cover=i===-2?saffron:i%2?"#439084":"#388b8d";
    m.cushion([u,trainCushion-.061,s*.963],[.613,.123,.556],.055,cover,undefined,2);
    m.cushion([u,trainCushion+.237,1.194*s],[.611,.657,.138],.062,cover,[-s*.07,0,0],2);
    m.box([u,trainCushion+.326,1.114*s],[.438,.016,.018],pine);
  }
  for(const k of [-1,1]){
    const a=x+1.634*k;
    rail.beam([a,0,s*.69],[a,2.354,s*.69],.024,silver);
    rail.beam([a,.767,s*.68],[a,.767,s*1.226],.023,silver);
    rail.beam([a,1.074,s*.68],[a,1.286,s*1.226],.022,silver);
  }
}

// Three cars share a paint batch. Windows, edge lights, handles and the
// outer sliding doors remain separate from the opaque bodywork.
export function rollingStock(){
  const m=new MeshBuilder(),pane=new MeshBuilder(),light=new MeshBuilder(),pad=new MeshBuilder();
  for(const j of [-1,0,1]){
    const x=j*carriage;
    m.cushion([x,-.114,0],[half*2,.212,2.64],.041,ankle,undefined,2);
    m.box([x,-.014,0],[half*2,.028,2.571],"#877767");
    m.cushion([x,2.38,0],[half*2,.423,2.648],.181,white,undefined,2);
    m.cushion([x,2.624,0],[7.332,.223,2.129],.09,seal,undefined,2);
    for(const s of [-1,1]){
      bogie(m,x+2.955*s);
      m.cushion([x+s*1.859,2.752,0],[2.767,.203,1.823],.081,silver,undefined,2);
      for(let k=-4;k<5;k++)m.box([x+s*1.859+k*.253,2.852,0],[.145,.023,1.478],ankle);
      m.box([x,-.318,s*.876],[3.236,.292,.486],ankle);
      m.box([x,-.132,s*1.299],[9.014,.146,.081],black);
      m.box([x,2.207,s*1.237],[half*2,.295,.161],pine);
      m.box([x,2.331,s*1.307],[half*2,.092,.026],saffron);
      for(const side of [-1,1]){
        const u=x+doorX*side;
        m.box([u,2.03,1.22*s],[1.583,.277,.091],seal);
        m.box([u,2.133,1.317*s],[opening+.13,.099,.022],ankle);
        m.box([u,.007,1.29*s],[opening,.014,.174],silver);
        for(const k of [-1,1])m.box([u+k*(opening/2+.029),1.05,1.249*s],[.068,2.1,.128],seal);
      }
      const w=2*doorX-opening;
      // Only the intervals outside the portals get opaque sills.
      const pieces=[[x,w],[x-3.984,1.445],[x+3.984,1.445]];
      for(const [u,size] of pieces){
        m.box([u,.41,1.239*s],[size,.833,.146],white);
        m.box([u,.226,1.314*s],[size,.287,.014],teal);
        m.box([u,.436,1.314*s],[size,.041,.014],teal);
        m.box([u,.79,1.244*s],[size,.149,.152],black);
        m.box([u,2.018,1.238*s],[size,.162,.156],black);
        m.box([u,.859,1.314*s],[size,.046,.025],silver);
        pane.box([u,1.419,1.281*s],[size,1.129,.031],glass);
        for(const k of [-1,1])m.box([u+k*(size/2-.048),1.443,1.245*s],[.089,1.298,.144],black);
      }
      seats(pad,x,s,m);
      m.box([x,1.437,1.25*s],[.104,1.322,.151],black);
      light.box([x,2.159,.51*s],[8.945,.045,.14],"#fff2d5");
      m.beam([x-3.42,2.014,s*.681],[x+3.42,2.014,s*.681],.024,silver);
      for(let k=-3;k<=3;k++){
        const u=x+.45*k;
        m.beam([u,2.036,s*.681],[u,1.898,s*.681],.019,ankle);
        for(const sign of [-1,1])m.beam([u,1.898,s*.681],[u+sign*.069,1.776,s*.681],.012,saffron);
        m.beam([u-.069,1.776,s*.681],[u+.069,1.776,s*.681],.012,saffron);
      }
    }
    for(const s of [-1,1]){
      if(j===s){
        cab(m,pane,x,s);
        continue;
      }
      for(const z of [-.896,.896])m.box([x+s*half,1.126,z],[.096,2.242,.814],white);
      if(s===1){
        m.box([x+carriage*.5,1.084,0],[.446,2.465,2.187],ankle);
        for(let k=-3;k<=3;k++)m.box([x+carriage*.5+k*.061,1.132,0],[.03,2.598,2.313],rubber);
      }
    }
  }
  return {pad:pad.build(),shell:m.build(),glass:pane.build(),light:light.build()};
}

export function leadingLights(){
  const glow=new MeshBuilder();
  for(const s of [-1,1]){
    for(const y of [.436,.497])glow.box([nose+.092,y,s*.86],[.018,.033,.396],white);
    glow.box([nose+.092,.466,s*.668],[.018,.082,.021],white);
    glow.box([nose-.08,2.046,s*1.002],[.021,.062,.129],white);
  }
  return glow.build();
}

export function slidingDoors(sign:number){
  const b=new MeshBuilder(),g=new MeshBuilder();
  for(const j of [-1,0,1])for(const k of [-1,1]){
    const x=j*carriage+k*doorX+sign*opening*.25;
    const w=opening*.5;
    b.box([x,.419,0],[w,.846,.041],teal);
    b.box([x,1.974,0],[w,.242,.041],teal);
    b.box([x,.771,0],[w,.059,.052],white);
    b.box([x,.087,0],[w,.092,.047],silver);
    for(const s of [-1,1])b.box([x+s*(w/2-.045),1.341,0],[.093,1.049,.041],teal);
    b.box([x-sign*(w/2-.008),1.05,0],[.018,2.1,.044],rubber);
    g.box([x,1.343,0],[w-.164,1.052,.021],glass);
  }
  return {shell:b.build(),glass:g.build()};
}
