// Original three-ink screen prints for the island's leisure wear.
// RGB are spot-colour masks. The shirt picks the inks, including the
// contrast of the lettering, under the same lighting as the fabric.
import sharp from "sharp";

const accent="#f00",paper="#0f0",ink="#00f";
const disc=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const path=(d,c)=>`<path d="${d}" fill="${c}"/>`;
const line=(d,w,c)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const loop=(x,y,r,w,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke-width="${w}" stroke="${c}"/>`;
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join("");
const type=(s,x,y,size,c,gap=2)=>`<text x="${x}" y="${y}" font-size="${size}" font-weight="bold" letter-spacing="${gap}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" fill="${c}" text-anchor="middle">${s}</text>`;
const gull=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})">${path("M-20 -6 Q-8 -8 0 -1 Q8 -9 20 -7 Q6 -4 0 4 Q-7 -4 -20 -6",paper)}</g>`;
const ripples=(x,y,n,s=1)=>`<g transform="translate(${x} ${y}) scale(${s})">${repeat(n,i=>line(`M${-86+i*7} ${12*i} q13 -6 27 0 t27 0 t27 0 t27 0 t27 0 t27 0`,4, i===1?accent:paper))}</g>`;
const prints=[
  // Last light on the causeway.
  disc(132,109,68,accent)+
  repeat(5,i=>line(`M52 ${110+i*13}h160`,1.8+i*1.9,"black"))+
  path("M25 149 L80 115 L116 129 L174 88 L239 149Z",ink)+
  path("M53 143 L81 122 L89 126 L84 128 L147 141 L159 131 L187 140 L198 131 L210 142 L175 98 L160 118 L164 117 L134 132 L130 136 L115 134 L139 122 L174 92 L235 149 L30 149Z",paper)+
  line("M31 158H233 M53 167H198 M98 176H160",4,paper)+gull(71,76,.69)+gull(47,87,.37)+type("WEST BAY",132,213,27,paper,3),
  // Whale tail.
  path("M27 77 Q76 69 127 126 Q171 72 235 68 Q214 111 175 117 Q137 125 139 157 L110 157 Q110 132 77 123 Q41 112 27 77",paper)+
  path("M196 94 Q173 112 160 111 Q146 112 132 131 Q145 106 196 94 M51 91 Q85 115 109 115 Q90 104 83 101Z",ink)+
  disc(129,66,18,accent)+ripples(130,160,3,.9)+type("SOUNDINGS",133,213,17,paper,3),
  // Harbor signal light.
  loop(132,121,82,4,paper)+disc(132,121,74,ink)+
  path("M118 94H146L155 166H109Z M113 87V80H151V87Z",paper)+
  path("M114 128L149 111L151 131L111 150Z M111 75L132 58L153 75Z",accent)+
  path("M52 79L118 81V88L52 103Z M211 79L146 81V88L211 103Z",paper)+
  line("M76 168H181 M88 178H163",4,paper)+gull(178,117,.78)+type("PIER  04",132,230,18,paper,4),
  // Crossed rackets, a ball and an arc.
  [-1,1].map(s=>`<g transform="translate(132 150) rotate(${s*37})"><ellipse cy="-61" rx="29" ry="42" stroke="${paper}" stroke-width="6" fill="none"/>${line("M-19 -27 L0 12 L19 -27 M0 12V72",5,paper)}${line("M0 32V72",10,accent)}${repeat(5,i=>line(`M${i*8-16} -87v52 M-20 ${i*10-81}h40`,1.6,paper))}</g>`).join("")+
  disc(132,65,15,accent)+line("M118 59Q137 60 133 80",3,paper)+type("BAY CLUB",133,237,19,paper,3),
  // Old ferris wheel and promenade.
  disc(156,98,42,accent)+loop(132,119,77,3,paper)+loop(132,119,64,2,paper)+
  repeat(14,i=>`<g transform="rotate(${i*360/14} 132 119)">${line("M132 118V42",2,paper)}${disc(132,42,5.5,paper)}</g>`)+
  line("M85 208L132 119L179 208 M46 208H218",8,ink)+line("M85 208L132 119L179 208 M46 208H218",4,paper)+disc(132,119,11,accent),
  // Native fern.
  line("M91 212Q128 95 165 52",4,paper)+
  repeat(7,i=>`<g transform="translate(${100+i*8.6} ${187-i*19.6}) rotate(24) scale(${1.16-i*.092})">${path("M-1 0 Q-45 2 -62 -22 Q-21 -23 -1 0 M1 -6 Q16 -33 54 -36 Q40 -14 1 -6",i===5?accent:paper)}</g>`)+
  path("M148 75 Q156 34 190 21 Q181 58 148 75",paper),
  // Racing dinghies.
  path("M38 148H223L202 168H64Z",paper)+path("M64 142L154 36V142Z",accent)+
  path("M161 62Q200 106 202 141H161Z M138 73L86 134H97Z",paper)+
  line("M158 34V147 M81 179H178 M115 187H196",4,paper)+type("07",127,127,23,ink,1)+type("EDEN SAIL",133,218,20,paper,3),
  // Night service.
  loop(134,130,88,6,paper)+disc(134,130,60,ink)+disc(134,130,46,accent)+disc(134,130,18,paper)+
  line("M41 122 H82 L98 86 L117 160 L132 120 L141 137 L158 68 L174 131 H225",8,ink)+
  line("M41 122 H82 L98 86 L117 160 L132 120 L141 137 L158 68 L174 131 H225",4,paper)+type("FM",137,201,15,paper,4)
];

export async function printPlates(tile){
  return Promise.all(prints.map(async(s,i)=>{
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 264 264" width="1056" height="1056"><rect width="264" height="264" fill="black"/>${s}</svg>`;
    const input=await sharp(Buffer.from(svg)).resize(tile,tile).png().toBuffer();
    return {input,left:(i%2)*tile,top:Math.floor(i/2)*tile};
  }));
}
