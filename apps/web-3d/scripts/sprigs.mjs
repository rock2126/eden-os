// Original four botanical studies. Run with node scripts/sprigs.mjs.
// Each branch starts at the bottom centre of a 512px square.
import sharp from "sharp";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";

let seed=58712;
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
const svg=['<svg width="2048" height="2048" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">'];
const color=(rgb,s)=>"rgb("+rgb.map(c=>Math.max(0,Math.min(255,Math.round(c*s)))).join(",")+")";
function blossom(x,y,size,tint){
  svg.push(`<g transform="translate(${x},${y}) rotate(${360*rand()}) scale(${size},${size*(.54+.46*rand())})">`);
  for(let i=0;i<5;i++) {
    svg.push(`<g transform="rotate(${72*i})">
      <path d="M0,0 C-2,-16 -18,-20 -13,-33 C-12,-43 11,-48 17,-37 Q21,-26 0,0" fill="${color(tint,.78+.28*rand())}"/>
      <path d="M0,-2 Q-13,-29 -3,-42 Q-4,-23 0,-2" fill="#fff6d6" opacity=".36"/>
      <path d="M0,-2 Q-5,-16 6,-28 Q2,-19 0,-2" fill="#a01b24" opacity=".28"/>
      <circle cx="0" cy="-6.2" r="5" fill="#fbad22"/></g>`);
  }
  svg.push('<circle r="4.2" fill="#ffd76a"/></g>');
}
function leaf(x,y,length,width,tilt,tint) {
  svg.push(`<g transform="translate(${x},${y}) rotate(${tilt}) scale(${width/36},${length/112})">
    <path d="M0,0 Q-2,-7 -9,-11 C-42,-43 -19,-71 2,-112 Q6,-51 0,0Z" fill="${color(tint,.67)}"/>
    <path d="M0,0 C27,-17 24,-62 2,-112 Q-5,-43 0,0Z" fill="${color(tint,1.06)}"/>
    <path d="M0,0 Q-3,-54 2,-106" fill="none" stroke="#eadb8c" opacity=".51" stroke-width="1.7"/>`);
  for(let i=0;i<7;i++){
    const y=-(i*10+12),edge=17.5*Math.sin(Math.PI*(i+1.6)/10);
    svg.push(`<path d="M0,${y} q-12,-6 ${-edge},-18 M0,${y} q12,-7 ${edge},-20" stroke="#d7e296" opacity=".3" fill="none" stroke-width=".91"/>`);
  }
  svg.push("</g>");
}
for(let tile=0;tile<4;tile++) {
  const x=tile%2*512,y=Math.floor(tile/2)*512;
  const gold=tile===1;
  svg.push(`<g transform="translate(${x},${y})">`);
  svg.push('<path d="M250,511 Q293,344 231,89 Q280,191 262,511Z" fill="#92805a"/>');
  for(let j=0;j<7;j++) {
    const side=j%2?1:-1;
    const x=264-j*3,y=447-j*46;
    const u=side*(144+rand()*38-3*j),v=91+rand()*13;
    const vein=j===6?.88:1;
    svg.push(`<path d="M${x},${y} q${u*.38},${-v*.9} ${u},${-v} q${-u*.51},5 ${-u},${v+8}" fill="#877849"/>`);
    for(let k=0;k<=7;k++) {
      const t=k/8;
      const a=x+u*t*(.78+.22*t), b=y-v*t*(1.73-.73*t);
      const len=(59+rand()*47)*(1-t*.47);
      const tint=gold?[141,168,63]:tile===0?[91,143,61]:[71,128,60];
      const pigment=tint.map((c,i)=>c*(.83+rand()*.28)*(.7+.054*j+.29*t)+(i===0?11:0));
      leaf(a,b,len,(33+rand()*22)*(1-.42*t),side*(k%2?112+29*rand():-13+54*rand()),pigment);
    }
    if(tile>=2 && j%2===0){
      const tipX=x+u*vein,tipY=y-v;
      const blossomTint=tile===2?[255,126,112]:[253,250,218];
      blossom(tipX-12,tipY+18,.64,blossomTint);
      blossom(tipX+22,tipY-8,.68,blossomTint);
      blossom(tipX-11,tipY-23,.81,blossomTint);
    }
  }
  for(let i=0;i<11;i++) {
    const y=219-i*12;
    leaf(243,y,67+rand()*21,41,(i%2?1:-1)*(74-i*4.6),gold?[147,175,77]:[92,143,69]);
  }
  if(tile>1)blossom(240,80,.88,tile===2?[255,137,110]:[249,242,215]);
  svg.push('</g>');
}
svg.push('</svg>');
await sharp(Buffer.from(svg.join(""))).resize(1024,1024).webp({quality:89,alphaQuality:95,smartSubsample:true})
  .toFile(resolve(dirname(fileURLToPath(import.meta.url)),"../public/materials/sprigs.webp"));
