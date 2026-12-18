// _KIT encodes the geodesic distance to the cut edge, collar, waist
// and freedom of the cloth. The same rest coordinates are used in the
// vertex and pixel stages so wrinkles travel with the cloth under IK.
export const sportswear=/* glsl */`
  uniform vec3 uDrape;
  varying vec4 vKit;
  float ridge(float x,float width){
    float q=x/width;
    return exp(-q*q);
  }
`;

export const wind=/* glsl */`
  if(uv.x>=.5&&uv.y<.666667){
    float side=sign(position.x);
    float wind=uDrape.x*side+.146*uDrape.y;
    float response=sin(33.*position.x+7.*position.z+wind)*.42+.381;
    transformed+=normal*vKit.w*(.0042*response*wind+.0011*uDrape.y);
  }
`;

// A pair of coverstitch rows at the cuffs and trouser hems. Screen
// derivatives blend the individual threads into the edge as it recedes.
export const jersey=/* glsl */`
  {
  float shorts=step(.3333333,vMapUv.y);
  vec3 dyeBody=mix(uOutfit,uAccent,shorts);
  vec2 uvFit=vMapUv*vec2(149.,461.);
  float heather=texture2D(uDermis,uvFit*.092).b-.5;
  float marl=texture2D(uDermis,uvFit*.023).r-.5;
  float d=vKit.x*.12;
  float pixel=min(.011,fwidth(d));
  float binding=1.-smoothstep(.015-.5*pixel,.016+.5*pixel,d);
  float hemWidth=.0018+pixel*.63;
  float ridgeLine=ridge(d-.016,hemWidth);
  float row=(ridge(d-.012,.00058+pixel*.36)+ridge(d-.015,.00049+pixel*.36))*(1.-smoothstep(.001,.005,pixel));
  float travel=dot(vRest.xz,vec2(1588.,-1837.));
  float stitch=row*(.68+.32*cos(travel)*(1.-smoothstep(1.,3.6,fwidth(travel))));
  float welt=.23*vKit.y+.37*vKit.z;
  float ribbing=cos(vRest.x*354.+9.2*vRest.y+3.1*sin(vRest.z*44.));
  float rib=(.161*vKit.z+.123*vKit.y)*ribbing*(1.-smoothstep(1.33,4.62,fwidth(vRest.x)*354.));

  // Diagonal drag lines radiating from each side seam and shorter
  // compression folds where the jersey is gathered at the waistband.
  float X=vRest.x,Y=vRest.y,Z=vRest.z;
  float a=abs(X),side=sign(X);
  float pinch=Y-.061*side*uDrape.x*(a+.09)+.012*sin(28.*X+.387+Y*3.);
  float height=pinch+.043*cos(15.*X-4.21*Y)+.163*X;
  float left=ridge(X-.137,.119);
  float right=ridge(X+.168,.134);
  float front=smoothstep(-.094,.024,Z);
  float tension=(1.-shorts)*(1.-vKit.y)*smoothstep(.064,.163,Y)*(1.-smoothstep(.26,.5,Y));
  float h1=ridge(height-.261,.016)-.68*ridge(height-.243,.014);
  float h2=ridge(height-.216-.24*X,.011)-.65*ridge(height-.201-.24*X,.01);
  float h3=ridge(pinch-.265+.431*X,.013)-.51*ridge(pinch-.251+.431*X,.012);
  float gathered=sin(139.*X+3.*sin(Y*13.7-3.4*X)+.49*side*uDrape.x);
  float folds=tension*(left*(.84*h1+.61*h3)+right*(h2+.53*h1)+.225*gathered*ridge(Y-.162,.064));
  float legFold=shorts*ridge(a-.163,.115)*(1.-vKit.z)*ridge(Y+.129,.119)*
    (.334*gathered+.274*sin(163.*Y+15.21*X+side*1.4));
  folds+=legFold+tension*.093*sin(pinch*127.+13.*X);
  // Tonal embroidery at the heart, aligned with the athlete's cap.
  vec2 badge=(vRest.xy-vec2(.094,.484+uDrape.z*.012))*vec2(1.,.98);
  badge.x-=.41*badge.y;
  float mark=(1.-smoothstep(.00119,.00247,abs(abs(badge.x)-.0057))+
    1.-smoothstep(.00118,.00243,abs(badge.x)))*
    (1.-smoothstep(.0051,.0079,abs(badge.y-.34*badge.x)))*front*(1.-shorts);
  float edgeShade=welt+.067*binding+.16*ridgeLine;
  float value=.238+.642*lightness+.346*heather+.142*marl;
  diffuseColor.rgb=dyeBody*max(.065,value*(1.-edgeShade+.137*folds+rib+.272*stitch));
  diffuseColor.rgb=mix(diffuseColor.rgb,sqrt(max(dyeBody,vec3(.003))),.601*mark);
  float damp=smoothstep(.355,.588,Y)*ridge(X,.114)*(1.-shorts)*(.61+.39*front);
  diffuseColor.rgb*=1.-damp*.104;
  jerseyHeight=(.00385*folds+.00123*binding-.00065*ridgeLine+.00048*stitch+
    .00095*rib+.00032*mark)*(1.-smoothstep(3.36,8.,length(vViewPosition)));
  }
`;

export const tensionNormal=/* glsl */`
  if(clothLayer){
    vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
    vec3 across=cross(dv,normal),along=cross(normal,du);
    float det=dot(du,across);
    vec3 grad=sign(det)*(dFdx(jerseyHeight)*across+dFdy(jerseyHeight)*along)/max(1.e-10,abs(det));
    normal=normalize(normal-grad*min(1.,.48/max(1.e-6,length(grad))));
  }
`;
