import {closeBody} from "./closeBody";
import {lamplight} from "./lamps";
import {garmentZones} from "./tailoring";
import {silhouette} from "./silhouette";
import {pillowContact} from "../pillowContact";
import {skinResponse} from "../skinResponse";
import {tieMotion} from "../ponytail";
import * as T from "three";
import {clone} from "three/examples/jsm/utils/SkeletonUtils.js";
import type {ResidentAppearance} from "@eden/shared";
import type {Uniform} from "../DockGear";
import {createGait} from "../residentMotion";
import {eyeFrame} from "../eyeContact";
import {fitCuffs} from "../footPlant";
import {expression} from "../expression";
import {fabricMotion,coastVertex,type Visitor} from "../coastMotion";
import {cutNumber,type Duty} from "../duty";
import {Forms,Swatch as S,type Point} from "./forms";
import {fibersGLSL,tones,type Palette} from "./pigment";
import {landmarks,skinTones} from "./casting";
import {eyeY,eyeZ,spacing,sculpt,ponytail,fullness,jawProfile,hairCells,type Headwear} from "./head";

const bodyVertex=/* glsl */`
  #include <common>
  #include <skinning_pars_vertex>
  attribute float garment;
  varying float zone;
  uniform mat4 uBind,neckFrame;
  uniform float fullness;
  uniform mat3 fromRest;
  uniform vec2 form;
  uniform vec3 uForm;
  uniform vec4 uLag;
  varying vec2 st;
  varying vec3 n,point,rest;
  void main(){
    st=uv;
    zone=garment;
    rest=(uBind*vec4(position,1.)).xyz;
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #ifndef COAST
      if(garment<.5){
        // Keep the base skin just below the shoulder seam when the neck
        // turns and when the outer layer loses vertices in the distant LOD.
        float side=smoothstep(.066,.088,abs(rest.x))*(1.-smoothstep(.163,.209,abs(rest.x)));
        float seam=smoothstep(.868,.94,rest.y/form.x);
        transformed.y-=.014*side*seam/length(uBind[1].xyz);
      }
    #endif
    #ifdef COAST
      ${coastVertex}
    #endif
    // In bind space the garments and skin share the same waist.
    // Taper to zero at wrists, knees and collar before applying the rig.
    float level=rest.y/form.x;
    float waist=exp(-pow(abs(level-.655)*8.4,2.));
    float torso=(1.-smoothstep(.17,.248,abs(rest.x)))*smoothstep(.49,.608,level)*(1.-smoothstep(.829,.936,level));
    float thigh=smoothstep(.32,.49,level)*(1.-smoothstep(.562,.658,level))*(1.-smoothstep(.139,.211,abs(rest.x)));
    vec3 delta=vec3(rest.x*(.11+.154*waist)*torso+(rest.x-sign(rest.x)*.082)*.122*thigh,
      0.,rest.z*((.114+.187*waist)*torso+.122*thigh)+.017*waist*torso);
    transformed+=fromRest*(delta*fullness);
    #include <skinning_vertex>
    n=normalize(mat3(modelMatrix)*objectNormal);
    point=(modelMatrix*vec4(transformed,1.)).xyz;
    // Tuck exposed vertices of the imported body inside the animated neck.
    if(garment<.5&&abs(rest.x)<.11){
      vec3 local=(neckFrame*vec4(point,1.)).xyz;
      float tuck=smoothstep(-.083,-.047,local.y)*(1.-smoothstep(.064,.11,abs(rest.x)));
      vec2 inset=(local.xz-vec2(0.,.012))*vec2(.48,.56)*tuck;
      point-=transpose(mat3(neckFrame))*vec3(inset.x,0.,inset.y);
    }
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  }
`;
const headVertex=/* glsl */`
  attribute vec4 paint;
  uniform mat4 collar;
  varying vec4 ink;
  varying float front;
  varying vec2 st;
  varying vec3 n,point,rest;
  void main(){
    ink=paint;
    front=normal.z;
    rest=position;
    st=uv;
    n=normalize(mat3(modelMatrix)*normal);
    vec3 p=position;
    if(paint.w==7.){
      float weight=1.-smoothstep(.012,.789,uv.y);
      p=mix(p,(collar*vec4(p,1.)).xyz,weight);
    }
    point=(modelMatrix*vec4(p,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  }
`;
const common=/* glsl */`
  ${tones}
  ${lamplight}
  uniform sampler2D costume,locks,wardrobe;
  varying vec2 st;
  varying vec3 n,point,rest;
  uniform mat4 neckFrame;
  // Both meshes sample the same throat coordinates. This avoids a hard,
  // jagged colour break where the articulated neck meets the torso.
  vec3 throat(vec3 skin){
    vec3 p=(neckFrame*vec4(point,1.)).xyz;
    vec3 normal=normalize(vec3(p.x,.014,p.z-.015));
    float sun=dot(normal,vec3(.648,.27,.375));
    float shade=smoothstep(-.036,.03,p.z)*smoothstep(-.125,-.007,p.y);
    vec3 tone=skin*mix(vec3(.887,.812,.805),vec3(1.,.979,.945),smoothstep(-.734,.438,sun));
    // Soft occlusion directly below the jaw follows the head on turns.
    float jaw=smoothstep(-.081,-.006,p.y)*smoothstep(-.049,.042,p.z);
    return tone*mix(vec3(1.),vec3(.986,.919,.915),shade)*mix(vec3(1.),vec3(.921,.855,.864),jaw);
  }
  vec3 swatch(sampler2D sheet,float i,vec2 coords){
    vec2 pos=vec2(mod(i,3.),2.-floor(i/3.));
    return textureGrad(sheet,(pos+.026+.948*fract(coords))/3.,dFdx(coords)/3.,dFdy(coords)/3.).rgb;
  }
  vec3 cloth(float i,vec2 coords){return swatch(costume,i,coords);}
  vec4 lightInk(vec3 color,float softness){
    vec3 norm=normalize(n);
    float lum=dot(norm,normalize(sunward+vec3(0.,.18,.42)));
    float lit=.668+.129*smoothstep(-.72,-.14,lum)+.182*smoothstep(-.099,.046,lum)+.059*max(0.,lum);
    float rim=abs(dot(norm,normalize(cameraPosition-point)));
    vec3 rgb=mix(color*lit+vec3(.019,.023,.049)*max(0.,1.-lit),color,softness);
    rgb=mix(vec3(.115,.073,.153),rgb,.819+.181*smoothstep(.019,.196,rim));
    float sheen=(1.-smoothstep(.04,.45,rim))*smoothstep(.04,.72,lum)*(1.-rain);
    rgb+=vec3(.089,.076,.06)*sheen;
    return vec4(distanceTint(localLight(rgb,point),length(cameraPosition-point)),1.);
  }
`;
const bodyFragment=/* glsl */`
  ${common}
  ${fibersGLSL}
  varying float zone;
  uniform float trousers,jacket;
  uniform vec3 skin,dye,trim;
  uniform float coated;
  uniform float pattern,role,athlete,variation;
  uniform sampler2D courtKnit;
  uniform vec4 ankle;
  uniform vec2 form;
  float line(float d,float width){
    float aa=min(.043,max(.00023,.66*fwidth(d)));
    return 1.-smoothstep(width-aa,width+aa,abs(d));
  }
  vec3 trainers(){
    // Register details to each last at bind time, not to the moving ankle.
    float flip=sign(rest.x);
    vec2 center=rest.x>0.?ankle.xy:ankle.zw;
    float scale=form.x/1.47;
    float f=(rest.z-center.y)/scale;
    float x=flip*(rest.x-center.x)/scale-.004*smoothstep(.026,.101,f);
    float h=rest.y/scale;
    vec3 accent=athlete>1.5?vec3(.085,.422,.47):athlete>.5?vec3(.586,.469,.691):mix(dye,trim,.235);
    vec3 cotton=vec3(.996,.985,.958);
    float crest=.092-.441*(f-.078);
    float front=smoothstep(.024,.053,f);
    float sock=smoothstep(.099,.116,h+.03*front);
    float rib=.034*cos(335.*x)*sock;
    vec3 color=mix(cotton*.915,vec3(1.,.994,.972),.917*sock+rib);
    color=mix(color,accent,.772*line(h-.174,.0049)*sock);
    color=mix(color,accent,.508*line(h-.162,.0019)*sock);
    // Rubber outsole, outsole grooves, herringbone quarter and toe box.
    float outer=smoothstep(.033,.052,abs(x));
    float tread=smoothstep(.011,.015,h-.103*max(f-.164,0.));
    vec3 sole=mix(vec3(.294,.246,.28),accent,.339);
    sole*=.811+.182*smoothstep(.13,.171,abs(fract(117.*f+4.*h)-.5));
    color=mix(sole,color,tread);
    color=mix(color,accent,.873*line(h-.023-.168*max(f-.141,0.),.0019));
    float side=outer*smoothstep(.031,.039,h)*(1.-sock);
    color=mix(color,accent,side*(.54*line(h-.051+.41*f,.007)+.483*line(h-.068+.41*f,.0027)));
    color=mix(color,accent,.706*side*(1.-smoothstep(-.044,-.024,f))*smoothstep(.045,.055,h));
    float upper=smoothstep(.046,.059,h)*(1.-sock);
    float toe=f+.035*pow(min(1.,abs(x)/.046),2.);
    color*=1.-.16*line(toe-.164,.0013)*upper;
    float vent=length(fract(vec2(x,f)*143.)-.5);
    color*=1.-.167*upper*smoothstep(.123,.136,f)*(1.-smoothstep(.047,.185,vent));
    // Five crossed pairs stop at the throat. No laces on the sole or sides.
    float area=smoothstep(.042,.048,f)*(1.-smoothstep(.118,.126,f))*smoothstep(crest-.029,crest-.007,h);
    float tongue=area*(1.-smoothstep(.025,.031,abs(x)));
    color=mix(color,mix(accent,vec3(.91,.896,.865),.807),tongue);
    color*=1.-.362*area*line(abs(x)-.028,.0017);
    float lane=63.7*(f-.047);
    float eye=length(vec2((abs(x)-.023)*194.,(fract(lane)-.5)*3.91));
    color=mix(color,accent,.766*area*(1.-smoothstep(.687,1.058,eye)));
    float laced=min(abs(fract(lane+21.4*x)-.5),abs(fract(lane-21.4*x)-.5));
    float tie=area*(1.-smoothstep(.022,.025,abs(x)));
    color*=1.-.21*tie*line(laced,.245);
    color=mix(color,vec3(1.,.996,.976),tie*line(laced,.122));
    // Covered socks must blend into the trouser cuff, especially where a
    // flexed ankle momentarily brings a sock vertex through the cloth.
    if(trousers>.5){
      float covered=smoothstep(.079,.114,h+.26*min(0.,.065-f));
      color=mix(color,trim*.789,covered);
    }
    return color;
  }
  vec3 jersey(bool lower){
    bool mens=athlete>1.5;
    float front=smoothstep(.023,.099,rest.z);
    float ax=abs(rest.x);
    float w=mens?.437:.387;
    float hem=lower?(mens?.701:.687):(mens?.932:.879);
    float top=lower?(mens?1.023:.968):(mens?1.493:1.396);
    float u=rest.x/w+.5;
    float y=(rest.y-hem)/(top-hem);
    // Map the front chest exactly once. Shoulder and reverse panels
    // sample unmarked fabric, so the embroidered gull cannot repeat.
    float panel=lower?1.:front*(1.-smoothstep(.174,.234,ax));
    vec2 tile=vec2(mens?1.:0.,lower?0.:1.);
    vec3 shirt=texture2D(courtKnit,(tile+clamp(vec2(u,y),.017,.983))*.5).rgb;
    if(!lower){
      // Blend colours across seams. Blending the coordinates folds the
      // chest embroidery over the shoulder and stamps it a second time.
      vec2 back=vec2(.384+clamp(rest.x/w,-.47,.47)*.419,clamp(.308+.626*y,.318,.933));
      vec3 plain=texture2D(courtKnit,(tile+back)*.5).rgb;
      shirt=mix(plain,shirt,panel);
    }
    vec3 fabric=mix(shirt,lower?trim:dye,lower?.109:.122);
    vec3 piping=mens?vec3(.407,.851,.871):vec3(.785,.746,.876);
    if(lower){
      // The crotch is shaded by both legs. Do not paint a line across it.
      fabric*=.895+.096*smoothstep(.02,.117,ax);
      fabric*=1.-.091*line(y-.108,.005);
      float stripe=abs(ax-w*.461+.019*y);
      fabric=mix(fabric,piping,.579*line(stripe,.0021)*(1.-smoothstep(.692,.841,y)));
    }else{
      float high=(mens?1.532:1.422)-rest.y;
      float v=length(vec2(ax,high*1.894));
      float binding=1.-smoothstep(.088,.099,v);
      vec3 edging=mens?vec3(.032,.267,.32):vec3(.592,.566,.65);
      fabric=mix(fabric,edging,binding*.771);
      fabric=mix(fabric,piping,.587*line(v-.09,.0018));
      float sleeve=smoothstep(.191,.238,ax);
      float cuff=rest.y-.854*ax-(mens?1.009:.962);
      float seam=line(cuff,.0038)+.584*line(cuff-.015,.00186);
      fabric=mix(fabric,piping,sleeve*.716*seam);
      fabric*=1.-.21*(1.-smoothstep(.009,.061,abs(ax-.18)))*(1.-smoothstep(.48,.818,y));
      fabric*=1.-.179*(1.-smoothstep(.016,.09,y));
      fabric*=1.-.236*smoothstep(.723,.997,y)*(1.-smoothstep(.027,.148,ax))*(.42+.58*front);
    }
    return fabric;
  }
  uniform vec4 effort;
  void main(){
    vec3 color=skin;
    if(zone>2.5){
      color=trainers();
    }else if(zone>.5){
      bool lower=zone>1.5;
      vec2 p=vec2(st.x*2.-1.,1.-st.y*3.);
      float cell=lower?1.:pattern;
      vec3 film=cloth(cell,p);
      color=lower?trim*(.746+film.b*.514):dye*(.61+.544*film.g);
      if(!lower&&cell>=6.)color=mix(film,color,.362);
      vec2 seamUV=vec2(.5+rest.x*1.61,lower?(rest.y-.356)*1.96:(rest.y-.842)*1.647);
      float panel=lower?4.:3.;
      if(athlete>.5)panel=lower?(athlete>1.5?3.:2.):athlete-1.;
      else if(role==11.||role==12.)panel=8.;
      else if(role==10.)panel=7.;
      else if(role==1.)panel=6.;
      vec3 thread=swatch(wardrobe,panel,seamUV);
      if(athlete>.5){
        color=jersey(lower);
      }else if(role==11.||role==12.)color=mix(color,thread,.64);
      else if(role==10.||role==1.)color=mix(color,thread,.53);
      else color*=.837+thread.g*(lower?.318:.22);
      if(athlete<.5&&role<.5){
        float ax=abs(rest.x);
        float waist=rest.y-form.y;
        float outside=1.-smoothstep(.035,.083,abs(rest.z));
        float seamY=waist+.017*cos(rest.x*19.);
        if(lower){
          float pocket=abs(ax-.116-.354*(waist+.058));
          float hip=smoothstep(-.134,-.117,waist)*(1.-smoothstep(.006,.043,waist));
          color*=1.-.283*line(seamY+.014,.004)-.163*line(pocket,.0028)*hip;
          color=mix(color,mix(trim,vec3(.929,.811,.649),.362),
                    outside*(.624*line(ax-.215,.003)+.478*line(ax-.206,.002))*.519);
        }else{
          float radius=length(vec2(ax,1.14*(form.x-.043-rest.y)));
          if(jacket>.5){
            float opening=.268*(rest.y-form.x+.385)-ax;
            float chest=smoothstep(.002,.024,rest.z);
            color=mix(color,vec3(.915,.892,.859),chest*smoothstep(-.003,.003,opening));
            color*=1.-.185*line(opening+.046,.002)*chest;
          }else color=mix(color,trim,.397*line(radius-.088,.006));
          color*=1.-.15*line(seamY+.014,.002);
          float tension=smoothstep(.071,.169,ax)*(1.-smoothstep(.184,.249,ax));
          float fold=sin(waist*65.+abs(rest.x)*17.+rest.z*9.);
          color*=1.+.094*tension*(1.-smoothstep(.093,.337,waist))*fold;
        }
      }
      // Weave follows the bind pose around the waist and thighs. Both
      // faces of a sleeve keep the same thread density during a reach.
      vec2 warp=vec2(rest.x+.58*rest.z,rest.y)*2.21;
      float textile=lower?6.:role==11.||role==12.?8.:7.;
      vec3 threadColor=fiberSample(textile,warp);
      float value=dot(threadColor,vec3(.265,.634,.101));
      float grain=value-(lower?.244:textile==8.?.74:.57);
      float nearCloth=1.-smoothstep(2.4,8.,length(cameraPosition-point));
      color*=.933+.094*variation+clamp(grain,-.32,.32)*nearCloth*.39;
      // Creases gather below the sleeve and from the outside of the knee.
      float h=rest.y/form.x;
      float foldAxis=lower?h-.291+.062*abs(rest.x):h-.788-.411*abs(rest.x);
      float crease=(1.-smoothstep(.002,.018,abs(foldAxis)))*smoothstep(.08,.173,abs(rest.x));
      color*=1.-.139*crease*nearCloth;
      if(lower){
        float fold=rest.y-form.y+.44*abs(rest.x)+.082*rest.z;
        float tension=1.-smoothstep(.015,.145,abs(fold));
        color*=1.+tension*(.047*sin(109.*fold)+.023*sin(215.*fold));
      }
      // Collar, placket and waist details stay in rest-pose coordinates.
      if(role==11.||role==12.){
        float top=smoothstep(1.055,1.151,rest.y)*smoothstep(.046,.083,rest.z);
        float lapel=abs(abs(rest.x)-.43*(rest.y-1.036));
        color=mix(color,vec3(.13,.161,.223),top*(1.-smoothstep(.011,.018,lapel))*.832);
        color=mix(color,vec3(.972,.95,.878),top*(1.-smoothstep(.001,.016,abs(rest.x)-.318*(rest.y-1.148))));
      }
      if(role>0.){
        bool apron=role==2.||role==3.||role==4.||role==5.||role==7.||role==8.;
        if(role==1.)color=mix(color,vec3(.966,.819,.806),.531);
        if(apron&&rest.z>-.055&&abs(rest.x)<.19&&rest.y>.713&&rest.y<1.238){
          color=mix(vec3(.144,.36,.415),dye,.36)*(.691+film.b*.472);
          if(abs(rest.y-.968)<.02)color=trim;
        }
        if(!lower&&role==6.)color=vec3(.88,.97,.985)*(.63+.39*film.g);
        if(!lower&&role==20.)color=cloth(7.,vec2(rest.x*2.+.5,rest.y*1.78));
        if(!lower&&role==21.)color=cloth(8.,vec2(rest.x*1.7,rest.y*1.95));
      }
      #ifdef COAST
        // Printed panels follow the body in bind space, including side ties.
        vec2 swim=vec2(rest.x*.92+rest.z*.46+.5,rest.y-.42)*2.3;
        #if COAST == 1
          vec3 blossoms=cloth(6.,swim);
          float flower=smoothstep(.088,.43,blossoms.r-blossoms.g);
          color=mix(dye,vec3(1.,.901,.747),flower*.917);
        #elif COAST == 2
          color=mix(dye,trim,.44+.185*sin(rest.y*162.));
        #elif COAST == 3
          color=mix(dye,swatch(wardrobe,7.,swim),.839);
        #else
          // Keep the main panels navy. Pale piping and a narrow
          // woven wave repeat replace the large, patchy dye islands.
          float wave=.5+.5*sin(94.*rest.y+2.38*sin(31.*rest.x+7.*rest.z));
          float yarn=cloth(8.,swim).r;
          color=mix(dye,trim,.08+.148*yarn+.23*smoothstep(.865,.99,wave));
        #endif
        color*=.756+film.g*.304;
      #endif
    }else{
      float knee=(rest.y/form.x-.298)*11.;
      float shadow=1.-smoothstep(.0,.13,abs(rest.y/form.x-.48));
      float ax=abs(rest.x);
      float bicep=smoothstep(.194,.316,ax)*(1.-smoothstep(.3,.438,ax));
      color*=mix(vec3(1.),vec3(.837,.68,.609),.667*shadow+.442*bicep);
      color*=mix(vec3(1.),vec3(1.,.916,.88),exp(-knee*knee));
      float occ=smoothstep(.924,.992,rest.y/form.x)*(1.-smoothstep(.038,.107,ax));
      color*=mix(vec3(1.),vec3(.931,.832,.805),occ);
      #ifdef COAST
        float warmth=1.-smoothstep(.132,.67,abs(rest.y-.967));
        vec3 N=normalize(n);
        float sun=max(0.,dot(N,normalize(vec3(.578,.719,.432))));
        float glint=pow(max(0.,dot(N,normalize(normalize(cameraPosition-point)+sunward))),31.);
        color*=mix(vec3(1.),vec3(1.,.936,.915),warmth*.48);
        color+=vec3(1.,.814,.602)*(.018*sun+(.111+.159*coated*smoothstep(.15,.235,ax))*glint)*(1.-rain);
      #endif
    }
    float throatArea=zone<.5?smoothstep(.902,.943,rest.y/form.x)*(1.-smoothstep(.064,.105,abs(rest.x))):0.;
    if(throatArea>0.)color=mix(color,throat(skin),throatArea);
    color*=1.-effort.z*.146;
    float skinLight=zone<.5?.46:.154;
    #ifdef COAST
      // Separate the overlapping limbs with a cooler cel shadow on
      // downward-facing surfaces, preserving the face / neck transition.
      if(zone<.5){
        float occlusion=1.-smoothstep(-.49,.27,normalize(n).y);
        color*=mix(vec3(1.),vec3(.963,.884,.891),occlusion*(1.-throatArea));
        skinLight=.267;
      }
    #endif
    if(zone<.5){
      float sideLight=1.-abs(dot(normalize(n),normalize(cameraPosition-point)));
      color+=vec3(.036,.012,.006)*sideLight*(1.-throatArea);
    }
    vec4 lit=lightInk(color,mix(skinLight,1.,throatArea));
    if(throatArea>0.)lit.rgb=mix(lit.rgb,distanceTint(localLight(color,point),length(cameraPosition-point)),throatArea);
    gl_FragColor=lit;
  }
`;
const headFragment=/* glsl */`
  ${common}
  uniform sampler2D portrait;
  uniform vec2 cell;
  uniform vec4 feature,mood;
  uniform vec2 grid;
  uniform float halfSpan,blink,speech,hairSample,complexion;
  uniform vec2 look;
  uniform vec3 hair;
  uniform vec4 effort;
  varying vec4 ink;
  varying float front;
  void main(){
    float part=floor(ink.w+.5);
    vec3 c=ink.rgb;
    if(part==1.&&gl_FrontFacing){
      float x=st.x-feature.x;
      float eye=st.y-feature.y;
      float lid=abs(x)-halfSpan;
      float mouth=st.y-feature.z;
      vec2 p=st;
      float corner=clamp(abs(x)*11.,0.,1.);
      float lips=(1.-smoothstep(.032,.063,abs(mouth)))*(1.-smoothstep(.07,.14,abs(x)));
      p.y+=lips*(mood.x-.17)*(corner*corner-.137)*.042;
      // Gaze and a fine eyelid line in cell space, independent of head turn.
      float nearEye=(1.-smoothstep(.026,.062,abs(eye)))*(1.-smoothstep(.036,.081,abs(lid)));
      p.x-=nearEye*look.x*.071;
      p.y+=nearEye*look.y*.061;
      p.y+=mood.y*.041*(1.-smoothstep(.019,.048,abs(eye+.079)))*(1.-smoothstep(.038,.13,abs(lid)));
      vec3 tex=texture2D(portrait,(cell+clamp(vec2(p.x,1.-p.y),.019,.981))/grid).rgb;
      // The highlight stays on the corneal bulge, just off the iris.
      vec2 glint=vec2((abs(p.x-feature.x)-halfSpan)+.011*sign(x),p.y-feature.y+.012);
      tex=mix(tex,vec3(1.,.986,.932),nearEye*(1.-smoothstep(.003,.007,length(glint)))*.63);
      tex*=vec3(1.,.987,.976)*(.961+.064*complexion);
      float span=grid.y<1.5?.11:grid.x<2.5?.084:.074;
      float height=grid.y<1.5?.064:grid.x<2.5?.058:mix(.055,.076,smoothstep(.115,.12,halfSpan));
      float lidArea=length(vec2(lid/span,eye/height));
      float fold=smoothstep(-.05,.12,eye+.04+.012*(1.-mood.z));
      // Sweep the eyelid over the painted iris instead of showing both
      // an open and a closed eye halfway through a blink.
      float motion=clamp(blink+.099*mood.z,0.,1.);
      float lineY=mix(-height,.013,motion)+lid*lid*mix(2.81,-3.331,motion);
      float orbit=1.-smoothstep(.946,1.29,lidArea);
      float closure=orbit*smoothstep(.013,.128,motion)*max(smoothstep(.701,.988,motion),
        1.-smoothstep(lineY-.004,lineY+.004,eye));
      tex=mix(tex,c*mix(vec3(.91,.842,.793),vec3(1.023,.988,.973),fold),closure);
      tex=mix(tex,vec3(.151,.092,.118),orbit*smoothstep(.053,.201,motion)*
        (1.-smoothstep(.0016,.0067,abs(eye-lineY)))*(1.-smoothstep(.77*span,span,abs(lid))));
      float open=clamp(speech,0.,1.);
      // Replace the painted lip seam where the mouth opens so that speech
      // cannot leave a second line of lips underneath the moving one.
      float spoken=smoothstep(.07,.45,open);
      float erase=(1.-smoothstep(.053,.097,abs(x)))*(1.-smoothstep(.017,.046,abs(mouth)));
      tex=mix(tex,c*vec3(.98,.916,.888),spoken*erase);
      float gap=length(vec2(x/.061,(mouth-.004+min(.012,x*x*2.16))/(open*.034+.001)));
      tex=mix(tex,vec3(.433,.107,.172),smoothstep(.07,.21,open)*(1.-smoothstep(.863,1.022,gap)));
      // Use only the portrait interior. Keep the printed jaw, ears and
      // background off the real temples even on a broad square head.
      float eyeBand=smoothstep(.045,.08,rest.y)*(1.-smoothstep(.114,.151,rest.y));
      float width=mix(.255,.653,smoothstep(-.009,.034,rest.y))+.299*eyeBand;
      float edge=feature.w*width;
      float side=smoothstep(.058,.088,rest.z)*(1.-smoothstep(edge-.041,edge,abs(x)));
      float face=side*smoothstep(.38,.68,front)*smoothstep(-.008,.012,rest.y)
                     *(1.-smoothstep(.12,.149,rest.y));
      // Restore the skin tone of the mesh between painted features.
      // This keeps the side of a cheek continuous with the temple.
      float features=max(nearEye,1.-smoothstep(.027,.083,abs(mouth)));
      float tint=smoothstep(.24,.69,dot(tex,vec3(.299,.587,.114)))*(1.-features);
      c=mix(c,mix(tex,c,.37*tint),face);
      // Keep the shadow under the nose local, even under backlighting.
      float noseShadow=length(vec2(rest.x/.012,(rest.y-.046)/.004));
      c*=mix(vec3(1.),vec3(.928,.821,.805),face*(1.-smoothstep(.34,1.22,noseShadow)));
      float jaw=smoothstep(-.012,.049,rest.y);
      c*=mix(vec3(.957,.88,.879),vec3(1.),jaw);
      float brow=smoothstep(.101,.141,rest.y);
      c*=mix(vec3(1.),vec3(.941,.877,.867),brow);
      float blush=exp(-233.*((abs(x)-.125)*(abs(x)-.125)+(eye-.077)*(eye-.077)));
      c+=vec3(.052,-.031,-.028)*(.51+effort.x)*blush;
      gl_FragColor=lightInk(c,.454+.181*face);
      return;
    }else if(part>=3.&&part<6.){
      vec3 sampleHair=swatch(locks,hairSample,vec2(st.x,1.-st.y));
      c=mix(mix(c,sampleHair,.534),hair,hairSample>6.5?.034:.134);
      float sheen=exp(-pow(abs(rest.y-.155)*49.,2.))*smoothstep(-.17,.72,normalize(n).z);
      c+=vec3(.052,.043,.039)*sheen;
      c*=.892+.116*smoothstep(.014,.143,rest.y);
    }else if(part==6.){
      c*=.827+.28*cloth(0.,st).g;
    }
    if(part==7.){
      c=throat(c)*(1.-effort.z*.146);
      gl_FragColor=vec4(distanceTint(localLight(c,point),length(cameraPosition-point)),1.);
      return;
    }
    gl_FragColor=lightInk(c,part<3.?.614:.137);
  }
`;
const rgb=(hex:number|string)=>{
  const h=typeof hex==="string"?parseInt(hex.replace("#",""),16):hex;
  return new T.Vector3((h>>16)/255,((h>>8)&255)/255,(h&255)/255);
};
let tail:T.BufferGeometry|undefined,braid:T.BufferGeometry|undefined;
export function figure(source:T.Group,art:Palette,look:ResidentAppearance,face:number,type:string,visitor?:Visitor,uniform?:Uniform,athlete=false,featured=athlete){
  const root=clone(source);
  const jaw=jawProfile(face,look,featured);
  const body=root.getObjectByName("Citizen") as T.SkinnedMesh;
  const low=root.getObjectByName("Distant") as T.SkinnedMesh;
  low.removeFromParent();
  fitCuffs(low);
  const full=body.geometry;
  const bones=body.skeleton;
  const head=bones.getBoneByName("Head")!,hips=bones.getBoneByName("Hips")!;
  const right=bones.getBoneByName("RightHand")!,left=bones.getBoneByName("LeftHand")!;
  const knuckle=bones.getBoneByName("RightHandMiddle1")!;
  const motion=visitor?fabricMotion(body,visitor):undefined;
  hips.updateWorldMatrix(true,false);
  const rest=hips.matrixWorld.clone().multiply(bones.boneInverses[bones.bones.indexOf(hips)]).multiply(body.bindMatrix);
  garmentZones(full,rest,hips.position.y);
  garmentZones(low.geometry,rest,hips.position.y);
  const response=skinResponse(look.seed,athlete);
  const speech={value:0},emotions=expression(look.seed);
  const gait=createGait(body,look.seed,speech,motion?.sway);
  const vision=eyeFrame(body,head,{origin:new T.Vector3(0,eyeY,eyeZ),span:spacing});
  const suit=uniform==="quay"?20:uniform?21:0;
  const role={value:suit};
  const pattern=athlete||visitor?0:look.pattern===2?6:look.pattern===3?8:look.pattern?2:0;

  const color=rgb(look.outfit),trim=rgb(look.accent);
  if(!athlete&&!visitor&&!featured){
    color.lerp(rgb(0xffeee5),.148);
    trim.lerp(rgb(0x293452),.574);
    // Maintain a legible distinction between skin and a skin-coloured tee.
    if(color.distanceTo(rgb(skinTones[face]))<.354)color.lerp(rgb(look.seed%2?0x627691:0x884169),.664);
  }
  const a=bones.getBoneByName("LeftFoot")!.getWorldPosition(new T.Vector3());
  const b=bones.getBoneByName("RightFoot")!.getWorldPosition(new T.Vector3());
  const ankle={value:new T.Vector4(a.x,a.z,b.x,b.z)};
  const form={value:new T.Vector2(head.getWorldPosition(new T.Vector3()).y,hips.position.y)};
  const collar={value:new T.Matrix4()},neutral=head.matrix.clone(),neckFrame={value:new T.Matrix4()};
  const coated={value:0};
  const thread=new T.ShaderMaterial({vertexShader:bodyVertex,fragmentShader:bodyFragment,uniforms:{
    ...art.u,effort:{value:response.state},uBind:{value:rest},uLag:{value:motion?.offset??new T.Vector4()},uForm:{value:motion?.shape??new T.Vector3()},
    fromRest:{value:new T.Matrix3().setFromMatrix4(rest).invert()},fullness:{value:featured?0:fullness(look)},coated,neckFrame,ankle,form,jacket:{value:Number(type==="broker")},trousers:{value:Number(type==="artist"||type==="fern"||type==="broker")},role,athlete:{value:featured&&athlete?face===0?1:2:0},variation:{value:look.complexion},skin:{value:rgb(skinTones[face])},dye:{value:color},trim:{value:trim},pattern:{value:pattern},
  },defines:visitor?{COAST:face-31}:{},side:T.DoubleSide,toneMapped:false});
  body.material=thread;
  body.frustumCulled=false;
  const [cx,eyes,lips,,half,span]=landmarks(face,featured);
  const grid=featured||face>=32?2:4;
  const portrait=new T.ShaderMaterial({vertexShader:headVertex,fragmentShader:headFragment,uniforms:{
    ...art.u,neckFrame,collar,effort:{value:response.state},portrait:featured?art.u.players:face>=32?art.u.coastFaces:face<16?art.u.portraits:art.u.neighbors,
    hairSample:{value:hairCells[face]},complexion:{value:look.complexion},
    grid:{value:new T.Vector2(grid,featured?1:grid)},cell:{value:featured?new T.Vector2(face===4?1:0,0):new T.Vector2(face%grid,grid-1-Math.floor(face/grid)%grid)},feature:{value:new T.Vector4(cx,eyes,lips,half)},
    halfSpan:{value:span},mood:{value:emotions.values},blink:emotions.blink,speech,look:{value:emotions.eyes},hair:{value:rgb(look.hair)}
  },side:T.DoubleSide,toneMapped:false});
  const hat:Headwear=uniform==="quay"?"hardhat":uniform?"captain":athlete&&type==="mei"?"visor":"none";
  const skull=new T.Mesh(sculpt(face,hat,false,jaw,featured),portrait);
  skull.name="Illustrated head";
  body.onBeforeRender=skull.onBeforeRender=()=>{
    neckFrame.value.copy(head.matrixWorld).invert();
    collar.value.copy(head.matrix).invert().multiply(neutral);
  };
  head.add(skull);
  const pillow=pillowContact(body,skull.geometry);
  const shadow=silhouette(root,low,head,art);
  const bands:T.Mesh[]=[];
  if(athlete){
    // Anchor wrist tape to the actual forearm axis. It moves with the
    // forearm, leaving the hand free to turn the racket or take the ball.
    for(const side of ["Left","Right"]){
      const joint=bones.getBoneByName(side+"ForeArm")!;
      const wrist=bones.getBoneByName(side+"Hand")!;
      const at=(u:number):Point=>wrist.position.clone().multiplyScalar(u).toArray();
      const band=new Forms();
      band.tube(at(.678),at(.898),.0391,0xfffcf4,.034,14,S.Fabric);
      const edge=face===0?0xb68fbe:0x18535d;
      for(const u of [.696,.846])band.tube(at(u),at(u+.024),u<.8?.03962:.0361,edge,u<.8?.03929:.03586,14,S.Paint,false);
      const accessory=band.mesh(art.solid,"网球护腕");
      bands.push(accessory);
      joint.add(accessory);
    }
  }
  const tie=face===0||face===32||face===34?tieMotion(head):undefined;
  const pony=tie?new T.Mesh(face===34?(braid??=ponytail(true)):(tail??=ponytail()),portrait):undefined;
  if(pony){
    pony.position.set(0,face===34?.066:face===32?.112:.157,face===0?-.077:-.084);
    head.add(pony);
  }
  const kid=[10,11,14,15].includes(face);
  // The crown is .233 m above the joint for a .247 m tall unscaled head.
  const size=kid?1.035:T.MathUtils.clamp(form.value.x/(7.52*.247-.233),.84,.966);
  head.scale.set(look.headWidth*size*.944,look.headHeight*size,size);
  const build=kid?.877:1;
  root.scale.set(look.width*build,look.height,athlete?1:build*(.969+.006*((look.seed>>>15)%12)));
  root.updateMatrixWorld(true);
  const headY=head.getWorldPosition(new T.Vector3()).y+eyeY*root.scale.y*head.scale.y;
  function animate(d2:number,time:number,dt:number,speed:number,duty:Duty="everyday"){
    const near=d2<630;
    role.value=suit||(duty==="office"?11:duty==="case"?12:cutNumber[duty]);
    body.geometry=d2<10?closeBody(full,rest):near?full:low.geometry;
    const workHat=hat!=="none"?hat:duty==="site"?"hardhat":duty==="garden"?"garden":
      duty==="kitchen"?"kitchen":duty==="skipper"?"captain":"none";
    skull.geometry=sculpt(face,workHat,!near,jaw,featured);
    for(const band of bands)band.visible=near;
    motion?.update(dt);
    if(pony&&tie){
      tie.advance(dt,d2);
      pony.visible=near;
      pony.rotation.x=.08+Math.min(.32,speed*.101)-.364*tie.bend.z;
      pony.rotation.z=-.34*head.rotation.y+.428*tie.bend.x;
    }
  }
  function dispose(){
    thread.dispose();portrait.dispose();shadow.dispose();
    for(const band of bands)band.geometry.dispose();
    bones.dispose();
    if(low.skeleton!==bones)low.skeleton.dispose();
  }
  return {root,coated,body,head,hips,left,right,knuckle,gait,speech,vision,emotions,animate,headY,dispose,pillow,response,shadow};
}
export type Figure=ReturnType<typeof figure>;
