/**
 * Orbit · independent, deterministic SVG illustration for Starveil.
 * Rebuild with node paint.cjs. The only output is the sibling wall.svg.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path');
let seed=336901;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const F=n=>+n.toFixed(2),r=(a,b)=>F(a+(b-a)*rand()), pick=a=>a[Math.floor(rand()*a.length)];
const pi=Math.PI,deg=pi/180, co=Math.cos, si=Math.sin;
let svg=[],defs=[];
function put(s){svg.push(s)}
function def(s){defs.push(s)}
function ring(x,y,rx,ry,stroke,w,opacity,more=''){
  put(`<ellipse cx="${F(x)}" cy="${F(y)}" rx="${F(rx)}" ry="${F(ry)}" fill="none" stroke="${stroke}" stroke-width="${F(w)}" opacity="${F(opacity)}" ${more}/>`)
}
function circle(x,y,r,fill,opacity=1,more=''){
  put(`<circle cx="${F(x)}" cy="${F(y)}" r="${F(r)}" fill="${fill}" opacity="${F(opacity)}" ${more}/>`)
}
function line(d,color,w,opacity,more=''){
  put(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${F(w)}" opacity="${F(opacity)}" ${more}/>`)
}
const gradient=(id,kind,coords,colors)=>{
  def(`<${kind}Gradient id="${id}" ${coords}>${colors.map(([t,c,a=1])=>`<stop offset="${t}%" stop-color="#${c}" stop-opacity="${a}"/>`).join('')}</${kind}Gradient>`)
}
const rg=(id,colors,coords='')=>gradient(id,'radial',coords,colors);
const lg=(id,colors,coords='')=>gradient(id,'linear',coords,colors);
const url=id=>'url(#'+id+')';
const gold='#ffc387',copper='#f8a671',cream='#ffdbac',pink='#ea8791';
const p=(a,n)=>F(co(a)*n)+' '+F(si(a)*n);
function dial(x,y,rx,start,end,steps,col,opacity,major=10){
 let sets=['','','',''];
 for(let i=0;i<=steps;i++){
  const t=i/steps, a=(start+(end-start)*t)*deg, type=i%major===0?3:i%(major/2)===0?2:i%2===0?1:0;
  sets[type]+='M'+p(a,rx)+'L'+p(a,rx+[2.6,4.5,7.2,12][type]);
 }
 put(`<g transform="translate(${x} ${y})">`);
 sets.forEach((d,i)=>d&&line(d,col,[.6,.7,.85,1.05][i],opacity*[.52,.62,.82,1][i]));
 put('</g>')
}
function point(x,y,s,op=.8){
 put(`<g transform="translate(${x} ${y}) scale(${s})" opacity="${op}"><circle r="25" fill="url(#glow)"/><path fill="#ffe1b5" d="M-9 0Q-.65-.4 0-12Q.6-.4 9 0Q.6.45 0 12Q-.65.45-9 0"/><circle r="1.6" fill="#ffedcc"/></g>`)
}
function mark(x,y,k=1){
 put(`<g transform="translate(${F(x)} ${F(y)}) scale(${k})">`)
 ring(0,0,6,6,gold,.8,.76);circle(0,0,1.6,cream);
 line('M-12 0H-4M4 0H12M0-12V-4M0 4V12',gold,.65,.76);put('</g>')
}
function band(a,b,op,color){
 put(`<path fill-rule="evenodd" fill="${color}" opacity="${F(op)}" d="M${a} 0a${a} ${F(a*.255)} 0 1 0 ${-2*a} 0a${a} ${F(a*.255)} 0 1 0 ${2*a} 0M${b} 0a${b} ${F(b*.255)} 0 1 0 ${-2*b} 0a${b} ${F(b*.255)} 0 1 0 ${2*b} 0"/>`)
}
rg('glow',[[0,'ffcd78',.86],[11,'f98e54',.32],[37,'ef6842',.12],[100,'f36740',0]]);
rg('field',[[0,'120e20'],[48,'170f23'],[74,'26142c'],[100,'150d1e']], 'cx="48%" cy="42%" r="72%"');
rg('rose',[[0,'eb6b64',.39],[47,'bc3a64',.24],[75,'9c3361',.13],[100,'7a2e55',0]]);
rg('mist',[[0,'ac5066',.27],[52,'663461',.12],[100,'5d1f61',0]]);
rg('faint',[[0,'8a4d9c',.23],[100,'65266b',0]]);
lg('shade',[[0,'140f1d',.32],[18,'110c19',0],[31,'100c1a',.48],[53,'0e0b17',.6],[73,'150c1d',.45],[86,'260f28',0],[100,'1b0d21',.15]]);
lg('pathline',[[0,'b67289',.34],[11,'feb878',.72],[27,'ffb578',.85],[49,'cf6999',.1],[69,'de6e82',.26],[100,'ffbd7d',.94]]);
rg('halo',[[0,'e86948',.04],[48,'f28462',.14],[68,'f67656',.36],[74,'e96248',.24],[84,'d63c4d',.08],[100,'a73561',0]]);
rg('disk',[[0,'fff3ce'],[15,'ffc27f'],[47,'eb8063'],[71,'ac4460'],[100,'472141']],'cx="80%" cy="13%" r="80%"');
rg('dusk',[[0,'201323',.97],[45,'201326',.95],[63,'29152a',.92],[75,'31152c',.88],[82,'4d1b35',.78],[88,'7e2336',.53],[96,'ae3e3e',.1],[100,'b84746',0]],'cx="-15%" cy="73%" r="88%"');
rg('edge',[[0,'190e24',0],[84,'180d1d',0],[97,'3d192e',.22],[100,'120d22',.87]]);
lg('rim',[[0,'d75679',.04],[30,'f3846d',.05],[53,'ff745e',.52],[76,'fff0b1',.96],[100,'fffcda']], 'x1="0" x2="85%" y1="80%" y2="15%"');
lg('ringGold',[[0,'e57864',.72],[8,'ffc39e'],[17,'ce675c'],[30,'702b3c'],[49,'f48363'],[70,'ffcc81'],[88,'ffdc9c'],[100,'fffac8']]);
// The cast shadow is continuous across the far and near halves of each ring.
lg('penumbra',[[0,'575757'],[14,'484848'],[25,'505050'],[44,'727272'],[58,'a0a0a0'],[75,'dfdfdf'],[98,'ffffff']], 'gradientUnits="userSpaceOnUse" x1="-361" y1="-26" x2="-190" y2="62"');
def('<mask id="litRings" maskUnits="userSpaceOnUse" x="-500" y="-150" width="1000" height="300"><rect x="-500" y="-150" width="1000" height="300" fill="url(#penumbra)"/></mask>')
rg('moon',[[0,'ffdf9d'],[29,'f49c70'],[52,'a35058'],[73,'692f51'],[95,'261528'],[100,'200f25']],'cx="88%" cy="20%" r="81%"');
def(`<pattern id="dust" patternUnits="userSpaceOnUse" width="200" height="200"><rect width="200" height="200" filter="url(#noise)"/></pattern>
<filter id="noise" x="0" width="100%" y="0" height="100%"><feTurbulence baseFrequency=".76" numOctaves="3" stitchTiles="stitch" seed="25"/><feColorMatrix type="saturate" values="0"/></filter>
<filter id="swirl" x="-8%" y="-8%" width="116%" height="116%"><feTurbulence type="fractalNoise" baseFrequency=".014 .1" seed="44" numOctaves="2" result="wav"/><feDisplacementMap in="SourceGraphic" in2="wav" scale="14" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="smudge" x="-85%" y="-85%" width="270%" height="270%"><feGaussianBlur stdDeviation="6"/></filter>
<clipPath id="planet"><circle r="191"/></clipPath>
<clipPath id="near"><rect x="-530" y="-.4" width="1060" height="300"/></clipPath>
<clipPath id="far"><rect x="-530" y="-300" width="1060" height="300.4"/></clipPath>`);
put('<rect width="1920" height="1200" fill="url(#field)"/>');
for(const [x,y,w,h,a,g,o] of [[245,490,490,940,24,'faint',.92],[1500,200,880,650,-23,'mist',.93],[1523,554,630,353,-35,'rose',.56],[1750,331,720,186,-33,'rose',.98],[1685,387,696,91,-39,'rose',.72],[1260,987,907,171,-27,'mist',1],[402,880,925,170,-46,'rose',.71],[206,1051,570,302,-43,'mist',.86],[495,748,812,114,-47,'rose',.78],[927,567,622,427,-15,'mist',.53],[1819,1126,633,800,0,'faint',.7]]){
 put(`<ellipse transform="translate(${x} ${y}) rotate(${a})" rx="${w}" ry="${h}" fill="url(#${g})" opacity="${o}"/>`)
}
for(const [cx,cy,a] of [[437,842,-43],[1714,343,-33]]){
  put(`<g transform="translate(${cx} ${cy}) rotate(${a})">`);
  for(let i=0;i<68;i++){
    const x=r(-490,490),y=r(-76,76)+co(x/63)*22
    put(`<ellipse transform="translate(${x} ${F(y)}) rotate(${r(-16,16)})" rx="${r(39,209)}" ry="${r(6,67)}" opacity="${r(.025,.178)}" fill="url(#${pick(['mist','rose','faint'])})"/>`)
  }
  put('</g>')
}
function stars(n,get){
 const buckets=Array.from({length:12},()=>[]);
 for(let i=0;i<n;i++){
  const [x,y]=get();
  if(x<0||x>1920||y<0||y>1200)continue
  const b=Math.floor(rand()*4),c=Math.floor(rand()**4*3)
  buckets[3*b+c].push('M'+F(x)+' '+F(y)+'h.01')
 }
 buckets.forEach((v,i)=>line(v.join(''),[gold,'#ffe6b8','#ffc3bd','#beb3ed'][Math.floor(i/3)],[.95,1.45,2.05][i%3], [.42,.59,.87][i%3],'stroke-linecap="round"'))
}
stars(2200,()=>[rand()*1920,rand()*1200]);
for(const [x,y,a] of [[437,842,-43],[1714,343,-33]]){
 stars(780,()=>{
  const xx=r(-670,650), yy=(rand()+rand()+rand()-1.5)*128+si(xx/74)*44
  return [x+co(a*deg)*xx-si(a*deg)*yy,y+si(a*deg)*xx+co(a*deg)*yy]
 })
}
put('<rect width="1920" height="1200" fill="url(#shade)"/>');
for(const [x,y,s] of [[89,231,.86],[445,179,1.28],[320,452,.75],[555,594,.56],[1520,131,.88],[1860,831,1.3],[1718,1116,1.18],[457,1039,1.01],[1508,737,.72],[950,103,.65],[1219,1081,.76],[116,701,.6],[1382,378,.46],[712,389,.5],[1299,935,.65],[520,372,.72],[1555,881,.6],[679,1068,.76],[393,489,.48],[368,94,.47]])point(x,y,s,(x>534&&x<1430)?.49:.8);
line('M-200 131Q893 37 2172 880M-123 160Q922 82 2204 891',url('pathline'),.61,.39)
line('M-279 1206Q503 994 1530 188T2271 367',url('pathline'),.74,.48)
line('M-200 459C96 1298 1100 1286 2020 268',url('pathline'),.8,.57)
line('M-70 495C307 1392 1144 1264 2056 330',url('pathline'),.58,.35,'stroke-dasharray="1 6"')
line('M805 1300Q1463 863 1921 1113',url('pathline'),.92,.56)
for(const [x,y,rx,ry,a,o] of [[209,791,418,361,-53,.33],[44,588,374,324,18,.25],[220,679,573,489,-24,.18],[220,679,589,500,-24,.24],[1880,-98,757,1028,-4,.33],[1651,-644,1070,1780,2,.23],[1712,-672,1070,1780,2,.27],[1670,426,433,433,0,.3],[1670,426,420,420,0,.29],[1670,426,424,424,0,.26],[1670,426,360,360,0,.33],[1670,426,327,327,0,.35],[1670,426,288,288,0,.48],[1670,426,242,242,0,.36],[1670,426,233,233,0,.31]]){
 ring(x,y,rx,ry,gold,.68,o,`transform="rotate(${a} ${x} ${y})"`)
}
dial(1670,426,422,42,181,120,gold,.48);
dial(1670,426,243,83,301,120,gold,.56);
dial(1670,426,328,102,196,50,gold,.48);
dial(1670,426,328,232,280,24,gold,.48,8);
for(const a of [110,146,222,291]){let t=a*deg;mark(1670+co(t)*288,426+si(t)*288,.82)}
for(const a of [64,92,139,185,227,243]){
 let t=a*deg,x=1670+co(t)*360,y=426+si(t)*360;
 ring(x,y,4,4,gold,.8,.75);circle(x,y,2,cream,.85);
}
function moon(x,y,R,a){
 put(`<g transform="translate(${F(x)} ${F(y)}) rotate(${a})">`)
 circle(0,0,R*1.5,url('halo'),.67);circle(0,0,R,url('moon'))
 circle(0,0,R,url('edge'),.49)
 ring(0,0,R,R,url('rim'),1,.84)
 put('</g>')
}
moon(1484,719,25,-9); moon(1416,230,9,18);moon(1794,805,7,-39);
moon(367,432,6,-40);moon(114,996,26,18)
mark(1425,996,1.13)
put('<g transform="translate(427 799) rotate(-20)">');
for(const [rr,op] of [[178,.31],[166,.52],[147,.24],[128,.55],[110,.31],[78,.26],[70,.57],[56,.48]])ring(0,0,rr,rr,gold,.66,op)
dial(0,0,166,0,360,120,gold,.68)
dial(0,0,78,66,264,64,gold,.52,8)
ring(0,0,194,57,gold,.77,.55)
ring(0,0,205,68,gold,.66,.4,'stroke-dasharray="1 5"')
ring(0,0,51,185,gold,.77,.47,'transform="rotate(50)"')
line('M-188 0H188M0-189V189M-122-122L122 122M-142 142L154-154',gold,.54,.38)
for(let i=0;i<8;i++){
 const a=pi*i/4
 circle(co(a)*128,si(a)*128,i%2?2:2.9,cream,.9)
 if(i%2===0)ring(co(a)*128,si(a)*128,6,6,gold,.7,.83)
}
moon(-62,-29,4,25)
moon(101,51,10,16)
moon(0,0,43,0)
put('<path d="M-7-42A43 43 0 0 1 28 32Q43-14-7-42" fill="#ffe4a9" opacity=".65"/>')
ring(0,0,46,46,gold,.62,.61)
point(0,-166,.7,1);point(136,92,.62,.58)
put('</g>');
put('<g transform="translate(1670 426) rotate(-23)">');
circle(0,0,304,url('halo'),.92)
const old=svg;svg=[]
for(const [a,b,op] of [[215,234,.48],[236,253,.7],[254,264,.96],[265,283,.93],[284,287,.92],[290,320,.99],[323,344,.92],[350,353,.87],[359,384,.84],[387,395,.67],[400,403,.55],[412,414,.5]])band(a,b,op,url('ringGold'));
for(let i=0;i<177;i++){
 const rr=r(208,415);
 if(rr>344&&rr<359)continue;
 ring(0,0,rr,rr*.255,pick(['#4d132f','#401932','#913140','#ffc898','#ffd294','#ff9483','#ffdfbb']),r(.34,1.73),r(.23,.79))
}
for(let i=0;i<11;i++){
 const rr=421+i*4;
 ring(0,0,rr,rr*.255,gold,r(.45,1.1),r(.12,.56),i%3?'':'stroke-dasharray=".6 2"')
}
def('<g id="rings">'+svg.join('')+'</g>');svg=old
put('<g clip-path="url(#far)" mask="url(#litRings)"><use href="#rings"/></g>')
circle(0,0,191,url('disk'))
put('<g clip-path="url(#planet)">')
const belt=(y,h,color,o=.4)=>{
 let w=F(27+(.16*y)),x0=F(-y*.25)
 put(`<path d="M-230 ${y}Q${x0} ${F(y+w*2)} 230 ${y}v${h}Q${x0} ${F(y+w*2+h)}-230 ${F(y+h)}Z" fill="${color}" opacity="${o}"/>`)
}
for(const [y,h,col,opacity] of [[-190,32,'#ffc47d',.6],[-140,36,'#ffcc7c',.31],[-113,31,'#f78566',.49],[-80,20,'#c13e46',.47],[-59,36,'#ffb270',.74],[-14,30,'#a2344f',.46],[1,27,'#813756',.53],[30,33,'#ffd380',.5],[80,17,'#f2916b',.66],[104,39,'#ff9986',.48]])belt(y,h,col,opacity)
put('<g filter="url(#swirl)">')
const clouds=['#ffcc89','#ffc682','#f97c50','#f69266','#ffab80','#ffae67','#ffdda2','#fc805e','#8f3350','#671639','#7f2350']
for(let i=0;i<250;i++)belt(r(-206,194),r(.33,7.35),pick(clouds),r(.06,.36))
put('</g>')
for(let i=0;i<170;i++){
 const y=r(-202,188),w=r(50,63)+y*.3
 line(`M-210 ${y} Q${r(-23,20)} ${F(y+w)} 210 ${y}`,pick(clouds),r(.25,1.5),r(.08,.41))
}
// Encircling jet streams and ovoid storm. The arc is foreshortened toward the limb.
put('<g transform="translate(95 -36) rotate(-7)">')
for (let i=0;i<13;i++){
  let w=36-i*2.6, h=F(w*.24)
  const color=i%3===0?'#ffefb9':i%3===1?'#d5644d':'#ffae73'
  ring(-i*.55,0,w,h,color,.85,.44)
}
line("M-135-5Q-52 7-26 1Q6-9 30-6Q52-2 72-12","#ffcf91",1,.66)
line("M-179 2Q-70 3-25 8C7 11 29 9 76 1","#ffde95",1.2,.46)
put('</g>')
circle(0,0,191,url('dusk'))
circle(0,0,191,url('edge'),.83)
for(const [y,h,o] of [[-30,2,.33],[-26,1,.39],[-22,6,.23],[-14,9,.37],[-3,1,.36],[1,3,.27]])belt(y,h,'#351326',o);
put('<rect x="-200" y="-200" width="400" height="400" fill="url(#dust)" opacity=".16"/>')
put('</g>')
ring(0,0,191,191,url('rim'),1.75,.98)
line('M-76-175A191 191 0 0 1 186-43','#ffd78e',3.1,.6,'filter="url(#smudge)"')
line('M-53-183A191 191 0 0 1 185-47','#ffd693',1.5,.94)
put('<g clip-path="url(#near)" mask="url(#litRings)"><use href="#rings"/></g>')
point(108,-157,1.21,.8)
point(-276,63,.84,.54)
put('</g>')
// Soften chart lines behind the reading column.
lg('quiet',[[0,'140f1d',0],[24,'110c19',0],[29,'100c1a',.46],[35,'100c1a',.33],[49,'160f21',.32],[63,'150c1d',.33],[68,'180d1d',.53],[71,'1a0d1f',.56],[76,'1c0e23',.59],[81,'260f28',0],[100,'1b0d21',0]]);
put('<rect width="1920" height="1200" fill="url(#quiet)"/>')
put('<rect width="1920" height="1200" fill="url(#dust)" opacity=".061"/>');
const image=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1200" width="1920" height="1200"><defs>${defs.join('')}</defs>${svg.join('')}</svg>`;
fs.writeFileSync(path.join(__dirname,'wall.svg'),image,'utf8');
console.log(image.length+' SVG characters');
