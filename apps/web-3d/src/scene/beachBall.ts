import * as THREE from "three";

// The seams are slightly recessed into the vinyl. The undented skin remains
// on the collision sphere, so no extra clearance is needed on the sand.
export function vinylSphere(radius: number) {
  const n=96, m=40;
  const g=new THREE.SphereGeometry(radius,n,m);
  const {position:p, uv, normal}=g.attributes;
  const point=new THREE.Vector3();
  for(let j=0;j<=m;j++) {
    const v=1-j/m, phi=j*Math.PI/m;
    const rim=Math.abs(v-.5);
    for(let k=0;k<=n;k++) {
      const index=j*(n+1)+k;
      const slice=k%12/12;
      const u=(Math.floor(k/12)+slice-.053*Math.sin(2*Math.PI*slice))/8;
      const a=2*Math.PI*u;
      const seam = rim<=.4 ? .0068*Math.exp(-21*Math.min(slice,1-slice)) : 0;
      const r=radius*(1-seam-.0085*Math.exp(-115*Math.abs(rim-.4)));
      p.setXYZ(index,-r*Math.cos(a)*Math.sin(phi),r*Math.cos(phi),r*Math.sin(a)*Math.sin(phi));
      if (j>0 && j<m) uv.setX(index,u);
    }
  }
  g.computeVertexNormals();
  // Weld the two sides of the UV seam for specular highlights.
  for(let j=0;j<=m;j++) {
    const a=j*(n+1);
    if(j===0 || j===m) {
      for(let i=0;i<=n;i++)normal.setXYZ(a+i,0,j===0?1:-1,0);
    } else {
      point.fromBufferAttribute(normal,a).add(new THREE.Vector3().fromBufferAttribute(normal,a+n)).normalize();
      normal.setXYZ(a,...point.toArray());
      normal.setXYZ(a+n,...point.toArray());
    }
  }
  return g;
}

export function panelFinish(shader:THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader="varying vec2 vinyl;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
    #include <begin_vertex>
    vinyl=uv;
  `);
  shader.fragmentShader="varying vec2 vinyl;\n"+shader.fragmentShader.replace("#include <color_fragment>",/* glsl */ `
    #include <color_fragment>
    vec2 aa=max(vec2(.0001),fwidth(vinyl));
    float fold=vinyl.x*8.;
    float cap=abs(vinyl.y-.5)-.4;
    float intoPanel=fract(fold*.5)*2.-1.;
    float colour=smoothstep(0.,aa.x*4.,intoPanel)*(1.-smoothstep(1.-aa.x*4.,1.,intoPanel));
    colour*=1.-smoothstep(-aa.y*.5,aa.y*.5,cap);
    vec3 ivory=vec3(.906,.842,.74);
    diffuseColor.rgb=mix(ivory,diffuseColor.rgb,colour);
    float seam=abs(fract(fold+.5)-.5)*.125;
    float crease=(1.-smoothstep(0.,.002+aa.x,seam))*step(cap,0.);
    crease=max(crease,1.-smoothstep(0.,.003+aa.y,abs(cap)));
    diffuseColor.rgb*=1.-.25*crease*(1.-smoothstep(.003,.013,aa.y));
    // The recessed plug is offset from the pole to avoid the UV singularity.
    vec2 plug=(vinyl-vec2(.242,.939))*vec2(.38,1.);
    float d=length(plug);
    float px=max(.0001,fwidth(d));
    float collar=1.-smoothstep(.001,.002+px,abs(d-.016));
    diffuseColor.rgb*=1.-(.27*collar+.14*(1.-smoothstep(.0,.012,d)))*(1.-smoothstep(.004,.017,px));
  `);
}
