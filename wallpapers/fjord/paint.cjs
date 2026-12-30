// Tides · original deterministic SVG landscape. Regenerate with node paint.cjs.
'use strict'
const fs=require('node:fs'),path=require('node:path')
const W=1920,H=1200,water=823
let seed=0x5def2fa
const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const pick=a=>a[Math.floor(r()*a.length)],vary=(amp=1)=>(r()-.5)*amp
const z=n=>Math.round(n*10)/10,p=(x,y)=>z(x)+' '+z(y),pt=(x,y)=>Math.round(x)+' '+Math.round(y)
const line=pts=>'M'+pts.map(([x,y])=>pt(x,y)).join(' '),u=t=>'url(#'+t+')'
let defs='',body=''
function grad(id,colors,dx=0,dy=1,rad=false){
 const tag=rad?'radialGradient':'linearGradient'
 defs+='<'+tag+' id="'+id+'" '+(rad?'':'x2="'+dx+'" y2="'+dy+'"')+'>'+colors.map(([a,b,c])=>'<stop offset="'+a+'" stop-color="#'+b+'"'+(c==null?'':' stop-opacity="'+c+'"')+'/>').join('')+'</'+tag+'>\n'
}
const glow=(id,c,a=.8)=>grad(id,[[0,c,a],[.36,c,.34*a],[.73,c,.085*a],[1,c,0]],0,0,true)
function paint(d,color,op=1){body+='<path d="'+d+'" fill="'+color+'" opacity="'+z2(op)+'"/>\n'}
const z2=n=>Math.round(n*100)/100
function stroke(d,c,width,alpha){body+='<path d="'+d+'" stroke="'+c+'" fill="none" stroke-width="'+width+'" opacity="'+z2(alpha)+'"/>\n'}
function ellipse(x,y,w,h,col,op=1){body+='<ellipse cx="'+z(x)+'" cy="'+z(y)+'" rx="'+z(w)+'" ry="'+z(h)+'" fill="'+col+'" opacity="'+z2(op)+'"/>\n'}
function ridge(pts,rough=.15,grain=5){
 const ret=[pts[0]]
 function mid(a,b){
  let dx=b[0]-a[0],dy=b[1]-a[1],dist=Math.hypot(dx,dy)
  if(dist<grain){ret.push(b);return}
  const k=.5+vary(.16),n=vary(rough*dist)
  let c=[a[0]+dx*k,a[1]+dy*k+n]
  mid(a,c);mid(c,b)
 }
 for(let i=1;i<pts.length;i++)mid(pts[i-1],pts[i])
 return ret
}
for(const std of [2,5,10,19])defs+='<filter id="fog'+std+'" x="-30%" y="-90%" width="160%" height="280%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="'+std+'"/></filter>\n'
grad('sky',[[0,'030e21'],[.36,'092339'],[.74,'12445b'],[1,'548194']])
grad('sea',[[0,'326180'],[.11,'1b405a'],[.38,'102f49'],[.77,'082038'],[1,'031428']])
glow('skyLight','79ffef',.6);glow('skyDusk','6acaf5',.7);glow('air','2ecae3',.38)
glow('halo','9eedff',.9);glow('snowLight','e3ffff',.33);glow('warm','ffb763',.83)
glow('north','72ffcf',.95)
paint('M0 0H1920V824H0Z',u('sky'))
ellipse(1710,543,565,425,u('skyLight'))
ellipse(1650,348,606,598,u('air'))
ellipse(380,357,504,431,u('air'),.8)
ellipse(275,602,629,335,u('skyDusk'),.65)
ellipse(650,70,393,360,u('air'),.27)
ellipse(1183,30,309,374,u('skyDusk'),.14)
let stars=['','','','']
for(let i=0;i<1750;i++)stars[Math.floor(r()*4)]+='M'+pt(r()*W,r()*757)+'h.1'
for(let i=0;i<4;i++)body+='<path d="'+stars[i]+'" stroke="#d7f9ff" stroke-linecap="round" stroke-width="'+[.6,.9,1.1,1.25][i]+'" opacity="'+[.38,.46,.52,.58][i]+'"/>\n'
for(let i=0;i<155;i++){
 const x=r()*W,y=r()*650,size=.63+r()**2*1.82
 if(x>565&&x<1378&&r()<.64)continue
 ellipse(x,y,6*size,6*size,u('halo'),.36)
 ellipse(x,y,size*.72,size*.72,pick(['#fffef4','#b8dcff','#d8fcff']),.98)
 if(i%4===0)stroke('M'+p(x-2.3*size,y)+'h'+z(size*4.6)+'M'+p(x,y-size*3)+'v'+z(size*6),'#d9ffff',.65,.55)
}
function curtain(id,coords,beam,height,opacity,color,tint,phase){
 const pts=[]
 for(let i=0;i<coords.length-1;i++){
  let a=coords[Math.max(i-1,0)],b=coords[i],c=coords[i+1],d=coords[Math.min(coords.length-1,i+2)]
  const n=Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/5)
  for(let j=0;j<n;j++){
   const t=j/n
   pts.push([0,1].map(k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*(b[k]-c[k])+d[k]-a[k])*t*t*t)))
  }
 }
 grad(id,[[0,tint,0],[.24,tint,.075],[.72,color,.45],[.93,color,.93],[1,color,.14]])
 let deck=''
 for(let i=0;i<pts.length-1;i++){
  const [x,y]=pts[i],[x2,y2]=pts[i+1]
  const t=i/pts.length,a=phase+t*20
  const ht=height*(.79+.14*Math.sin(a)+.05*Math.sin(2.9*a)+vary(.14))
  const shift=beam+(x-1000)*.1
  const br=.65+.23*Math.sin(a*.68)+.13*Math.sin(a*1.3)+.055*Math.sin(a*5)
  const alpha=opacity*(.48+r()*.5)*br*Math.min(1,1.4*Math.sin(t*Math.PI)**.65)
  deck+='<path opacity="'+z2(Math.max(.01,alpha))+'" d="M'+p(x,y)+' L'+p(x+shift,y-ht)+' '+p(x2+shift,y2-ht)+' '+p(x2,y2)+'Z"/>'
 }
 const hem=line(pts.filter((_,i)=>i%3===0))
 body+='<g filter="'+u('fog19')+'">'
 stroke(hem,'#'+color,40,opacity*.24)
 body+='</g><g fill="'+u(id)+'" filter="'+u('fog2')+'">'+deck+'</g><g filter="'+u('fog10')+'">'
 stroke(hem,'#'+color,12,opacity*.46)
 body+='</g>'
}
curtain('east',[[1235,556],[1477,439],[1633,392],[1534,357],[1466,311],[1511,260],[1710,213],[2020,84]],-125,375,.86,'59f6bf','56aaff',.26)
curtain('crest',[[1388,328],[1517,253],[1680,207],[1930,74],[2090,-62]],-92,259,.51,'adffe2','00dba9',1.98)
curtain('fold',[[1512,257],[1646,342],[1809,360],[1851,381],[1790,415],[1959,395],[2080,338]],-155,175,.41,'5bfddb','b8a5fc',4.95)
curtain('west',[[-170,61],[110,170],[339,217],[535,316],[361,371],[179,384],[-29,426]],-61,276,.73,'42e3d2','2b88e8',1.32)
curtain('haze',[[-132,214],[168,237],[398,312],[584,392],[701,454]],-48,203,.36,'7eebff','5bcffe',.25)
body+='<g transform="translate(-74 12)">'
ellipse(1723,273,108,108,u('halo'),.45)
ellipse(1723,273,41,41,u('snowLight'))
paint('M1731 252 A22.4 22.4 0 1 0 1744 280 Q1716 287 1715 268 Q1716 256 1731 252','#e2ffff')
body+='</g>'
stroke('M1375 117l66 -43','#d9ffff',.6,.35)
ellipse(1375,117,1.6,1.6,'#eaffff')
ellipse(1375,117,10,10,u('halo'))
for(const [id,a,b,c] of [['far','5290a3','336682','28536e'],['middle','254a64','17334f','3a6379'],['near','142d45','0c213a','0d2d43']])grad(id,[[0,a],[.61,b],[1,c]])
function range(id,crags,fill,light,dark,detail){
 const verts=ridge(crags,.26,4.7),skyline=line(verts)
 const d=skyline+'L1960 825H-80Z'
 defs+='<clipPath id="mask'+id+'"><path d="'+d+'"/></clipPath>'
 paint(d,u(fill))
 body+='<g clip-path="'+u('mask'+id)+'">'
 for(let i=1;i<crags.length-1;i++){
  const [x,y]=crags[i],L=crags[i-1],R=crags[i+1]
  if(L[1]<y||R[1]<y)continue
  const s=x>920?-1:1,h=Math.min(823-y,Math.max(x-L[0],R[0]-x)*1.8)*(.8+r()*.32)
  const fin=ridge([[x,y],[x-.08*s*h,y+.19*h],[x-.22*s*h,y+.23*h],[x-.28*s*h,y+.49*h],[x+h*s*.36,y+h]],.17,6)
  // Only the broken crest is a visible join. Close both faces outside a
  // feathered footprint so no straight base cuts across the neighbouring ridge.
  // Keep this pass deterministic without advancing the landscape RNG.
  for(const [dir,col,alpha] of [[s,light,.21],[-s,dark,.47]]){
   const key='slope-'+id+'-'+i+(dir>0?'-r':'-l')
   const span=dir>0?R[0]-x:x-L[0]
   const width=Math.min(h*.76,span*1.08)
   defs+='<radialGradient id="'+key+'" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate('+pt(x,y)+') scale('+p(width,h*.98)+')">'+
    [[0,1],[.19,.97],[.4,.75],[.61,.38],[.83,.07],[1,0]].map(([t,a])=>'<stop offset="'+t+'" stop-color="'+col+'" stop-opacity="'+a+'"/>').join('')+'</radialGradient>\n'
   const edge=x+dir*(h+8)
   paint(line(fin.concat([[edge,y+h+3],[edge,y-h-3],[x,y-h-3]]))+'Z',u(key),alpha)
  }
  for(let k=0;k<detail*11;k++){
   const t=r()**1.3, u=k%4===0?-1:1
   const px=x+h*t*.56*s*u,py=y+h*(t*.45-.055+r()*.12)
   const w=(.02+r()*.08)*h,a=(.035+r()**2*.46)*h
   const pts=ridge([[px,py],[px+w*.65*s,py+w*.35],[px+s*a*.26,py+a*.5],[px+s*a*.83,py+a],[px+s*a*.12,py+a*.47],[px-w*.16,py+w*.47],[px,py]],.2,7)
   paint(line(pts)+'Z',k%3===1?dark:light,u===-1?r()*.27:r()*.55+.1)
  }
 }
 let patches=''
 for(let i=1;i<verts.length-4;i+=2){
  const [x,y]=verts[i]
  if(y>750 || r()<.13)continue
  const n=verts[i+3],s=x>940?-1:1,tail=(.03+.23*r()**2)*(810-y)
  patches+='M'+pt(x-3,y-9)+'L'+pt(n[0]+4,n[1]-6)+' '+pt(n[0],n[1]+tail*.15)+' '+pt(x+s*tail*.34,y+tail*.31)+' '+pt(x+s*tail*.78,y+tail)+' '+pt(x+s*tail*.095,y+tail*.3)+'Z'
 }
 paint(patches,light,id==='front'?.33:.44)
 body+='</g>'
}
range('distant',[[-50,610],[116,548],[241,639],[293,593],[350,644],[448,603],[562,669],[620,614],[793,708],[891,662],[938,682],[1052,604],[1115,647],[1241,577],[1321,603],[1360,553],[1443,590],[1509,495],[1600,563],[1758,511],[1828,597],[1960,493]],'far','#a9e5ed','#2d607c',.55)
ellipse(1393,641,587,117,u('skyDusk'),.62)
range('main',[[-65,489],[43,526],[135,457],[226,525],[251,514],[325,578],[418,482],[473,545],[513,515],[642,675],[701,655],[807,728],[912,690],[961,719],[1047,689],[1240,767],[1328,692],[1374,668],[1466,569],[1516,603],[1604,512],[1678,443],[1742,535],[1785,504],[1879,559],[1960,484]],'middle','#c6edf5','#082040',1.7)
ellipse(1685,479,180,115,u('snowLight'),.52)
ellipse(444,526,144,113,u('snowLight'),.35)
ellipse(407,734,546,86,u('air'),.48)
ellipse(1428,717,514,124,u('air'),.51)
ellipse(986,782,595,99,u('skyDusk'),.42)
range('front',[[-32,525],[82,472],[194,624],[295,571],[342,618],[393,649],[457,604],[602,730],[757,792],[906,766],[949,800],[1165,807],[1276,748],[1340,767],[1447,702],[1535,621],[1583,650],[1722,576],[1763,612],[1896,490],[1960,554]],'near','#60a7bf','#081e35',.85)
for(let i=0;i<61;i++)ellipse(r()*W,540+r()**.65*238,40+r()*271,3+r()*21,u('halo'),.035+r()*.055)
ellipse(732,802,802,101,u('skyLight'),.34)
ellipse(1600,780,536,69,u('air'),.5)
paint('M0 823H1920V1200H0Z',u('sea'))
ellipse(1671,981,293,190,u('north'),.61)
ellipse(360,922,367,139,u('air'),.88)
ellipse(954,842,427,61,u('skyDusk'),.59)
const wave=(x,y,w,h)=>'M'+pt(x,y)+'l'+pt(w*.46,-h)+' '+pt(w*.54,h*.7)+' '+pt(-w*.38,h*.5)+'Z'
const streaks=Array.from({length:6},()=>[])
for(let i=0;i<1590;i++){
 const x=r()*W, v=r(), y=water+v*v*(H-water)
 const w=(.3+r()**1.75*3)*(5+v*v*27)
 streaks[Math.floor(6*r())].push(wave(x,y,w,.55+v*v*r()*2))
}
streaks.forEach((a,i)=>paint(a.join(''),['#afeaec','#bedffc','#5ac6de','#080e19','#020e1d','#001834'][i],[.15,.07,.12,.42,.27,.56][i]))
for(let j=0;j<3;j++){
 let glints=''
 for(let i=0;i<78;i++){
  const k=r(),x=[1723,1621,344][j]+vary(55+160*k),y=water+260*k
  glints+=wave(x,y,5+r()*42,.75+.7*k)
 }
 paint(glints,['#c9f2ff','#8bffe3','#7cddfa'][j],[.29,.23,.17][j])
}
for(let n=0;n<8;n++){
 let d='M-1.5 0L0 -100L1.5 0Z'
 for(let j=0;j<36;j++){
  const t=j/36,h=99-t*87,s=j%2?1:-1,a=(.5+r()*.62)*(1+t**.77*14)
  d+='M'+p(0,-h-1.5)+'L'+p(s*a*.21,-h+1)+' '+p(s*.89*a,-h+3+a*.29)+' '+p(s*a,-h+3+a*.14)+' '+p(s*a*.75,-h+4+a*.41)+' '+p(s*a*.32,-h+3+a*.31)+' '+p(s*a*.47,-h+4+a*.41)+' '+p(-s,-h+6+a*.11)+'Z'
 }
 defs+='<path id="fir'+n+'" d="'+d+'"/>'
}
function fir(x,y,h,c){
 const scale=(h/100).toFixed(3),m=(h*(.65+r()*.73)/100).toFixed(3)
 body+='<use href="#fir'+Math.floor(r()*8)+'" fill="'+c+'" transform="translate('+pt(x,y)+') scale('+m+' '+scale+')"/>'
}
function strand(pts,c,reflect=false,h=0){
 const path=ridge(pts,.125,5),y0=pts.at(-1)[1]
 paint(line(path)+'V'+y0+'H'+pts[0][0]+'Z',c)
 if(reflect)paint(line(path.map(([x,y])=>[x,y0+.45*(y0-y)+vary(5)]))+'V'+y0+'H'+pts[0][0]+'Z',c,.57)
 if(!h)return
 for(let i=0;i<path.length-1;i++){
  const [x,y]=path[i]
  if(r()>.69 && h<52)continue
  fir(x,y+3,h*(.5+r()*.65),c)
 }
}
function lamp(x,y,b,size=1){
 ellipse(x,y,11*size,9*size,u('warm'),.73)
 ellipse(x,y,1.5*size,.98*size,'#ffe4b2')
 for(let t=0;t<7;t++)ellipse(x+vary(7),b+t*size*2+4*r(),(1+r()*5)*size,.58,u('warm'),.76)
}
strand([[-40,683],[182,731],[321,777],[552,763],[894,827]],'#102840',true,18)
strand([[1960,694],[1878,675],[1641,759],[1534,776],[1381,799],[1196,830]],'#0d2537',true,18)
strand([[-25,677],[115,708],[223,732],[329,787],[493,823],[575,828],[678,865]],'#082139',true,43)
strand([[1960,691],[1784,783],[1649,804],[1615,837],[1582,846],[1447,867]],'#092138',true,33)
// Separate the silhouettes, halos and window lights. Keep the random
// stream aligned with the old scene, including the ripples on the water.
const village=[]
for(const [x,y,w] of [[505,806,65],[1256,817,71],[1562,794,122],[1698,797,63]]){
 for(let i=0;i<10;i++){
  const X=x+r()*w,Y=y+vary(12),a=.58+r()*.56
  // Keep the original hillside clusters. Close pairs read as windows
  // in a single cottage, with one roof and two independent lights.
  const reflections=Array.from({length:7},(_,t)=>[X+vary(7),y+40+t*a*2+4*r(),(1+r()*5)*a])
  if(X>1758||village.some(h=>Math.hypot(X-h.X,Y-h.Y)<4.5))continue
  const roof=!village.some(h=>Math.abs(X-h.X)<10&&Math.abs(Y-h.Y)<7)
  village.push({X,Y,a,reflections,roof})
 }
}
for(const {X,Y,roof} of village)if(roof)
 paint('M'+pt(X-6,Y+3)+'v-5l5 -3 5 2 1 6Z','#0d1926',.8)
for(const {X,Y,a,reflections} of village){
 for(const [x,y,w] of reflections)ellipse(x,y,w,.58,u('warm'),.76)
 ellipse(X,Y,11*a,9*a,u('warm'),.73)
}
for(const {X,Y,a} of village)ellipse(X,Y,1.5*a,.98*a,'#ffe4b2',Math.min(1,a))

// A tiny fishing cabin on the outer jetty.
paint('M1446 868L1495 858H1633L1696 871Z','#071b2a')
paint('M1495 858v-18l14-15 28 4 14 13v16Z','#0a1a2c')
paint('M1492 841l17-18 32 4 14 16 -35 -2 -11 -13 -15 14Z','#80a7be')
paint('M1527 833v-14h5v14Z','#0a1b31')
paint('M1504 848h7v6h-7ZM1520 849h5v5h-5ZM1535 849h7v5h-7Z','#ffcb80')
lamp(1507,851,874,1.8); lamp(1538,851,874,1.25)
for(let i=0;i<15;i++)ellipse(1512+vary(20),874+r()*76,4+r()*14,.9,u('warm'),.5+r()*.45)
ellipse(1508,858,58,27,u('warm'),.42)
stroke('M1529 819q-14-12 -39 -13t-30 -4','#b4d3e7',1.3,.17)
strand([[1950,771],[1831,835],[1703,869],[1643,899],[1559,906],[1487,913],[1406,940]],'#07172c',true,31)
strand([[-22,834],[155,855],[351,972],[419,987],[575,1018]],'#0b2131',true,49)
strand([[-60,834],[52,850],[196,913],[346,983],[485,1025],[585,1084],[786,1120]],'#051324',true,41)
strand([[1958,837],[1853,905],[1746,939],[1683,1020],[1548,1056],[1398,1109],[1297,1156]],'#061627',true,51)
for(let i=0;i<215;i++){
 const right=i%2,k=r()**1.35,x=right?1920-k*380:k*406,y=(right?921:878)+k*202+r()*68
 const h=(119+r()**2*198)*(1-.7*k)
 fir(x,y,h,'#061625')
}
for(let i=0;i<67;i++){
 const right=i%2,k=r()**1.3,x=right?1920-k*334:k*355,y=(right?1110:1060)+k*102+r()*78
 const h=(150+r()**2*330)*(1-.68*k)
 fir(x,y,h,'#03111f')
}
paint('M0 941L240 1030 305 1068 442 1104 617 1200H0ZM1920 1030L1760 1048 1642 1108 1540 1125 1430 1200H1920Z','#04101c')
fir(1764,1140,342,'#04101c')
fir(1839,1072,415,'#04101c')
fir(279,1082,301,'#04101d')
fir(40,942,440,'#04101d')
grad('quiet',[[0,'071527',.05],[.18,'061627',.16],[.32,'061629',.62],[.44,'081629',.81],[.66,'07152a',.78],[.77,'071529',.44],[.9,'071529',.08],[1,'04121e',.17]],1,0)
grad('frame',[[0,'031226',.21],[.24,'031324',.01],[.62,'06152a',.04],[.85,'06182a',.09],[1,'03101f',.46]])
paint('M0 0H1920V1200H0Z',u('quiet'))
// Soft reflected curtains broken by streaks of tidal currents.
for(const [cx,y0,w,h] of [[1410,884,102,28],[1515,984,134,40],[384,918,90,26],[548,910,140,28]]){
 ellipse(cx,y0,w*1.5,h,u('air'),.28)
 let s=''
 for(let i=0;i<83;i++){
  const x=cx+vary(w*1.3),y=y0+vary(h*1.1)
  s+=wave(x,y,5+r()**2*24,.78)
 }
 paint(s,'#8fe9ef',.13)
}
for(let i=0;i<18;i++){
 const x=1492+vary(34),y=869+r()*22
 ellipse(x,y,1+r()*12,.63,u('warm'),.75)
}
paint('M0 0H1920V1200H0Z',u('frame'))
const final='<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1200" viewBox="0 0 1920 1200">\n<defs>'+defs+'</defs>\n'+body+'</svg>'
fs.writeFileSync(path.join(__dirname,'wall.svg'),final)
console.log('SVG bytes',final.length)
