async function starfield(defaultImage, preview = false) {
  const key=Symbol.for('summit.v2.runtime')
  const previous=document.getElementById('summit-controls')
  const old=previous?.[key]
  if(previous && !old) return false
  const doc = document.documentElement
  const controls = document.createElement('div')
  controls.id = 'summit-controls'
  const shadow = controls.attachShadow({mode:'open'})
  const canvas = document.createElement('canvas')
  canvas.id = 'summit-wall'
  canvas.setAttribute('aria-hidden','true')
  const defaults = {opacity:100, blur:2, side:67, input:89, frost:2, syncFrost:true, shade:0, wide:true, untinted:false, image:null, motion:'soft',font:'auto',fontName:''}
  const motionNames={soft:'柔和',brisk:'利落',off:'关闭'}
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const motionRoot='html[data-summit][data-summit-motion]'
  // Unit step response of a damped spring, sampled once. A tiny overshoot in soft mode.
  function spring(z){
    const d=Math.sqrt(1-z*z)
    return 'linear('+Array.from({length:25},(_,i)=>{
      const x=8.4*i/24
      return i===24?1:+(1-Math.exp(-z*x)*(Math.cos(d*x)+z/d*Math.sin(d*x))).toFixed(5)
    }).join(',')+')'
  }
  const soft=spring(.82), brisk=spring(.94)
  // Normalised critically damped response. The same samples drive the compositor
  // and the continuation when the host removes an opening surface.
  const response=t=>1-(1+6.25*t)*Math.exp(-6.25*t)
  const settle=Array.from({length:41},(_,i)=>+(response(i/40)/response(1)).toFixed(6))
  const natural='linear('+settle.join(',')+')'
  const travel={soft:{pop:5,dock:32,popMs:235,dockMs:330},brisk:{pop:3,dock:22,popMs:165,dockMs:235}}
  function surfaceMotion(m){
    const {pop,dock,popMs,dockMs}=travel[m]
    return '--sum-pop-distance:'+pop+'px;--sum-dock-distance:'+dock+'px;--sum-pop-time:'+popMs+'ms;--sum-dock-time:'+dockMs+'ms'
  }
  const fields = [
    ['opacity','壁纸不透明度',100],['blur','壁纸模糊',28],['shade','正文遮罩',85],
    ['side','侧栏不透明度',100],['input','输入框不透明度',100],['frost','输入框背景模糊',28]
  ]
  const presets = {'梦境':[100,2,0,67,89,2], '清晰':[100,0,0,62,86,0], '静读':[100,2,24,78,94,2]}
  const storage = async (action,value) => {
    const db = await new Promise((ok,fail)=>{
      const req=indexedDB.open('codex-starveil-v2',1)
      req.onupgradeneeded=()=>req.result.createObjectStore('skin')
      req.onsuccess=()=>ok(req.result)
      req.onerror=req.onblocked=()=>fail(Error('storage'))
    })
    try {
      return await new Promise((ok,fail)=>{
        const tx=db.transaction('skin',action==='read'?'readonly':'readwrite')
        const table=tx.objectStore('skin')
        const req=table.get('current')
        let result
        req.onsuccess=()=>{
          result=req.result
          if(action==='save'){
            table.put(result || defaults,'previous')
            table.put(value,'current')
          }
          if(action==='undo'){
            const last=table.get('previous')
            last.onsuccess=()=>{
              if(!last.result){result=null;return}
              table.put(result||defaults,'previous')
              result=last.result
              table.put(result,'current')
            }
          }
          if(action==='clear')table.clear()
        }
        tx.oncomplete=()=>ok(result)
        tx.onabort=()=>fail(Error('storage'))
      })
    } finally {db.close()}
  }
  // The 'snow' key stores the custom wallpaper slot in the flat V2 preference format.
  const art=wallpapers()
  const names={fjord:'潮汐',ink:'松烟',orbit:'星轨',snow:'自定'}
  const themes=/*PALETTE*/{}
  // Keep the ink drawing and semantic colours intact. Only the reading palette changes.
  Object.assign(themes.ink,{text:'#000000',bright:'#000000',secondary:'#000000',hint:'#494949'})
  // Preserve the original mixed Latin / CJK typeface of the ink scene.
  const inkFace='Georgia,"Songti SC","STSong","SimSun",serif'
  const typefaces={
    auto:['主题默认',''],native:['Codex 原生',''],song:['松烟宋体',inkFace],
    yahei:['微软雅黑','"Microsoft YaHei","Microsoft YaHei UI",sans-serif'],
    deng:['等线','DengXian,"Microsoft YaHei",sans-serif'],
    kai:['楷体','KaiTi,STKaiti,serif'],fang:['仿宋','FangSong,STFangsong,serif'],
    notoSans:['Noto Sans SC','"Noto Sans SC","Microsoft YaHei",sans-serif'],
    notoSerif:['Noto Serif SC','"Noto Serif SC","SimSun",serif'],custom:['自定义','']
  }
  // Only a single local family name is accepted, never a CSS expression.
  function localName(raw){
    const name=typeof raw==='string'?raw.trim():''
    return name.length<=96&&/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._+&()'-]*$/u.test(name)?name:''
  }
  function readingFace(){
    const fallback=scene==='ink'?inkFace:''
    if(cfg.font==='auto')return fallback
    if(cfg.font!=='custom')return typefaces[cfg.font][1]
    return cfg.fontName?JSON.stringify(cfg.fontName)+','+(fallback||'system-ui,"Microsoft YaHei",sans-serif'):fallback
  }
  // Sample the unfiltered image once per wallpaper. Only the small copy is read back.
  function sampleWallpaper(canvas,rect=null){
    try{
      if(!canvas?.width||!canvas.height)return null
      const small=document.createElement('canvas')
      const w=small.width=Math.min(rect?.[2]||canvas.width,64)
      const h=small.height=Math.min(rect?.[3]||canvas.height,64)
      const ctx=small.getContext('2d',{willReadFrequently:true})
      if(rect)ctx.drawImage(canvas,...rect,0,0,w,h)
      else ctx.drawImage(canvas,0,0,w,h)
      const pixels=ctx.getImageData(0,0,w,h).data
      const bucket=()=>({area:0,score:0,r:0,g:0,b:0})
      const hues=Array.from({length:24},bucket), all=bucket()
      function add(bin,r,g,b,area,score){
        bin.area+=area;bin.score+=score
        bin.r+=score*r;bin.g+=score*g;bin.b+=score*b
      }
      for(let i=0;i<pixels.length;i+=4){
        const r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3]
        if(a<16)continue
        add(all,r,g,b,a,a)
        const hi=Math.max(r,g,b),lo=Math.min(r,g,b),c=hi-lo
        if(c<8)continue
        // Absolute chroma avoids overvaluing nearly black but saturated shadows.
        const light=Math.min(1,(hi+lo)/144,(510-hi-lo)/144)
        // Above moderate chroma, use linear weighting so a tiny accent cannot
        // overwhelm a large area of softer colour.
        const score=a*c*Math.min(c,72)*light
        const hue=hi===r?(g-b)/c:hi===g?2+(b-r)/c:4+(r-g)/c
        const center=Math.round(hue*4)
        // Let adjacent 15° bins share a hue family, including red across 0°.
        for(let d=-1;d<=1;d++){
          const weight=d===0?1:.5
          add(hues[(center+d+24)%24],r,g,b,a*weight,score*weight)
        }
      }
      if(!all.area)return null
      // Fall back to the alpha-weighted mean for monochrome art or isolated specks.
      let best=all
      for(const bin of hues)if(bin.area>=all.area*.01&&bin.score>best.score)best=bin
      return '#'+[best.r,best.g,best.b].map(n=>Math.round(n/best.score).toString(16).padStart(2,'0')).join('')
    }catch{return null}
  }
  const colorParts={side:'侧栏',editor:'输入框',bubble:'消息气泡',card:'卡片'}
  const validColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)
  function readTone(value){
    const mode=['auto','manual'].includes(value?.mode)?value.mode:'default'
    const seed=validColor(value?.seed)?value.seed.toLowerCase():''
    const parts={}
    for(const k of Object.keys(colorParts)){
      const v=value?.parts?.[k]
      if(validColor(v))parts[k]=v.toLowerCase()
    }
    return {mode:mode==='manual'&&!seed?'default':mode,seed,parts}
  }
  const channels=value=>[1,3,5].map(i=>parseInt(value.slice(i,i+2),16))
  const asHex=rgb=>'#'+rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('')
  const blend=(from,to,ratio)=>asHex(channels(from).map((x,i)=>x+(parseInt(to.slice(i*2+1,i*2+3),16)-x)*ratio))
  function luminance(color){
    return channels(color).reduce((sum,v,i)=>{
      const c=v/255
      return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
    },.05)
  }
  // Preserve safe input colours exactly. Only shift extreme values toward the
  // appropriate pole. Transparent surfaces still depend on the chosen picture.
  function fitColor(color,against,toward,min){
    const lum=against.map(luminance)
    const pass=c=>{
      const y=luminance(c)
      return lum.every(z=>Math.max(y,z)>=min*Math.min(y,z))
    }
    if(pass(color))return color
    let lo=0,hi=1
    for(let j=0;j<9;j++){
      const mid=(lo+hi)/2
      if(pass(blend(color,toward,mid)))hi=mid
      else lo=mid
    }
    return blend(color,toward,hi)
  }
  function makeTone(seed,light,overrides){
    const rgb=channels(seed), min=Math.min(...rgb), max=Math.max(...rgb)
    const span=Math.max(1,max-min)
    const chroma=Math.min(1,span/60), level=(max+min)/510
    // Retain hue relationships in both dark glass and pale paper. Neutral
    // photos yield graphite / paper, without inventing a saturated hue.
    const tint=(center,range)=>asHex(rgb.map(v=>center+range*(level-.5)*.18+
      range*chroma*((v-min)/span-.5)))
    const base=light?tint(240,15):tint(19,21)
    const panel=light?tint(246,12):tint(31,24)
    const bright=light?'#000000':tint(248,10)
    const text=light?'#000000':tint(237,14)
    const secondary=light?'#212121':tint(217,18)
    const hint=light?tint(76,18):tint(189,20)
    const pole=light?'#ffffff':'#000000'
    const colors=light?{side:tint(236,21),editor:tint(248,11),bubble:tint(227,29),card:tint(247,12)}
      :{side:tint(22,24),editor:tint(31,27),bubble:tint(50,43),card:tint(33,24)}
    for(const part of Object.keys(colorParts)){
      if(overrides[part])colors[part]=fitColor(overrides[part],[text,secondary,hint],pole,4.6)
    }
    const {side,editor,bubble,card}=colors
    const cap=fitColor(blend(card,light?tint(217,30):tint(68,42),.33),[hint],pole,4.6)
    const code=blend(card,base,.54)
    const selected=fitColor(light?tint(222,27):tint(57,44),[hint],pole,4.6)
    const on=light?'#ffffff':'#101014'
    // A dark sample mixed directly with white would make a grey highlight.
    // Rebuild its hue at a usable brightness before the final contrast check.
    const backgrounds=[panel,base,side,editor,bubble,card,cap,selected,on]
    const adjust=c=>fitColor(c,backgrounds,light?'#000000':'#ffffff',4.6)
    let accent=adjust(seed)
    if(accent!==seed&&light&&min>138)accent=adjust(tint(79,100))
    if(accent!==seed&&!light&&max<155)accent=adjust(tint(188,110))
    const toRGB=v=>channels(v).join(' ')
    return {colors,base:toRGB(base),panel,bright,text,secondary,hint,on,accent,active:selected,
      side:toRGB(side),editor:toRGB(editor),bubble,card:toRGB(card),cap,code,
      ring:accent+(light?'40':'52'),inline:blend(bubble,accent,.11)+(light?'d6':'c8')}
  }
  let extracted, cachedTone
  function resolvedTone(light){
    const {mode,parts,seed}=cfg.tone
    if(mode==='default')return null
    if(mode==='auto'&&extracted===undefined){
      // file:// previews may draw a local JPEG but cannot read its pixels.
      // For that one bundled image the embedded thumbnail has a safe origin.
      extracted=sampleWallpaper(preview&&scene==='snow'&&!cfg.image
        ?$('[data-scene=snow] canvas'):canvas)
    }
    const source=mode==='manual'?seed:extracted
    if(!source)return null
    const manual=mode==='manual'?parts:{}
    const id=JSON.stringify([source,light,manual])
    if(cachedTone?.id!==id)cachedTone={id,value:makeTone(source,light,manual)}
    return cachedTone.value
  }
  // The fourth slot follows the host appearance. Give it the new tokens
  // without inheriting a landscape's typography, geometry or opacity.
  function hostToneCSS(t,untinted){
    return `html[data-summit]{
      --sum-sidebar:${untinted?'0 0 0':t.side};--sum-composer:${untinted?'0 0 0':t.editor};
      --sum-text:${t.text};--sum-secondary:${t.secondary};--sum-hint:${t.hint};--sum-link:${t.link||t.accent};
      --sum-accent:${t.accent};--sum-bubble:${t.bubble};--sum-card:${t.card};--sum-inline:${t.inline};
      --sum-line:${t.ring};--sum-selected:${t.active};--sum-selected-hover:color-mix(in srgb,${t.accent} 16%,${t.active});
      --sum-hover:color-mix(in srgb,${t.accent} 16%,transparent)
    }`
  }
  // Resolve wallpaper luminance independently from the selected accent.
  // Read only a small immutable copy per crop. Scroll and token streaming do
  // not touch the bitmap. Window changes reuse the same pixels.
  const schemes={default:'主题默认',auto:'自动',light:'浅色',dark:'深色'}
  const letters={text:'正文',secondary:'辅助文字'}
  function readLetters(src){
    const result={light:{},dark:{}}
    for(const mode of ['light','dark'])for(const prop of Object.keys(letters)){
      const value=src?.[mode]?.[prop]
      if(validColor(value))result[mode][prop]=value.toLowerCase()
    }
    return result
  }
  const nativeLight=(k,host)=>k==='ink'||(k==='snow'&&host)
  const rgbHex=rgb=>asHex(rgb.split(' ').map(Number))
  const contrast=(a,b)=>Math.max(a,b)/Math.min(a,b)
  const linear=Array.from({length:256},(_,v)=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4)
  function level(rgb){
    return .05+.2126*linear[Math.round(rgb[0])]+.7152*linear[Math.round(rgb[1])]+.0722*linear[Math.round(rgb[2])]
  }
  const mixRGB=(a,b,v)=>[a[0]+(b[0]-a[0])*v,a[1]+(b[1]-a[1])*v,a[2]+(b[2]-a[2])*v]
  let lightMap=null,lastLook=null,resizeLook
  function measureImage(src,rect){
    if(!src?.width)return null
    const [x,y,w,h]=rect||[0,0,src.width,src.height]
    const copy=document.createElement('canvas')
    copy.width=80;copy.height=52
    const context=copy.getContext('2d',{willReadFrequently:true})
    try{
      context.drawImage(src,x,y,w,h,0,0,80,52)
      return {pixels:context.getImageData(0,0,80,52).data,aspect:w/h}
    }catch{return null}
  }
  function visibleRegions(data){
    if(!data)return null
    const screen=innerWidth/Math.max(1,innerHeight)
    const size=innerWidth+'x'+innerHeight
    if(data.key===size)return data.groups
    // object-fit: cover. Measure the central reading band separately from
    // the navigation and composer, including both tails of a mixed picture.
    const sx=Math.min(1,screen/data.aspect),sy=Math.min(1,data.aspect/screen)
    const zones=[[],[],[]]
    const side=innerWidth<=825?0:clampCrop(240/innerWidth,.12,.26)
    for(let j=0;j<27;j++)for(let i=0;i<41;i++){
      const u=(i+.5)/41,v=(j+.5)/27
      const tx=(u-side)/(1-side)
      const group=u<side?1:tx<.15||tx>.85||v<.085?-1:v>.84?2:0
      if(group<0)continue
      const index=4*(Math.floor(52*(.5+(v-.5)*sy))*80+Math.floor(80*(.5+(u-.5)*sx)))
      const p=data.pixels
      zones[group].push([p[index],p[index+1],p[index+2],p[index+3]/255])
    }
    data.groups=zones.map(row=>{
      if(!row.length)return []
      row.sort((a,b)=>level(a)-level(b))
      return Array.from({length:41},(_,j)=>row[Math.round((row.length-1)*(.01+.98*j/40))])
    })
    const row=data.groups[0]
    data.center=asHex([0,1,2].map(k=>row.reduce((sum,p)=>sum+p[k],0)/row.length))
    data.key=size
    return data.groups
  }
  function themeCandidate(light,seed,scheme){
    const original=themes[scene]||panelThemes[light?'daylight':'snow']
    const {mode,parts}=cfg.tone
    const source=mode==='manual'?cfg.tone.seed:mode==='auto'?seed:null
    const custom=cfg.letters[light?'light':'dark']
    const adjusted=scheme!=='default'||Object.keys(custom).length>0
    const alternate=scene==='snow'||light!==(scene==='ink')
    const generated=source||adjusted&&alternate&&original.accent
    const base=scene==='snow'?{...themes.fjord,width:'min(63vw,1210px)',radius:18,item:10,protect:0}:original
    let tuned=null
    if(generated){
      const overrides=mode==='manual'?parts:{}
      const id=JSON.stringify([generated,light,overrides])
      if(cachedTone?.id!==id)cachedTone={id,value:makeTone(generated,light,overrides)}
      tuned=cachedTone.value
    }
    const t={...base,...tuned}
    if(!adjusted&&!tuned&&scene==='snow')Object.assign(t,{
      text:light?'#252136':'#f1eff6',secondary:light?'#50485f':'#c2bfc7',
      base:light?'245 244 249':'19 17 22',side:light?'248 247 252':'17 15 20',editor:light?'248 247 252':'19 17 22'
    })
    if(adjusted){
      if(light!== (scene==='ink')||scene==='snow'){
        const semantic=themes[light?'ink':'fjord']
        for(const key of ['added','removed','syntax'])t[key]=semantic[key]
      }
      const backgrounds=[t.panel,t.bubble,t.active,t.cap,t.code,rgbHex(t.card),rgbHex(t.side),rgbHex(t.editor)]
      for(const k of Object.keys(letters))if(custom[k]){
        t[k]=fitColor(custom[k],backgrounds,light?'#000000':'#ffffff',4.5)
        if(k==='text')t.bright=t.text
        else t.hint=t.secondary
      }
      // Do not carry a dark accent or a translucent text colour across modes.
      t.protect=0
    }
    return {light,t,original,tuned,adjusted,custom}
  }
  function estimate(option,groups,region,center,scheme){
    const {t,light}=option
    const legacy=scheme==='default'
    const pole=light?'#ffffff':'#000000'
    const opacity=cfg.opacity/100*(legacy&&scene==='snow'&&light&&!option.adjusted?.52:1)
    const back=channels(rgbHex(t.base)),text=luminance(t.text)
    const bespoke=region?.dim&&region.mode==='manual'
    const smart=!legacy&&!region?.dim&&region?.assist!==false
    const tint=bespoke?region.color:legacy&&region?.dim?region.color:
      blend(pole,center||rgbHex(t.base),light?.085:.095)
    const shade=channels(tint)
    const current=region?.dim?region.power:0
    const clear=!light&&cfg.untinted
    const surfaces=[shade,clear?[0,0,0]:t.side.split(' ').map(Number),clear?[0,0,0]:t.editor.split(' ').map(Number)]
    let score=0,power=0,worst=21
    const layers=[0,cfg.side/100,cfg.input/100]
    for(let g=0;g<3;g++){
      const samples=groups?.[g]
      if(!samples?.length)continue
      let debt=0,loss=0,peak=0
      const check=light?y=>y>=text*4.65:y=>y*4.65<=text
      for(const pixel of samples){
        const ground=mixRGB(back,pixel,opacity*pixel[3]*(g===1?1:1-cfg.shade/100))
        const at=v=>level(mixRGB(ground,surfaces[g],v))
        const initial=g?layers[g]:current/100
        const y=at(initial)
        if(!check(y)){
          let lo=initial,hi=1
          for(let j=0;j<7;j++){
            const mid=(lo+hi)/2
            if(check(at(mid)))hi=mid
            else lo=mid
          }
          peak=Math.max(peak,hi)
          debt+=hi-initial
          loss+=Math.max(0,1-(light?y/text:text/y)/4.65)
        }
        if(!g&&!smart)worst=Math.min(worst,contrast(text,y))
      }
      score+=[.82,.09,.09][g]*(.45*peak+.35*debt/samples.length+.2*loss/samples.length)
      if(!g)power=Math.ceil(peak*100)
      else if(!legacy&&layers[g]>0&&peak>layers[g])layers[g]=peak
    }
    if(!smart)power=current
    const coating={dim:smart?power>0:!!region?.dim,power,color:tint}
    if(smart&&groups?.[0])for(const pix of groups[0]){
      const bg=mixRGB(back,pix,opacity*pix[3]*(1-cfg.shade/100))
      worst=Math.min(worst,contrast(text,level(mixRGB(bg,shade,power/100))))
    }
    if(!legacy&&groups?.[0]?.length){
      // Links sit on the wallpaper, whereas the accent also fills buttons.
      // Preserve that button colour and only adapt the inline variant.
      const bound=light?text*worst:text/worst
      const improve=(value,target)=>{
        const enough=color=>light?luminance(color)*target<=bound:luminance(color)>=bound*target
        if(enough(value)||worst<target)return value
        let lo=0,hi=1
        for(let i=0;i<8;i++){
          const mid=(lo+hi)/2
          if(enough(blend(value,t.text,mid)))hi=mid
          else lo=mid
        }
        return blend(value,t.text,hi)
      }
      t.link=improve(t.accent,Math.min(4.5,worst*.81))
      if(!option.custom.secondary)t.hint=improve(t.hint,Math.min(4.5,worst*.78))
    }
    return {...option,smart,score,coating,opacity,worst,side:layers[1],input:layers[2]}
  }
  function planAppearance(scheme,map,seed,center,region,host){
    const groups=visibleRegions(map)
    const candidate=light=>estimate(themeCandidate(light,seed,scheme),groups,region,map?.center||center,scheme)
    if(scheme==='auto'&&groups){
      const day=candidate(true),night=candidate(false)
      if(Math.abs(day.score-night.score)>.015)return day.score<night.score?day:night
    }
    return candidate(scheme==='light'||(scheme!=='dark'&&nativeLight(scene,host)))
  }
  function liveAppearance(host){
    if(!lightMap)lightMap=measureImage(preview&&scene==='snow'&&!cfg.image?$('[data-scene=snow] canvas'):canvas)
    if(cfg.tone.mode==='auto'&&extracted===undefined)resolvedTone(nativeLight(scene,host))
    const key=JSON.stringify([cfg.scheme,cfg.tone,cfg.letters,host,innerWidth,innerHeight,cfg.crop,cfg.opacity,cfg.shade,cfg.side,cfg.input,cfg.untinted,extracted])
    if(lastLook?.map===lightMap&&lastLook.key===key)return lastLook.plan
    const plan=planAppearance(cfg.scheme,lightMap,extracted,lightMap?.center||extracted,cfg.crop,host)
    lastLook={map:lightMap,key,plan}
    return plan
  }
  const schemeButtons=(attr)=>Object.entries(schemes).map(([k,name])=>
    '<button type="button" data-'+attr+'="'+k+'">'+name+'</button>').join('')
  function described(plan,scheme){
    const mode=plan.light?'浅色':'深色'
    return (scheme==='auto'?'自动 · ':'')+mode+(plan.smart&&plan.coating.power?' · 底纹 '+plan.coating.power+'%':'')
  }
  function syncScheme(plan){
    const {light,custom,t,adjusted}=plan
    const key=light?'light':'dark'
    const enabled=active&&adjusted
    if(enabled)controls.style.setProperty('--panel-scheme',key)
    else controls.style.removeProperty('--panel-scheme')
    controls.toggleAttribute('data-paper',active?light:lightMode)
    for(const b of shadow.querySelectorAll('[data-scheme]'))b.setAttribute('aria-pressed',b.dataset.scheme===cfg.scheme)
    $('#schemeHint').textContent=described(plan,cfg.scheme)
    const requested=Object.entries(custom)
    const corrected=requested.some(([k,v])=>t[k]!==v)
    const ratio=plan.worst<21?'正文参考对比度 '+plan.worst.toFixed(1)+'∶1':''
    $('#letterHint').textContent=[light?'浅色模式':'深色模式',ratio,
      corrected?'为可读性修正了明暗':'',plan.worst<4.5?'对比度偏低，可调整正文底纹':''].filter(Boolean).join(' · ')
    $('#letterReset').disabled=!requested.length
    for(const k of Object.keys(letters)){
      const picker=$('[data-letter-color='+k+']'),field=$('[data-letter-hex='+k+']')
      const v=custom[k]||t[k]
      picker.value=v
      if(shadow.activeElement!==field||field.dataset.mode!==key){
        field.value=v.toUpperCase();field.removeAttribute('aria-invalid')
      }
      field.dataset.mode=key
      picker.parentElement.toggleAttribute('data-set',!!custom[k])
      picker.parentElement.querySelector('button').disabled=!custom[k]
    }
  }
  function bindAppearance(){
    for(const b of shadow.querySelectorAll('[data-scheme]'))b.onclick=()=>{
      if(pending||cropEdit)return
      cfg.scheme=b.dataset.scheme
      changed()
    }
    for(const b of shadow.querySelectorAll('[data-draft]'))b.onclick=()=>{
      if(!cropEdit||cropEdit.busy)return
      cropEdit.scheme=b.dataset.draft
      updateCrop()
    }
    for(const k of Object.keys(letters)){
      const picker=$('[data-letter-color='+k+']'),field=$('[data-letter-hex='+k+']')
      const set=(v,live=false)=>{
        const target=cfg.letters[field.dataset.mode]
        if(validColor(v))target[k]=v.toLowerCase()
        else delete target[k]
        toneChanged(live)
      }
      picker.oninput=()=>set(picker.value,true)
      picker.onchange=()=>set(picker.value)
      field.oninput=()=>{field.dataset.edited='true';field.removeAttribute('aria-invalid')}
      field.onblur=()=>{
        if(!field.dataset.edited)return
        delete field.dataset.edited
        const v=cleanHex(field.value)
        if(v){field.value=v.toUpperCase();set(v)}
        else{
          field.value=picker.value.toUpperCase()
          field.setAttribute('aria-invalid','true')
          $('#letterHint').textContent='请输入六位十六进制色值，原值已保留。'
        }
      }
      field.onkeydown=ev=>{if(ev.key==='Enter'&&!ev.isComposing){ev.preventDefault();field.blur()}}
      picker.parentElement.querySelector('button').onclick=()=>set('')
    }
    $('#letterReset').onclick=()=>{
      cfg.letters[$('[data-letter-hex=text]').dataset.mode]={}
      changed()
    }
    for(const id of ['cropOff','cropSmart','cropTune'])$('#'+id).onclick=()=>{
      if(!cropEdit||cropEdit.busy)return
      const c=cropEdit.c
      c.assist=id==='cropSmart'
      c.dim=id==='cropTune'
      cropHex.removeAttribute('aria-invalid')
      updateCrop()
    }
  }
  function checked(raw,scene='snow') {
    const t=themes[scene]
    const out=t?{...defaults,blur:0,syncFrost:false,shade:t.shade,side:t.alpha}:{...defaults}
    out.tone=readTone(raw?.tone)
    out.scheme=Object.hasOwn(schemes,raw?.scheme)?raw.scheme:'default'
    out.letters=readLetters(raw?.letters)
    if(Object.hasOwn(motionNames,raw?.motion))out.motion=raw.motion
    if(Object.hasOwn(typefaces,raw?.font))out.font=raw.font
    out.fontName=localName(raw?.fontName)
    if(out.font==='custom'&&!out.fontName)out.font='auto'
    if(typeof raw?.wide==='boolean')out.wide=raw.wide
    if(typeof raw?.untinted==='boolean')out.untinted=raw.untinted
    if(typeof raw?.syncFrost==='boolean')out.syncFrost=raw.syncFrost
    for(const [key,,max] of fields)
      if(Number.isInteger(raw?.[key]))out[key]=Math.min(max,Math.max(0,raw[key]))
    if(raw?.image instanceof Blob)out.image=raw.image
    if(out.image&&raw?.crop){
      const edit=readCrop(raw.crop)
      if(edit){
        out.crop=edit
        if(raw.original instanceof Blob){
          out.cover=out.image
          out.image=raw.original
        }
      }
    }
    return out
  }
  function cleanTitle(value){
    if(typeof value!=='string')return ''
    return value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,32)
  }
  function unpack(record){
    const profiles={snow:checked(record)}
    for(const k of Object.keys(themes))profiles[k]=checked(record?.profiles?.[k],k)
    const library=[],ids=new Set()
    for(const entry of Array.isArray(record?.library)?record.library:[]){
      const name=cleanTitle(entry?.name)
      if(!name||typeof entry.id!=='string'||!/^u[\da-f]{24}$/.test(entry.id)||ids.has(entry.id)||
          typeof entry.base!=='string'||!Object.hasOwn(names,entry.base))continue
      ids.add(entry.id)
      const mini=typeof entry.mini==='string'&&entry.mini.length<48000&&/^data:image\/webp;base64,[a-z0-9+/=]+$/i.test(entry.mini)?entry.mini:''
      library.push({id:entry.id,name,base:entry.base,p:checked(entry.p,entry.base),line:entry.line===true,mini})
    }
    const slot=library.find(x=>x.id===record?.selected)||null
    const scene=slot?.base||(Object.hasOwn(names,record?.scene)?record.scene:'fjord')
    return {scene,profiles,library,slot,baseLine:record?.threadLine===true}
  }
  const prior=old?.snapshot({...names,crop:true,library:true})
  const legacy=prior&&(!Object.hasOwn(prior.cfg,'font')||!Object.hasOwn(prior.cfg,'tone'))
  const savedSettings=(legacy||(prior&&(!Object.hasOwn(prior.cfg,'scheme')||
    !Array.isArray(prior.record?.library))))?await storage('read').catch(()=>null):null
  let {scene,profiles,library,slot,baseLine}=unpack(prior ? prior.record||prior.cfg : await storage('read').catch(()=>null))
  let cfg=slot?.p||profiles[scene],threadLine=slot?slot.line:baseLine
  function coverProfile(profile){
    if(!profile.cover||!profile.crop)return profile
    const {cover,image,...rest}=profile
    return {...rest,image:cover,original:image}
  }
  function record(){
    // Built-in records stay in their previous locations, including the flat snow profile.
    const {snow,...others}=Object.fromEntries(Object.entries(profiles).map(([k,p])=>[k,coverProfile(p)]))
    const entries=library.map(item=>({...item,p:coverProfile(item.p)}))
    return {...snow,threadLine:baseLine,scene,profiles:others,library:entries,selected:slot?.id||null}
  }
  if(!slot)cfg.motion=profiles.snow.motion
  const sheet=new CSSStyleSheet()
  const mode=new CSSStyleSheet()
  // Pack the settings rules once. Slider input only changes the palette.
  const settingsSheet=/*SETTINGS*/''
  let settingsURL=''
  // On the home screen only the inner Body owns the surface radius. In an
  // existing thread the root itself owns it. Never paint both rectangles.
  const surface=':is([data-composer-surface-variant][data-composer-radius-variant],[data-composer-body][class*="ComposerSurface-"])'
  const composer=':is(.composer-surface-chrome,'+surface+',[class*="ComposerSurface-"][data-composer-surface-variant])'
  const footerBox=':is([class^="footer-"],[class*=" footer-"])'
  const editorPath=' > [data-thread-scroll-footer] [data-thread-composer-backdrop] '+composer
  const threadFooter='main '+footerBox+':has('+editorPath+')'
  const threadHost='main :is(.thread-scroll-container,.'+CSS.escape('group/thread-scroll-layout')+')'
  const threadGlass=threadHost+':has(> '+footerBox+editorPath+')'
  // Exact class selectors let Blink invalidate a named class instead of treating
  // unrelated class changes in a long transcript as possible diff/card edits.
  const group=name=>'.'+CSS.escape('group/'+name)
  const diffHeader=group('turn-diff-header')
  const diffParent='main :is(div,section,article)'
  const diffCard=diffParent+':has(> '+diffHeader+')'
  const diffRow=group('turn-diff-file-row')
  const rightPane=':is(aside,section)[data-app-shell-focus-area="right-panel"]'
  // Desktop mounts this strip in a separate titlebar slot outside the right pane.
  const stripNode=group('content-titlebar')+'[data-app-shell-focus-area="right-panel"]:not([aria-hidden=true])'
  const rightStrip='[data-app-shell-titlebar] '+stripNode
  // The shell clips the strip at the leading edge of the native controls.
  // Paint only that grid cell, not its overlapping parent or individual buttons.
  const liveStrip=stripNode+':not([hidden],[inert],.invisible)'
  const selectedChat=':is([data-tab-id^="sidechat:"],[data-tab-id^="sidechat-loading:"]):not([hidden],[inert],[aria-hidden=true]) [role=tab][aria-selected=true]:not([hidden],[inert],[aria-hidden=true])'
  const stripEdge=tab=>'[data-app-shell-titlebar]:not([data-app-shell-tab-row=true]):has(> [style*="clip-path"] > '+liveStrip+' '+tab+') > [data-app-shell-header-slot=end] > [data-app-shell-control-edge=right]'
  const stripSurface=':is('+rightStrip+','+stripEdge('[role=tab][aria-selected=true]')+')'
  const visibleLanding='[data-new-tab-scroll-root]:not([hidden],[aria-hidden=true],:is([hidden],[aria-hidden=true],[inert]) [data-new-tab-scroll-root])'
  const summary=':is([data-summary-panel-variant],'+group('summary-panel')+',[data-pip-obstacle="thread-summary-panel"])'
  const summaryRow=':is([data-slot="thread-summary-panel-item"],[data-slot="thread-summary-panel-item-button"],[data-slot="thread-summary-panel-item-link"],[data-summary-row])'
  const sidebarRow=':is([data-sidebar-cycle-item],:is(#app-shell-sidebar,.app-shell-left-panel,[data-app-navigation-rail]) :is(.sidebar-item,[data-sidebar-destination],[data-app-action-sidebar-thread-row])):not(:disabled,[aria-disabled=true])'
  const activeRow=':is([aria-current=page],[data-sidebar-active-conversation=true],[data-sidebar-active-conversation]:not([data-sidebar-active-conversation=false]) [data-sidebar-cycle-item])'
  // Active is distinct from bulk selection. Older rows expose only the wrapper or aria-current.
  const currentThread=':is([data-app-action-sidebar-thread-row],[data-sidebar-cycle-item]:not([data-sidebar-destination],[data-app-action-sidebar-project-row])):not(:disabled,[aria-disabled=true],[data-sidebar-thread-drag-overlay] *):is([data-app-action-sidebar-thread-active=true],:not([data-app-action-sidebar-thread-active])'+activeRow+')'
  const shortcutItem='section[role=dialog][aria-labelledby] > .grid > div'
  const shortcutButton=shortcutItem+' > button[role=checkbox][aria-checked]'
  const newTabCard='[data-new-tab-scroll-root] :is(.grid > button,.bg-neutral-soft-alpha,'+shortcutButton+')'
  const reply=':is([data-turn-key],[data-chatgpt-conversation-turn],.thread-scroll-container,[data-message-author-role=assistant],.markdown)'
  const outsideUser=':not([data-user-message-bubble],[data-user-message-bubble] *,[data-codex-composer-root] *)'
  // Native resource frames include fractional opacity classes and desktop:dark: variants.
  const resourceFrame=':is('+group('resource-card')+','+group('browser-card')+',[class*="--browser-card-interpolation"],[class*="[--resource-card-row-padding-x:"])'
  const cardFill=':is(.bg-surface-elevated,.bg-surface-elevated-secondary,.bg-surface-secondary,.bg-surface-card,[class*="bg-surface-elevated-secondary/"],[class*="bg-surface-elevated/"],[class*="bg-surface-card/"])'
  const resultTile=':is(.rounded-lg,.rounded-xl,.rounded-2xl,.rounded-3xl)'+cardFill+':not(button,a)'
  const resource=reply+' :is('+resourceFrame+','+resultTile+',[data-mcp-app-card],[data-automation-card],[data-review-comment-card])'+outsideUser
    +':not([data-code-block],[data-code-block] *,:has(> '+diffHeader+'),'+diffRow+' *)'
  const snippet=':is([data-code-block]:not([class*="WithPreview-"],.bg-transparent),.bg-token-text-code-block-background,[class*="CodeBlock-"]:not([data-composer-code-block]),.bg-execution-output)'+outsideUser
  const bar='[data-code-block] > :is([class*="StickyActionBar-"],[class*="ActionBar-"][data-markdown-copy=exclude]):not([class*="FloatingActionBar-"])'
  // Small actions only. Native window chrome, tab drags, editors and full rows
  // keep their own transforms and event handling.
  const actions=[
    'button.conversation-header-control','button[data-app-shell-sidebar-toggle]',
    'button[data-app-shell-sidebar-trigger]','button[data-app-shell-workspace-layout-toggle]',
    'button[data-thread-summary-panel-toggle]','button[data-app-shell-tab-close-button]',
    'button[data-viewer-action-menu-trigger]','button[data-viewer-header-overflow-trigger]',
    'button[data-composer-navigation-target]','button[data-composer-expand-toggle]',
    'button[data-composer-voice-start]','[data-composer-model-picker] button',
    '[data-codex-composer-root] button','[data-code-block-controls] button',
    'button[data-turn-disclosure-button]','button[data-turn-action-width]','.turn-action-controls button',
    '#app-shell-sidebar .sidebar-icon-button','#app-shell-sidebar [data-app-action-sidebar-project-create]',
    '#app-shell-sidebar :is(summary,button)[data-app-action-sidebar-section-toggle]',
    '[data-app-action-review-file-toggle]','[data-summary-panel-variant] header button',
    '[data-new-tab-scroll-root] .grid > button',diffHeader+' button',diffRow+' button'
  ].join(',')
  const skipPress=':disabled,[disabled],[aria-disabled=true],[aria-busy=true],[inert],[role=switch],[role=tab],[role=separator],[draggable=true],[data-sidebar-thread-actions-disabled=true],[data-sidebar-archive-motion]:not([data-sidebar-archive-motion=idle]),[data-entering],[data-exiting],[data-transitions-ready],[data-app-shell-window-controls]'
  const bareMenu='[data-radix-popper-content-wrapper] > [data-radix-menu-content][role=menu]:not([data-entering],[data-exiting],[data-entering-active],[data-exiting-active],[data-transitions-ready],[class*="animate-"],[class*="Popover-"],[class*="slideFrom"],[data-transitions-ready] *)'
  sheet.replaceSync(`
  html[data-summit] body {isolation:isolate;background:rgb(var(--sum-base)) !important}
  html[data-summit] #summit-wall {display:block;position:fixed;z-index:-1;inset:0;width:100%;height:100%;pointer-events:none;object-fit:cover;object-position:center;max-width:none;filter:blur(var(--sum-blur));opacity:var(--sum-opacity)}
  html[data-summit] [data-app-shell-frame] [class~="h-(--app-shell-application-menu-height)"] {
    background:rgb(var(--sum-base)) !important; color:var(--sum-text)
  }
  html[data-summit] :is(#root,#app,[data-app-shell-frame],[data-app-shell-page-surface],[data-app-shell-active-page],[data-codex-history-swipe-page], [class*="_PageSurfaceLayout_"],[class*="_MainContentSurface_"]):not(main),
  html[data-summit] :is(div,section,article):has(> :is(main[data-app-shell-main-surface], [data-app-shell-frame],#app-shell-sidebar)),
  html[data-summit] :where(div,section):has(main[data-app-shell-main-surface]):not(#app-shell-sidebar),
  html[data-summit] main[data-app-shell-main-surface] :where(div,section):has([role=main], [data-thread-composer-backdrop]):not([data-composer-surface-variant]),
  html[data-summit] main:is(.main-surface,[data-app-shell-main-surface]) :is([role="main"],[data-thread-composer-backdrop], [class*="_MainContentWorkspace_"],.bg-token-main-surface-primary:has([data-codex-composer-root])),
  html[data-summit] :is(#app-shell-sidebar,aside.app-shell-left-panel) nav
  {background:transparent !important}
  /* Desktop paints the opaque page behind main; ::after is the native outline. */
  html[data-summit] [data-app-shell-surface-backing],
  html[data-summit] [data-app-shell-surface-backing]::before,
  html[data-summit] main[data-app-shell-main-surface] > div:has(> [data-app-shell-main-pane])::before {
    background:transparent !important
  }
  html[data-summit] main:is(.main-surface,[data-app-shell-main-surface],[class*="_MainContentSurface_"]) {
    background:rgb(var(--sum-base)/var(--sum-read)) !important;
    box-shadow:none !important
  }
  html[data-summit] :is(#app-shell-sidebar,aside.app-shell-left-panel,[data-app-navigation-rail]) {
    background:rgb(var(--sum-sidebar)/var(--sum-side)) !important;
    box-shadow:none !important;backdrop-filter:none !important
  }
  html[data-summit] :is(.app-shell-left-panel,[data-app-navigation-rail]):has(#app-shell-sidebar),
  html[data-summit] #app-shell-sidebar :is(.app-shell-left-panel,[data-app-navigation-rail]){
    background:transparent !important;backdrop-filter:none !important
  }
  /* Standalone editors have no transcript footer. */
  html[data-summit] ${composer} {
    --composer-layout-surface-fill:transparent !important;
    --composer-layout-surface-backdrop-filter:none !important;
    background:transparent !important;backdrop-filter:none !important;
    border-color:transparent !important;box-shadow:none !important
  }
  html[data-summit] ${composer}:not(:has(${composer})) {
    --composer-layout-surface-fill:rgb(var(--sum-composer)/var(--sum-input)) !important;
    --composer-layout-surface-backdrop-filter:var(--sum-frost) !important;
    background:var(--composer-layout-surface-fill) !important;
    box-shadow:inset 0 0 0 1px var(--sum-line) !important;
    backdrop-filter:var(--composer-layout-surface-backdrop-filter) !important
  }
  html[data-summit] header:is(.app-header-tint,[data-app-shell-header-edge-scroll]){
    background:transparent !important;box-shadow:none !important
  }
  html[data-summit] :is([data-app-shell-titlebar],header[data-app-shell-header-edge-scroll]) {
    --header-tint:transparent;--codex-titlebar-tint:transparent
  }
  html[data-summit] ${sidebarRow}:is(:hover,:focus-visible,:has(:focus-visible),:has([aria-haspopup=menu][aria-expanded=true])) {
    background:var(--sum-hover) !important;color:var(--sum-text) !important
  }
  html[data-summit] ${sidebarRow}${activeRow},
  html[data-summit] #app-shell-sidebar :is(a,button)[aria-current=page] {
    background:var(--sum-selected) !important;color:var(--sum-text) !important
  }
  html[data-summit] ${sidebarRow}${activeRow}:is(:hover,:focus-visible,:has(:focus-visible)) {
    background:var(--sum-selected-hover) !important
  }
  html[data-summit] ${sidebarRow}:focus-visible,
  html[data-summit] ${summary} ${summaryRow}:focus-visible {
    outline:2px solid var(--sum-accent) !important;outline-offset:-2px
  }
  html[data-summit] [data-user-message-bubble] {
    background:var(--sum-bubble) !important;color:var(--sum-text) !important;
    box-shadow:none !important;backdrop-filter:none !important;
    border-radius:14px !important
  }
  html[data-summit] main :is(.markdown,[data-message-author-role=assistant]) a:not([role=button]){
    color:var(--sum-link) !important
  }
  /* Keep the transcript palette local. Never recolor previews, syntax spans or the desktop chrome. */
  @media screen {
    /* Activity logos carry the native page fill on the connector wrapper or
       the standalone tool glyph. Preserve the artwork, masks and foreground. */
    html[data-summit] main ${reply} .bg-surface.shrink-0.rounded-2xs:is(
      span.icon-xs.inline-flex.overflow-hidden,
      :is(svg,img).object-contain:is(.text-tertiary,.icon-xs)
    )${outsideUser}:not([data-code-block] *,[data-mcp-app-card] *,[data-app-shell-focus-area="right-panel"] *) {
      background-color:transparent !important
    }
    html[data-summit] ${resource} {
      --sum-resource:1;
      background:rgb(var(--sum-card)) !important;border-color:var(--sum-line) !important;
      --color-background-secondary-ghost-hover:var(--sum-hover);
      --color-background-secondary-soft-alpha:var(--sum-hover)
    }
    html[data-summit] ${resource}:is(button,a,[role=button],${resourceFrame}):is(:hover,:focus-visible,:focus-within) {
      background:color-mix(in srgb,var(--sum-accent) 15%,rgb(var(--sum-card))) !important
    }
    html[data-summit] ${resource}:is(:hover,:focus-within)[class*="hover:before:bg-background-secondary-ghost-hover"]::before {
      background:transparent !important
    }
    /* CodeSurface and StickyActionBar each paint a second, solid gray gradient.
       Reset the full background and keep the sticky top extension opaque. */
    html[data-summit] ${snippet} {
      --codeblock-background-color:rgb(var(--sum-card));
      --smoothing-background-color:rgb(var(--sum-card));
      background:rgb(var(--sum-card)) !important;border-color:var(--sum-line) !important
    }
    html[data-summit] ${bar}${outsideUser},
    html[data-summit] ${bar}${outsideUser}.sticky::before {
      background:var(--sum-bubble) !important;border-color:var(--sum-line) !important;
      --color-background-secondary-ghost-hover:var(--sum-hover)
    }
    html[data-summit] [data-code-block-source]${outsideUser} > pre,
    html[data-summit] [data-code-block-source]${outsideUser} > pre > code {
      background:transparent !important
    }
    html[data-summit] ${reply} :is(.inline-markdown,[data-markdown-copy="inline-code"],.bg-codex-editor-inline-code-background)${outsideUser}:not(pre *,[data-code-block] *) {
      background:var(--sum-inline) !important
    }
    html[data-summit] [data-code-block-controls]${outsideUser} {--sum-resource:1}
    @container style(--sum-resource: 1) {
      html[data-summit] :is(button,a)[class*="hover:bg-background-secondary-ghost-hover"]:is(:hover,:focus-visible) {
        background-color:var(--sum-hover) !important
      }
    }
  }
  /* The native diff uses a half-transparent card, then replaces row fills on hover. */
  html[data-summit] ${diffCard} {
    --sum-diff:1;
    background:rgb(var(--sum-card)) !important;border-color:var(--sum-line) !important;
    backdrop-filter:none !important
  }
  html[data-summit] ${diffParent} > ${diffHeader} {
    background:var(--sum-bubble) !important
  }
  html[data-summit] ${diffParent} > ${diffHeader} + div {
    background:rgb(var(--sum-card)) !important;border-color:var(--sum-line) !important
  }
  @container style(--sum-diff: 1) {
  html[data-summit] ${diffParent} :is(${diffRow} button,${diffHeader} + div > button) {
    background:rgb(var(--sum-card)) !important;color:var(--sum-secondary)
  }
  html[data-summit] ${diffParent} :is(${diffRow} button,${diffHeader} + div > button):is(:hover,:focus-visible) {
    background:color-mix(in srgb,var(--sum-accent) 15%,rgb(var(--sum-card))) !important;
    color:var(--sum-text)
  }
  }
  @media(min-width:1050px){
    html[data-summit=wide] main[data-app-shell-main-surface] :is(.thread-scroll-container,[data-thread-scroll-footer],[data-thread-user-message-navigation-content],.thread-composer-column) {
      --thread-content-responsive-max-width:var(--sum-width,min(63vw,1210px)) !important;
      --thread-content-max-width:var(--thread-content-responsive-max-width) !important;
    }
  }
  /* Keep layout, scroll handling and drag targets intact. Clear only decorative fills. */
  html[data-summit] [data-app-shell-fade][aria-hidden=true],
  html[data-summit] .app-shell-main-content-top-fade,
  html[data-summit] main :is([class^="footer-"],[class*=" footer-"],.pointer-events-none.absolute):has(> [data-thread-scroll-footer])::before,
  html[data-summit] main :is([class^="footer-"],[class*=" footer-"],.pointer-events-none.absolute):has(> [data-thread-scroll-footer])::after,
  html[data-summit] main :is(.thread-scroll-container,[data-thread-scroll-footer],[class*="transcriptBackdrop-"]) [aria-hidden=true].pointer-events-none.absolute:is([class^="background-"],[class*=" background-"]),
  html[data-summit] main [class*="transcriptBackdrop-"] > [aria-hidden=true],
  html[data-summit] :is([data-thread-composer-backdrop],.app-shell-main-content-top-fade)::before {
    background:transparent !important;box-shadow:none !important
  }
  /* Paint one lens between the transcript column and the z-20 composer.
     Keep the footer fallback for layouts where the scroller is a sibling. */
  @supports (anchor-scope:--thread-composer) and (top:anchor(--thread-composer top)) {
    html[data-summit] ${threadFooter} {
      anchor-scope:--thread-composer,--sum-editor
    }
    html[data-summit] main ${footerBox}${editorPath}:not(:has(${composer})) {
      anchor-name:--thread-composer,--sum-editor;
      --composer-layout-surface-backdrop-filter:none !important;
      backdrop-filter:none !important
    }
    html[data-summit] ${threadFooter}::after,
    html[data-summit] ${threadGlass}::after {
      content:"";pointer-events:none;position:absolute;z-index:-1;
      top:anchor(--sum-editor top,100%) !important;
      left:anchor(--sum-editor left,0px) !important;
      right:anchor(--sum-editor right,0px) !important;
      bottom:anchor(--sum-editor bottom,0px) !important;
      border-radius:var(--composer-radius,22px);
      backdrop-filter:var(--sum-frost) !important
    }
    html[data-summit] ${threadGlass} {--sum-thread-glass:1;anchor-scope:--sum-editor;isolation:isolate}
    html[data-summit] ${threadHost} > canvas[data-summit-backing] {
      display:block;pointer-events:none;position:absolute;z-index:-1;
      top:anchor(--sum-editor top,100%);left:anchor(--sum-editor left,0px);
      width:anchor-size(--sum-editor width,0px);height:anchor-size(--sum-editor height,0px);
      max-width:none;max-height:none;border-radius:var(--composer-radius,22px);
      background:rgb(var(--sum-base))
    }
    @container style(--sum-thread-glass: 1) {
      html[data-summit] ${threadHost} > [class*="scrollColumn-"] {isolation:isolate}
    }
    html[data-summit] ${threadHost} > ${footerBox}:has(${editorPath}) {anchor-scope:--thread-composer}
    html[data-summit] ${threadHost} > ${footerBox}:has(${editorPath})::after {backdrop-filter:none !important}
    html[data-summit] ${threadGlass}::after {z-index:19}
  }
  html[data-summit] :is([data-codex-composer-root],[data-chatgpt-composer],[data-composer-surface-variant]) :is(.composer-placeholder,[class*="opacity-"][class*="composer-editor-placeholder-opacity"]),
  html[data-summit] .composer-placeholder,
  html[data-summit] [data-composer-surface-variant] textarea::placeholder,
  html[data-summit] [data-composer-surface-variant] .ProseMirror :is(.placeholder,[data-placeholder])::before,
  html[data-summit] [data-composer-surface-variant] .ProseMirror .placeholder {
    color:var(--sum-hint) !important;opacity:1 !important
  }
  /* The titlebar outlives its tab body. Give every viewer a solid strip by
     default, and use the sidebar tint only for the wallpaper landing page. */
  html[data-summit] ${stripSurface},
  html[data-summit] [data-app-shell-panel-header] {
    background:rgb(var(--sum-card)) !important;color:var(--sum-text)
  }
  html[data-summit]:has(${rightPane} ${visibleLanding}) ${stripSurface},
  html[data-summit] ${rightPane}:has(${visibleLanding}) {
    background:rgb(var(--sum-sidebar)/var(--sum-side)) !important;
    backdrop-filter:none !important
  }
  /* Group each transcript turn for painting. Unlike transform/contain,
     isolation leaves fixed descendants, scroll anchors and overflow alone. */
  html[data-summit] .thread-scroll-container div[data-turn-key] {
    isolation:isolate
  }
  /* The visible titlebar is a separate slot. A retained side chat in
     an inactive tab must not affect file, browser or landing tabs. */
  html[data-summit]:has([data-app-shell-main-pane]:not([data-app-shell-workspace-layout=full],[data-app-shell-right-panel-full-width=true],[hidden],[inert],[aria-hidden=true]) ~ ${rightPane}:not([inert],[hidden],[aria-hidden=true]))
    :is(:is(${rightStrip},[data-app-shell-titlebar] [data-app-shell-panel-header]):not([aria-hidden=true],[inert],[hidden]):has(${selectedChat}),${stripEdge(selectedChat)}) {
    background:transparent !important;backdrop-filter:none !important
  }
  html[data-summit] ${rightStrip} [role=tab]:hover {
    background-color:var(--sum-hover) !important
  }
  html[data-summit] ${rightStrip} [role=tab][aria-selected=true] {
    background-color:var(--sum-selected) !important
  }
  html[data-summit] ${rightStrip} [role=tab][aria-selected=true]:hover {
    background-color:var(--sum-selected-hover) !important
  }
  /* The summary may occupy a dock, a floating card or a full-width panel.
     Its list can be shorter than the host, including the empty state. */
  html[data-summit] ${rightPane}:has([data-summary-panel-variant],${group('summary-panel')}),
  html[data-summit] ${summary},
  html[data-summit] [data-thread-summary-card-host] [data-summary-panel-variant] {
    background:rgb(var(--sum-card)) !important;color:var(--sum-text)
  }
  html[data-summit] ${summary} header.sticky,
  html[data-summit] ${summary} header.sticky::before {
    background:var(--sum-bubble) !important;color:var(--sum-secondary)
  }
  html[data-summit] ${summary} ${summaryRow}:not(:disabled,[aria-disabled=true]):is(:hover,:focus-visible,:has(:focus-visible)) {
    background:color-mix(in srgb,var(--sum-accent) 15%,rgb(var(--sum-card))) !important
  }
  html[data-summit] ${summary} ${summaryRow}:is([aria-current=true],[aria-current=page],[aria-selected=true]) {
    background:color-mix(in srgb,var(--sum-accent) 24%,rgb(var(--sum-card))) !important
  }
  html[data-summit] ${rightPane} :where(div,section):has(${visibleLanding}),
  html[data-summit] [data-new-tab-scroll-root] {
    background:transparent !important;backdrop-filter:none !important
  }
  /* Codex also paints an inner tile on hover. Keep one solid surface on the button. */
  html[data-summit] ${newTabCard} > .bg-secondary-soft {
    background:transparent !important
  }
  html[data-summit] [data-new-tab-scroll-root] :is([class*="--viewer-control-height"],.bg-surface-elevated-secondary),
  html[data-summit] ${newTabCard} {
    background:rgb(var(--sum-card)) !important;
    color:var(--sum-text) !important;
    box-shadow:inset 0 0 0 1px var(--sum-line) !important
  }
  html[data-summit] ${newTabCard}:is(:hover,:focus-visible,:has(:focus-visible,[data-state=open]),[data-state=open]) {
    background:color-mix(in srgb,var(--sum-accent) 15%,rgb(var(--sum-card))) !important
  }
  /* Keep native pin icons, drag handles, keyboard focus and sortable transforms. */
  html[data-summit] [data-new-tab-scroll-root] ${shortcutButton}[aria-checked=true] {
    box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--sum-accent) 46%,transparent) !important
  }
  html[data-summit] [data-new-tab-scroll-root] ${shortcutButton} + button:is(:hover,:focus-visible,[aria-pressed=true]) {
    background:var(--sum-hover) !important;color:var(--sum-accent) !important
  }
  html[data-summit] [data-new-tab-scroll-root] ${shortcutButton}:has(+ button[aria-pressed=true]) {
    box-shadow:inset 0 0 0 1px var(--sum-accent),0 6px 16px #0b142733 !important
  }
  html[data-summit] :is(.markdown,[data-message-author-role=assistant]) {color:var(--sum-text);text-shadow:none}
  html #summit-controls {all:initial;position:fixed;z-index:2147483000;right:22px;top:60px;pointer-events:none;-webkit-app-region:no-drag}
  /* Let the host own pane dimensions, scrolling, streamed text and menu placement. */
  ${motionRoot} {
    --sum-ease:cubic-bezier(.2,.72,.22,1);--sum-spring:${soft};
    --sum-touch:130ms;--sum-settle:340ms;--sum-entry:245ms;
    --sum-open:cubic-bezier(.27,.19,.28,1);--sum-natural:${natural};
    --sum-menu-time:230ms;--sum-menu-out:124ms;${surfaceMotion('soft')}
  }
  ${motionRoot}[data-summit-motion=brisk] {
    --sum-spring:${brisk};--sum-touch:95ms;--sum-settle:215ms;--sum-entry:165ms;
    --sum-menu-time:160ms;--sum-menu-out:90ms;${surfaceMotion('brisk')}
  }
  ${motionRoot}:not([data-summit-changing]) :is(${sidebarRow},${summaryRow},${diffRow} button,${newTabCard},
    ${group('resource-card')},${group('browser-card')},[data-code-block-controls] button,
    [data-app-shell-titlebar] [role=tab],[data-radix-menu-content] [role=menuitem],
    [data-settings-nav-scroll-container] [data-list-navigation-item=true],
    #app-shell-sidebar .sidebar-icon-button,button[data-app-shell-tab-close-button],
    button.conversation-header-control,button[data-thread-summary-panel-toggle],
    button[data-viewer-action-menu-trigger],button[data-viewer-header-overflow-trigger],
    [data-composer-overlay-floating-ui] [role=option],[data-summary-panel-variant] header button){
    transition:background-color var(--sum-touch) var(--sum-ease),color var(--sum-touch) var(--sum-ease)
  }
  ${motionRoot}:not([data-summit-changing]) button[data-composer-navigation-target=add-context]:not(:disabled,[aria-disabled=true]){
    transition:background-color var(--sum-touch) var(--sum-ease)
  }
  ${motionRoot} button[data-composer-navigation-target=add-context][aria-expanded=true]:not(:disabled,[aria-disabled=true]){
    background-color:var(--sum-hover)
  }
  /* Keep the light rim separate from the native input and the glass lens.
     Fade one painted outline instead of rasterizing a new shadow every frame. */
  ${motionRoot} ${surface}:not(:has(${composer}))::after{
    content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;
    opacity:0;transition:opacity var(--sum-entry) var(--sum-ease);
    box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--sum-accent) 55%,transparent),
      0 0 0 3px color-mix(in srgb,var(--sum-accent) 10%,transparent),0 6px 24px #11132618
  }
  ${motionRoot} ${surface}:not(:has(${composer})):focus-within::after{opacity:1}
  /* Only move the clipped body. The host still owns width, drag targets, titlebar
     and the full-screen motion value. Visibility can change without remounting. */
  @keyframes summit-dock-in{
    from{transform:translate3d(var(--sum-dock-x,var(--sum-dock-distance)),0,0);opacity:.84}
    to{transform:translate3d(0,0,0);opacity:1}
  }
  ${motionRoot} aside[data-app-shell-focus-area="right-panel"]:not([inert],[hidden],[aria-hidden=true])
    > div > .absolute.inset-0.overflow-hidden > div > .overscroll-y-contain{
    animation:summit-dock-in var(--sum-dock-time) var(--sum-natural) backwards
  }
  ${motionRoot} aside[data-app-shell-focus-area="right-panel"]
    > div > .absolute.inset-0.overflow-hidden > .right-0 > .overscroll-y-contain{--sum-dock-x:calc(-1 * var(--sum-dock-distance))}
  ${motionRoot} section[data-app-shell-focus-area="right-panel"]:not([inert],[aria-hidden=true]) :is(
    [data-summary-panel-variant] > section,[data-new-tab-scroll-root] > div,.sim-viewer > :first-child
  ):not([data-entering],[data-exiting],[data-transitions-ready]){
    transition:translate var(--sum-settle) var(--sum-spring);
    @starting-style{translate:10px 0}
  }
  /* Add context is a synthetic suggestions overlay, often portalled into body.
     Its parent computes placement and flipping. Leave that coordinate system alone. */
  @keyframes summit-context-in{
    from{transform:translate3d(0,var(--sum-pop-y,calc(-1 * var(--sum-pop-distance))),0);opacity:.98}
    to{transform:translate3d(0,0,0);opacity:1}
  }
  ${motionRoot} [data-composer-overlay-floating-ui]:has(> .contents):not([inert],[hidden],[aria-hidden=true],[data-avatar-overlay-context-menu]){
    transform-origin:10% 0%;
    animation:summit-context-in var(--sum-pop-time) var(--sum-natural) backwards
  }
  ${motionRoot} .-translate-y-full > [data-composer-overlay-floating-ui]:has(> .contents):not([data-avatar-overlay-context-menu]){
    --sum-pop-y:var(--sum-pop-distance);transform-origin:10% 100%
  }
  /* Only animate bare menu content. Radix positions its own wrapper. */
  @keyframes summit-menu-in{
    from{scale:.975;opacity:.34} to{scale:1;opacity:1}
  }
  @keyframes summit-menu-out{
    from{scale:1;opacity:1} to{scale:.978;opacity:0}
  }
  ${motionRoot} ${bareMenu}[data-state=open]{
    transform-origin:var(--radix-menu-content-transform-origin,50% 0%);
    animation:summit-menu-in var(--sum-menu-time) var(--sum-open)
  }
  ${motionRoot} ${bareMenu}[data-state=closed]{
    transform-origin:var(--radix-menu-content-transform-origin,50% 0%);
    pointer-events:none!important;
    animation:summit-menu-out var(--sum-menu-out) ease-out both
  }
  /* Embedded Dot owns a separate transcript and footer. Leave floating windows alone. */
  html[data-summit] .messaging-root:is(.messaging-embedded,.dot-call-transcript-panel):not([data-floating]){
    --sv-dot-in:color-mix(in srgb,var(--sv-dot-solid) 91%,transparent);
    --sv-dot-out:color-mix(in srgb,var(--sum-pick) 16%,var(--sv-dot-solid));
    --sv-dot-action:color-mix(in srgb,var(--sum-pick) 19%,var(--sv-dot-solid));
    --sv-dot-line:color-mix(in srgb,var(--sum-pick) 24%,transparent);
    color-scheme:var(--sum-pref-scheme);color:var(--sum-text)!important;background:transparent!important;
    font-family:var(--sum-pref-font)!important;
    --color-text:var(--sum-text);--color-text-primary:var(--sum-text);--color-text-secondary:var(--sum-secondary);
    --color-text-tertiary:var(--sum-hint);--color-text-user-message:var(--sum-text);
    --color-background-dot-message:var(--sv-dot-in);--color-background-user-message:var(--sv-dot-out);
    --messaging-outgoing-background:var(--sv-dot-out)!important;--messaging-outgoing-foreground:var(--sum-text)!important;
    --messaging-send-background:var(--sum-pick)!important;--messaging-send-foreground:var(--sum-pref-on)!important;
    --color-background-primary:var(--sum-pref-panel);--color-background-secondary:var(--sv-dot-in);
    --color-background-secondary-soft:var(--sum-pref-cap);--color-surface:var(--sum-pref-panel);
    --color-surface-elevated:var(--sum-pref-panel);--color-surface-elevated-secondary:var(--sum-pref-card);
    --color-border-primary:var(--sum-line);--color-border-secondary:var(--sum-line);
    --dot-activity-bubble-background:var(--sv-dot-in);--dot-activity-button-background:var(--sv-dot-action);
    --dot-activity-button-hover:color-mix(in srgb,var(--sum-pick) 30%,var(--sv-dot-solid));--color-text-accent:var(--sum-pick);
    --font-sans:var(--sum-pref-font);
    & :is(.workspace,.thread-pane,.conversation-viewport,.messages-scroll,.conversation-footer,.composer-disclaimer,.composer-wrap){
      background:transparent!important;border-color:transparent!important
    }
    /* Fade only the scrolling messages in the space reserved by the app. */
    &.messaging-embedded .conversation-viewport>.messages-scroll[data-role="messages-scroll"]{
      --sv-header:min(124px,var(--messaging-header-inset,0px));
      mask-image:linear-gradient(to bottom,transparent 0,transparent calc(.86 * var(--sv-header)),#000 var(--sv-header));
      scrollbar-color:color-mix(in srgb,var(--sum-pick) 50%,transparent) transparent
    }
    & .message-row{--sum-link:var(--sum-pick)}
    & .message-row.self{--message-send-fill:var(--sv-dot-out)}
    & :is(.message-bubble,.incoming-message-surface,.typing-bubble:not([data-inline]),.working-indicator,.composer-upload){
      background:var(--sv-dot-in)!important;color:var(--sum-text)!important;
      box-shadow:inset 0 0 0 1px var(--sv-dot-line)
    }
    & .message-row.self:not(.assistant) .message-bubble{
      background:var(--sv-dot-out)!important;color:var(--sum-text)!important
    }
    & .message-row .message-surface>.message-bubble:has([data-orbit-message-parts]){
      background:transparent!important;box-shadow:none
    }
    & :is([data-dot-file-card],[data-dot-link-card],.attachment-card,.dot-answer-part,.toast){
      background:var(--sum-pref-card)!important;color:var(--sum-text)!important;border-color:var(--sum-line)!important
    }
    & :is(.message-markdown,.message-body,.message-bubble,[data-fitted-message-text]){
      color:var(--sum-text)!important;font-family:var(--sum-pref-font)!important;--markdown-link-color:var(--sum-pick)
    }
    & .message-row .message-bubble:not(:has([data-orbit-message-parts])):is([data-orbit-message-text-part],:has(> .message-text),.assistant-bubble){
      padding:9px 16px
    }
    & .timestamp-divider{
      background:color-mix(in srgb,var(--sv-dot-solid) 76%,transparent);
      align-self:center;width:fit-content;margin-inline:auto;padding:2px 10px;border-radius:16px
    }
    & .message-row :is(a[href],.inline-mention){color:var(--sum-pick)!important;text-decoration:underline;text-underline-offset:2px}
    & .message-row :is(.message-code-block,pre){background:var(--sum-pref-cap)!important;color:var(--sum-text)!important}
    & .message-markdown code:not(pre *){background:var(--sum-inline)!important;color:var(--sum-text)!important}
    & :is(.timestamp-divider,[data-message-timestamp],.message-timestamp,.date-separator,.message-date,.unread-divider,.composer-disclaimer,.typing-indicator){
      color:var(--sum-secondary)!important
    }
    /* This anchor spans the whole bubble height. Only buttons get a fill. */
    & .message-inline-actions{
      background:transparent!important;box-shadow:none!important;border-color:transparent!important
    }
    & :is(.message-inline-actions button,[data-dot-request-action],.button:not(.ghost)){
      background:var(--sv-dot-action)!important;color:var(--sum-text)!important;border-color:var(--sum-line)!important
    }
    & :is(.message-inline-actions button,[data-dot-request-action],.button:not(.ghost)):hover:not(:disabled){
      background:color-mix(in srgb,var(--sum-pick) 30%,var(--sv-dot-solid))!important
    }
    & .composer-wrap :is(.ProseMirror,textarea,[contenteditable=true]){
      font-family:var(--sum-pref-font)!important;color:var(--sum-text)!important;caret-color:var(--sum-text)!important;
      --color-text:var(--sum-text);--color-text-secondary:var(--sum-secondary)
    }
    /* Only the actual rounded surface draws a fill and focus ring. The inner
       layout body is rectangular, except when it is itself a ComposerSurface. */
    & .composer-wrap [data-composer-body]:not([class*="ComposerSurface-"],.composer-surface-chrome,[data-composer-radius-variant]){
      background:transparent!important;box-shadow:none!important;backdrop-filter:none!important
    }
    & .composer-wrap ${composer}:not(:has(${composer})){
      --composer-layout-surface-fill:color-mix(in srgb,var(--sv-dot-solid) calc(100% * var(--sum-input)),transparent)!important;
      background:var(--composer-layout-surface-fill)!important;
      color:var(--sum-text)!important;border-radius:var(--composer-surface-border-radius,var(--composer-border-radius,24px))!important;
      box-shadow:inset 0 0 0 1px var(--sv-dot-line)!important
    }
    @media (forced-colors:none){
      & .composer-wrap ${composer}:not(:has(${composer})):focus-within{
        box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--sum-pick) 55%,transparent)!important
      }
      & .composer-wrap ${composer}::after{box-shadow:none!important}
    }
  }
  /* Dot's identity header can be portaled outside .messaging-root. */
  html[data-summit] :is(.messaging-root:is(.messaging-embedded,.dot-call-transcript-panel):not([data-floating]),[class~="group/orbit-profile"]){
    --sv-dot-solid:color-mix(in srgb,var(--sum-pick-panel) 62%,rgb(var(--sum-card)));
  }
  html[data-summit] [aria-hidden=true].pointer-events-none.text-surface[class*="anchor-size(width)"][class*="--app-shell-content-fade"]:is(
    [class*="overlappingThreadFade-"],:has(+ .pointer-events-none [data-orbit-profile-trigger]),.reply-chain-room-header
  ){background:none!important}
  html[data-summit] [class~="group/orbit-profile"]:has([data-orbit-profile-trigger]){
    color:var(--sum-text)!important;font-family:var(--sum-pref-font)!important;
    --color-text-primary:var(--sum-text);--color-text-secondary:var(--sum-secondary)
  }
  html[data-summit] [class~="group/orbit-profile"] span.bg-surface.shadow-hairline[aria-hidden=true]{
    background:var(--sv-dot-solid)!important;box-shadow:inset 0 0 0 1px var(--sum-line)!important
  }
  /* The More menu and the reorder dialog are rendered in separate portals. */
  html[data-summit] :is([role=menu]:has([data-sidebar-destination]),[role=dialog].sidebar-navigation:has([data-sidebar-nav-list]),
    [data-orbit-profile],[data-dot-sidebar],[data-dot-entity-sidebar],[data-dot-controls],[data-space-home-header],[data-sites-usage-summary]){
    --sv-more:color-mix(in srgb,var(--sum-pick-panel) 64%,var(--sum-pref-panel));
    --color-text-primary:var(--sum-text);--color-text-secondary:var(--sum-secondary);--color-text-tertiary:var(--sum-hint);
    --color-surface:var(--sv-more);--color-surface-secondary:var(--sum-pref-card);
    --color-background-secondary-ghost-hover:var(--sum-hover);--color-border:var(--sum-line);
    color-scheme:var(--sum-pref-scheme);color:var(--sum-text)!important;font-family:var(--sum-pref-font)!important
  }
  html[data-summit] :is([role=menu][data-radix-menu-content].no-drag:has([data-sidebar-destination]),[role=dialog].codex-dialog.sidebar-navigation:has([data-sidebar-nav-list])){
    background:var(--sv-more)!important;border-color:var(--sum-line)!important
  }
  html[data-summit] :is([role=menu]:has([data-sidebar-destination]) :is([data-sidebar-destination],[role=menuitem]),
    [role=dialog].sidebar-navigation [data-sidebar-nav-list] [role=listitem] > .sidebar-item,
    :is([data-orbit-profile],[data-dot-sidebar],[data-dot-controls]) :is([role=tab],[role=menuitem],button.ghost)):not(:disabled,[data-disabled],[aria-disabled=true]):is(:hover,:focus-visible,[data-highlighted]){
    background-color:color-mix(in srgb,var(--sum-pick) 18%,var(--sv-more))!important;
    color:var(--sum-text)!important;border-radius:9px
  }
  html[data-summit] :is([data-dot-sidebar],[data-orbit-profile]) [role=tab][aria-selected=true]{
    color:var(--sum-text)!important;background-color:var(--sum-selected)!important
  }
  html[data-summit] [data-app-shell-inline-page-header]:not([data-settings-panel] *,.settings-dialog *) > * > [data-sticky=true][class*="shell-"]::before{
    background:color-mix(in srgb,color-mix(in srgb,var(--sum-pick-panel) 65%,var(--sum-pref-cap)) 79%,transparent)!important;
    backdrop-filter:blur(8px);border-radius:14px;box-shadow:inset 0 0 0 1px var(--sum-line)
  }
  html[data-summit] :is([data-app-shell-inline-page-header],[data-space-home-header],[class~="@container-size/pr-page"]) .no-drag:has(> input):focus-within{
    border-color:var(--sum-pick)!important
  }
  html[data-summit] :is([data-appgen-row],[data-library-item] [data-library-card],[class~="@container-size/pr-page"] [role=row]:not(:has([role=columnheader]))):not([aria-disabled=true]):is(:hover,:focus-visible,:focus-within){
    background-color:color-mix(in srgb,var(--sum-pick) 14%,var(--sum-pref-panel))!important;
    color:var(--sum-text)!important
  }
  html[data-summit] [data-app-shell-inline-page-header] .grid[class*="/page-grid"] > [role=button].rounded-2xl.border.group{
    background-color:color-mix(in srgb,var(--sum-pick-panel) 46%,var(--sum-pref-card))!important;
    border-radius:14px!important
  }
  html[data-summit] [data-app-shell-inline-page-header] .grid[class*="/page-grid"] > [role=button].rounded-2xl.border.group:is(:hover,:focus-visible):not([aria-disabled=true]){
    background-color:color-mix(in srgb,var(--sum-pick) 19%,var(--sum-pick-panel))!important
  }
  html[data-summit] .messaging-root:is(.messaging-embedded,.dot-call-transcript-panel):not([data-floating]) .message-inline-actions--orbit .message-action-button{
    border-radius:50%!important
  }
  /* The desktop clips the main tint to the native sidebar-facing corners.
     Extend only this flat wallpaper wash through the transparent hairline. */
  html[data-summit][data-codex-os=win32] main[data-app-shell-main-surface=default].rounded-s-xl-base{
    border-start-start-radius:0!important;border-end-start-radius:0!important;
    background-clip:border-box!important
  }
  `+settingsSheet)
  const ui = new CSSStyleSheet()
  // Keep the panel self-contained: it also opens when the page skin is paused.
  const panelThemes={
    snow:{panel:'#21222d',text:'#f1effb',hint:'#c1c7de',accent:'#cbb3ff',on:'#241936',active:'#514568'},
    daylight:{panel:'#f8f7fc',text:'#252136',hint:'#514761',accent:'#6742a0',on:'#fff',active:'#e9e2f7'},
    ...themes
  }
  ui.replaceSync(`
    *{box-sizing:border-box}
    ${Object.entries(panelThemes).map(([k,t])=>`
      :host([data-panel=${k}]){
        --panel-bg:${t.panel};--panel-fg:${t.text};--panel-sub:${t.hint};
        --panel-accent:${t.accent};--panel-on:${t.on};--panel-selected:${t.active};
        --panel-scheme:${k==='ink'||k==='daylight'?'light':'dark'}
      }`).join('')}
    section,#note,#cropDialog{
      color-scheme:var(--panel-scheme);
      --edge-color:color-mix(in srgb,var(--panel-accent) 24%,var(--panel-bg));
      --tile:color-mix(in srgb,var(--panel-accent) 7%,var(--panel-bg));
      --well:color-mix(in srgb,black 14%,var(--panel-bg));
      --glint:color-mix(in srgb,var(--panel-accent) 12%,transparent);
      --halo:color-mix(in srgb,var(--panel-accent) 26%,transparent);
      --glass:color-mix(in srgb,var(--panel-bg) 96%,transparent);
      --track:color-mix(in srgb,var(--panel-fg) 19%,var(--panel-bg));
      scrollbar-color:var(--track) transparent
    }
    :host(:is([data-panel=ink],[data-panel=daylight])) section{
      --well:color-mix(in srgb,var(--panel-fg) 5%,var(--panel-bg))
    }
    :host([data-motion]){
      --settle:350ms;--touch:145ms;--exit:155ms;--spring:${soft};--ease:cubic-bezier(.2,.72,.22,1)
    }
    :host([data-motion=brisk]){--settle:218ms;--touch:95ms;--exit:105ms;--spring:${brisk}}
    [hidden]{display:none!important}
    section,button,#note{font:13px/1.5 "Segoe UI","Microsoft YaHei UI",sans-serif;color:var(--panel-fg)}
    section{width:min(326px,calc(100vw - 36px));max-height:calc(100dvh - 78px);overflow:auto;
      padding:19px 21px 16px;border:1px solid var(--edge-color);border-radius:22px;
      background:var(--glass);backdrop-filter:blur(14px);
      box-shadow:0 12px 42px #0d0c1829;pointer-events:auto;scrollbar-width:thin}
    .row,label{display:flex;align-items:center;justify-content:space-between;gap:8px}
    strong{font-size:18px;font-weight:600;letter-spacing:2px}
    small{color:var(--panel-sub);font-size:11px;letter-spacing:.25px}
    button{background:var(--tile);border:1px solid var(--edge-color);border-radius:10px;padding:7px 12px;cursor:pointer;white-space:nowrap}
    button:hover:not(:disabled){box-shadow:inset 0 0 0 40px var(--glint)}
    button:focus-visible,input:focus-visible{outline:2px solid var(--panel-accent);outline-offset:3px}
    #close,#toggle,#undo,#wipe{border:0;background:transparent;padding:4px;color:var(--panel-fg)}
    #close{font-size:22px;line-height:1;width:28px;height:28px;border-radius:50%;padding:0}
    #close:focus-visible{outline-offset:1px}
    #thumb{position:relative;margin:15px 0 12px;height:105px;border-radius:13px;overflow:hidden}
    #thumb canvas{display:block;width:100%;height:100%;object-fit:cover}
    #thumb div{position:absolute;inset:auto 0 0;align-items:center;padding:0 10px 9px}
    #title{font-size:12px;font-weight:600;line-height:18px;padding:3px 9px;border-radius:8px;
      background:color-mix(in srgb,var(--panel-bg) 86%,transparent);white-space:nowrap}
    #change{background:var(--glass);padding:5px 11px;font-size:12px}
    #sets{background:var(--well);border-radius:11px;padding:3px;margin-bottom:17px}
    #sets button{flex:1;padding:5px 0;border:0;color:var(--panel-sub);background:transparent}
    #sets button[aria-pressed=true]{color:var(--panel-fg);background:var(--panel-selected)}
    #tones{margin:0 0 12px}
    #toneModes{display:flex;align-items:center;gap:2px;background:var(--well);border-radius:10px;padding:3px;min-width:0}
    #toneModes button{padding:4px 11px;font-size:12px;border:0;border-radius:8px;background:none;color:var(--panel-sub)}
    #toneModes button[aria-pressed=true]{background:var(--panel-selected);color:var(--panel-fg);box-shadow:inset 0 0 0 1px var(--edge-color)}
    #toneEdit{margin-top:8px;padding:10px 11px;background:var(--tile);border:1px solid var(--edge-color);border-radius:13px}
    #seedRow{justify-content:flex-start;gap:6px}
    #tones input[type=color]{flex:none;width:25px;height:25px;padding:0;border:1px solid var(--edge-color);border-radius:8px;background:none;overflow:hidden;cursor:pointer}
    #tones input[type=color]::-webkit-color-swatch-wrapper{padding:0}
    #tones input[type=color]::-webkit-color-swatch{border:0;border-radius:6px}
    #tones input:disabled{cursor:default;opacity:1}
    #tones :is(#toneHex,[data-hex]){font:12px/1.5 Consolas,monospace;font-variant-numeric:tabular-nums;color:var(--panel-fg);width:75px;height:26px;border:1px solid var(--edge-color);background:var(--panel-bg);padding:2px 6px;border-radius:7px}
    #tones #toneHex:read-only{background:none;border-color:transparent;padding:0}
    #tones input[aria-invalid=true]{outline:2px solid var(--panel-accent)}
    #toneChips{display:flex;justify-content:space-between;gap:3px;flex:1;max-width:126px;margin-left:auto}
    #toneChips button{width:19px;height:19px;padding:0;border-radius:50%;background:var(--chip);border:1px solid var(--edge-color)}
    #toneChips button:is(:hover,[aria-pressed=true]){outline:1px solid var(--panel-accent);outline-offset:2px}
    #tonePreview{display:flex;align-items:center;gap:10px;margin-top:9px;color:var(--panel-sub);font-size:11px}
    #tonePreview div{flex:1;display:flex;overflow:hidden;border-radius:5px;outline:1px solid var(--edge-color)}
    #tonePreview i{height:13px;flex:1}
    #toneHint:not(:empty){display:block;margin-top:6px;color:var(--panel-sub);line-height:1.55}
    #toneAdvanced{margin-top:7px;color:var(--panel-fg);font-size:12px}
    #toneAdvanced summary{cursor:pointer;padding-block:3px;font-weight:500}
    #toneAdvanced summary:focus-visible{outline:2px solid var(--panel-accent);outline-offset:2px}
    #toneAdvanced label{justify-content:flex-start;margin-top:6px;font-size:12px}
    #toneAdvanced label span{margin-right:auto}
    #toneAdvanced [data-set] span::after{content:' •';color:var(--panel-accent)}
    #clearParts,#tuneSeed{font-size:12px;color:var(--panel-accent);background:var(--panel-bg);padding:4px 9px;border-radius:8px}
    #clearParts{display:block;margin:9px auto 0;width:100%}
    #tuneSeed{margin-left:auto}
    @media(max-width:365px){#toneModes button{padding-inline:7px}#seedRow{flex-wrap:wrap}#toneChips{max-width:none;flex-basis:100%;margin:5px 0 0;justify-content:space-around}}
    @media(max-height:1160px){#tones{margin-bottom:8px}}
    #fontRow{display:flex;align-items:center;gap:9px;min-width:0;margin:0 0 14px}
    #fontRow :is(select,input){font:inherit;font-size:12px;color:var(--panel-fg);background-color:var(--tile);
      border:1px solid var(--edge-color);border-radius:8px;min-width:0;height:30px;padding:0 7px}
    #fontRow select{flex:1;cursor:pointer}
    #fontRow select:focus-visible{outline:2px solid var(--panel-accent);outline-offset:2px}
    #fontRow option{background:var(--panel-bg);color:var(--panel-fg)}
    #fontRow input::placeholder{color:var(--panel-sub)}
    #fontSample{color:var(--panel-fg);font-size:15px;width:78px;white-space:nowrap;text-align:center;overflow:hidden;text-overflow:ellipsis}
    #fontRow:has(#fontEdit:not([hidden])) select{flex:0 0 82px}
    #fontEdit{position:relative;flex:1;min-width:0}
    #fontEdit input{width:100%;padding-right:30px}
    #fontEdit input[aria-invalid=true]{border-color:var(--panel-accent)}
    #fontApply{position:absolute;right:2px;top:2px;width:26px;height:26px;border-radius:7px;
      background:var(--panel-selected);padding:0;border:0;font-size:16px}
    input[type=checkbox]{accent-color:var(--panel-accent);width:16px;height:16px;cursor:pointer}
    @media(forced-colors:none){
      input[type=checkbox]{appearance:none;display:grid;place-content:center;border-radius:4px;
        border:1px solid color-mix(in srgb,var(--panel-sub) 70%,transparent);background:var(--tile)}
      input[type=checkbox]:hover{border-color:var(--panel-accent);box-shadow:0 0 0 3px var(--glint)}
      input[type=checkbox]:checked{background:var(--panel-accent);border-color:var(--panel-accent)}
      input[type=checkbox]:checked::before{content:"";width:4px;height:8px;box-sizing:content-box;
        border:solid var(--panel-on);border-width:0 2px 2px 0;transform:translateY(-1px) rotate(45deg)}
    }
    label:has(input[type=checkbox]),#lightHint{margin:0 0 12px;min-height:22px}
    label:has(input[type=checkbox]){cursor:pointer}
    #lightHint{color:var(--panel-sub)}
    label{font-size:13px}
    output{font-variant-numeric:tabular-nums;color:var(--panel-accent);font-size:12px}
    input[type=range]{appearance:none;display:block;width:100%;height:4px;border-radius:4px;margin:10px 0 19px;background:linear-gradient(to right,var(--panel-accent) var(--level),var(--track) var(--level));cursor:pointer}
    input::-webkit-slider-thumb{appearance:none;width:13px;height:13px;border-radius:50%;background:var(--panel-accent);border:2px solid var(--panel-bg);box-shadow:0 0 0 1px var(--halo)}
    #save{flex:1;background:var(--panel-accent);color:var(--panel-on);font-weight:600;border-color:transparent}
    #save:hover:not(:disabled){box-shadow:inset 0 0 0 40px color-mix(in srgb,var(--panel-on) 9%,transparent)}
    footer{border-top:1px solid var(--edge-color);margin-top:15px;padding-top:10px}
    footer button{font-size:12px}
    #note{pointer-events:none;margin-top:8px;background:var(--glass);padding:10px 14px;border-radius:13px;border:1px solid var(--edge-color);text-align:center}
    #status{display:block;margin-top:7px;text-align:center}
    #scenes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:12px 0 8px}
    #scenes button{padding:3px 3px 4px;overflow:hidden;font-size:12px;line-height:18px;color:var(--panel-fg);border-radius:11px}
    #scenes button[aria-pressed=true]{border-color:var(--panel-accent);background:var(--panel-selected)}
    #scenes canvas{display:block;width:100%;height:auto;aspect-ratio:1.62;margin-bottom:3px;border-radius:7px}
    #scenes button:hover{border-color:var(--panel-fg)}
    #scenes{position:relative}
    #scenes button[data-pending]{border-color:var(--panel-accent)}
    #scenes::after{content:'';position:absolute;pointer-events:none;inset:0 auto 0 0;border-radius:11px;
      width:calc((100% - 21px)/4);box-shadow:inset 0 0 0 1.5px var(--panel-accent);
      translate:calc(var(--scene-index,0) * (100% + 7px)) 0}
    :host([data-motion]) #scenes::after{transition:translate var(--settle) var(--spring)}
    :host([data-motion]) #scenes button{transition:scale var(--settle) var(--spring)}
    #scene-fade{position:fixed;pointer-events:none;inset:0;width:100vw;height:100vh;z-index:-2;
      object-fit:cover;max-width:none;opacity:0}
    :host([data-changing]) section{backdrop-filter:none;background:var(--panel-bg)}
    #reset{padding-inline:8px}
    section{overscroll-behavior:contain}
    @media(max-height:800px){#scenes{margin-top:6px}#scenes canvas{height:28px;object-fit:cover}}
    button:disabled{opacity:.5;cursor:default}
    .motion-label{font-size:13px;display:flex;justify-content:space-between;align-items:center;margin-top:11px}
    @media(max-height:1160px){
      section{padding-block:14px}
      #thumb{height:68px;margin:6px 0}
      #scenes{margin-top:8px}
      #scenes canvas{height:31px;object-fit:cover}
      #sets,#fontRow{margin-bottom:8px}
      input[type=range]{margin-bottom:10px}
      label:has(input[type=checkbox]),#lightHint{margin-bottom:6px}
      section #motion{margin-bottom:9px}
      footer{margin-top:10px;padding-top:7px}
    }
    @media(max-height:830px){
      section{padding:13px 17px}
      #thumb{height:64px}
      #motion{margin-bottom:10px}
      input[type=range]{margin-block:8px 11px}
      footer{margin-top:10px;padding-top:5px}
    }
    @media(max-width:370px){section{padding-inline:12px}.row{gap:4px}footer button{font-size:11px}}
    #motion{position:relative;isolation:isolate;padding:3px;display:flex;border-radius:11px;margin:7px 0 16px;background:var(--well)}
    #motion::before{content:"";position:absolute;inset:3px auto 3px 3px;width:calc((100% - 6px) / 3);background:var(--panel-selected);box-shadow:0 1px 4px #0f0c191a;border:1px solid var(--edge-color);box-sizing:border-box;border-radius:8px;z-index:-1;translate:calc(var(--choice,0) * 100%) 0}
    #motion button{flex:1;border:none;background:none;font-weight:500;padding:6px 0;color:var(--panel-sub)}
    #motion button[aria-pressed=true]{color:var(--panel-fg)}
    #rail{position:fixed;z-index:1;pointer-events:none;top:0;left:0;width:3px;height:17px;border-radius:3px;
      background:var(--sum-accent);box-shadow:0 0 7px color-mix(in srgb,var(--sum-accent) 36%,transparent);
      opacity:0;will-change:transform;transition:opacity 105ms ease-out}
    #rail[data-show]{opacity:1}
    [data-sum-exit]{position:fixed;z-index:-1;pointer-events:none;user-select:none;contain:strict}
    [data-sum-exit=pop]{border-radius:14px;background:rgb(var(--sum-card));
      box-shadow:0 1px 3px #0b0c1529,0 8px 20px #0b0c152e}
    [data-sum-exit=dock]{background:linear-gradient(var(--edge),var(--sum-line) 0 1px,
      rgb(var(--sum-card)/.54) 1px,transparent 100%)}
    :host(:not([data-motion])) #rail{display:none}
    :host([data-motion]) section,:host([data-motion]) #note{
      transform-origin:calc(100% - 28px) 12px;
      transition:opacity var(--touch) ease-out,scale var(--settle) var(--spring),translate var(--settle) var(--spring),display var(--settle) allow-discrete;
      @starting-style{opacity:0;scale:.962;translate:0 -9px}
    }
    :host([data-motion]) :is(section,#note)[hidden]{
      opacity:0;scale:.98;translate:0 -5px;pointer-events:none;
      transition:opacity var(--exit) ease-in,scale var(--exit) ease-in,translate var(--exit) ease-in,display var(--exit) allow-discrete
    }
    :host([data-motion]) #motion::before{transition:translate var(--settle) var(--spring)}
    /* Foregrounds and surfaces must change together when crossing light/dark. */
    :host([data-motion]) button{transition:box-shadow var(--touch) ease-out,scale var(--settle) var(--spring)}
    :host([data-motion]) button:active:not(:disabled){scale:.95;transition:scale 70ms ease-out}
    :host([data-motion]) input::-webkit-slider-thumb{transition:scale var(--settle) var(--spring),box-shadow var(--touch) ease-out}
    :host([data-motion]) input:active::-webkit-slider-thumb{scale:1.24;box-shadow:0 0 0 5px var(--halo)}
    @media(prefers-reduced-motion:reduce){
      section,#note,button,#motion::before,#scenes::after,input::-webkit-slider-thumb{transition:none!important}
    }
    :host([data-cropping]) :is(section,#note){visibility:hidden}
    :host([data-image]) #thumb div{pointer-events:none}
    :host([data-image]) #thumb button{pointer-events:auto}
    :host([data-image]) #thumb canvas{cursor:pointer}
    #thumb canvas:focus-visible{outline:2px solid var(--panel-accent);outline-offset:-3px}
    #cropDialog{position:fixed;inset:0;margin:auto;padding:0;border-radius:22px;border:1px solid var(--edge-color);
      color:var(--panel-fg);background:var(--panel-bg);font:13px/1.5 "Segoe UI","Microsoft YaHei UI",sans-serif;
      inline-size:min(1096px,calc(100vw - 48px));max-width:none;max-height:calc(100dvh - 40px);
      box-shadow:0 26px 100px #07031660;pointer-events:auto;overflow:hidden;-webkit-app-region:no-drag;user-select:none}
    #cropDialog[open]{display:flex;flex-direction:column}
    #cropDialog::backdrop{background:#07071099;pointer-events:auto}
    @keyframes crop-in{from{opacity:0;transform:translateY(5px) scale(.982)}to{opacity:1;transform:none}}
    :host([data-motion]) #cropDialog[open]{animation:crop-in 180ms var(--ease)}
    #cropHead{padding:17px 24px 13px}
    #cropHead>div{display:flex;align-items:center;gap:12px}
    #cropTitle{letter-spacing:.5px}
    #cropTag{font-size:12px;color:var(--panel-accent);background:var(--glint);border-radius:20px;padding:3px 11px}
    #cropClose{width:30px;height:30px;padding:0;font-size:21px;line-height:1;border-radius:50%;border:none;color:var(--panel-sub)}
    #cropBody{display:grid;grid-template-columns:minmax(0,1fr) clamp(322px,35%,394px);gap:24px;min-height:0;overflow:auto;
      padding:4px 24px 20px;scrollbar-width:thin;overscroll-behavior:contain}
    #cropBody>div{min-width:0}
    #cropLeft{display:flex;flex-direction:column}
    #cropBody b{font-size:14px;font-weight:600}
    #cropDialog small{font-size:12px;letter-spacing:0}
    .cropBar{height:38px;margin-bottom:9px;flex-shrink:0}
    .cropGroup{display:flex;gap:2px;background:var(--well);border-radius:10px;padding:3px}
    .cropGroup button{padding:4px 10px;color:var(--panel-sub);border:none;border-radius:8px;font-size:12px;background:transparent}
    .cropGroup button[aria-pressed=true]{background:var(--panel-selected);color:var(--panel-fg);box-shadow:inset 0 0 0 1px var(--edge-color)}
    #cropMat{background:color-mix(in srgb,#090716 24%,var(--well));border:1px solid var(--edge-color);
      position:relative;border-radius:14px;min-height:clamp(234px,39dvh,404px);flex:auto;overflow:hidden}
    #cropStage{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);touch-action:none;cursor:crosshair;
      background:var(--panel-bg);-webkit-user-drag:none}
    #cropSource{display:block;width:100%;height:100%;pointer-events:none}
    #cropBox{position:absolute;cursor:move;box-shadow:0 0 0 1px #fff,0 0 0 3000px #0708169e,inset 0 0 0 1px #0004}
    #cropBox:focus-visible{outline:1px solid var(--panel-accent);outline-offset:0}
    #cropBox:before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.36;
      background:linear-gradient(90deg,transparent calc(100% - 1px),#fffc 0) 0 0/33.3333% 100%,
      linear-gradient(transparent calc(100% - 1px),#fffc 0) 0 0/100% 33.3333%}
    #cropBox:hover:before,#cropStage[data-drag] #cropBox:before{opacity:.72}
    #cropBox i{position:absolute;width:22px;height:22px;display:grid;place-items:center}
    #cropBox i:before{content:"";display:block;width:11px;height:11px;background:#fff;border-radius:50%;box-shadow:0 1px 5px #0008}
    #cropBox [data-grip*=n]{top:-11px}#cropBox [data-grip*=s]{bottom:-11px}
    #cropBox [data-grip*=e]{right:-11px}#cropBox [data-grip*=w]{left:-11px}
    #cropBox :is([data-grip=ne],[data-grip=sw]){cursor:nesw-resize}
    #cropBox :is([data-grip=nw],[data-grip=se]){cursor:nwse-resize}
    #cropBox :is([data-grip=n],[data-grip=s]){left:15%;width:70%;cursor:ns-resize}
    #cropBox :is([data-grip=n],[data-grip=s]):before{width:20px;height:4px;border-radius:4px}
    #cropBox :is([data-grip=w],[data-grip=e]){top:15%;height:70%;cursor:ew-resize}
    #cropBox :is([data-grip=w],[data-grip=e]):before{height:20px;width:4px;border-radius:4px}
    #cropTools{margin-top:10px}
    #cropTools button{font-size:12px;padding:4px 9px}
    #cropTools :is(#cropIn,#cropOut){font-size:17px;width:28px;height:28px;line-height:18px;padding:0}
    #cropSize{font-variant-numeric:tabular-nums;color:var(--panel-sub)}
    #cropGuide{margin-top:6px}
    #cropFont{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:72%}
    #cropPreview{isolation:isolate;position:relative;display:flex;overflow:hidden;border-radius:14px;min-height:172px;
      height:clamp(186px,27dvh,248px);color:var(--p-text);background:rgb(var(--p-base));
      font:13px/1.55 var(--p-font);box-shadow:0 0 0 1px var(--edge-color)}
    #cropScene{z-index:-1;width:100%;height:100%;position:absolute;inset:0;object-fit:cover}
    #cropRail{width:15%;padding:14px 8px;display:flex;flex-direction:column;gap:13px;
      background:var(--p-side);color:var(--p-text)}
    #cropRail svg{margin-left:4px}
    #cropRail span{height:4px;border-radius:6px;background:currentColor;opacity:.35}
    #cropRail span:nth-of-type(1){background:var(--p-link);opacity:.9}
    #cropRail span:last-child{width:60%}
    #cropChat{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between;gap:4px;padding:12px 7%}
    #cropBubble{align-self:end;background:var(--p-bubble);border-radius:13px;padding:5px 10px;max-width:100%}
    #cropText{overflow:hidden;flex:1;display:flex;justify-content:center;flex-direction:column;line-height:1.58}
    #cropText>span{font-size:12px;color:var(--p-prose-link,var(--p-link))}
    #cropInput{display:flex;gap:8px;align-items:center;font-size:12px;padding:6px 9px;border-radius:12px;
      background:var(--p-input);color:var(--p-sub);box-shadow:inset 0 0 0 1px var(--p-line)}
    #cropInput div{margin-left:auto;border-radius:50%;width:19px;height:19px;display:grid;place-items:center;background:var(--p-link);color:var(--p-on)}
    #cropOptions{margin-top:16px;border-top:1px solid var(--edge-color);padding-top:14px}
    #cropOptions label[for=cropDim]{margin:0}
    #cropDim{appearance:none;display:block;position:relative;flex:none;width:33px;height:19px;border:0;
      border-radius:20px;background:var(--track);margin:0}
    #cropDim:before{content:"";position:absolute;left:3px;top:3px;width:13px;height:13px;border-radius:50%;border:0;background:var(--panel-fg);transform:none}
    #cropDim:checked{background:var(--panel-accent)}
    #cropDim:checked:before{left:17px;background:var(--panel-on);border:none;transform:none;box-sizing:border-box}
    #cropAdjust{margin-top:12px}
    #cropToneRow{flex-wrap:wrap}
    #cropValue{gap:5px;border-radius:9px;padding:4px 6px;background:var(--well);border:1px solid var(--edge-color)}
    #cropHex{border:0;border-radius:3px;background:none;width:61px;font:12px Consolas,monospace;color:var(--panel-fg);padding:1px}
    #cropHex[aria-invalid=true]{outline:1px solid #ef7766}
    #cropColor{border:1px solid var(--edge-color);border-radius:6px;width:22px;height:22px;background:none;padding:0;overflow:hidden;cursor:pointer}
    #cropColor::-webkit-color-swatch-wrapper{padding:0}
    #cropColor::-webkit-color-swatch{border:none}
    #cropHelp{display:block;margin-top:9px;min-height:18px}
    #cropFoot{padding:14px 24px;border-top:1px solid var(--edge-color);gap:8px;flex-wrap:wrap}
    #cropFoot>div{margin-left:auto}
    #cropFoot button{min-width:76px;padding:8px 16px}
    #cropApply{background:var(--panel-accent);color:var(--panel-on);border-color:transparent;font-weight:600}
    @media(max-width:825px){
      #cropDialog{inline-size:min(594px,calc(100vw - 18px));max-height:calc(100dvh - 18px);border-radius:16px}
      #cropBody{grid-template-columns:minmax(0,1fr);gap:10px;padding:0 15px 14px}
      #cropMat{min-height:clamp(165px,29dvh,300px)}
      #cropHead,#cropFoot{padding:10px 15px}
      #cropFoot small{font-size:11px}
      #cropDialog .cropGroup button{padding-inline:7px}
      #cropPreview{height:192px}
      #cropTools{flex-wrap:wrap}
      #cropFoot>div{flex:1;justify-content:flex-end}
    }
    @media(max-height:540px){#cropHead,#cropFoot{padding-block:6px}#cropFoot small{display:none}}
    #cropFont{margin-left:auto;max-width:55%}
    #cropFull{padding:4px 9px;font-size:12px;color:var(--panel-accent)}
    #cropDialog .cropDetail{display:none}
    #cropDraw[aria-pressed=true]{background:var(--panel-selected);border-color:var(--panel-accent)}
    #cropStage[data-draw] #cropBox,#cropStage[data-draw] #cropBox i{cursor:crosshair}
    #cropDialog[data-full]{position:fixed;margin:0;inline-size:100vw;height:100dvh;max-height:none;border:0;border-radius:0}
    #cropDialog[data-full] :is(#cropHead,#cropLeft,#cropFoot,#cropOptions,.cropBar b,#cropFont){display:none}
    #cropDialog[data-full] #cropBody{display:block;padding:0;overflow:hidden}
    #cropDialog[data-full] .cropBar{position:absolute;top:14px;right:18px;height:auto;z-index:2;margin:0}
    #cropDialog[data-full] #cropFull{padding:8px 15px;background:var(--panel-bg);box-shadow:0 3px 12px #0002}
    #cropDialog[data-full] #cropPreview{height:100dvh;border-radius:0;font-size:var(--p-size);line-height:1.75}
    #cropDialog[data-full] #cropRail{width:clamp(188px,17vw,265px);padding:25px 21px;gap:23px}
    #cropDialog[data-full] #cropRail svg{display:none}
    #cropDialog[data-full] #cropRail span{display:none}
    #cropDialog[data-full] #cropRail .cropDetail{font-size:14px;padding:0 2px}
    #cropRail .cropDetail div{padding:8px 12px;margin:4px -6px}
    #cropRail .cropDetail .cropCurrent{border-radius:10px;background:var(--p-active)}
    #cropRail .cropDetail small{display:block;margin:26px 6px 12px;color:var(--p-sub)}
    #cropRail .cropDetail b{font:600 17px "Segoe UI",sans-serif;display:block;margin:0 5px 18px}
    #cropDialog[data-full] #cropChat{height:100%;overflow:auto;max-width:100%;gap:24px;padding:clamp(65px,13dvh,170px) max(22px,calc((100% - var(--p-width) - clamp(188px,17vw,265px)) / 2)) 30px}
    #cropDialog[data-full] #cropBubble{padding:10px 16px;border-radius:18px}
    #cropDialog[data-full] #cropText{min-height:max-content;justify-content:flex-start;gap:15px}
    #cropDialog[data-full] #cropText b{font-size:1.36em}
    #cropDialog[data-full] #cropText span{font-size:.94em}
    #cropDialog[data-full] #cropInput{padding:14px 20px;min-height:88px;font-size:14px;border-radius:22px;align-items:flex-start}
    #cropDialog[data-full] #cropInput div{width:29px;height:29px;align-self:flex-end}
    #cropDialog[data-full] .cropDetail{display:block}
    #cropDialog[data-full] #cropCard{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;
      border-radius:14px;border:1px solid var(--p-line);background:var(--p-card);padding:17px 19px}
    #cropCard span{color:var(--p-sub)}
    @media(min-width:826px){#cropOptions{min-height:154px}}
    @media(max-width:825px){
      #cropDialog[data-full] #cropRail{display:none}
      #cropDialog[data-full] #cropChat{padding-inline:7%}
      #cropFoot small{display:none}
      #cropDialog #cropFoot>div{margin:0}
      #cropDialog #cropFoot button{flex:auto}
      #cropTools>div{gap:5px}
      #cropTools button{padding-inline:6px}
      #cropFont{max-width:48%}
    }
    @media(max-width:375px){#cropSize{font-size:11px}#cropTools{gap:3px}#cropTools>div{margin-left:auto}#cropTools :is(#cropIn,#cropOut){width:22px}}
    @media(max-height:480px){#cropDialog[data-full] #cropChat{padding-block:56px 15px;gap:12px}}
    :host([data-paper]) :is(section,#cropDialog){--well:color-mix(in srgb,var(--panel-fg) 6%,var(--panel-bg))}
    .schemeRow{margin:0 0 8px}
    .schemeRow .cropGroup{flex:1;max-width:226px}
    .schemeRow .cropGroup button{padding:5px 3px;flex:1}
    .schemeRow .cropGroup button:first-child{flex:1.6}
    #letterAdvanced{margin:0 0 11px;font-size:12px}
    #letterAdvanced summary{cursor:pointer;user-select:none;padding-block:3px}
    #letterAdvanced summary:focus-visible{outline:2px solid var(--panel-accent)}
    #schemeHint{float:right;color:var(--panel-sub)}
    #letterAdvanced label{padding:4px 0;gap:8px}
    #letterAdvanced label span{flex:1}
    #letterAdvanced label[data-set] span::after{content:" •";color:var(--panel-accent)}
    #letterAdvanced input[type=color]{width:24px;height:24px;padding:0;border-radius:7px;border:1px solid var(--edge-color);overflow:hidden;background:transparent;cursor:pointer}
    #letterAdvanced input::-webkit-color-swatch-wrapper{padding:0}
    #letterAdvanced input::-webkit-color-swatch{border:0}
    #letterAdvanced [data-letter-hex]{background:var(--well);border:1px solid var(--edge-color);width:78px;padding:5px 6px;color:var(--panel-fg);font:12px Consolas,monospace;border-radius:7px}
    #letterAdvanced [aria-invalid=true]{outline:1px solid #ed8076}
    #letterAdvanced button{padding:4px 9px;font-size:12px}
    #letterReset{margin:6px 0 2px;width:100%}
    #letterHint{display:block;line-height:1.6;margin-top:5px}
    #cropOptions{min-height:185px}
    #cropVeilRow{margin-top:12px}
    #cropOptions #cropHelp{min-height:34px}
    @media(max-width:360px){.schemeRow{gap:4px}.schemeRow .cropGroup button{font-size:11px;padding-inline:1px}}
    #library{margin:8px 0 12px}
    #libBar strong{font-size:13px;letter-spacing:0;margin-right:auto}
    #libBar strong small{font-weight:400}
    #library button{font-size:12px;border-radius:8px;padding:4px 8px}
    #library :is(#libAdd,#libConfirm,#libSave){background:var(--panel-accent);color:var(--panel-on)}
    #library #libRows{display:grid;grid-template-columns:minmax(0,1fr);gap:3px;max-height:154px;overflow:auto;scrollbar-width:thin}
    #libRows:not(:empty){margin-top:6px}
    #libRows .row{gap:2px;min-width:0;padding:2px;border-radius:11px;background:var(--well)}
    #libRows .row[data-current]{background:var(--panel-selected);box-shadow:inset 0 0 0 1px var(--panel-accent)}
    #library #libRows button{background:transparent;border:0;padding:4px 5px;min-width:24px}
    #libRows .libPick{display:flex;align-items:center;gap:8px;text-align:left;flex:1;min-width:0}
    #libRows .libPick span{overflow:hidden;text-overflow:ellipsis}
    #libRows .libPick i{box-shadow:inset 0 0 0 1px var(--edge-color)}
    #libCount:not(:empty){display:inline-block;margin-left:4px;background:var(--well);padding:0 6px;border-radius:10px}
    #libRows{position:relative}
    #library #libRows button:not(.libPick){flex-shrink:0}
    #library #libRows button:disabled{opacity:.36}
    #libRows .libPick i{display:block;flex:none;width:37px;height:24px;background:var(--panel-accent) center/cover;border-radius:6px}
    #libRows .libPick[aria-pressed=true]::after{content:'✓';margin-left:auto;color:var(--panel-accent)}
    #libRows button:focus-visible{outline-offset:-2px}
    #libEdit,#libRemove{margin-top:8px;padding:8px;background:var(--well);border-radius:11px}
    #libEdit .row{gap:5px}
    #libName{flex:1;min-width:0;width:100%;padding:5px 7px;background:var(--panel-bg);color:var(--panel-fg);font:inherit;border:1px solid var(--edge-color);border-radius:7px}
    #libName:focus-visible{outline:1px solid var(--panel-accent)}
    #libGuide{display:block;margin-top:6px}
    #libQuestion{display:block;overflow-wrap:anywhere;margin-bottom:7px}
    #library #libDelete{background:#ad3035;color:white;border-color:transparent}
    #libPrompt{margin-top:6px}
    #libTip{overflow-wrap:anywhere}
    #scenes[data-custom]::after{visibility:hidden}
    #title{max-width:56%;min-width:0;overflow:hidden;text-overflow:ellipsis}
    #cropHead>div{min-width:0}
    #cropHead>div strong{flex:none}
    #cropTag{white-space:nowrap;min-width:0;text-overflow:ellipsis;overflow:hidden;max-width:min(40vw,320px)}
    #cropClose{flex:none}
    #library #libSave{flex:none}
    @media(max-width:470px){
      #cropDialog #cropFoot>div{gap:5px;width:100%}
      #cropDialog #cropFoot button{min-width:0;padding:8px 5px;font-size:12px}
    }
  `)
  shadow.adoptedStyleSheets=[ui]
  shadow.innerHTML=`<section hidden aria-label="星幕外观">
    <div class="row"><strong>星幕 V2</strong><small>Ctrl + Alt + B</small><button id="close" aria-label="关闭">×</button></div>
    <div id="scenes" role="group" aria-label="外观主题">${Object.entries(names).map(([id,name])=>'<button data-scene="'+id+'"><canvas width="172" height="106" aria-hidden="true"></canvas>'+name+'</button>').join('')}</div>
    <div id="library">
      <div class="row" id="libBar"><strong>我的主题 <small id="libCount"></small></strong>
        <button id="libManage" hidden>管理</button><button id="libAdd" title="复制当前外观，另存为新主题">＋ 新建</button></div>
      <div id="libRows" role="group" aria-label="自定义主题"></div>
      <div id="libEdit" hidden>
        <div class="row"><input id="libName" aria-label="主题名称" maxlength="32" autocomplete="off" placeholder="主题名称">
          <button id="libCancel">取消</button><button id="libConfirm">新建</button></div>
        <small id="libGuide" role="status"></small>
      </div>
      <div id="libRemove" hidden><span id="libQuestion"></span>
        <div class="row"><button id="libKeep">取消</button><button id="libDelete">确认删除</button></div>
      </div>
      <div id="libPrompt" class="row" hidden><small id="libTip" role="status"></small><button id="libSave">保存外观</button></div>
    </div>
    <div class="motion-label">动效<small id="motionHint"></small></div>
    <div id="motion" role="group" aria-label="动效">${Object.entries(motionNames).map(([k,name])=>'<button data-choice="'+k+'">'+name+'</button>').join('')}</div>
    <div id="thumb"><canvas width="576" height="216"></canvas><div class="row"><span id="title">自定 · 夜空</span>
    <button id="change">更换壁纸</button></div></div>
    <input type="file" hidden accept="image/png,image/jpeg,image/webp,image/avif">
    <div class="row" id="sets">${Object.keys(presets).map(p=>'<button>'+p+'</button>').join('')}</div>
    <div class="row schemeRow"><span>外观模式</span>
      <div class="cropGroup" role="group" aria-label="外观模式">${schemeButtons('scheme')}</div>
    </div>
    <details id="letterAdvanced">
      <summary>文字颜色<small id="schemeHint"></small></summary>
      ${Object.entries(letters).map(([k,label])=>'<label><input data-letter-color="'+k+'" type="color" aria-label="'+label+'颜色"><span>'+label+'</span><input data-letter-hex="'+k+'" maxlength="7" autocomplete="off" spellcheck="false" aria-label="'+label+'色值"><button type="button">自动</button></label>').join('')}
      <small id="letterHint" aria-live="polite"></small>
      <button type="button" id="letterReset">本模式文字跟随配色</button>
    </details>
    <div id="tones">
      <div class="row">
        <span>主题色</span>
        <div id="toneModes" role="group" aria-label="主题色来源">
          <button data-palette="default" title="只恢复本主题原色，保留壁纸和其他参数">原色</button>
          <button data-palette="auto" title="随当前壁纸自动取色">壁纸取色</button>
          <button data-palette="manual">手动</button>
        </div>
      </div>
      <div id="toneEdit" hidden>
        <div class="row" id="seedRow">
          <input id="tonePicker" type="color" aria-label="选择主色">
          <input id="toneHex" aria-label="主色十六进制值" maxlength="7" spellcheck="false" autocomplete="off" placeholder="#RRGGBB">
          <span id="toneChips">${['#71d6c5','#73acfb','#b398fa','#ed8caa','#f8b66c'].map(c=>'<button data-seed="'+c+'" aria-label="主色 '+c+'" style="--chip:'+c+'"></button>').join('')}</span>
          <button id="tuneSeed">以此微调</button>
        </div>
        <div id="tonePreview" aria-label="实际配色预览">
          <span>实际配色</span><div>${['强调色',...Object.values(colorParts)].map(s=>'<i title="'+s+'"></i>').join('')}</div>
        </div>
        <small id="toneHint" aria-live="polite"></small>
        <details id="toneAdvanced">
          <summary>分项调色</summary>
          <div class="parts">${Object.entries(colorParts).map(([key,label])=>
            '<label><input type="color" aria-label="'+label+'颜色" data-part="'+key+'"><span>'+label+'</span><input type="text" aria-label="'+label+'色值" data-hex="'+key+'" maxlength="7" spellcheck="false" autocomplete="off"></label>').join('')}</div>
          <button id="clearParts">分项跟随主色</button>
        </details>
      </div>
    </div>
    <div id="fontRow">
      <label for="font">字体</label>
      <select id="font" title="当前主题的侧栏、消息和输入文字">${Object.entries(typefaces).map(([id,[name]])=>'<option value="'+id+'">'+name+'</option>').join('')}</select>
      <span id="fontSample" aria-hidden="true">春山 Aa</span>
      <div id="fontEdit" hidden>
        <input id="fontName" type="text" maxlength="96" spellcheck="false" autocomplete="off" aria-label="本机字体名称" placeholder="本机字体名" title="输入已安装的字体名称，按回车应用">
        <button id="fontApply" type="button" aria-label="应用字体" title="应用字体">↵</button>
      </div>
    </div>
    ${fields.map(([k,label,max])=>`<label for="${k}">${label}<output></output></label><input id="${k}" type="range" min="0" max="${max}">`).join('')}
    <label for="syncFrost">输入框模糊跟随壁纸<input id="syncFrost" type="checkbox"></label>
    <label for="untinted">侧栏和输入框仅压暗<input id="untinted" type="checkbox"></label>
    <div id="lightHint" class="row" hidden>侧栏和输入框仅压暗<small>仅深色可用</small></div>
    <label for="threadLine">会话侧线 · 所有主题<input id="threadLine" type="checkbox"></label>
    <label for="wide">宽版对话与输入框<input id="wide" type="checkbox"></label>
    <div class="row"><button id="reset">恢复默认</button><button id="save">保存外观</button></div>
    <footer class="row"><button id="toggle">原始外观</button><button id="undo">上次保存</button><button id="wipe">清除记录</button></footer>
    <small id="status" role="status"></small>
  </section><div id="note" hidden></div><div id="rail" aria-hidden="true"></div>
  <dialog id="cropDialog" aria-labelledby="cropTitle">
    <div id="cropHead" class="row">
      <div><strong id="cropTitle">调整壁纸</strong><span id="cropTag"></span></div>
      <button type="button" id="cropClose" aria-label="取消并关闭">×</button>
    </div>
    <div id="cropBody">
      <div id="cropLeft">
        <div class="row cropBar"><b>显示区域</b>
          <div class="cropGroup" role="group" aria-label="框选比例">
            <button data-aspect="window">当前窗口</button><button data-aspect="wide">16∶9</button><button data-aspect="free">自由</button>
          </div>
        </div>
        <div id="cropMat">
          <div id="cropStage">
            <canvas id="cropSource"></canvas>
            <div id="cropBox" tabindex="0" role="group" aria-label="移动选框，方向键微调，加减号缩放" aria-describedby="cropGuide">
              <i data-grip="n"></i><i data-grip="e"></i><i data-grip="s"></i><i data-grip="w"></i>
              <i data-grip="ne"></i><i data-grip="nw"></i><i data-grip="se"></i><i data-grip="sw"></i>
            </div>
          </div>
        </div>
        <div id="cropTools" class="row"><output id="cropSize"></output>
          <div class="row"><button id="cropDraw" aria-pressed="false" title="在原图任意位置按下并拖动">重新框选</button><button id="cropOut" aria-label="缩小画面">−</button><button id="cropIn" aria-label="放大画面">+</button><button id="cropReset">重置选框</button></div>
        </div>
        <small id="cropGuide">拖动移位，拖边角调整大小。滚轮缩放，方向键微调。</small>
      </div>
      <div id="cropRight">
        <div class="row cropBar"><b>会话预览</b><small id="cropFont"></small><button id="cropFull" type="button" aria-pressed="false">整窗预览</button></div>
        <div id="cropPreview" aria-label="当前字体与配色预览">
          <canvas id="cropScene"></canvas>
          <div id="cropRail" aria-hidden="true"><div class="cropDetail"><b>星幕</b><div>＋　新建会话</div><div>搜索</div><small>项目</small><div class="cropCurrent">傍晚散步路线</div><div>周末的摄影计划</div><div>湖边观鸟笔记</div></div><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="1.5" y="2" width="13" height="12" rx="2.5"/><path d="M6 2v12"/></svg><span></span><span></span><span></span></div>
          <div id="cropChat">
            <div id="cropBubble">傍晚去哪儿散步？</div>
            <div id="cropText"><b>沿湖走一圈</b><div>从西岸出发，趁日落前到桥上看晚霞。</div><div class="cropDetail">今天的风很轻，适合从林荫道慢慢走过去。等路灯亮起来，再沿着湖边的小路往回走。</div><div class="cropDetail" id="cropCard">西岸　→　石桥　→　林荫道 <span>2.8 km　约 40 分钟</span></div><span>查看路线 ↗</span></div>
            <div id="cropInput"><span>＋</span> 继续对话<div>↑</div></div>
          </div>
        </div>
        <div id="cropOptions">
          <div class="row schemeRow"><span>外观模式</span>
            <div class="cropGroup" role="group" aria-label="预览外观模式">${schemeButtons('draft')}</div>
          </div>
          <div class="row" id="cropVeilRow"><b>正文区域底纹</b>
            <div class="cropGroup" id="cropStrategy" role="group" aria-label="正文底纹方式">
              <button type="button" id="cropOff">关闭</button><button type="button" id="cropSmart">自动</button><button type="button" id="cropTune">手动</button>
            </div>
            <input type="checkbox" id="cropDim" role="switch" aria-label="正文区域底纹">
          </div>
          <div id="cropAdjust" hidden>
            <label for="cropPower">强度<output id="cropPowerVal"></output></label>
            <input type="range" min="0" max="100" step="1" id="cropPower">
            <div class="row" id="cropToneRow"><span>色调</span>
              <div class="cropGroup" role="group" aria-label="压暗色调">
                <button id="cropAuto">自动</button><button id="cropManual">手动</button>
              </div>
              <div class="row" id="cropValue"><input id="cropColor" type="color" aria-label="压暗颜色"><input id="cropHex" aria-label="十六进制压暗色" type="text" maxlength="7" spellcheck="false" autocomplete="off"></div>
            </div>
          </div>
          <small id="cropHelp"></small>
        </div>
      </div>
    </div>
    <div id="cropFoot" class="row">
      <small id="cropStatus" role="status">保留原图，应用后可在外观菜单中保存。</small>
      <div class="row"><button id="cropCancel">取消</button><button id="cropNew" title="保留当前主题，将选框与外观复制到新主题">另存为新主题</button><button id="cropApply">应用壁纸</button></div>
    </div>
  </dialog>`
  const $=s=>shadow.querySelector(s)
  const panel=$('section'), note=$('#note'), picker=$('[type=file]')
  const fontPicker=$('#font'), fontName=$('#fontName'), fontSample=$('#fontSample')
  const toneHex=$('#toneHex'),tonePicker=$('#tonePicker'),advanced=$('#toneAdvanced')
  const partKeys=Object.keys(colorParts)
  const toneVars={bg:'panel',fg:'text',sub:'hint',accent:'accent',on:'on',selected:'active'}
  let toneFrame=0,toneOwner,toneSource=''
  function syncTone(tuned,original){
    const {mode,seed,parts}=cfg.tone
    const manual=mode==='manual'
    const source=mode==='auto'?extracted:manual?seed:original.accent
    toneSource=source||original.accent
    for(const [token,prop] of Object.entries(toneVars)){
      const name='--panel-'+token
      if(tuned&&active)controls.style.setProperty(name,tuned[prop])
      else controls.style.removeProperty(name)
    }
    for(const b of shadow.querySelectorAll('[data-palette]'))b.setAttribute('aria-pressed',b.dataset.palette===mode)
    if(toneOwner!==cfg){
      advanced.open=false
      toneOwner=cfg
      for(const n of shadow.querySelectorAll('#tones [aria-invalid]'))n.removeAttribute('aria-invalid')
    }
    $('#toneEdit').hidden=mode==='default'
    if(mode==='default')return
    const sync=(picker,field,value)=>{
      if(picker.value!==value)picker.value=value
      if(field!==shadow.activeElement||field.readOnly){
        field.value=value.toUpperCase()
        field.removeAttribute('aria-invalid')
      }
    }
    tonePicker.disabled=toneHex.readOnly=!manual
    sync(tonePicker,toneHex,toneSource)
    $('#toneChips').hidden=advanced.hidden=!manual
    $('#tuneSeed').hidden=manual
    $('#tonePreview').hidden=!tuned
    if(!tuned?.colors){
      $('#toneHint').textContent='未能读取壁纸颜色，已沿用主题原色。'
      return
    }
    const dim=cfg.untinted&&!controls.hasAttribute("data-paper")
    const swatches=[tuned.accent,...partKeys.map(k=>dim&&(k==='side'||k==='editor')?'#000000':tuned.colors[k])]
    shadow.querySelectorAll('#tonePreview i').forEach((el,i)=>{
      el.style.backgroundColor=swatches[i]
      el.title=['强调色',...Object.values(colorParts)][i]+' '+swatches[i].toUpperCase()
    })
    for(const b of shadow.querySelectorAll('[data-seed]'))b.setAttribute('aria-pressed',b.dataset.seed===source)
    const notes=[]
    if(manual){
      const explicit=Object.keys(parts).length
      for(const k of partKeys){
        const picker=$('[data-part='+k+']'),box=$('[data-hex='+k+']')
        sync(picker,box,parts[k]||tuned.colors[k])
        picker.parentElement.toggleAttribute('data-set',!!parts[k])
      }
      $('#clearParts').disabled=!explicit
      if(explicit)notes.push('带圆点的分项已单独设色')
    }else notes.push('更换壁纸时自动更新')
    if(tuned.accent!==source||manual&&partKeys.some(k=>parts[k]&&parts[k]!==tuned.colors[k]))
      notes.push('已为文字对比度调整明暗')
    if(dim)notes.push('「仅压暗」优先于侧栏和输入框配色')
    $('#toneHint').textContent=notes.join(' · ')
  }
  function toneChanged(live=false){
    if(toneFrame)cancelAnimationFrame(toneFrame)
    toneFrame=0
    const apply=()=>{toneFrame=0;if(!disposed)changed()}
    if(live)toneFrame=requestAnimationFrame(apply)
    else apply()
  }
  function selectTone(mode,fromImage=false){
    const tone=cfg.tone
    if(mode==='manual'&&(fromImage||!tone.seed)){
      tone.seed=toneSource
      tone.parts={}
    }
    tone.mode=mode
    if(mode!=='manual')advanced.open=false
    toneChanged()
    if(mode==='default')status('已恢复主题原色，保留壁纸和其他设置')
  }
  for(const b of shadow.querySelectorAll('[data-palette]'))b.onclick=()=>selectTone(b.dataset.palette)
  $('#tuneSeed').onclick=()=>selectTone('manual',true)
  $('#clearParts').onclick=()=>{cfg.tone.parts={};toneChanged()}
  const cleanHex=raw=>{
    const value=raw.trim().replace(/^#/,'').toLowerCase()
    return /^[0-9a-f]{6}$/.test(value)?'#'+value:''
  }
  function inputTone(k,value,live=false){
    if(cfg.tone.mode!=='manual'||!validColor(value))return
    if(k)cfg.tone.parts[k]=value
    else cfg.tone.seed=value
    toneChanged(live)
  }
  for(const b of shadow.querySelectorAll('[data-seed]'))b.onclick=()=>inputTone('',b.dataset.seed)
  for(const k of ['',...partKeys]){
    const picker=k?$('[data-part='+k+']'):tonePicker
    const field=k?$('[data-hex='+k+']'):toneHex
    picker.oninput=()=>inputTone(k,picker.value,true)
    picker.onchange=()=>inputTone(k,picker.value)
    field.oninput=()=>{
      field.removeAttribute('aria-invalid')
      field.dataset.edited='true'
    }
    function commit(){
      if(!field.dataset.edited||field.readOnly)return
      delete field.dataset.edited
      const color=cleanHex(field.value)
      if(color){
        field.value=color.toUpperCase()
        field.removeAttribute('aria-invalid')
        inputTone(k,color)
      }else{
        field.value=picker.value.toUpperCase()
        field.setAttribute('aria-invalid','true')
        $('#toneHint').textContent='请输入六位十六进制色值，例如 #75B9F0。已保留原值。'
      }
    }
    field.onblur=commit
    field.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing){e.preventDefault();commit()}
    }
  }
  bindAppearance()
  let fontOwner=null
  function showFont(){
    if(fontOwner!==cfg){
      fontOwner=cfg
      fontPicker.value=cfg.font
      fontName.value=cfg.fontName
      fontName.removeAttribute('aria-invalid')
      fontPicker.options[0].textContent=scene==='ink'?'主题默认 · 松烟宋体':'主题默认'
    }
    const custom=fontPicker.value==='custom'
    $('#fontEdit').hidden=!custom
    fontSample.hidden=custom
    fontSample.style.fontFamily=readingFace()||'var(--font-content,system-ui)'
  }
  // A browser may report true for document.fonts.check even for a missing
  // system family. Compare two fallbacks on demand, without listing local fonts.
  function matchesLocalFont(name){
    const ctx=document.createElement('canvas').getContext('2d')
    if(!ctx)return true
    for(const sample of ['春山明月天地','WiMi 0123456789','あいうえお','한글']){
      for(const fallback of ['monospace','serif','sans-serif']){
        ctx.font='48px '+fallback
        const w=ctx.measureText(sample)
        ctx.font='48px '+JSON.stringify(name)+','+fallback
        const m=ctx.measureText(sample)
        if(['width','actualBoundingBoxLeft','actualBoundingBoxRight','actualBoundingBoxAscent','actualBoundingBoxDescent'].some(k=>w[k]!==m[k]))return true
      }
    }
    return false
  }
  let active=true, timer, clearTimer, serial=0, disposed=false, mounted=false
  let priorFocus=null
  // Hand the transform track to the browser. On reversal use its timeline to
  // resume at the current sample and velocity without reading computed styles.
  const rail=$('#rail')
  let flight=null,row=null,goal=0,pendingRow=null,railFrame=0
  const followRow='#app-shell-sidebar :is([data-app-action-sidebar-thread-row],[data-sidebar-cycle-item])'
  // Activation can finish after focus has settled. Only watch the short rail's own row.
  const railState=new MutationObserver(()=>{
    if(!pendingRow&&row?.matches(currentThread))dismissRail()
  })
  const translate=(x,y)=>'translate3d('+x+'px,'+y.toFixed(3)+'px,0)'
  function interrupt(){
    if(!flight)return [goal,0]
    const {animation,points,step}=flight
    const phase=Math.min(points.length-1,Math.max(0,(animation.currentTime||0)/step))
    const i=Math.floor(phase), a=points[i], b=points[i+1]||a
    animation.cancel()
    flight=null
    return [a[0]+(b[0]-a[0])*(phase-i),a[1]+(b[1]-a[1])*(phase-i)]
  }
  function cancelPendingRail(){
    if(railFrame)cancelAnimationFrame(railFrame)
    railFrame=0
    pendingRow=null
  }
  function dismissRail(){
    if(!pendingRow&&!row)return
    railState.disconnect()
    cancelPendingRail()
    document.removeEventListener('scroll',dismissRail,true)
    if(!row)return
    if(flight){
      const x=flight.x
      rail.style.transform=translate(x,interrupt()[0])
    }
    row=null
    rail.removeAttribute('data-show')
  }
  function fly(x,y,velocity){
    const w=cfg.motion==='soft'?29:46, a=w*(cfg.motion==='soft' ? .82 : .94)
    const b=Math.sqrt(w*w-a*a), dx=y-goal, duration=cfg.motion==='soft'?350:225
    const points=[],step=duration/32
    for(let i=0;i<32;i++){
      const dt=step*i/1000,c=Math.cos(b*dt),s=Math.sin(b*dt)/b,decay=Math.exp(-a*dt)
      points.push([goal+decay*(dx*c+(velocity+a*dx)*s),decay*(velocity*c-(a*velocity+w*w*dx)*s)])
    }
    points.push([goal,0])
    const animation=rail.animate({transform:points.map(p=>translate(x,p[0]))},{duration,easing:'linear'})
    if(document.timeline.currentTime!=null)animation.startTime=document.timeline.currentTime
    flight={animation,points,step,x}
    animation.onfinish=()=>{if(flight?.animation===animation)flight=null}
  }
  function follow(e){
    if(!controls.hasAttribute('data-motion')||!e.target?.closest)return
    const next=e.target.closest(followRow)
    if(!next&&row&&e.target.closest('#app-shell-sidebar nav')&&Math.abs(e.clientY-goal-8)<34)return
    if(!next || e.buttons || next.matches(':disabled,[aria-disabled=true],[inert] *,[aria-hidden=true] *'))return dismissRail()
    if(next===row)return cancelPendingRail()
    if(next===pendingRow&&e.type!=='focusin')return
    if(!pendingRow&&!row)
      document.addEventListener('scroll',dismissRail,{capture:true,passive:true,once:true,signal:events.signal})
    pendingRow=next
    if(e.type==='focusin'){
      if(railFrame)cancelAnimationFrame(railFrame)
      return placeRail()
    }
    if(!railFrame)railFrame=requestAnimationFrame(placeRail)
  }
  // Only measure the row the pointer actually reached by the next paint.
  function placeRail(){
    railFrame=0
    const next=pendingRow
    if(!next?.isConnected||!enabledMotion()||!next.matches(followRow)||(threadLine&&next.matches(currentThread))||
      next.matches(':disabled,[aria-disabled=true],[inert] *,[aria-hidden=true] *'))return dismissRail()
    const box=next.getBoundingClientRect()
    if(box.width<80||box.height<18||box.height>92)return dismissRail()
    const [y,velocity]=interrupt(), x=Math.round(box.left+4)
    goal=box.top+(box.height-17)/2
    rail.style.transform=translate(x,goal)
    if(row && Math.abs(y-goal)<=175)fly(x,y,velocity)
    if(!row)rail.setAttribute('data-show','')
    if(threadLine){
      railState.disconnect()
      railState.observe(next,{attributeFilter:['aria-current','data-app-action-sidebar-thread-active','data-sidebar-active-conversation']})
      if(next.parentElement&&!next.hasAttribute('data-app-action-sidebar-thread-active'))
        railState.observe(next.parentElement,{attributeFilter:['data-sidebar-active-conversation']})
    }
    row=next
    pendingRow=null
  }
  function leave(e){
    const target=pendingRow||row
    if(!target||target.contains(e.relatedTarget instanceof Node?e.relatedTarget:null))return
    if(!e.relatedTarget?.closest?.(followRow)&&!(e.type==='pointerout'&&e.relatedTarget?.matches?.('#app-shell-sidebar nav')))dismissRail()
  }
  const presses=new Map(),surfaces=new Map(),departures=new Map()
  // A docked inspector participates in flex layout. Opening consumes the
  // inspector's outer margin, closing returns the same space to the main pane.
  // Never change the app's width, drag state, scroll offsets or transforms.
  const dockSelector='aside[data-app-shell-focus-area="right-panel"]'
  const docks=new Map()
  let split=null
  // The shell can discard the entire right pane during click. Paint a
  // bounded, inert impression of visible UI. Never copy form values, chat
  // drafts, media frames or DOM nodes. No serialization or persistent bitmap.
  function dockInk(root,part){
    const box=root.getBoundingClientRect()
    if(box.width<2||box.height<2||box.width>innerWidth||box.height>innerHeight+2)return
    const layer=document.createElement('canvas')
    const ratio=Math.min(devicePixelRatio,2,Math.sqrt(3300000/(box.width*box.height)))
    layer.width=Math.round(box.width*ratio);layer.height=Math.round(box.height*ratio)
    layer.inert=true
    layer.setAttribute('aria-hidden','true')
    layer.dataset.sumTrail=part
    Object.assign(layer.style,{position:'fixed',pointerEvents:'none',userSelect:'none',zIndex:'-1',
      top:box.top+'px',left:box.left+'px',width:box.width+'px',height:box.height+'px'})
    const ctx=layer.getContext('2d')
    ctx.scale(ratio,ratio);ctx.translate(-box.left,-box.top)
    const range=document.createRange(), clear='rgba(0, 0, 0, 0)'
    let budget=640,chars=9000,probes=320
    const deadline=performance.now()+(part==='strip'?3:8)
    function visible(b){
      return b.width>0&&b.height>0&&b.bottom>box.top&&b.right>box.left&&b.top<box.bottom&&b.left<box.right
    }
    function font(s){
      ctx.font=s.fontStyle+' '+s.fontWeight+' '+s.fontSize+' '+s.fontFamily
      ctx.fillStyle=s.color
      ctx.textBaseline='middle'
      ctx.letterSpacing=s.letterSpacing==='normal'?'0px':s.letterSpacing
    }
    function line(node,s){
      if(chars<=0||!node.length||node.length>16000||!node.data.trim()||--budget<0)return
      range.selectNodeContents(node)
      if(!visible(range.getBoundingClientRect()))return
      font(s)
      let start=0
      const rects=range.getClientRects()
      for(let i=0;i<Math.min(70,rects.length)&&start<node.length&&chars>0;i++){
        const rect=rects[i]
        // Find each painted line's last character without probing every glyph.
        let end=node.length
        if(i<rects.length-1){
          let a=start+1,b=end
          range.setStart(node,start)
          while(a<b){
            if(--probes<0)return
            const m=Math.ceil((a+b)/2)
            range.setEnd(node,m)
            if(range.getClientRects().length>1)b=m-1
            else a=m
          }
          end=a
        }
        if(visible(rect)){
          const text=node.data.slice(start,Math.min(start+chars,end)).replace(/[\r\n]/g,'')
          if(text)ctx.fillText(text,rect.x,rect.y+rect.height/2,rect.width+1)
          chars-=end-start
        }
        start=end
      }
    }
    function paint(el,depth){
      if(--budget<0||depth>42||el.matches('script,style,link,template,iframe,webview,video,object,embed,textarea,[hidden],[inert],[type=password],[data-private]'))return
      if((budget&15)===0&&performance.now()>deadline){budget=0;return}
      // Both native file viewers mark their rendered lines as editable.
      // Allow only these two editor roots, never a chat composer.
      if(el.hasAttribute('contenteditable')&&el.contentEditable!=='false'&&
        !el.matches('.cm-editor .cm-content[data-language=markdown]')&&
        !(el.matches('pre code [data-content]')&&el.getRootNode().host?.localName==='diffs-container'))return
      const b=el.getBoundingClientRect(),s=getComputedStyle(el)
      if(s.visibility!=='visible'||s.display==='none'||+s.opacity<.02||s.webkitTextSecurity&&s.webkitTextSecurity!=='none')return
      const hasBox=s.display!=='contents'&&b.width>0&&b.height>0
      if(hasBox&&!visible(b))return
      ctx.save()
      ctx.globalAlpha*=+s.opacity
      if(hasBox){
        const rad=Math.min(b.width/2,b.height/2,parseFloat(s.borderTopLeftRadius)||0)
        ctx.beginPath();ctx.roundRect(b.x,b.y,b.width,b.height,rad)
        if(s.backgroundColor!==clear){ctx.fillStyle=s.backgroundColor;ctx.fill()}
        if(parseFloat(s.borderTopWidth)&&s.borderTopColor!==clear){
          ctx.strokeStyle=s.borderTopColor;ctx.lineWidth=parseFloat(s.borderTopWidth);ctx.stroke()
        }else if(s.boxShadow.includes('inset')&&s.boxShadow.includes('1px')){
          ctx.strokeStyle=s.boxShadow.match(/rgba?\([^)]+\)/)?.[0]||'rgba(150,170,200,.2)'
          ctx.lineWidth=1;ctx.stroke()
        }
        if(s.overflowX!=='visible'||s.overflowY!=='visible')ctx.clip()
      }
      if(el.localName==='input'){
        if(el.matches(':placeholder-shown')&&el.placeholder){
          font(getComputedStyle(el,'::placeholder'))
          ctx.fillText(el.placeholder,b.x+(parseFloat(s.paddingLeft)||0),b.y+b.height/2,b.width)
        }
      }else if(el.localName==='svg'){
        for(const path of el.querySelectorAll('path')){
          if(--budget<0)break
          const v=path.getAttribute('d'),m=path.getScreenCTM()
          if(!v||!m||v.length>2800)continue
          const ps=getComputedStyle(path)
          ctx.save();ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f)
          const shape=new Path2D(v)
          if(ps.fill!=='none'){ctx.fillStyle=ps.fill;ctx.fill(shape,ps.fillRule)}
          if(ps.stroke!=='none'){ctx.strokeStyle=ps.stroke;ctx.lineWidth=parseFloat(ps.strokeWidth)||1;ctx.stroke(shape)}
          ctx.restore()
        }
      }else{
        for(let n=(el.shadowRoot||el).firstChild;n&&budget>0;n=n.nextSibling){
          if(n.nodeType===1)paint(n,depth+1)
          else if(n.nodeType===3&&hasBox)line(n,s)
        }
      }
      ctx.restore()
    }
    paint(root,0)
    return layer
  }
  let retreat=null
  function releaseRetreat(r=retreat){
    if(!r||retreat!==r)return
    retreat=null
    clearTimeout(r.timer)
    for(const layer of r.layers){
      for(const a of layer.getAnimations())a.cancel()
      layer.remove()
      layer.width=layer.height=0
    }
  }
  function playRetreat(state){
    const r=retreat
    if(!r||state!==r.state||r.running)return
    if(!enabledMotion()||document.hidden||!state.pane.isConnected)return releaseRetreat()
    r.running=true
    clearTimeout(r.timer)
    r.timer=setTimeout(()=>releaseRetreat(r),460)
    try{
      for(const layer of r.layers){
        shadow.prepend(layer)
        const a=layer.animate([{transform:'translateX(0)',opacity:1},{opacity:.78,offset:.48},
          {transform:'translateX('+state.sign*state.width+'px)',opacity:0}],
          {id:'summit-slide-away',duration:cfg.motion==='brisk'?215:310,easing:'cubic-bezier(.30,.06,.22,1)',fill:'both'})
        a.onfinish=a.oncancel=()=>releaseRetreat(r)
      }
    }catch{releaseRetreat(r)}
  }
  // Only observe the final native click after hit testing. Never capture
  // the pointer or start a document transition while the button is down.
  function armRetreat(e){
    if(!docks.size||!enabledMotion()||document.hidden||e.button!==0||e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented)return
    const button=e.target.closest?.('button,[role=button]')
    if(!button||button.closest(':disabled,[aria-disabled=true],[inert],[hidden],[role=dialog],[role=menu],[data-app-shell-tab-drag-preview]'))return
    if(button.hasAttribute('data-app-shell-workspace-layout-toggle')){
      if(button.dataset.appShellWorkspaceLayoutToggle!=='main')return
    }else if(!button.matches('[data-thread-summary-panel-toggle],[data-app-shell-tab-close-button],.conversation-header-control[aria-pressed=true]'))return
    const bar=button.closest(rightStrip+', [data-app-shell-titlebar] [data-app-shell-panel-header]')
    if(button.hasAttribute('data-app-shell-tab-close-button')&&(!bar||bar.querySelectorAll('[role=tab]').length!==1))return
    for(const state of docks.values()){
      const {side,pane,sign,width}=state
      if(!width||!sign||!side.isConnected||side.matches('[hidden],[inert],[aria-hidden=true]')||
        pane.matches('[data-app-shell-right-panel-full-width=true],[data-app-shell-workspace-layout=full],[hidden],[inert]'))continue
      if(!bar&&!button.matches('[data-app-shell-workspace-layout-toggle],[data-thread-summary-panel-toggle]')&&
         !button.querySelector('.rotate-180')&&(!side.id||button.getAttribute('aria-controls')!==side.id))continue
      releaseRetreat()
      try{
        const strip=bar||document.querySelector(rightStrip+', [data-app-shell-titlebar] [data-app-shell-panel-header]:not([aria-hidden=true])')
        const layers=[dockInk(side,'body'),strip&&dockInk(strip,'strip')].filter(Boolean)
        if(!layers.length)return
        const r=retreat={state,layers}
        r.timer=setTimeout(()=>releaseRetreat(r),150)
      }catch{releaseRetreat()}
      return
    }
  }
  function splitWidth(){
    if(!split)return 0
    const p=split.driver.effect.getComputedTiming().progress??0
    return split.from+(split.to-split.from)*p
  }
  function stopSplit(){
    if(!split)return
    const old=split
    split=null
    for(const a of old.animations)a.cancel()
    scheduleBackings()
  }
  function linkSplit(node,property,from,to){
    const {options,animations,driver}=split
    const animation=node.animate([{[property]:from},{[property]:to}],options)
    if(driver?.startTime!=null)animation.startTime=driver.startTime
    animations.push(animation)
    return animation
  }
  function moveSplit(state,next){
    const {pane,side,sign}=state
    if(next===0)playRetreat(state)
    else if(retreat)releaseRetreat()
    const from=split?.pane===pane?splitWidth():state.width
    stopSplit()
    if(!enabledMotion()||!pane.isConnected||document.hidden||!sign||
      pane.matches('[data-app-shell-right-panel-full-width=true],[hidden],[inert]')||
      Math.abs(from-next)<1)return
    const dist=Math.abs(next-from)
    const node=next?side:pane,property=sign===1?'marginRight':'marginLeft'
    const css=getComputedStyle(node)
    if(css.display==='none'||css.position==='absolute'||css.position==='fixed')return
    const base=parseFloat(css[property])||0
    const duration=(cfg.motion==='soft'?(next?340:310):(next?245:215))*
      Math.max(.5,Math.sqrt(dist/Math.max(1,state.width,next)))
    const options={duration,easing:'cubic-bezier(.30,.06,.22,1)',fill:'both',id:'summit-workspace'}
    const run=split={pane,side,sign,from,to:next,options,animations:[]}
    // Reflowing many screens of code per sample is prohibitive. Let Chromium
    // lay out the endpoint once and compensate the center shift on one layer.
    const scroller=pane.querySelector('.thread-scroll-container')
    const content=scroller&&scroller.querySelector(':scope > .thread-scroll-container')||scroller
    const long=content&&content.scrollHeight>Math.max(1,content.clientHeight)*8
    const travel=sign*(next-from)
    if(long&&getComputedStyle(pane).translate==='none'&&(!next||css.translate==='none')){
      run.driver=linkSplit(pane,'translate',(travel/2)+'px 0','0px 0')
      if(next)linkSplit(side,'translate',travel+'px 0','0px 0')
    }else{
      run.driver=linkSplit(node,property,(base+from-next)+'px',base+'px')
    }
    run.driver.onfinish=()=>{if(split===run)stopSplit()}
    if(next){
      // The header is a separate portal, with its own native clipping.
      const bar=document.querySelector(rightStrip+', [data-app-shell-titlebar] [data-app-shell-panel-header]:not([aria-hidden=true])')
      if(bar&&bar.getBoundingClientRect().width>0&&getComputedStyle(bar).translate==='none')
        linkSplit(bar,'translate',sign*(next-from)+'px 0','0px 0')
    }
  }
  function updateDock(state,initial=false){
    const {side,pane}=state
    if(!pane.isConnected||side.matches('[hidden],[inert],[aria-hidden=true]')||!side.isConnected){
      if(state.width&&!initial)moveSplit(state,0)
      state.width=0
      return
    }
    const css=getComputedStyle(side)
    if(css.position==='absolute'||css.position==='fixed'||css.display==='none'){
      if(split?.side===side)stopSplit()
      state.width=0
      return
    }
    const rect=side.getBoundingClientRect(), w=rect.width/(side.currentCSSZoom||1)
    if(w<2){
      if(state.width&&!initial)moveSplit(state,0)
      state.width=0
      return
    }
    if(!state.width){
      const box=pane.getBoundingClientRect(),layout=getComputedStyle(pane.parentElement)
      const tiled=layout.display.includes('flex')&&layout.flexDirection.startsWith('row')&&
        box.width>0&&rect.height>0&&Math.min(Math.abs(rect.left-box.right),Math.abs(rect.right-box.left))<8
      state.sign=split?.pane===pane?split.sign:tiled?(rect.left>box.left?1:-1):0
      if(!initial&&state.sign)moveSplit(state,w)
    }else if(split?.side===side&&Math.abs(w-state.width)>1)stopSplit()
    state.width=w
  }
  function watchDock(side,initial=false){
    if(!side.isConnected||docks.has(side))return
    const parent=side.parentElement
    const pane=parent.querySelector(':scope > [data-app-shell-main-pane]')||
      (preview&&parent.id==='root'?parent.querySelector(':scope > main[data-app-shell-main-surface]'):null)
    if(!pane)return
    const state={side,pane,width:0,sign:0}
    docks.set(side,state)
    state.attributes=new MutationObserver(()=>{if(!disposed&&docks.has(side))updateDock(state)})
    state.attributes.observe(side,{attributeFilter:['inert','hidden','aria-hidden']})
    dockSizes.observe(side)
    updateDock(state,initial)
  }
  const dockSizes=new ResizeObserver(entries=>{
    for(const entry of entries){
      const state=docks.get(entry.target)
      if(state&&!disposed)updateDock(state)
    }
  })
  function reconcileDocks(records){
    for(const [side,state] of docks){
      if(side.isConnected&&state.pane.isConnected&&state.pane.parentElement===side.parentElement)continue
      state.attributes.disconnect();dockSizes.unobserve(side);docks.delete(side)
      if(state.width&&state.pane.isConnected)moveSplit(state,0)
      else if(split?.pane===state.pane&&!state.pane.isConnected)stopSplit()
    }
    for(const record of records){
      for(const child of record.addedNodes){
        if(child.nodeType!==1)continue
        if(child.localName==='aside'&&child.matches(dockSelector))watchDock(child)
        else if(child.firstElementChild&&child.matches('main,[data-app-shell-frame],[data-app-shell-active-page],[data-codex-history-swipe-page]'))
          for(const side of child.querySelectorAll(dockSelector))watchDock(side)
      }
    }
  }
  function enabledMotion(){return !disposed&&active&&controls.hasAttribute('data-motion')&&!reduce.matches&&doc.dataset.reducedMotion!=='true'}
  function press(e){
    if(!enabledMotion()||e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.isComposing||!e.target?.closest)return
    if(e.type==='keydown'?!(e.key==='Enter'||e.key===' '):e.button!==0||e.isPrimary===false)return
    const button=e.target.closest('button,summary,[role=button],.sidebar-icon-button')
    if(!button||!button.matches(actions)||button.closest(skipPress+', [role=dialog],[role=menu],[popover],[data-app-shell-tab-drag-preview],[data-sidebar-thread-drag-overlay],[class*="active:scale-"]'))return
    const icon=button.querySelector(':scope > svg,:scope > span:only-child > svg')
    const dock=surfaces.get('dock')
    if(dock&&!dock.docked&&button.matches('.conversation-header-control[aria-pressed=true]')&&
       (button.querySelector('.rotate-180')||button.getAttribute('aria-controls')===dock.host.id)&&
       document.timeline.currentTime-dock.opened>=dock.duration){
      // Give the real content a short lead on pointer-down. A cancelled press
      // settles back automatically. The following native click stays untouched.
      dock.lead?.cancel()
      const lead=dock.lead=dock.node.animate([
        {transform:'none',opacity:1},
        {transform:'translate3d('+dock.sign*12+'px,0,0)',opacity:.85,offset:.5},
        {transform:'none',opacity:1}
      ],{id:'summit-dock-lead',duration:cfg.motion==='soft'?320:240,easing:'ease-in-out'})
      lead.onfinish=lead.oncancel=()=>{if(dock.lead===lead)dock.lead=null}
    }
    const target=icon||button
    if(!icon&&button.matches('[data-turn-disclosure-button],[data-app-action-review-file-toggle],[data-app-action-sidebar-section-toggle]'))return
    presses.get(target)?.cancel()
    const quiet=button.matches('[data-composer-navigation-target=add-context],.conversation-header-control[aria-pressed]')
    const animation=target.animate([
      {scale:'1',offset:0,easing:'ease-out'},
      {scale:quiet?'.966':icon?'.90':'.981',offset:.29,easing:'cubic-bezier(.2,.7,.3,1)'},
      {scale:'1'}
    ],{duration:cfg.motion==='soft'?225:155,id:'summit-press'})
    presses.set(target,animation)
    animation.onfinish=animation.oncancel=()=>{if(presses.get(target)===animation)presses.delete(target)}
  }
  // React unmounts the context picker synchronously. The dock can also stay
  // mounted at zero width. Track two boxes only, never clone a menu, document,
  // media, draft, or the host page. No event cancellation or delayed actions.
  function cancelExit(kind){
    const old=departures.get(kind)
    if(!old)return
    departures.delete(kind)
    old.animation.cancel()
    old.layer.remove()
  }
  function forgetSurface(item){
    item.lead?.cancel()
    item.changes.disconnect()
    item.resize.disconnect()
    surfaces.delete(item.kind)
  }
  function clearSurfaces(){
    releaseRetreat()
    stopSplit()
    for(const item of surfaces.values())forgetSurface(item)
    for(const kind of departures.keys())cancelExit(kind)
    for(const a of presses.values())a.cancel()
    presses.clear()
  }
  function closeSurface(item){
    const {kind,rect,sign}=item
    if(surfaces.get(kind)!==item)return
    const progress=item.lead?.effect.getComputedTiming().progress
    const lead=progress==null?0:12*(1-Math.abs(2*progress-1))
    forgetSurface(item)
    if(!rect||!enabledMotion()||document.hidden)return
    if(kind==='dock'&&item.docked)return
    cancelExit(kind)
    const pop=kind==='pop', layer=document.createElement('div')
    layer.dataset.sumExit=kind
    layer.inert=true
    layer.setAttribute('aria-hidden','true')
    // The window underneath is already usable. Only trail the divider at the
    // previous edge, never cover a freed document column with a blank panel.
    const {top,height}=rect, width=pop?rect.width:Math.min(24,rect.width)
    const left=pop||sign>0?rect.left:rect.right-width
    Object.assign(layer.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'})
    layer.style.setProperty('--edge',sign>0?'to right':'to left')
    shadow.prepend(layer)
    const u=Math.max(0,Math.min(1,(document.timeline.currentTime-item.opened)/item.duration))*40
    const i=Math.min(39,Math.floor(u)), done=settle[i]+(settle[i+1]-settle[i])*(u-i)
    const start=lead+item.distance*(1-done), end=pop?item.distance+2:item.distance+12
    const move=x=>pop?'translateY('+sign*x+'px)':'translateX('+sign*x+'px)'
    const animation=layer.animate([{transform:move(start),opacity:pop ? .26*done : .65},{transform:move(end),opacity:0}],
      {id:'summit-exit-'+kind,duration:cfg.motion==='soft'?(pop?125:165):(pop?95:120),easing:'cubic-bezier(.19,.55,.32,1)',fill:'both'})
    departures.set(kind,{layer,animation})
    animation.onfinish=animation.oncancel=()=>{
      if(departures.get(kind)?.animation===animation)departures.delete(kind)
      layer.remove()
    }
  }
  function isGone(item){
    return !item.node.isConnected||item.host.matches('[hidden],[inert],[aria-hidden=true]')
  }
  function measureSurface(item){
    if(surfaces.get(item.kind)!==item)return
    if(isGone(item))return closeSurface(item)
    // Read the positioning parent, which never receives the entrance transform.
    const rect=item.node.parentElement.getBoundingClientRect()
    if(rect.width<2||rect.height<2){
      if(item.rect)closeSurface(item)
      return
    }
    if(rect.bottom<=0||rect.right<=0||rect.top>=innerHeight||rect.left>=innerWidth)return
    item.rect=rect
    item.sign=item.kind==='pop'?(item.node.parentElement.classList.contains('-translate-y-full')?1:-1):
      (item.node.parentElement.classList.contains('right-0')?-1:1)
  }
  function entered(e){
    const kind=e.animationName==='summit-context-in'?'pop':e.animationName==='summit-dock-in'?'dock':null
    if(!kind||!enabledMotion()||!e.target.isConnected)return
    const node=e.target,host=kind==='pop'?node:node.closest('aside[data-app-shell-focus-area="right-panel"]')
    if(!host)return
    cancelExit(kind)
    if(surfaces.has(kind))forgetSurface(surfaces.get(kind))
    const spec=travel[cfg.motion]
    const item={kind,node,host,opened:document.timeline.currentTime-e.elapsedTime*1000,
      distance:spec[kind],duration:spec[kind+'Ms']}
    if(kind==='dock'){
      watchDock(host)
      item.docked=!!docks.get(host)?.sign
    }
    surfaces.set(kind,item)
    item.changes=new MutationObserver(()=>{if(isGone(item))closeSurface(item)})
    item.changes.observe(host,{attributeFilter:['hidden','inert','aria-hidden']})
    item.resize=new ResizeObserver(()=>measureSurface(item))
    item.resize.observe(node)
    item.resize.observe(node.parentElement)
  }
  function settled(e){
    const kind=e.animationName==='summit-context-in'?'pop':e.animationName==='summit-dock-in'?'dock':null
    const item=surfaces.get(kind)
    if(item&&e.target===item.node)measureSurface(item)
  }
  function setMotion(){
    const blocked=reduce.matches||doc.dataset.reducedMotion==='true'
    const enabled=active&&!blocked&&cfg.motion!=='off'
    if(!enabled){dismissRail();clearSurfaces();endSceneFade()}
    if(enabled){
      if(controls.dataset.motion!==cfg.motion)controls.dataset.motion=cfg.motion
    }else delete controls.dataset.motion
    if(mounted){
      if(enabled){
        if(doc.dataset.summitMotion!==cfg.motion)doc.dataset.summitMotion=cfg.motion
      }else delete doc.dataset.summitMotion
    }
    $('#motionHint').textContent=blocked?'已跟随减少动态效果':!active?'已暂停星幕':({soft:'轻柔回弹',brisk:'快速收住',off:'仅保留原生动效'})[cfg.motion]
    $('#motion').style.setProperty('--choice',Object.keys(motionNames).indexOf(cfg.motion))
    for(const b of shadow.querySelectorAll('[data-choice]'))b.setAttribute('aria-pressed',b.dataset.choice===cfg.motion)
  }
  // Chromium composites a blurred transparent backdrop over the original glyphs
  // inside a masked group. Supply the missing opaque wallpaper *behind* the
  // transcript, cropped to the editor. No conversation pixels are copied.
  const backings=new Map(), crops=new WeakMap()
  let frame=0, structureDirty=true, palette='', lightMode, wallAlpha=1, wallBase=''
  function drawBacking(back,box,wall){
    if(!box.width || !box.height || !wall.width || !wall.height)return
    const scale=Math.max(wall.width/canvas.width,wall.height/canvas.height)
    const x=box.left-wall.left+(canvas.width*scale-wall.width)/2
    const y=box.top-wall.top+(canvas.height*scale-wall.height)/2
    const pad=Math.ceil(3*cfg.blur)
    const w=Math.ceil(box.width), h=Math.ceil(box.height)
    const key=[serial,x,y,scale,w,h,wallBase,wallAlpha,cfg.blur].join('/')
    if(crops.get(back)===key && back.width===w && back.height===h)return
    if(back.width!==w)back.width=w
    if(back.height!==h)back.height=h
    const ctx=back.getContext('2d',{alpha:false})
    ctx.fillStyle='rgb('+wallBase+')'
    ctx.fillRect(0,0,w,h)
    ctx.save()
    ctx.globalAlpha=wallAlpha
    if(cfg.blur)ctx.filter='blur('+cfg.blur+'px)'
    ctx.drawImage(canvas,(x-pad)/scale,(y-pad)/scale,(w+2*pad)/scale,(h+2*pad)/scale,
      -pad,-pad,w+2*pad,h+2*pad)
    ctx.restore()
    crops.set(back,key)
  }
  // Discover from footer markers only. Resize and painting never search the transcript.
  function reconcileBackings(){
    structureDirty=false
    const hosts=new Set()
    if(active)for(const foot of document.querySelectorAll('[data-thread-scroll-footer]')){
      const host=foot.parentElement?.parentElement
      if(host?.matches(threadGlass))hosts.add(host)
    }
    for(const [host,back] of backings){
      if(hosts.has(host) && back.parentNode===host)continue
      sizes.unobserve(back)
      sizes.unobserve(host)
      back.remove()
      backings.delete(host)
    }
    for(const host of hosts){
      let back=backings.get(host)
      if(!back){
        back=document.createElement('canvas')
        back.dataset.summitBacking=''
        back.setAttribute('aria-hidden','true')
        host.append(back)
        backings.set(host,back)
        sizes.observe(host)
        sizes.observe(back)
      }
    }
  }
  function syncBackings(){
    frame=0
    if(disposed)return
    if(structureDirty)reconcileBackings()
    if(!backings.size||split)return
    const wall=canvas.getBoundingClientRect()
    const reads=Array.from(backings.values(),back=>[back,back.getBoundingClientRect()])
    for(const [back,box] of reads)drawBacking(back,box,wall)
  }
  function scheduleBackings(){
    if(mounted && !disposed && !frame)frame=requestAnimationFrame(syncBackings)
  }
  function structureChanged(){
    structureDirty=true
    scheduleBackings()
  }
  const sizes=new ResizeObserver(scheduleBackings)
  const footerMarkers='[data-thread-scroll-footer],[data-thread-composer-backdrop]'
  const relevant=footerMarkers+','+composer
  function concernsEditor(nodes,root){
    let match
    for(let i=0;i<nodes.length;i++){
      const node=nodes[i]
      if(node.nodeType!==1)continue
      if(node.hasAttribute('data-summit-backing')){
        if(!node.isConnected)return true
        continue
      }
      if(!match)match=root.closest?.('[data-thread-composer-backdrop]')?relevant:footerMarkers
      if(node.matches(match)||(node.firstElementChild&&node.querySelector(match)))return true
    }
    return false
  }
  const layouts=new MutationObserver(records=>{
    if(!disposed)reconcileDocks(records)
    for(const item of surfaces.values())if(!item.node.isConnected)closeSurface(item)
    if((row&&!row.isConnected)||(pendingRow&&!pendingRow.isConnected))dismissRail()
    if(disposed||!active||structureDirty)return
    for(const record of records){
      if(record.type==='attributes'||concernsEditor(record.addedNodes,record.target)||concernsEditor(record.removedNodes,record.target))
        return structureChanged()
    }
  })
  function status(msg){$('#status').textContent=msg}
  function info(msg){
    clearTimeout(timer)
    note.textContent=msg;note.hidden=false
    timer=setTimeout(()=>note.hidden=true,4200)
  }
  function isLight(){
    return doc.matches('.light,[data-theme=light],[data-color-mode=light]') ||
      (!doc.matches('.dark,[data-theme=dark],[data-color-mode=dark]') && getComputedStyle(doc).colorScheme==='light')
  }
  function readingCSS(face){
    if(!face)return ''
    // Rows with data-theme and editor paragraphs can reset font tokens locally.
    // Keep code/terminal/math families, icon fonts and embedded viewers intact.
    const side=':is(#app-shell-sidebar,.app-shell-left-panel,[data-app-navigation-rail],.sidebar-foreground)'
    const nav=':is([data-sidebar-cycle-item],[data-app-action-sidebar-thread-row],[data-app-action-sidebar-project-row],[data-app-action-sidebar-section-toggle],[data-sidebar-destination],[data-sidebar-profile],.sidebar-footer-label)'
    const messages=':is([data-user-message-bubble],[data-message-author-role="user"],[data-message-author-role="assistant"],[data-markdown-text-style],[data-response-update-compact-prose],[data-dil-response],[data-turn-transcript] [class*="MarkdownRoot-"],.markdown'+(preview?',article.thread-scroll-container':'')+')'
    const editor=':is([data-codex-composer-root],[data-chatgpt-composer],[data-composer-input],'+composer+')'
    const special=':is(pre,code,kbd,samp,math,svg,.font-mono,.inline-markdown,[data-markdown-copy=inline-code],[data-code-block],[data-composer-code-block],[data-math-display],.katex,.codicon,.monaco-editor,.cm-editor,.xterm,[role=dialog],[role=menu])'
    return `
    html[data-summit] :is(
      ${side},${nav},${side} :is(a,button,summary,.sidebar-item,.sidebar-navigation,[data-theme],.truncate),
      ${side} .font-sans,${nav} .font-sans,
      main ${messages},main ${messages} :is([class*="PlainMessage-"],[data-theme],.font-sans,.font-openai-sans,
        p,li,blockquote,h1,h2,h3,h4,h5,h6,th,td,strong,em,a[href],[data-file-reference]),
      ${editor} :is(.ProseMirror,.ProseMirror p,textarea,.composer-placeholder,[contenteditable=true],[contenteditable=plaintext-only])
    ):not(${special},${special} *){
      --sum-font:${face};--font-ui-family:var(--sum-font);--font-sans:var(--sum-font);
      --font-content:var(--sum-font);--codex-content-font-family:var(--sum-font);
      --composer-font-family:var(--sum-font);font-family:var(--sum-font)!important
    }`
  }
  function artCSS(t,light,untinted,paper,adjusted){
    if(!t)return ''
    const ink=scene==='ink', orbit=scene==='orbit'
    // The native renderer does not use the preview's .markdown wrapper. Both
    // streaming updates and final responses may establish a new token scope.
    const prose=':is(.markdown,[data-message-author-role=assistant],article.thread-scroll-container,[data-markdown-text-style="assistant-message"],[data-response-update-compact-prose],[data-dil-response],[data-turn-transcript] [class*="MarkdownRoot-"]:not([data-user-message-bubble] *))'
    const menuLine='[data-app-shell-frame] [class~="h-(--app-shell-application-menu-height)"]'
    const menuKey='[role=menubar] [role=menuitem][id^="application-menu-trigger-"]'
    // Some native popovers reuse .sidebar-navigation on their own dark surface.
    const navigation=':is(.sidebar-foreground,:is(#app-shell-sidebar,.app-shell-left-panel,[data-app-navigation-rail]) .sidebar-navigation,.sidebar-footer-label,[data-sidebar-profile],[data-profile-label-with-subtitle],.shell-header-controls,[data-app-shell-sidebar-toggle],[data-app-shell-sidebar-trigger],[data-app-shell-sidebar-history] button):not([role=menu],[role=dialog],[role=menu] *,[role=dialog] *)'
    const divider='main [class~="@container/divider"].text-secondary'
    const tools='main :is(.turn-action-controls,[data-turn-action-width],[data-turn-disclosure-button],'+group('activity-header')+')'
    const material=`:is(#app-shell-sidebar,.app-shell-left-panel,[data-app-navigation-rail],${prose},[data-user-message-bubble],${composer},${summary},[data-app-shell-panel-header],[data-new-tab-scroll-root],main>header,[data-app-shell-titlebar] [data-app-shell-focus-area],${diffHeader},${diffRow},[data-code-block])`
    // Scope foreground tokens to the surfaces we paint. Leave native dialogs and viewers alone.
    return `
    html[data-summit]{
      --sum-sidebar:${untinted?'0 0 0':t.side};--sum-composer:${untinted?'0 0 0':t.editor};
      --sum-text:${t.text};--sum-secondary:${t.secondary};--sum-hint:${t.hint};--sum-link:${t.link||t.accent};
      --sum-accent:${t.accent};--sum-bubble:${t.bubble};--sum-card:${t.card};--sum-inline:${t.inline};
      --sum-line:${t.ring};--sum-selected:${t.active};--sum-selected-hover:color-mix(in srgb,${t.accent} 16%,${t.active});
      --sum-hover:color-mix(in srgb,${t.accent} 16%,transparent);--sum-width:${t.width};
    }
    html[data-summit] :is(${material},${navigation},${menuKey},${divider},${tools},[data-user-message-bubble] [data-markdown-text-style]){
      color:${t.text}!important;--color-text:${t.text};--color-text-primary:${t.text};
      --color-text-prose:${t.text};--color-text-emphasis:${t.bright};
      --color-text-secondary:${t.secondary};--color-text-tertiary:${t.hint};
      --color-token-text-primary:${t.text};--color-token-text-secondary:${t.secondary};
      --color-token-text-tertiary:${t.hint};--color-text-accent:${t.accent};
      --color-text-user-message:${t.text};--color-text-toolbar-action:${t.secondary};
      --color-text-secondary-ghost:${t.secondary};--color-text-secondary-ghost-hover:${t.bright};
      --color-token-foreground:${t.text};--color-token-description-foreground:${t.hint};
      --color-codex-description:${t.hint};--color-codex-icon:${t.secondary};--color-codex-icon-active:${t.bright};
      --app-color-text-foreground:${t.text};--app-color-text-foreground-secondary:${t.secondary};
      --app-color-text-foreground-tertiary:${t.hint};--wallpaper-sidebar-text:${t.text}
    }
    html[data-summit] main ${prose}{
      --link-primary-text-color:var(--sum-link);--link-primary-text-color-hover:var(--sum-link);
      --color-token-text-link-foreground:var(--sum-link);--color-text-accent-hover:var(--sum-link)
    }
    html[data-summit] :is(${diffHeader},${diffRow}){
      --color-codex-git-added:${t.added};--color-codex-git-deleted:${t.removed}
    }
    html[data-summit] ${diffHeader} span.size-10.rounded-lg[class~="bg-surface-secondary/92"]{
      background-color:transparent!important;color:var(--sum-text)!important
    }
    html[data-summit] main ${prose} :is(a[href]:not([role=button]),[data-file-reference][role=button]):not([data-code-block] *,[role=menu] *,[role=dialog] *){
      --markdown-link-color:var(--sum-link);--vscode-textLink-foreground:var(--sum-link);
      --vscode-textLink-activeForeground:var(--sum-link);--inline-mention-resolved-base-color:var(--sum-link);color:var(--sum-link)!important
    }
    html[data-summit] ${sidebarRow}{border-radius:${t.item}px!important}
    html[data-summit] ${sidebarRow}${activeRow}:not([data-app-action-sidebar-thread-row],[data-sidebar-cycle-item]:not([data-sidebar-destination],[data-app-action-sidebar-project-row])){box-shadow:inset 3px 0 var(--sum-pref-accent)!important}
    html[data-summit] main ${prose} :where(p,li,blockquote):not([data-code-block] *,[data-user-message-bubble] *,[data-codex-composer-root] *){
      font-size:${ink?16:15}px;line-height:${ink?1.9:orbit?1.68:1.8}
    }
    html[data-summit] main ${prose} :is(h1,h2,h3,h4){
      color:${t.bright};letter-spacing:${ink?'.08em':orbit?'.025em':'0'}
    }
    html[data-summit] [data-user-message-bubble]{
      border-radius:${ink?'6px 1px 6px 6px':t.radius+'px'}!important;
      box-shadow:${orbit?'inset 3px 0 '+t.accent+',inset 0 0 0 1px '+t.ring:ink?'inset -3px 0 '+(t.colors?t.accent:'#668a7c'):'none'}!important
    }
    html[data-summit] ${resource},html[data-summit] ${diffCard},html[data-summit] ${snippet}{border-radius:${t.radius}px!important;color:${t.text}!important}
    html[data-summit] ${diffCard}>${diffHeader},html[data-summit] ${bar}${outsideUser},html[data-summit] ${bar}${outsideUser}.sticky::before,
    html[data-summit] ${summary} header.sticky,html[data-summit] ${summary} header.sticky::before{background:${t.cap}!important;color:${t.secondary}!important}
    html[data-summit] ${snippet}{
      background:${t.code}!important;--codeblock-background-color:${t.code};--smoothing-background-color:${t.code};
      --codeblock-syntax-1:${paper?'#934510':'#ffd09a'};--codeblock-syntax-2:${paper?'#215977':'#91d4ff'};
      --codeblock-syntax-3:${t.added};--codeblock-syntax-4:${paper?'#8d374e':'#ffadc4'};--codeblock-syntax-5:${t.syntax}
    }
    html[data-summit] [data-code-block-source] :is(pre,code){
      --syntax1:var(--codeblock-syntax-1);--syntax2:var(--codeblock-syntax-2);--syntax3:var(--codeblock-syntax-3);
      --syntax4:var(--codeblock-syntax-4);--syntax5:var(--codeblock-syntax-5)
    }
    html[data-summit] [data-code-block-source] :is(.token.comment,.hljs-comment){color:${t.hint}!important}
    html[data-summit] [data-code-block-source] pre{color:var(--sum-text)!important;${ink?'box-shadow:inset 2px 0 '+(t.colors?t.accent+'77':'#bf755e77')+';':''}}
    html[data-summit] ${reply} :is(.inline-markdown,[data-markdown-copy="inline-code"],.bg-codex-editor-inline-code-background)${outsideUser}:not(pre *,[data-code-block] *){
      color:${paper?t.text:orbit?(t.colors?t.accent:'#ffcfac'):t.bright}!important
    }
    ${adjusted&&!paper?`
    @media(prefers-color-scheme:light){
      html[data-summit][data-codex-os="win32"] ${menuLine}{
        background:linear-gradient(to left,${blend('#ffffff',t.accent,.15)} var(--spacing-token-safe-header-right,0px),rgb(var(--sum-base)) var(--spacing-token-safe-header-right,0px))!important
      }
    }`:''}
    ${paper?`
    /* Windows draws the system buttons over the page. Tint only their
       reserved width, which follows the host zoom and collapses in fullscreen. */
    @media(prefers-color-scheme:dark){
      html[data-summit][data-codex-os="win32"] ${menuLine}{
        background:linear-gradient(to left,${adjusted?blend('#202127',t.accent,.28):'#465954'} var(--spacing-token-safe-header-right,0px),rgb(var(--sum-base)) var(--spacing-token-safe-header-right,0px))!important
      }
    }
    html[data-summit] :is(${diffRow},${diffHeader}) :is(.text-codex-description,[class~="text-codex-description/80"]){
      color:${adjusted?t.secondary:'#343c38'}!important
    }
    html[data-summit] :is(${menuLine} .shell-header-controls button,${navigation} .text-heading-sm,${navigation} .sidebar-icon-button,
      [data-app-shell-frame] .text-heading-sm svg[data-no-autosize][viewBox="0 0 322 80"],
      .sidebar-footer-label .text-emphasis,[data-sidebar-profile] .text-codex-icon,${divider} span.inline-flex.text-center){
      color:${t.text}!important
    }
    `:''}
    ${paper||adjusted?`
    html[data-summit] main :is(${prose},[data-user-message-bubble]) :is(p,li,blockquote,h1,h2,h3,h4,h5,h6,th,td,strong,.text-token-text-primary,.text-default):not(pre *,[data-code-block] *,a *,button *,[role=menu] *,[role=dialog] *),
    html[data-summit] :is(${sidebarRow},${summaryRow},${diffRow} button,${rightStrip} [role=tab]),
    html[data-summit] [data-user-message-bubble] :is(p,.text-token-text-primary,.text-default),
    html[data-summit] :is([data-codex-composer-root],[data-chatgpt-composer],${composer})
      :is(.ProseMirror,.ProseMirror p,textarea,[contenteditable=true],[contenteditable=plaintext-only]):not([role=menu] *,[role=dialog] *){
      color:${t.text}!important;caret-color:${t.text}!important
    }
    `:''}
    html[data-summit] main:is(.main-surface,[data-app-shell-main-surface]){
      background-image:linear-gradient(90deg,transparent 0%,rgb(var(--sum-base)/var(--sum-wash,0)) 16% 84%,transparent 100%)!important
    }
    html[data-summit]:has(${rightPane}:not([hidden],[aria-hidden=true])) main,
    html[data-summit] main:has([data-turn-key]+[data-turn-key]){--sum-wash:${t.protect}}
    @media(max-width:1080px){html[data-summit] main{--sum-wash:${t.protect}}}
    ${paper!==light?`html[data-summit] [data-code-block-source] pre :is(code,span[style*="color"]${adjusted?':not([style*="var(--syntax"],[style*="var(--codeblock-syntax"])':''}){color:var(--sum-text)!important}
      html[data-summit] [data-code-block-source] pre :is(.keyword,.hljs-keyword){color:var(--syntax2)!important}
      html[data-summit] [data-code-block-source] pre :is(.string,.hljs-string){color:var(--syntax3)!important}
      html[data-summit] [data-code-block-source] pre :is(.number,.hljs-number){color:var(--syntax5)!important}`:''}
    ${preview?`html[data-summit] :is(.bar,#root main>header button,#root .diff button:not(.file),#root [data-code-block-controls] button){background:${t.cap};color:${t.text}}
      html[data-summit] #root :is(aside small,main small,.block span,footer.preview div){color:${t.secondary}!important}
      html[data-summit] #root .diff em{color:${t.added}} html[data-summit] #root .diff i{color:${t.removed}}
      html[data-summit] #root .sample-token{color:${t.syntax}!important}
      html[data-summit] .bar[data-demo] span{color:${t.secondary}}
      html[data-summit] #root footer.preview :is(b,#send){background:${t.accent};color:${t.on}}
      html[data-summit] #root #more{background:var(--sum-hover)}
      html[data-summit] #root .sim-viewer:not([data-viewer=terminal],[data-viewer=web]){background:rgb(${t.card});color:${t.text}}`:''}
    `
  }
  function render(){
    if(disposed)return
    setMotion()
    showFont()
    drawLibrary()
    if(cropEdit)queueCrop()
    $('#threadLine').checked=threadLine
    $('#wide').checked=cfg.wide
    $('#untinted').checked=cfg.untinted
    $('#syncFrost').checked=cfg.syncFrost
    const values=cfg.syncFrost?{...cfg,frost:cfg.blur}:cfg
    for(const [k,,max] of fields){
      const el=$('#'+k)
      el.value=values[k]
      el.style.setProperty('--level',100*values[k]/max+'%')
      el.previousElementSibling.querySelector('output').textContent=values[k]+(k==='blur'||k==='frost'?' px':'%')
    }
    for(const btn of shadow.querySelectorAll('#sets button'))
      btn.setAttribute('aria-pressed',cfg.syncFrost && !(btn.textContent==='梦境' && cfg.untinted) && presets[btn.textContent].every((n,i)=>n===values[fields[i][0]]))
    for(const btn of buttons)btn.setAttribute('aria-pressed',!slot&&btn.dataset.scene===scene)
    if(!pending)selectMarker(scene)
    const systemLight=lightMode=isLight()
    const plan=liveAppearance(systemLight)
    const {light,tuned,original,adjusted,opacity}=plan
    const t=adjusted?plan.t:themes[scene]?plan.t:null
    syncScheme(plan)
    syncTone(adjusted?t:tuned,original)
    const panelKey=active&&t?scene:systemLight?'daylight':'snow'
    if(controls.dataset.panel!==panelKey)controls.dataset.panel=panelKey
    wallAlpha=opacity*(1-cfg.shade/100)
    wallBase=tuned?.base||t?.base||(light?'245 244 249':'19 17 22')
    $('label[for=untinted]').hidden=light
    $('#lightHint').hidden=!light
    const untinted=!light && cfg.untinted
    const prefs=active&&adjusted?t:active&&tuned?tuned:panelThemes[panelKey], face=readingFace()
    // Dream Skin Nebula uses separate opaque sidebar and base colors before alpha blending.
    const css=`html[data-summit]{--sum-base:${wallBase};
      --sum-sidebar:${light?'248 247 252':untinted?'0 0 0':'17 15 20'};
      --sum-composer:${light?'248 247 252':untinted?'0 0 0':'var(--sum-base)'};
      --sum-frost:blur(${values.frost}px)${untinted?'':' saturate(1.6) brightness(1.08)'};
      --sum-inline:${light?'rgb(var(--sum-card))':'rgb(10 32 63 / 48%)'};
      --sum-card:${light?'250 249 253':'29 27 32'};--sum-selected:${light?'#8c67d32b':'rgba(180,141,245,.24)'};
      --sum-hover:${light?'#8c67d31c':'rgba(180,141,245,.15)'};--sum-selected-hover:${light?'#8c67d34d':'rgba(180,141,245,.36)'};
      --sum-line:${light?'#49395d21':'rgba(255,255,255,.062)'};--sum-bubble:${light?'#e9e2f7':'#222025'};
      --sum-secondary:${light?'#50485f':'#c2bfc7'};--sum-accent:${light?'#8c67d3':'#b48df5'};
      --sum-text:${light?'#252136':'#f1eff6'};--sum-link:${light?'#6742a0':'#cdb3ff'};
      --sum-hint:${light?'#514761':'#a5a2a9'};--sum-read:${cfg.shade/100};--sum-opacity:${opacity};--sum-side:${plan.side};--sum-input:${plan.input};
      --sum-blur:${cfg.blur}px;
      ${scene==='snow'&&!light&&!adjusted?'--sum-event-ink:rgb(255 255 255 / 65%);':''}
      --sum-pick:${!tuned&&!t?(light?'#165c9f':'#8dcfff'):prefs.accent};
      --sum-pick-panel:${!tuned&&!t?(light?'#f3f9ff':'#102a48'):prefs.panel};
      --sum-range-ink:${light?'#000000':'#ffffff'};
      --sum-range:${light?'color-mix(in srgb,var(--sum-pick) 23%,transparent)':
        !tuned&&!t?'rgb(18 85 154 / 66%)':
        'color-mix(in srgb,color-mix(in srgb,var(--sum-pick) 40%,var(--sum-pick-panel)) 72%,transparent)'};
      --sum-pref-scheme:${light?'light':'dark'};--sum-pref-font:${face||'var(--font-ui-family,var(--font-sans,system-ui))'};
      --sum-pref-accent:${prefs.accent};--sum-pref-on:${prefs.on};--sum-pref-panel:${prefs.panel};
      --sum-pref-cap:${t?.cap||prefs.cap||prefs.panel};--sum-pref-selected:${prefs.active};
      --sum-pref-card:${(t||tuned)?'rgb('+(t||tuned).card+')':prefs.panel};
      --sum-pref-wash:${cfg.image?.size?'.68':'.28'};
      --sum-pref-radius:${t?.radius||14}px;--sum-pref-item:${t?.item||9}px;
      --sum-pref-danger:${t?.removed||(light?'#ad3035':'#ff9fa9')};
      --sum-pref-success:${t?.added||(light?'#196545':'#91dfb1')};
      --sum-pref-wall:${settingsURL?'url("'+settingsURL+'")':'none'}
    }`+(tuned&&!t?hostToneCSS(tuned,untinted):artCSS(t,systemLight,untinted,light,adjusted))+readingCSS(face)+
      cropCSS(plan.coating)+
      (threadLine?`html[data-summit] :is(#app-shell-sidebar,.app-shell-left-panel,[data-app-navigation-rail]) ${currentThread} {
    box-shadow:inset 3px 0 var(--sum-pref-accent) !important
  }`:'')
    if(palette!==css){mode.replaceSync(css);palette=css}
    canvas.hidden=!active
    $('#toggle').textContent=active?'原始外观':'启用星幕'
    if(!mounted)return
    const variant=active?(cfg.wide?'wide':'on'):null
    if(doc.getAttribute('data-summit')!==variant){
      if(variant)doc.dataset.summit=variant
      else doc.removeAttribute('data-summit')
      structureDirty=true
    }
    scheduleBackings()
  }
  function decode(data,type='image/webp'){
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    return new Blob([bytes],{type})
  }
  const libRows=$('#libRows'),libName=$('#libName')
  let managing=false,editing=null,deleting=null,drawnLibrary=null,drawnSlot=null
  function miniFor(item){
    const small=document.createElement('canvas')
    small.width=96;small.height=60
    try{
      const src=$('#thumb canvas'),w=src.height*1.6
      small.getContext('2d').drawImage(src,(src.width-w)/2,0,w,src.height,0,0,96,60)
      return small.toDataURL('image/webp',.8)
    }catch{return ''}
  }
  function libNotice(text){
    $('#libPrompt').hidden=!text
    $('#libTip').textContent=text
  }
  function closeLib(){
    editing=deleting=null
    $('#change').disabled=false
    $('#libRemove').hidden=$('#libEdit').hidden=true
  }
  function nextTitle(){
    const base=slot?.name||names[scene]
    let n=1,suggestion
    do{suggestion=base.slice(0,20)+' · '+n++}while(library.some(x=>x.name===suggestion))
    return suggestion
  }
  function copyAppearance(name){
    const id='u'+Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('')
    const item={id,name,base:scene,p:checked(coverProfile(cfg),scene),line:threadLine}
    return item
  }
  function editLib(item){
    if(pending||cropEdit)return
    closeLib()
    editing=item||'new'
    $('#change').disabled=true
    $('#libEdit').hidden=false
    libName.value=item?.name||nextTitle()
    $('#libConfirm').textContent=item?'确定':'新建'
    $('#libGuide').textContent=item?'仅修改名称，保留壁纸和外观。':'复制当前壁纸、裁切和外观。新建后可单独换图。'
    libName.focus();libName.select()
  }
  function drawLibrary(force=false){
    if(slot){$('#title').textContent=slot.name;$('#title').title=slot.name}
    else $('#title').removeAttribute('title')
    if(drawnSlot!==slot&&!$('#libPrompt').hidden)libNotice('主题变更尚未保存')
    if(!force&&drawnLibrary===library&&drawnSlot===slot)return
    const reveal=drawnSlot!==slot
    drawnLibrary=library;drawnSlot=slot
    if(!library.length)managing=false
    $('#libManage').hidden=!library.length
    $('#libManage').textContent=managing?'完成':'管理'
    $('#libManage').setAttribute('aria-pressed',managing)
    $('#libCount').textContent=library.length||''
    $('#scenes').toggleAttribute('data-custom',!!slot)
    $('label[for=threadLine]').firstChild.textContent='会话侧线 · '+(slot?'当前主题':'内置主题共用')
    const fragment=document.createDocumentFragment()
    let current
    for(const [i,item] of library.entries()){
      const row=document.createElement('div')
      row.className='row'
      row.dataset.id=item.id
      if(item===slot){row.dataset.current='';current=row}
      const make=(caption,action,title)=>{
        const b=document.createElement('button')
        b.type='button';b.textContent=caption;b.dataset.action=action
        b.title=title;b.setAttribute('aria-label',title);row.append(b)
        return b
      }
      const pick=make('','pick',item.name)
      pick.className='libPick'
      pick.setAttribute('aria-pressed',item===slot)
      const image=document.createElement('i'),title=document.createElement('span')
      if(item.mini)image.style.backgroundImage='url("'+item.mini+'")'
      title.textContent=item.name
      pick.append(image,title)
      if(managing){
        make('↑','up','上移 '+item.name).disabled=i===0
        make('↓','down','下移 '+item.name).disabled=i===library.length-1
        make('改名','rename','重命名 '+item.name)
        make('删除','remove','删除 '+item.name)
      }
      fragment.append(row)
    }
    const y=libRows.scrollTop
    libRows.replaceChildren(fragment)
    libRows.scrollTop=y
    if(current&&reveal)libRows.scrollTop=current.offsetTop-libRows.firstElementChild.offsetTop
  }
  $('#libManage').onclick=()=>{closeLib();managing=!managing;drawLibrary(true)}
  $('#libAdd').onclick=()=>editLib(null)
  $('#libCancel').onclick=$('#libKeep').onclick=closeLib
  $('#libSave').onclick=()=>{
    if(editing||deleting){(editing?libName:$('#libKeep')).focus();return}
    if(!pending)$('#save').click()
  }
  libName.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();$('#libConfirm').click()}
  }
  $('#libConfirm').onclick=()=>{
    if(!editing||pending||cropEdit)return
    const name=cleanTitle(libName.value)
    if(!name||library.some(x=>x!==editing&&x.name===name)||Object.values(names).includes(name)){
      $('#libGuide').textContent=name?'名称已使用，请换一个。':'请输入主题名称。'
      libName.focus();return
    }
    if(editing==='new'){
      if(fontPicker.value==='custom'&&fontName.value!==cfg.fontName&&!applyFontName())return
      const item=copyAppearance(name)
      item.mini=miniFor(item)
      library.push(item)
      slot=item;cfg=item.p;managing=false
      changed()
      libNotice('已创建副本，可单独更换壁纸')
    }else{
      editing.name=name
      drawLibrary(true)
      libNotice('名称已修改，尚未保存')
    }
    closeLib()
  }
  libRows.onclick=async e=>{
    const button=e.target.closest('button[data-action]')
    if(!button||button.disabled||cropEdit)return
    const action=button.dataset.action
    const i=library.findIndex(x=>x.id===button.parentNode.dataset.id)
    if(i<0||pending&&action!=='pick')return
    const item=library[i]
    closeLib()
    if(action==='pick'){
      if(slot===item){stopPending();if(!active)changed();return}
      try{
        if(await paint(item.p.image,item.base,null,null,null,null,item)){
          changed()
          status(item.name+' · 点「保存外观」记住选择')
        }
      }catch{status('主题未能载入，已保留当前外观')}
    }else if(action==='rename')editLib(item)
    else if(action==='remove'){
      deleting=item
      $('#libQuestion').textContent='删除「'+item.name+'」及其独立配置？'
      $('#libRemove').hidden=false
      $('#libKeep').focus()
    }else{
      const j=i+(action==='up'?-1:1)
      if(j<0||j>=library.length)return
      library.splice(i,1);library.splice(j,0,item)
      drawLibrary(true)
      libRows.children[j].firstElementChild.focus()
      libNotice('顺序已调整，尚未保存')
    }
  }
  $('#libDelete').onclick=async()=>{
    const item=deleting
    if(!item||pending||cropEdit)return
    closeLib()
    if(slot===item){
      try{
        if(!await paint(profiles[scene].image,scene,null,null,null,null,null))return
      }catch{return status('未能载入内置主题，已取消删除')}
    }
    library=library.filter(x=>x!==item)
    render()
    libNotice('主题已移除，尚未保存')
  }
  const buttons=[...shadow.querySelectorAll('[data-scene]')]
  let pending=false
  function selectMarker(k){
    const index=buttons.findIndex(b=>b.dataset.scene===k)
    const style=$('#scenes').style
    style.setProperty('--scene-index',index)
  }
  // A single temporary wallpaper layer hides the one layout change. No transcript
  // snapshot, text crossfade or per-frame DOM updates, even on a long thread.
  let fade=null
  function endSceneFade(owner=fade){
    if(!owner||owner!==fade)return
    fade=null
    owner.anim?.cancel()
    owner.drift?.cancel()
    owner.layer.remove()
    owner.layer.width=owner.layer.height=1
    controls.removeAttribute('data-changing')
    delete doc.dataset.summitChanging
  }
  function coverScene(next,target){
    if(!enabledMotion()||!mounted||document.hidden||!canvas.animate)return
    if(fade?.entering)return fade.ready
    const soft=cfg.motion==='soft'
    const scheme=target?.p.scheme||profiles[next]?.scheme
    const targetLight=scheme==='light'||(scheme!=='dark'&&nativeLight(next,lightMode))
    const changeTone=scheme==='auto'||targetLight!==(lastLook?.plan.light??nativeLight(scene,lightMode))
    let start=0
    if(fade){
      // Re-target the same layer from the running reveal's opacity.
      start=fade.from*(1-(fade.anim.effect.getComputedTiming().progress??0))
      fade.anim.cancel()
    }else{
      const layer=document.createElement('canvas')
      layer.id='scene-fade'
      layer.setAttribute('aria-hidden','true')
      const scale=Math.min(1,1024/Math.max(canvas.width,canvas.height))
      layer.width=Math.max(1,Math.round(canvas.width*scale))
      layer.height=Math.max(1,Math.round(canvas.height*scale))
      const ctx=layer.getContext('2d',{alpha:false})
      if(!ctx)return
      ctx.fillStyle='rgb('+wallBase+')'
      ctx.fillRect(0,0,layer.width,layer.height)
      // Keep an intentionally blurred or hidden custom wallpaper private.
      if(wallAlpha>0){
        ctx.globalAlpha=wallAlpha*(changeTone ? .72 : .83)
        if(cfg.blur)ctx.filter='blur('+Math.max(1,cfg.blur*scale)+'px)'
        ctx.drawImage(canvas,0,0,layer.width,layer.height)
      }
      fade={layer}
      shadow.prepend(layer)
      controls.setAttribute('data-changing','')
      // This independent compositor animation spans the font/width swap, so a
      // long transcript can reflow without stopping the wallpaper in mid-flight.
      fade.drift=layer.animate([{transform:'scale(1)'},{transform:soft?'scale(1.028)':'scale(1.016)'}],{
        id:'summit-wall-drift',duration:soft?410:290,easing:'cubic-bezier(.26,.08,.24,1)',fill:'both'
      })
    }
    const current=fade
    current.entering=true
    current.from=start
    current.anim=current.layer.animate([{opacity:start},{opacity:1}],{
      id:'summit-scene-cover',duration:(soft?105:70)*(1-start),easing:'cubic-bezier(.32,.02,.55,1)',fill:'both'
    })
    current.ready=current.anim.finished.catch(()=>{})
    return current.ready
  }
  function revealScene(){
    const current=fade
    if(!current?.entering)return
    if(!enabledMotion()||document.hidden)return endSceneFade()
    current.entering=false
    const progress=current.anim.effect.getComputedTiming().progress??0
    current.from+=progress*(1-current.from)
    current.anim.cancel()
    if(current.from<.01)return endSceneFade()
    // The underlying UI swaps its foreground and background in a single paint.
    doc.dataset.summitChanging=''
    const soft=cfg.motion==='soft'
    const anim=current.anim=current.layer.animate([{opacity:current.from},{opacity:0}],{
      id:'summit-scene-reveal',duration:(soft?250:165)*Math.sqrt(current.from),easing:'cubic-bezier(.27,.04,.2,1)',fill:'both'
    })
    anim.onfinish=anim.oncancel=()=>{if(current.anim===anim)endSceneFade(current)}
  }
  function stopPending(){
    if(!pending)return
    ++serial;pending=false;selectMarker(scene);$('#save').disabled=false
    for(const b of buttons)b.removeAttribute('data-pending')
    try{revealScene()}catch{endSceneFade()}
  }
  for(const button of buttons){
    const k=button.dataset.scene
    createImageBitmap(decode(art[k].thumb)).then(bitmap=>{
      if(!disposed)button.querySelector('canvas').getContext('2d').drawImage(bitmap,0,0)
      bitmap.close()
      if(!disposed&&mounted&&preview&&k==='snow'&&scene===k&&!cfg.image&&(cfg.scheme!=='default'||cfg.tone.mode==='auto'&&extracted===null)){
        lastLook=lightMap=null
        extracted=undefined
        render()
      }
    }).catch(()=>{})
    button.onclick=async()=>{
      closeLib()
      if(k===scene&&!slot){
        stopPending()
        if(!active)changed()
        return
      }
      try{
        if(await paint(profiles[k].image,k,null,null,null,null,null)){
          changed()
          status(names[k]+' · 点「保存外观」记住主题和各套参数')
        }
      }catch{status('主题未能载入，已保留当前外观')}
    }
  }
  // Decode off-screen. Only the most recent choice can commit, including a return
  // to the still visible scene while another wallpaper is being decoded.
  async function paint(blob,k=scene,replacement=null,restore=null,edit=null,decoded=null,target=restore?restore.slot:slot){
    const id=++serial
    const switching=k!==scene||slot!==target
    let bitmap
    pending=true
    selectMarker(k)
    $('#save').disabled=true
    for(const b of buttons)b.toggleAttribute('data-pending',b.dataset.scene===k)
    try{
      // Coalesce a burst of clicks before decoding a large wallpaper.
      if(mounted&&switching&&!document.hidden){
        await new Promise(resolve=>setTimeout(resolve,0))
        if(id!==serial||disposed)return false
      }
      const src=blob||(k==='snow'?(preview?defaultImage:decode(defaultImage.split(',')[1],'image/jpeg')):decode(art[k].wall))
      bitmap=decoded||await createImageBitmap(src)
      if(id!==serial||disposed)return false
      const nextProfile=replacement||target?.p||restore?.profiles[k]||profiles[k]
      const region=blob&&(edit||(nextProfile.image===blob&&nextProfile.crop))
      const rect=cropPixels(bitmap,region)
      const trimmed=region&&(rect[0]||rect[1]||rect[2]!==bitmap.width||rect[3]!==bitmap.height)
      const backdrop=trimmed?(!edit&&nextProfile.cover||await settingsCrop(bitmap,rect)):src
      if(id!==serial||disposed)return false
      if(switching&&(!restore||(target?.p||restore.profiles.snow).motion!=='off')){
        try{await coverScene(k,target)}catch{endSceneFade()}
        if(id!==serial||disposed)return false
      }
      drawRegion(canvas,bitmap,rect,4096)
      const thumb=$('#thumb canvas'), scale=Math.max(thumb.width/canvas.width,thumb.height/canvas.height)
      const w=canvas.width*scale,h=canvas.height*scale
      thumb.getContext('2d').clearRect(0,0,thumb.width,thumb.height)
      thumb.getContext('2d').drawImage(canvas,(thumb.width-w)/2,(thumb.height-h)/2,w,h)
      // Only the modal requests this image. A blob URL keeps large files out
      // of the stylesheet, and is swapped only after a successful decode.
      const nextURL=backdrop instanceof Blob?URL.createObjectURL(backdrop):''
      if(settingsURL)URL.revokeObjectURL(settingsURL)
      settingsURL=nextURL
      if(restore){
        profiles=restore.profiles;library=restore.library;baseLine=restore.baseLine
        closeLib();libNotice('')
      }
      slot=target
      scene=k
      if(replacement){
        if(slot){slot.p=replacement;slot.line=false}
        else{
          baseLine=false
          replacement.motion=profiles.snow.motion
          profiles[k]=replacement
        }
      }
      cfg=nextProfile
      if(!slot)cfg.motion=profiles.snow.motion
      threadLine=slot?slot.line:baseLine
      $('#title').textContent=blob?'我的壁纸':scene==='snow'?'自定 · 夜空':names[k]
      cfg.image=blob
      if(trimmed)cfg.cover=backdrop
      else delete cfg.cover
      if(region)cfg.crop=region
      else delete cfg.crop
      controls.toggleAttribute('data-image',!!blob)
      currentThumb.tabIndex=blob?0:-1
      if(blob){
        currentThumb.setAttribute('role','button')
        currentThumb.setAttribute('aria-label','重新调整这张壁纸')
      }else{
        currentThumb.removeAttribute('role')
        currentThumb.removeAttribute('aria-label')
      }
      if(slot&&(edit||replacement||!slot.mini)){
        slot.mini=miniFor(slot)
        drawnLibrary=null
      }
      lastLook=null
      lightMap=edit&&decoded===cropEdit?.bitmap?cropEdit.map:preview&&k==='snow'&&!blob?null:measureImage(bitmap,rect)
      extracted=region?.seed||(region&&cfg.tone.mode==='auto'?sampleWallpaper(bitmap,rect):undefined)
      return true
    }finally{
      if(!decoded)bitmap?.close()
      if(id===serial){
        pending=false
        selectMarker(scene)
        $('#save').disabled=false
        for(const b of buttons)b.removeAttribute('data-pending')
        try{revealScene()}catch{endSceneFade()}
      }
    }
  }
  // The source file stays intact in its theme profile. Rectangles are
  // normalized in EXIF-oriented bitmap space, independent of DPI and zoom.
  function clampCrop(v,a,b){return Math.max(a,Math.min(v,b))}
  function readCrop(raw){
    if(!raw)return null
    const {x,y,w,h}=raw
    if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||w<=0||h<=0||
       x+w>1.000001||y+h>1.000001)return null
    return {x,y,w:Math.min(w,1-x),h:Math.min(h,1-y),
      aspect:['window','wide','free'].includes(raw.aspect)?raw.aspect:'free',
      seed:validColor(raw.seed)?raw.seed.toLowerCase():null,assist:raw.assist!==false,dim:raw.dim===true,power:Number.isFinite(raw.power)?clampCrop(Math.round(raw.power),0,100):42,
      mode:raw.mode==='manual'&&validColor(raw.color)?'manual':'auto',
      color:validColor(raw.color)?raw.color.toLowerCase():'#181224'}
  }
  function cropPixels(src,c){
    const W=src.width,H=src.height
    if(!c)return [0,0,W,H]
    const x=clampCrop(Math.round(W*c.x),0,W-1),y=clampCrop(Math.round(H*c.y),0,H-1)
    return [x,y,clampCrop(Math.round(W*(c.x+c.w))-x,1,W-x),clampCrop(Math.round(H*(c.y+c.h))-y,1,H-y)]
  }
  function drawRegion(out,bitmap,rect,limit){
    const [, ,w,h]=rect,scale=Math.min(1,limit/Math.max(w,h))
    out.width=Math.max(1,Math.round(w*scale));out.height=Math.max(1,Math.round(h*scale))
    out.getContext('2d').drawImage(bitmap,...rect,0,0,out.width,out.height)
  }
  // Settings paints a CSS background, not the main canvas. Never point it
  // at the untrimmed file when a selection is in use.
  async function settingsCrop(bitmap,rect){
    const copy=document.createElement('canvas')
    try{
      drawRegion(copy,bitmap,rect,1920)
      const blob=await new Promise(resolve=>copy.toBlob(resolve,'image/png'))
      if(!blob)throw Error('crop encode')
      return blob
    }finally{copy.width=copy.height=1}
  }
  const cropGradient='linear-gradient(90deg,transparent 0%,color-mix(in srgb,var(--sum-crop-color) calc(var(--sum-crop-power) * 100%),transparent) 18% 82%,transparent 100%)'
  function cropCSS(c){
    if(!c?.dim)return ''
    return 'html[data-summit]{--sum-crop-color:'+c.color+';--sum-crop-power:'+c.power/100+'}'+
      'html[data-summit] main:is(.main-surface,[data-app-shell-main-surface],[class*="_MainContentSurface_"]){background-image:'+cropGradient+'!important}'
  }
  const cropDialog=$('#cropDialog'),cropStage=$('#cropStage'),cropBox=$('#cropBox')
  const cropPreview=$('#cropPreview'),cropSource=$('#cropSource'),cropScene=$('#cropScene')
  const cropHex=$('#cropHex'),cropColor=$('#cropColor')
  const cropDefaultStatus='保留原图，应用后可在外观菜单中保存。'
  let cropEdit=null,cropTick=0,cropToken=0
  const cropAspect=mode=>mode==='window'?innerWidth/Math.max(innerHeight,1):mode==='wide'?16/9:0
  function cropNatural(e){return cropAspect(e.c.aspect)*e.bitmap.height/e.bitmap.width}
  function frameAt(e,cx=.5,cy=.5,width=1,height=1){
    const r=cropNatural(e)
    let w=Math.min(1,width),h=Math.min(1,height)
    if(r){w=Math.min(w,h*r);h=w/r}
    return {x:clampCrop(cx-w/2,0,1-w),y:clampCrop(cy-h/2,0,1-h),w,h}
  }
  function placeCrop(e,box){
    const c=e.c
    c.w=clampCrop(box.w,0,1);c.h=clampCrop(box.h,0,1)
    c.x=clampCrop(box.x,0,1-c.w);c.y=clampCrop(box.y,0,1-c.h)
    Object.assign(cropBox.style,{left:c.x*100+'%',top:c.y*100+'%',width:c.w*100+'%',height:c.h*100+'%'})
    const [,,w,h]=cropPixels(e.bitmap,c)
    $('#cropSize').textContent=w+' × '+h+' px'
    e.dirty=true
    queueCrop()
  }
  function sizeCrop(){
    const e=cropEdit
    if(!e||!cropDialog.open)return
    if(cropDialog.hasAttribute('data-full')){queueCrop();return}
    const mat=$('#cropMat'),W=e.bitmap.width,H=e.bitmap.height
    const s=Math.min(Math.max(1,mat.clientWidth-32)/W,Math.max(1,mat.clientHeight-32)/H)
    cropStage.style.width=W*s+'px';cropStage.style.height=H*s+'px'
    const r=cropNatural(e),c=e.c
    if(r&&Math.abs(c.w/c.h-r)>1e-5){
      Object.assign(c,frameAt(e,c.x+c.w/2,c.y+c.h/2,c.w,1))
    }
    placeCrop(e,c)
  }
  function queueCrop(){
    if(cropEdit&&!cropTick)cropTick=requestAnimationFrame(()=>{cropTick=0;updateCrop()})
  }
  function cropZoom(factor,u=.5,v=.5){
    const e=cropEdit
    if(!e||e.busy)return
    const c=e.c
    const min=Math.min(1,Math.max(30/(c.w*cropStage.clientWidth),30/(c.h*cropStage.clientHeight)))
    const k=clampCrop(factor,min,Math.min(1/c.w,1/c.h))
    placeCrop(e,{x:c.x+c.w*u*(1-k),y:c.y+c.h*v*(1-k),w:c.w*k,h:c.h*k})
  }
  function cropPoint(ev,box){
    return [clampCrop((ev.clientX-box.left)/box.width,0,1),clampCrop((ev.clientY-box.top)/box.height,0,1)]
  }
  cropStage.onpointerdown=ev=>{
    const e=cropEdit
    if(!e||e.busy||ev.button!==0||!ev.isPrimary||e.drag)return
    ev.preventDefault()
    cropBox.focus({preventScroll:true})
    const rect=cropStage.getBoundingClientRect(),[x,y]=cropPoint(ev,rect)
    const grip=e.draw||ev.shiftKey?'new':ev.target.dataset.grip||(cropBox.contains(ev.target)?'move':'new')
    e.drag={id:ev.pointerId,x,y,rect,grip,c:{...e.c}}
    cropStage.setPointerCapture(ev.pointerId)
    cropStage.dataset.drag=''
  }
  cropStage.onpointermove=ev=>{
    const e=cropEdit,d=e?.drag
    if(!d||e.busy||d.id!==ev.pointerId)return
    const {c,rect,grip}=d,[x,y]=cropPoint(ev,rect),dx=x-d.x,dy=y-d.y
    if(grip==='move')return placeCrop(e,{...c,x:c.x+dx,y:c.y+dy})
    const fresh=grip==='new'
    if(fresh&&Math.hypot(dx*rect.width,dy*rect.height)<4)return
    const sx=fresh?(dx<0?-1:1):grip.includes('w')?-1:grip.includes('e')?1:0
    const sy=fresh?(dy<0?-1:1):grip.includes('n')?-1:grip.includes('s')?1:0
    const ax=fresh?d.x:c.x+c.w*(1-sx)/2,ay=fresh?d.y:c.y+c.h*(1-sy)/2
    const maxW=sx>0?1-ax:sx<0?ax:2*Math.min(ax,1-ax)
    const maxH=sy>0?1-ay:sy<0?ay:2*Math.min(ay,1-ay)
    let w=fresh?Math.abs(dx):c.w+sx*dx,h=fresh?Math.abs(dy):c.h+sy*dy
    const r=cropNatural(e)
    if(r){
      const top=Math.min(maxW,maxH*r)
      if(top<=0)return
      const min=Math.min(top,Math.max(30/rect.width,30*r/rect.height))
      w=clampCrop(!sx?h*r:!sy?w:fresh?Math.max(w,h*r):
        Math.abs(dx*rect.width)>=Math.abs(dy*rect.height)?w:h*r,min,top)
      h=w/r
    }else{
      w=clampCrop(w,Math.min(maxW,30/rect.width),maxW)
      h=clampCrop(h,Math.min(maxH,30/rect.height),maxH)
    }
    if(w>0&&h>0)placeCrop(e,{x:ax-w*(1-sx)/2,y:ay-h*(1-sy)/2,w,h})
  }
  cropStage.onlostpointercapture=cropStage.onpointercancel=cropStage.onpointerup=ev=>{
    if(cropEdit?.drag?.id===ev.pointerId){
      if(cropEdit.draw)setDraw(false)
      cropEdit.drag=null
      delete cropStage.dataset.drag
    }
  }
  cropStage.addEventListener('wheel',ev=>{
    ev.preventDefault()
    if(!ev.deltaY)return
    cropZoom(ev.deltaY>0?1.09:1/1.09,...cropPoint(ev,cropBox.getBoundingClientRect()))
  },{passive:false})
  cropBox.onkeydown=ev=>{
    if(!cropEdit||cropEdit.busy)return
    const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[ev.key]
    const e=cropEdit,c=e.c,step=ev.shiftKey?10:1
    if(move)placeCrop(e,{...c,x:c.x+move[0]*step/e.bitmap.width,y:c.y+move[1]*step/e.bitmap.height})
    else if(ev.key==='+'||ev.key==='=')cropZoom(.9)
    else if(ev.key==='-')cropZoom(1/.9)
    else return
    ev.preventDefault()
  }
  function setDraw(value){
    if(!cropEdit)return
    cropEdit.draw=value
    cropStage.toggleAttribute('data-draw',value)
    $('#cropDraw').setAttribute('aria-pressed',value)
    $('#cropGuide').textContent=value?'在原图任意位置拖出新选框。':'拖动移位，拖边角调整大小。滚轮缩放，方向键微调。'
  }
  function fullCrop(on){
    const e=cropEdit
    if(!e||e.busy)return
    if(on)e.scroll=$('#cropBody').scrollTop
    cropDialog.toggleAttribute('data-full',on)
    $('#cropFull').textContent=on?'返回编辑 · Esc':'整窗预览'
    $('#cropFull').setAttribute('aria-pressed',on)
    if(!on){
      sizeCrop()
      $('#cropBody').scrollTop=e.scroll||0
    }
    e.dirty=true
    updateCrop()
    $('#cropFull').focus({preventScroll:true})
  }
  $('#cropFull').onclick=()=>fullCrop(!cropDialog.hasAttribute('data-full'))
  $('#cropDraw').onclick=()=>setDraw(!cropEdit.draw)
  $('#cropIn').onclick=()=>cropZoom(.85)
  $('#cropOut').onclick=()=>cropZoom(1/.85)
  $('#cropReset').onclick=()=>{setDraw(false);if(cropEdit)placeCrop(cropEdit,frameAt(cropEdit))}
  for(const b of shadow.querySelectorAll('[data-aspect]'))b.onclick=()=>{
    const e=cropEdit
    if(!e||e.busy)return
    const c=e.c
    c.aspect=b.dataset.aspect
    if(c.aspect!=='free')placeCrop(e,frameAt(e,c.x+c.w/2,c.y+c.h/2))
    queueCrop()
  }
  // One tiny colour sample per new selection, never a readback of the
  // conversation or a filter on the text. Manual colours stay literal.
  function cropTint(seed,light){
    const wall=seed||'#777777'
    const rgb=channels(wall),hi=Math.max(...rgb),lo=Math.min(...rgb)
    const intensity=light?34:44
    const spread=Math.max(56,hi-lo)
    const pale=luminance(wall)<.28?221:158
    return asHex(rgb.map(v=>(light?pale:29)+intensity*(v-(hi+lo)/2)/spread))
  }
  function sampleCropCenter(e){
    const area=document.createElement('canvas')
    area.width=48;area.height=48
    const [x,y,w,h]=cropPixels(cropSource,e.c)
    const r=innerWidth/Math.max(1,innerHeight),vw=Math.min(w,h*r),vh=Math.min(h,w/r)
    area.getContext('2d').drawImage(cropSource,x+w/2-vw*.28,y+h/2-vh*.4,vw*.66,vh*.8,0,0,48,48)
    return sampleWallpaper(area)
  }
  function updateCrop(){
    const e=cropEdit
    if(!e||disposed)return
    const full=cropDialog.hasAttribute('data-full')
    const c=e.c
    if(e.dirty){
      const origin=full?e.bitmap:cropSource
      drawRegion(cropScene,origin,cropPixels(origin,c),full?4096:960)
      e.map=measureImage(e.bitmap,cropPixels(e.bitmap,c))
      e.center=sampleCropCenter(e)
      const bounds=cropPixels(e.bitmap,c)
      const same=e.file===cfg.image&&cfg.crop?.seed&&cropPixels(e.bitmap,cfg.crop).every((v,i)=>v===bounds[i])
      e.seed=c.seed=same?cfg.crop.seed:sampleWallpaper(e.bitmap,bounds)
      e.dirty=false
    }
    const draft=planAppearance(e.scheme,e.map,e.seed,e.center,c,isLight())
    const {light,adjusted,coating}=draft
    const t=adjusted?draft.t:draft.tuned||themes[scene]
    for(const b of shadow.querySelectorAll('[data-draft]'))b.setAttribute('aria-pressed',b.dataset.draft===e.scheme)
    $('#cropTag').textContent=(slot?.name||names[scene])+' · '+(light?'浅色':'深色')
    $('#cropStrategy').hidden=e.scheme==='default'
    $('#cropDim').hidden=e.scheme!=='default'
    $('#cropSmart').setAttribute('aria-pressed',draft.smart)
    $('#cropOff').setAttribute('aria-pressed',!c.dim&&!draft.smart)
    $('#cropTune').setAttribute('aria-pressed',c.dim)
    const base=t?.base||(light?'245 244 249':'19 17 22')
    const text=t?.text||(light?'#252136':'#f1eff6')
    const side=!light&&cfg.untinted?'0 0 0':t?.side||(light?'248 247 252':'17 15 20')
    const input=!light&&cfg.untinted?'0 0 0':t?.editor||(light?'248 247 252':base)
    const auto=c.mode==='auto'
    if(auto){c.color=e.scheme==='default'?cropTint(e.center||e.seed,light):coating.color
      if(e.scheme==='default')coating.color=c.color
    }
    else c.color=e.manual
    const face=readingFace()
    const values={
      '--p-font':face||'var(--font-content,var(--font-ui-family,var(--font-sans,'+e.hostFont+')))',
      '--p-active':t?.active||(light?'#8c67d32b':'#b48df53d'),
      '--p-width':cfg.wide?(themes[scene]?.width||'min(63vw,1210px)'):'768px',
      '--p-size':scene==='ink'?'16px':'15px',
      '--p-card':'rgb('+(t?.card||(light?'250 249 253':'29 27 32'))+')',
      '--p-base':base,'--p-text':text,'--p-side':'rgb('+side+' / '+draft.side+')',
      '--p-bubble':t?.bubble||(light?'#e9e2f7':'#222025'),
      '--p-sub':t?.secondary||(light?'#50485f':'#c2bfc7'),
      '--p-input':'rgb('+input+' / '+draft.input+')',
      '--p-line':t?.ring||(light?'#49395d21':'#ffffff10'),
      '--p-prose-link':t?.link||t?.accent||(light?'#6742a0':'#cdb3ff'),
      '--p-link':t?.accent||(light?'#6742a0':'#cdb3ff'),
      '--p-on':t?.on||(light?'#ffffff':'#241936'),
      '--sum-crop-color':coating.color,'--sum-crop-power':String(coating.dim?coating.power/100:0)
    }
    for(const [k,v] of Object.entries(values))cropPreview.style.setProperty(k,v)
    const scale=cropPreview.clientWidth/Math.max(1,innerWidth)
    cropScene.style.filter='blur('+cfg.blur*scale+'px)'
    cropScene.style.opacity=draft.opacity
    const chat=$('#cropChat')
    chat.style.backgroundColor='rgb('+base+' / '+cfg.shade/100+')'
    chat.style.backgroundImage=coating.dim?cropGradient:
      (!adjusted&&themes[scene]&&innerWidth<=1080?'linear-gradient(90deg,transparent,rgb('+base+' / '+themes[scene].protect+') 16% 84%,transparent)':'none')
    $('#cropFont').textContent=(cfg.font==='custom'?cfg.fontName:cfg.font==='auto'&&scene==='ink'?'松烟宋体':typefaces[cfg.font][0])+
      ' · '+({auto:'壁纸取色',manual:'手动配色',default:'原色'})[cfg.tone.mode]
    for(const b of shadow.querySelectorAll('[data-aspect]'))b.setAttribute('aria-pressed',b.dataset.aspect===c.aspect)
    $('#cropDim').checked=c.dim||draft.smart
    $('#cropAdjust').hidden=!c.dim
    $('#cropPower').value=c.power
    $('#cropPower').style.setProperty('--level',c.power+'%')
    $('#cropPowerVal').textContent=c.power+'%'
    $('#cropAuto').setAttribute('aria-pressed',auto)
    $('#cropManual').setAttribute('aria-pressed',!auto)
    cropColor.value=c.color
    cropHex.readOnly=auto
    if(auto||(!cropHex.hasAttribute('aria-invalid')&&shadow.activeElement!==cropHex))cropHex.value=c.color.toUpperCase()
    const mean=e.center||asHex(base.split(' ').map(Number))
    const bg=blend(asHex(base.split(' ').map(Number)),mean,(1-cfg.shade/100)*Number(cropScene.style.opacity))
    const lum=luminance(blend(bg,c.color,c.power/100)),fg=luminance(text)
    const low=draft.worst<4.5||Math.max(lum,fg)<4.5*Math.min(lum,fg)
    $('#cropHelp').textContent=draft.smart?
      (coating.power?'自动'+(light?'提亮':'压暗')+' '+coating.power+'% · 也可手动调整。':'当前对比充足，无需额外底纹。'):
      !c.dim?'开启后可为正文背景单独设置底纹。':
      low?'当前文字对比度可能偏低，请按预览调整强度。':
      auto&&light?'自动匹配浅色底纹，兼顾黑字可读性。':
      auto?'根据选框内的正文背景自动取色。':'仅改变文字下方的底色，保留主题配色。'
  }
  $('#cropDim').onchange=ev=>{
    const e=cropEdit
    if(!e)return
    e.c.dim=ev.target.checked
    e.c.assist=false
    cropHex.removeAttribute('aria-invalid')
    queueCrop()
  }
  $('#cropPower').oninput=ev=>{
    if(cropEdit){cropEdit.c.power=Number(ev.target.value);queueCrop()}
  }
  function chooseCropColor(mode,value){
    const e=cropEdit
    if(!e)return
    if(mode==='manual'){
      e.manual=validColor(value)?value.toLowerCase():(e.manual||e.c.color)
      e.c.color=e.manual
    }
    e.c.mode=mode
    cropHex.removeAttribute('aria-invalid')
    queueCrop()
  }
  $('#cropAuto').onclick=()=>chooseCropColor('auto')
  $('#cropManual').onclick=()=>chooseCropColor('manual')
  cropColor.oninput=ev=>chooseCropColor('manual',ev.target.value)
  cropHex.oninput=()=>{
    const v=cropHex.value.trim().replace(/^#?/,'#')
    if(validColor(v))chooseCropColor('manual',v)
    else cropHex.setAttribute('aria-invalid','true')
  }
  cropHex.onkeydown=ev=>{
    if(ev.key==='Enter'&&cropHex.getAttribute('aria-invalid')!=='true')cropHex.blur()
  }
  cropHex.onblur=()=>{
    if(cropEdit&&!cropHex.hasAttribute('aria-invalid'))cropHex.value=cropEdit.c.color.toUpperCase()
  }
  function closeCrop(){
    ++cropToken
    const e=cropEdit
    if(!e)return
    cropDialog.removeAttribute('data-full')
    $('#cropFull').textContent='整窗预览'
    $('#cropFull').setAttribute('aria-pressed','false')
    cropEdit=null
    e.resize.disconnect()
    if(cropTick)cancelAnimationFrame(cropTick)
    cropTick=0
    e.bitmap.close()
    cropSource.width=cropSource.height=cropScene.width=cropScene.height=1
    delete cropStage.dataset.drag
    controls.removeAttribute('data-cropping')
    if(cropDialog.open)cropDialog.close()
    if(!disposed&&!panel.hidden)e.focus?.focus({preventScroll:true})
  }
  function cancelCrop(){
    if(cropDialog.hasAttribute('data-full'))return fullCrop(false)
    if(cropEdit?.busy)stopPending()
    closeCrop()
  }
  $('#cropClose').onclick=$('#cropCancel').onclick=cancelCrop
  cropDialog.oncancel=ev=>{ev.preventDefault();cancelCrop()}
  cropDialog.onclose=()=>{if(!cropDialog.open&&cropEdit)cancelCrop()}
  $('#cropNew').onclick=()=>commitCrop(true)
  $('#cropApply').onclick=()=>commitCrop(false)
  async function commitCrop(asNew){
    const e=cropEdit
    if(!e||e.busy||disposed||cfg!==e.owner)return
    if(e.c.dim&&cropHex.hasAttribute('aria-invalid')){
      $('#cropStatus').textContent='请输入六位十六进制颜色，例如 #301E42'
      cropHex.focus()
      return
    }
    updateCrop()
    const edit=readCrop(e.c)
    if(!edit)return
    e.busy=true
    $('#cropBody').inert=true
    $('#cropNew').disabled=$('#cropApply').disabled=true
    $('#cropStatus').textContent='正在应用壁纸…'
    try{
      const target=asNew?copyAppearance(nextTitle()):slot
      if(await paint(e.file,scene,null,null,edit,e.bitmap,target)){
        if(asNew){library.push(target);managing=false}
        cfg.scheme=e.scheme
        closeCrop()
        changed()
        if(slot)libNotice(asNew?'已新建，可在管理中改名':'壁纸已更新，尚未保存')
      }
    }catch{
      if(cropEdit===e)$('#cropStatus').textContent='应用未完成，已保留原壁纸。可重试或取消。'
    }finally{
      e.busy=false
      if(!disposed&&(!cropEdit||cropEdit===e)){
        $('#cropBody').inert=false
        $('#cropNew').disabled=$('#cropApply').disabled=false
      }
    }
  }
  async function openCrop(file){
    if(disposed||!file||cropEdit||editing||deleting)return
    stopPending()
    const id=++cropToken,owner=cfg
    let bitmap
    try{
      bitmap=await createImageBitmap(file)
      if(disposed||owner!==cfg||id!==cropToken||panel.hidden||pending){bitmap.close();return}
      const saved=file===cfg.image&&readCrop(cfg.crop)
      const c=saved||{x:0,y:0,w:1,h:1,dim:false,power:42,mode:'auto',color:'#181224',aspect:'window'}
      if(saved&&c.aspect==='window'&&Math.abs(c.w*bitmap.width/(c.h*bitmap.height)-cropAspect('window'))>.001)c.aspect='free'
      const e=cropEdit={file,owner,bitmap,c,hostFont:getComputedStyle(document.body).fontFamily||'system-ui',scheme:cfg.scheme,manual:c.mode==='manual'?c.color:null,dirty:true,
        resize:new ResizeObserver(sizeCrop),focus:shadow.activeElement||$('#change')}
      setDraw(false)
      if(!saved)Object.assign(c,frameAt(e))
      drawRegion(cropSource,bitmap,cropPixels(bitmap,null),1800)
      $('#cropTag').textContent=names[scene]
      $('#cropBody').inert=false
      $('#cropNew').disabled=$('#cropApply').disabled=false
      $('#cropStatus').textContent=cropDefaultStatus
      cropHex.removeAttribute('aria-invalid')
      controls.setAttribute('data-cropping','')
      cropDialog.showModal()
      $('#cropBody').scrollTop=0
      cropBox.focus({preventScroll:true})
      sizeCrop()
      updateCrop()
      e.resize.observe($('#cropMat'))
    }catch{
      if(cropEdit?.bitmap===bitmap&&cropEdit)closeCrop()
      else bitmap?.close()
      if(!disposed&&owner===cfg)status('图片无法打开，仍保留原壁纸')
    }
  }
  const currentThumb=$('#thumb canvas')
  currentThumb.onclick=()=>openCrop(cfg.image)
  currentThumb.onkeydown=ev=>{
    if(cfg.image&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();openCrop(cfg.image)}
  }
  const changed=()=>{active=true;render();status('实时预览中，保存后下次自动载入')}
  function applyFontName(){
    if(fontPicker.value!=='custom'||cfg!==fontOwner)return true
    const name=localName(fontName.value)
    if(!name||!matchesLocalFont(name)){
      fontName.setAttribute('aria-invalid','true')
      status(name?'未检测到这个本机字体，请核对字体名称':'请输入一个本机字体名称，例如 宋体')
      return false
    }
    fontName.removeAttribute('aria-invalid')
    fontName.value=name
    if(name!==cfg.fontName||cfg.font!=='custom'){
      cfg.font='custom'
      cfg.fontName=name
      changed()
    }
    status('字体已应用 · 点「保存外观」记住选择')
    return true
  }
  fontPicker.onchange=()=>{
    if(!Object.hasOwn(typefaces,fontPicker.value))return
    // A new, unconfirmed name stays in the editor until successfully matched.
    const custom=fontPicker.value==='custom'
    fontName.value=cfg.fontName
    fontName.removeAttribute('aria-invalid')
    if(!custom||cfg.fontName){
      cfg.font=fontPicker.value
      changed()
    }else showFont()
    if(custom){
      fontName.focus({preventScroll:true})
      fontName.select()
      status('输入本机字体名，按回车或点 ↵ 应用')
    }
  }
  fontName.oninput=()=>fontName.removeAttribute('aria-invalid')
  fontName.onchange=()=>{if(fontName.value!==cfg.fontName)applyFontName()}
  fontName.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){
      e.preventDefault()
      applyFontName()
    }
  }
  $('#fontApply').onclick=applyFontName
  for(const b of shadow.querySelectorAll('[data-choice]'))b.onclick=()=>{
    cfg.motion=b.dataset.choice;if(!slot)profiles.snow.motion=cfg.motion
    setMotion()
    status('已切换动效，点「保存外观」记住选择')
  }
  $('#threadLine').onchange=e=>{
    threadLine=e.target.checked
    if(slot)slot.line=threadLine
    else baseLine=threadLine
    dismissRail()
    changed()
  }
  $('#wide').onchange=e=>{cfg.wide=e.target.checked;changed()}
  $('#untinted').onchange=e=>{cfg.untinted=e.target.checked;changed()}
  $('#syncFrost').onchange=e=>{cfg.syncFrost=e.target.checked;changed()}
  for(const [k] of fields)$('#'+k).oninput=e=>{
    if(k==='frost')cfg.syncFrost=false
    cfg[k]=Number(e.target.value);changed()
  }
  for(const b of shadow.querySelectorAll('#sets button'))b.onclick=()=>{
    cfg.syncFrost=true
    if(b.textContent==='梦境')cfg.untinted=false
    fields.forEach(([k],i)=>cfg[k]=presets[b.textContent][i]);changed()
  }
  $('#change').onclick=()=>picker.click()
  picker.onchange=async()=>{
    const f=picker.files[0];picker.value=''
    if(!f)return
    if(!/^image\/(jpeg|png|webp|avif)$/.test(f.type)||f.size>25*1024*1024)return status('请选择 25 MB 以内的 JPG、PNG、WebP 或 AVIF')
    await openCrop(f)
  }
  $('#toggle').onclick=()=>{
    stopPending()
    active=!active;render()
    if(!panel.hidden)toggle()
    info(active?'星幕已启用':'已切回原外观 · Ctrl + Alt + B 重新打开')
  }
  $('#reset').onclick=async()=>{
    try{if(await paint(null,scene,checked(null,scene)))changed()}catch{status('壁纸加载失败')}
  }
  $('#save').onclick=async()=>{
    if(fontPicker.value==='custom'&&(!cfg.fontName||fontName.value!==cfg.fontName)&&!applyFontName()){
      fontName.focus()
      return
    }
    if(editing){libName.focus();return status('请先确认名称或取消编辑')}
    if(deleting)return status('请先确认删除或取消')
    try{await storage('save',record());libNotice('');status(preview?'已保存到预览页，与客户端分开':'已保存到本机，使用星幕入口时自动载入')}
    catch{libNotice('未能保存，请检查本机存储空间');status('保存失败，当前效果仅本次有效')}
  }
  $('#undo').onclick=async()=>{
    try{
      const last=await storage('undo')
      if(!last)return status('还没有上次记录')
      const next=unpack(last)
      if(await paint((next.slot?.p||next.profiles[next.scene]).image,next.scene,null,next)){
        active=true;render();status('已恢复上次保存的外观')
      }
    }catch{status('读取记录失败')}
  }
  $('#wipe').onclick=async()=>{
    if(!clearTimer){
      status('再次点击以清除全部四套主题的壁纸和参数')
      clearTimer=setTimeout(()=>{clearTimer=null;status('已取消清除')},4000)
      return
    }
    clearTimeout(clearTimer);clearTimer=null
    try{
      await storage('clear')
      if(await paint(null,'fjord',null,unpack(null))){active=false;render();status('记录已清除，已切回原外观')}
    }
    catch{status('清除失败')}
  }
  function toggle(){
    note.hidden=true
    if(panel.hidden)priorFocus=document.activeElement
    const giveBack=!panel.hidden&&document.activeElement===controls
    panel.hidden=!panel.hidden
    panel.inert=panel.hidden
    if(!panel.hidden)$('#close').focus({preventScroll:true})
    else{
      if(giveBack&&priorFocus?.isConnected&&priorFocus!==controls)priorFocus.focus?.({preventScroll:true})
      priorFocus=null
    }
  }
  $('#close').onclick=toggle
  // Decode and prepare off-screen. The current version stays active until commit.
  if(old){
    await paint(cfg.image)
  }else{
    try{await paint(cfg.image)}catch{
      if(slot){
        try{await paint(profiles.fjord.image,'fjord',null,null,null,null,null)}
        catch{await paint(null,'fjord',null,null,null,null,null)}
      }else await paint(null)
    }
  }
  function abandon(){
    if(settingsURL)URL.revokeObjectURL(settingsURL)
    return false
  }
  if(document.getElementById('summit-controls')!==previous)return abandon()
  const last=old?.snapshot({...names,crop:true,library:true})
  if(last){
    if(last.cfg.image!==cfg.image||(last.record?.scene||'snow')!==scene)return abandon()
    const latest=unpack(last.record||last.cfg)
    if((latest.slot?.id||null)!==(slot?.id||null))return abandon()
    profiles=latest.profiles
    slot=latest.slot;library=latest.library;baseLine=latest.baseLine
    threadLine=slot?slot.line:baseLine
    if(savedSettings){
      const stored=unpack(savedSettings)
      const saved=stored.profiles
      if(!Array.isArray(last.record?.library))library=stored.library
      for(const k of Object.keys(profiles)){
        if(!Object.hasOwn(last.cfg,'scheme')){
          const a=profiles[k],b=saved[k]
          a.scheme=b.scheme
          a.letters=b.letters
          if(a.crop&&b.crop&&['size','name','lastModified','type'].every(n=>a.image[n]===b.image[n])&&
              ['x','y','w','h'].every(n=>a.crop[n]===b.crop[n])){
            a.crop.seed=b.crop.seed
            a.crop.assist=b.crop.assist
          }
        }
        if(!Object.hasOwn(last.cfg,'tone'))profiles[k].tone=saved[k].tone
        if(!Object.hasOwn(last.cfg,'font')){
          profiles[k].font=saved[k].font
          profiles[k].fontName=saved[k].fontName
        }
      }
    }
    cfg=slot?.p||profiles[scene]
    if(!slot)cfg.motion=profiles.snow.motion
    if(cfg.crop?.seed)extracted=cfg.crop.seed
    active=last.active
    panel.hidden=last.hidden
    priorFocus=last.priorFocus??null
  }
  const observer=new MutationObserver(records=>{
    if(disposed)return
    if(isLight()!==lightMode)render()
    else if(records.some(r=>r.attributeName==='data-reduced-motion'))setMotion()
  })
  const events=new AbortController()
  const onKey=e=>{
    if(e.isComposing||e.keyCode===229)return
    if(cropEdit){
      if(e.key==='Escape'||(e.ctrlKey&&e.altKey&&e.code==='KeyB')){
        e.preventDefault();e.stopImmediatePropagation()
        if(!e.repeat)cancelCrop()
      }
      return
    }
    if(e.key==='Escape'&&(editing||deleting)&&!panel.hidden){
      e.preventDefault();e.stopImmediatePropagation();closeLib();return
    }
    if((e.ctrlKey && e.altKey && e.code==='KeyB' && !e.shiftKey) || (e.key==='Escape' && !panel.hidden)){
      e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)toggle()
    }
  }
  shadow.addEventListener('keydown',e=>e.stopPropagation())
  function dispose(){
    disposed=true
    clearTimeout(resizeLook)
    closeCrop()
    if(settingsURL)URL.revokeObjectURL(settingsURL)
    endSceneFade()
    dismissRail()
    clearSurfaces()
    ++serial
    cancelAnimationFrame(frame)
    sizes.disconnect()
    dockSizes.disconnect()
    for(const state of docks.values())state.attributes.disconnect()
    if(toneFrame)cancelAnimationFrame(toneFrame)
    docks.clear()
    layouts.disconnect()
    for(const back of backings.values())back.remove()
    backings.clear()
    observer.disconnect()
    events.abort()
    clearTimeout(timer)
    clearTimeout(clearTimer)
    canvas.remove()
    controls.remove()
  }
  controls[key]={
    snapshot:supported=>({
      ...(slot&&!supported?.library
          ?{cfg:{...profiles[scene]},record:record()}
          :{cfg:{...(supported?.crop?cfg:coverProfile(cfg))},record:record()}),
      active,hidden:panel.hidden,scroll:panel.scrollTop,focus:shadow.activeElement?.id,priorFocus,
      toneExpanded:advanced.open,
      fontDraft:fontPicker.value==='custom'?[fontName.value,fontName.selectionStart,fontName.selectionEnd]:null}),
    sheets:[sheet,mode],dispose,info
  }
  const priorSheets=[...document.adoptedStyleSheets]
  const priorMode=doc.getAttribute('data-summit')
  const priorMotion=doc.getAttribute('data-summit-motion')
  try{
    render()
    if(!sheet.cssRules.length || !mode.cssRules.length || !ui.cssRules.length)
      throw Error('empty skin')
    observer.observe(doc,{attributes:true,attributeFilter:['class','data-theme','data-color-mode','data-reduced-motion']})
    const opts={passive:true,capture:true,signal:events.signal}
    document.addEventListener('animationstart',entered,opts)
    document.addEventListener('pointerdown',e=>{
      if(split&&e.target.closest?.('[role=separator],input[type=range],[data-resize-handle]'))stopSplit()
    },opts)
    document.addEventListener('animationend',settled,opts)
    window.addEventListener('click',armRetreat,opts)
    document.addEventListener('pointerdown',press,opts)
    const cancelRetreat=()=>releaseRetreat()
    document.addEventListener('pointercancel',cancelRetreat,opts)
    window.addEventListener('blur',cancelRetreat,{signal:events.signal})
    window.addEventListener('resize',cancelRetreat,opts)
    document.addEventListener('visibilitychange',cancelRetreat,opts)
    document.addEventListener('keydown',press,opts)
    window.addEventListener('resize',()=>{
      stopSplit()
      for(const kind of departures.keys())cancelExit(kind)
      for(const item of surfaces.values())measureSurface(item)
    },opts)
    reduce.addEventListener('change',setMotion,opts)
    document.addEventListener('visibilitychange',()=>{if(document.hidden)endSceneFade()},opts)
    for(const type of ['pointerover','focusin'])document.addEventListener(type,follow,opts)
    for(const type of ['pointerout','focusout'])document.addEventListener(type,leave,opts)
    for(const type of ['pointercancel','dragstart','visibilitychange'])document.addEventListener(type,dismissRail,opts)
    window.addEventListener('blur',dismissRail,{signal:events.signal})
    window.addEventListener('resize',dismissRail,opts)
    window.addEventListener('resize',sizeCrop,opts)
    window.addEventListener('resize',()=>{
      clearTimeout(resizeLook)
      if(cfg.scheme!=='default')resizeLook=setTimeout(()=>{if(!disposed)render()},160)
    },opts)
    window.addEventListener('resize',scheduleBackings,opts)
    window.addEventListener('keydown',onKey,{capture:true,signal:events.signal})
    document.adoptedStyleSheets=[...priorSheets.filter(s=>!old?.sheets.includes(s)),sheet,mode]
    document.body.append(canvas,controls)
    mounted=true
    for(const side of document.querySelectorAll(dockSelector))watchDock(side,true)
    if(CSS.supports('width:anchor-size(--sum-editor width,0px)'))
      layouts.observe(document.body,{childList:true,subtree:true,attributeFilter:['data-thread-composer-backdrop','data-thread-scroll-footer']})
    render()
    status(old?'外观已热更新 · 当前设置已保留':preview?'离线预览 · 设置与客户端分开':'更换壁纸后，点击保存外观')
    if(!old && preview)toggle()
    else if(!old)info('星幕 V2 已启用 · Ctrl + Alt + B 调节外观')
    else if(active && panel.hidden)info('星幕 V2 · 自定义主题与 Dot 已更新')
  }catch(error){
    dispose()
    document.adoptedStyleSheets=priorSheets
    if(priorMode===null)doc.removeAttribute('data-summit')
    else doc.setAttribute('data-summit',priorMode)
    if(priorMotion===null)doc.removeAttribute('data-summit-motion')
    else doc.setAttribute('data-summit-motion',priorMotion)
    throw error
  }
  if(old){
    old.dispose()
    if(last.toneExpanded&&cfg.tone.mode==='manual')advanced.open=true
    panel.scrollTop=last.scroll
    if(last.fontDraft){
      fontPicker.value='custom'
      showFont()
      fontName.value=last.fontDraft[0]
      fontName.setSelectionRange(last.fontDraft[1],last.fontDraft[2])
    }
    if(!panel.hidden && last.focus)shadow.getElementById(last.focus)?.focus({preventScroll:true})
  }
  return true
  // Generated from the offline SVG originals. Decode only the requested full-size scene.
  function wallpapers(){return /*SCENES*/{}}
}
