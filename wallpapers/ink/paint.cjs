// Songyan. Run `node paint.cjs` to regenerate the standalone desktop artwork.
const fs = require("node:fs"), path = require("node:path");
let seed=42931;
function rand() { seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296 }
const range=(min,max)=>min+(max-min)*rand(), f=x=>+(x.toFixed(1)), n=x=>+(x.toFixed(3));
const point=(x,y)=>f(x)+' '+f(y);
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1200" viewBox="0 0 1920 1200">
<title>松烟</title>
<desc>层峦远淡，松下孤舟。飞鸟掠过薄云和朱日。</desc>
<defs>
<linearGradient id="paper" x2=".22" y2="1">
<stop stop-color="#f5ebd7"/><stop offset=".25" stop-color="#faf5e9"/><stop offset=".73" stop-color="#f8f5e9"/><stop offset="1" stop-color="#e6e8dc"/>
</linearGradient>
<radialGradient id="center"><stop stop-color="#fffdf7" /><stop offset="1" stop-color="#fffdf7" stop-opacity="0"/></radialGradient>
<radialGradient id="sunlight"><stop stop-color="#e8b279" stop-opacity=".34"/><stop offset=".74" stop-color="#efbf8c" stop-opacity=".08"/><stop offset="1" stop-color="#f7ceb4" stop-opacity="0"/></radialGradient>
<linearGradient id="sun" x2=".12" y2="1"><stop stop-color="#c65538"/><stop offset=".67" stop-color="#e48961"/><stop offset="1" stop-color="#e89765" stop-opacity=".37"/></linearGradient>
<linearGradient id="shore" x2="0" y2="1"><stop stop-color="#6d9894" stop-opacity=".02"/><stop offset="1" stop-color="#4c827c" stop-opacity=".24"/></linearGradient>
<linearGradient id="v" x2=".05" y2="1"><stop stop-color="white"/><stop stop-color="white" offset=".21"/><stop stop-color="white" offset="1" stop-opacity="0"/></linearGradient>
<linearGradient id="mist" x2="0" y2="1"><stop stop-color="#faf6e8" stop-opacity="0"/><stop offset=".56" stop-color="#faf6e8" stop-opacity=".94"/><stop offset="1" stop-color="#faf6e8" stop-opacity="0"/></linearGradient>
<linearGradient id="quiet"><stop stop-color="#fffaf2" stop-opacity="0"/><stop offset=".32" stop-color="#fffaf2" stop-opacity=".76"/><stop offset=".48" stop-color="#fffaf2" stop-opacity=".87"/><stop offset=".68" stop-color="#fffaf2" stop-opacity=".78"/><stop offset="1" stop-color="#fffaf2" stop-opacity="0"/></linearGradient>
<filter id="fiber" x="-1%" y="-1%" width="102%" height="102%" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency=".62 .86" numOctaves="3" seed="49" stitchTiles="stitch"/>
<feColorMatrix values="0 0 0 0 0.26   0 0 0 0 0.21   0 0 0 0 0.16    .7 .4 .5 0 -.58"/></filter>
<filter id="wash" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">
<feTurbulence baseFrequency=".011 .025" numOctaves="4" type="fractalNoise" seed="63" result="cloud"/>
<feDisplacementMap in="SourceGraphic" in2="cloud" scale="15" xChannelSelector="R" yChannelSelector="G"/></filter>
</defs>
<rect width="1920" height="1200" fill="url(#paper)"/>
<ellipse cx="883" cy="479" rx="924" ry="648" fill="url(#center)"/>
<circle cx="1622" cy="270" r="370" fill="url(#sunlight)"/>
<circle cx="1622" cy="270" r="68" fill="url(#sun)"/>
`;
function fill(d,color,op=1){svg+='<path fill="'+color+'" opacity="'+n(op)+'" d="'+d+'"/>\n'}
function line(d,color,width,op=1){svg+='<path fill="none" stroke="'+color+'" stroke-linecap="round" stroke-width="'+f(width)+'" opacity="'+n(op)+'" d="'+d+'"/>\n'}
function dot(x,y,r,c,o=1,ry=r){svg+='<ellipse cx="'+f(x)+'" cy="'+f(y)+'" rx="'+f(r)+'" ry="'+f(ry)+'" fill="'+c+'" opacity="'+n(o)+'"/>'}
function mist(x,y,w,h,opacity){svg+=`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" opacity="${opacity}" fill="url(#mist)"/>`}
// Fracture only the paths that describe mountain silhouettes.
function split(p,q,force,depth) {
  const [x,y]=p, [u,v]=q, length=Math.hypot(x-u,y-v);
  if(length<6||depth>8)return [p];
  const t=range(.3,.7), variation=range(-.75,1)*force;
  const k=[x+(u-x)*t+(y-v)*variation,y+(v-y)*t+(u-x)*variation];
  return split(p,k,force,depth+1).concat(split(k,q,force,depth+1));
}
function fracture(outline,amount=.14){
  const pts=[];
  for(let i=1;i<outline.length;i++)pts.push(...split(outline[i-1],outline[i],amount,0));
  pts.push(outline.at(-1));
  return pts;
}
const pathOf=points=>'M'+points.map(p=>point(...p)).join(' ');
let id=0;
function peaks(outline,base,color,op,degree=0,fade=true) {
  const pts=fracture(outline,.105+degree*.025);
  const original=pts.slice();
  const [left,right]=[pts[0],pts.at(-1)];
  if(left[0]>0 && left[1]<base) {
    const [x,y]=left;pts.unshift([x-104,base],[x-95,.43*y+.57*base],[x-52,.77*y+.23*base],[x-23,.85*y+.15*base],[x-13,.86*y+.14*base]);
  }
  if(right[0]<1920 && right[1]<base) {
    const [x,y]=right;pts.push([x+18,.88*y+.12*base],[x+26,.74*y+.26*base],[x+60,.62*y+.38*base],[x+72,.35*y+.65*base],[x+168,base]);
  }
  const top=Math.min(...pts.map(p=>p[1])), a=pts[0][0], b=pts.at(-1)[0];
  const d=pathOf(pts)+' L'+point(b,base)+' '+point(a,base)+'Z';
  const tag='mass'+ ++id;
  svg+=`<defs><clipPath id="${tag}"><path d="${d}"/></clipPath>
  <mask id="h${tag}" maskUnits="userSpaceOnUse" x="-100" y="0" width="2220" height="1500"><rect x="-100" y="${f(top-15)}" width="2220" height="${f(base-top+15)}" fill="url(#v)"/></mask></defs>
  <g opacity="${op}" ${fade?'mask="url(#h'+tag+')"':''}>`;
  fill(d,color);
  if(degree>0){
    svg+='<g clip-path="url(#'+tag+')">';
    const ink='#092f33', snow='#f7f4df';
    for(let i=0;i<original.length-4;i+=3) {
      const [x,y]=original[i], h=range(.24,.9)*(base-y), dir=x>960?-1:1;
      const dx=range(-.22,.5)*h*dir, width=range(8,68);
      let route=fracture([[x,y-5],[x+dx*.24,y+h*.17],[x+dx*.4,y+h*.48],[x+dx,y+h]],.085);
      const bright=rand()<.47, pigment=bright?snow:ink;
      route=route.filter((_,i)=>!(i%2)||i===route.length-1);
      const edge=route.map(([u,v],j)=>[u+dir*width*(1-j/route.length)*range(.65,1),v]).reverse();
      fill(pathOf(route.concat(edge))+'Z',pigment,range(.03,.12)*degree);
      if(rand()<.75) line(pathOf(route.filter((_,i)=>!(i%2))),pigment,range(.6,2.8),range(.12,.34)*degree);
    }
    svg+='</g>';
    for(let i=0;i<original.length-3;i+=3){
      const [x,y]=original[i];
      if(rand()>.76){
        for(let j=0;j<5;j++)dot(x+range(-10,11),y+range(-3,9),range(.6,3.5),ink,range(.12,.52),range(.5,2));
      }
    }
    line(pathOf(pts),ink,1.3,.14*degree);
  }
  svg+='</g>\n';
}
function wisp(x,y,width,h,op) {
  let w=width;
  fill('M'+point(x,y)+'q'+point(w*.17,-h*.35)+' '+point(w*.23,-h*.24)+'t'+point(w*.26,-h*.29)+'q'+point(w*.14,-h*.34)+' '+point(w*.51,-h*.47)+'q'+point(-w*.17,h*.22)+' '+point(-w*.33,h*.21)+'q'+point(-w*.1,h*.48)+' '+point(-w*.41,h*.56)+'Z','#f9f4e8',op);
}
function ripples(x,y,w,h,proportion,color='#507573') {
  let d='';
  for(let j=0;j<proportion;j++){
    const yy=range(-h,h),xx=range(-w,w)*Math.sqrt(1-(yy/h)**2),l=range(10,w*.36);
    d+='M'+point(x+xx,y+yy)+'q'+point(l/3,range(-2,0))+' '+point(l,range(-1,2))+'q'+point(-l*.36,range(.5,2.3))+' '+point(-l,0)+'Z';
  }
  fill(d,color,.25)
}
wisp(1410,302,420,33,.62);
wisp(1540,325,370,17,.81);
wisp(1198,297,537,30,.31);
svg+='<g filter="url(#wash)">';
peaks([[-50,369],[145,510],[224,497],[320,596],[416,563],[612,682],[800,745],[1165,687],[1331,599],[1436,513],[1481,518],[1570,398],[1611,416],[1688,352],[1774,415],[1910,297],[1980,302]],839,'#80a39d',.27);
peaks([[-75,395],[88,467],[190,552],[292,545],[357,619],[490,623],[648,720],[910,806],[1200,708],[1310,681],[1482,513],[1510,534],[1614,466],[1688,553],[1825,446],[1980,490]],845,'#6e9490',.36);
mist(1613,488,357,98,.58);
mist(394,602,430,105,.71);
peaks([[1170,775],[1348,705],[1440,627],[1527,565],[1577,584],[1655,501],[1683,476],[1720,490],[1783,378],[1820,345],[1851,369],[1863,430],[1884,443],[1917,391],[1990,451]],838,'#58827d',.61,.61);
peaks([[-85,301],[65,425],[140,440],[198,545],[250,524],[292,541],[328,606],[387,640],[410,681],[467,684],[580,768],[796,805]],830,'#527f7e',.55,.63);
mist(1667,672,431,115,.87);
mist(277,713,304,116,.89);
peaks([[1436,777],[1504,734],[1544,706],[1594,686],[1623,632],[1664,638],[1712,591],[1733,608],[1772,547],[1800,538],[1845,464],[1888,524],[1950,538]],920,'#3b6766',.73,.76);
peaks([[-70,502],[73,573],[127,687],[189,692],[220,667],[263,677],[288,705],[360,740],[426,761],[488,823]],899,'#365957',.71,.7);
mist(1653,801,414,91,.95);
mist(211,812,413,76,.91);
svg+='</g>';
fill('M-20 816 Q360 794 662 822 T1270 807 Q1670 807 1940 820 V1240 H-20Z','url(#shore)');
ripples(230,981,345,175,118);ripples(1727,958,322,149,111);ripples(1632,942,75,101,52,'#c59a64');
svg+='<rect x="305" y="0" width="1250" height="1200" fill="url(#quiet)"/>';

// Needles grow in fans from the tips of three or four gnarled limbs.
function fan(x,y,r,angle,tone){
  svg+='<g transform="translate('+point(x,y)+') rotate('+f(angle)+')">';
  let d='', highlights='';
  for(let j=0;j<27;j++){
    let a=range(-Math.PI*.57,Math.PI*.57),l=range(.36,1.05)*r, dx=Math.sin(a)*l,dy=-Math.cos(a)*l*range(.58,1.1), t=range(-.08,.11)*r;
    d+='M0 0Q'+point(dx*.6,dy*.7+t)+' '+point(dx,dy)+'Q'+point(dx*.63,dy*.76+t-.7)+' 0 1Z';
    if(j%9===0) highlights+='M0 0L'+point(dx,dy);
  }
  fill(d,tone,.89);
  line(highlights,'#eddbac',.5,.38);
  svg+='</g>'
}
function canopy(x,y,s,tone){
  const count=9;
  for(let j=0;j<count;j++){
    let a=(j-4)/4,dx=s*(a*42+range(-4,4)),dy=s*(a*a*15-10+range(-6,6));
    line('M'+point(x,y+10*s)+'q'+point(dx*.61,-6*s)+' '+point(dx,dy-10*s),tone,Math.max(.85,2.2*s),.95)
    fan(x+dx,y+dy,range(15,27)*s,a*35+range(-8,7),tone);
    dot(x+dx,y+dy-5*s,range(5,12)*s,tone,range(.43,.83),range(3,8)*s)
  }
}
function oldPine(x,y,scale,mirror,color,width=1,angle=0,style=0){
  svg+=`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${mirror*scale*width} ${scale})">`;
  const d='M-15 5 Q-3 -17 -12 -33 Q-17 -55 -46 -76 Q-64 -93 -65 -106 L-80 -124 Q-107 -141 -134 -139 Q-171 -135 -201 -166 L-198 -170 Q-166 -145 -136 -149 Q-101 -154 -86 -146 Q-104 -179 -98 -204 L-94 -239 L-87 -241 Q-92 -199 -83 -188 L-65 -199 L-61 -195 L-81 -181 Q-63 -148 -46 -140 Q-38 -143 -25 -149 Q-21 -164 -27 -186 L-23 -188 Q-12 -170 -17 -153 Q8 -157 40 -194 L42 -188 Q18 -154 -6 -149 L-35 -132 Q-54 -107 -35 -91 Q-10 -70 7 -49 L12 -62 L19 -66 L13 -46 Q29 -13 23 2Z';
  fill(d,color);
  line('M6 -1 Q21 -28 -11 -55 T-58 -116 Q-66 -137 -85 -169 L-92 -184 M-49 -96 Q-59 -119 -47 -135 L-56 -145 M-90 -143 Q-128 -154 -155 -146','#ceae79',2,.62);
  line('M-6 -44 Q14 -35 11 -12 M-12 -66 L-35 -86 M-68 -159 L-78 -178 M-146 -143 L-182 -154','#759080',2,.84);
  for(const [x1,y1,x2,y2,r] of [[-27,-64,33,-121,.95],[-117,-145,-156,-183,.63],[-160,-148,-235,-184,.91],[-192,-165,-207,-205,.71],[-89,-173,-144,-226,.75],[-95,-208,-74,-248,.64],[-86,-243,-109,-258,.97],[-63,-197,-26,-233,.88],[-20,-167,-11,-194,.78],[14,-167,74,-196,.84],[16,-168,87,-152,.65],[-43,-110,-107,-119,.61]]){
    if((style===1 && (x2===-207||x2===-26||x2===74))||(style===2&&(x2===-235||x2===87||x2===-11)))continue;
    line('M'+point(x1,y1)+'Q'+point(x1+(x2-x1)*.66,y1+1)+' '+point(x2,y2+8),color,4.1);
    line('M'+point((x1+x2)/2,y1+(y2-y1)*.25)+'l-11 -18 4 -10',color,2);
    canopy(x2,y2,r,color)
  }
  if(style===2) line('M-65 -196Q-54 -199 -49 -221T-36 -244M-51 -216 L-56 -231',color,3.4);
  for(let j=0;j<21;j++){
    const k=range(.08,.95);dot(-52*k+range(-11,0),-16-k*90,range(.7,3),'#d9c896',.56,1.4)
  }
  svg+='</g>'
}
function tuft(x,y,z,c){
  let d='';
  for(let a=0;a<9;a++){
    let u=range(-z,z),v=-range(z*.45,z*2.1)
    d+='M'+point(x,y)+'q'+point(u*.18,v*.75)+' '+point(u,v)+'q'+point(-u*.72,-v*.4)+' '+point(-u-.88,-v)+'Z'
  }
  fill(d,c,.87)
}
function raft(x,y,s){
  svg+=`<g transform="translate(${x} ${y}) scale(${s})">`;
  fill("M-69 -17 Q-18 4 67 -12 Q55 -3 39 0 Q-10 5 -51 -1 Q-63 -5 -69 -17Z",'#243e3c');
  line("M-64 -12Q-7 5 61 -9",'#dbb879',1.2);
  fill('M-25 -9 Q-27 -25 -11 -26 Q32 -25 31 -20 Q37 -17 38 -9Z','#52665b');
  fill('M-25 -8 Q-26 -27 -12 -25 Q-18 -20 -13 -8Z','#2b423f');
  for(let j=0;j<6;j++) line('M'+point(-13+j*8,-26+j*.4)+'q-7 6 -3 17','#d8b079',.94);
  line('M-36 -26 L-67 15 M-35 -25 L-26 -49','#574c34',1.6);
  fill('M-50 -10L-48 -18Q-44 -21 -44 -26L-39 -26L-35 -21L-31 -24L-32 -18L-38 -17L-37 -9Z','#9d4228');
  dot(-42,-29,3.1,'#273934');
  fill('M-52 -30 L-44 -35 L-32 -32 Q-40 -30 -52 -30Z','#203537');
  line('M-52 7Q9 11 35 6 M-9 12H45 M-69 4L-39 5 M-68 17L-42 16','#4b7069',1,.72);
  svg+='</g>'
}
function swallow(x,y,s,angle,shade){
  svg+=`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${s})">`;
  fill('M-19 -12 Q-3 -9 0 0 Q5 -6 18 -5 Q10 -4 7 -1 L2 2 L7 9 L0 5 L-2 8 L-3 1 Q-4 -4 -19 -12Z',shade);
  svg+='</g>'
}
swallow(1474,362,.94,-3,'#304443');
swallow(1517,322,.68,-30,'#364f50');
swallow(1540,376,.52,4,'#55706d');
swallow(1566,345,.43,-21,'#536057');
swallow(1664,380,.27,-14,'#6d7c70');
swallow(1642,395,.33,-10,'#738578');
swallow(402,414,.62,12,'#425555');
swallow(439,396,.38,-4,'#5b7470');
ripples(428,927,105,20,36);
raft(450,918,.88);
peaks([[-73,827],[79,790],[116,816],[178,803],[226,819],[273,862],[321,879],[317,885],[328,891],[347,893],[374,913],[372,923],[398,937],[413,970]],969,'#456760',.76,.71);
peaks([[1509,965],[1539,943],[1555,929],[1554,920],[1577,914],[1606,899],[1643,887],[1692,889],[1711,860],[1752,850],[1784,819],[1855,812],[1960,729]],965,'#345951',.87,.61);
oldPine(1863,831,.94,1,'#254946',1,-4);
oldPine(306,888,.41,-1,'#2e514d',.86,12,1);
for(const [x,y,z] of [[1894,824,22],[1775,842,18],[1780,838,12],[1823,823,23],[1812,819,14],[1664,895,13],[1699,875,18],[232,838,13],[291,874,12],[317,900,11],[1738,867,12],[1853,838,23],[147,815,18]]){
  tuft(x,y,z,'#2b514a')
}
function rockBed(x,y,s,w,shade) {
  svg+='<g transform="translate('+point(x,y)+') scale('+s+')">';
  for(let i=0;i<13;i++){
    let ax=range(-w,w),ay=range(-3,13)-ax*.21,r=range(8,19);
    let rim=fracture([[ax-r,ay],[ax-r*.5,ay-r*.45],[ax-r*.04,ay-r*.65],[ax+r*.52,ay-r*.58],[ax+r,ay-.11*r]],.12)
    fill(pathOf(rim)+'l'+point(-r*.32,r*.27)+' '+point(-r*1.5,0)+'Z',shade,range(.62,.92));
    line(pathOf(rim.slice(0,Math.ceil(rim.length*.72))),'#dcc9a0',.8,.68)
    if(i%3===0)tuft(ax,ay-r*.5,range(5,13),shade)
  }
  svg+='</g>';
}
rockBed(1864,831,1.05,41,'#325650');
rockBed(1818,846,.85,34,'#456862');
rockBed(306,888,.66,15,'#436258');
rockBed(1620,906,.49,48,'#53716b');
rockBed(1723,872,.74,30,'#4f6f65');
wisp(1397,805,455,28,.55);
wisp(1250,784,472,19,.32);
wisp(235,763,448,24,.43);
wisp(1433,635,460,43,.45);
wisp(1327,632,517,37,.39);
wisp(228,594,428,31,.54);
peaks([[-20,916],[129,977],[155,972],[242,1030],[267,1020],[356,1081],[398,1075],[589,1161],[800,1225],[1111,1228],[1326,1156],[1451,1147],[1565,1066],[1642,1068],[1729,998],[1823,958],[1972,914]],1284,'#77968a',.39,.61,false);
peaks([[-28,976],[9,1011],[95,1047],[175,1040],[282,1069],[306,1108],[394,1115],[441,1148],[558,1185],[685,1228],[1205,1250],[1461,1171],[1505,1158],[1523,1130],[1596,1124],[1656,1074],[1706,1084],[1787,1067],[1847,1004],[1886,996],[1964,940]],1274,'#305d55',.8,.91,false);
for(let j=0;j<42;j++){
  const x=range(1530,1955);tuft(x,1146-(x-1520)*.34+range(-18,11),range(5,23),'#254d49')
}
oldPine(1803,1118,.61,1,'#173a38',.76,11,2);
oldPine(188,1083,.68,-1,'#204841',1.11,9,2);
rockBed(344,1138,1.48,34,'#294d49');
peaks([[-45,1028],[118,1078],[178,1078],[241,1110],[282,1147],[344,1133],[450,1193],[866,1320],[1325,1280],[1561,1208],[1662,1134],[1778,1103],[1820,1118],[1900,1048],[1998,1040]],1388,'#1b4141',.91,.72,false);
// Fine ink flecks, torn fibers and a discrete paper-tooth layer.
let fiber='';
for(let j=0;j<1300;j++){
  fiber+='M'+point(range(0,1920),range(0,1200))+'l'+point(range(-7,9),range(-2,3));
}
line(fiber,'#8a6f3b',.5,.115)
svg+='<rect width="1920" height="1200" opacity=".12" filter="url(#fiber)"/></svg>';
fs.writeFileSync(path.join(__dirname,"wall.svg"),svg);
