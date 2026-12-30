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
  Object.assign(themes.ink,{text:'#000',bright:'#000',secondary:'#000',hint:'#494949'})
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
  function sampleWallpaper(canvas){
    try{
      if(!canvas?.width||!canvas.height)return null
      const small=document.createElement('canvas')
      const w=small.width=Math.min(canvas.width,64)
      const h=small.height=Math.min(canvas.height,64)
      const ctx=small.getContext('2d')
      ctx.drawImage(canvas,0,0,w,h)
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
      --sum-text:${t.text};--sum-secondary:${t.secondary};--sum-hint:${t.hint};--sum-link:${t.accent};
      --sum-accent:${t.accent};--sum-bubble:${t.bubble};--sum-card:${t.card};--sum-inline:${t.inline};
      --sum-line:${t.ring};--sum-selected:${t.active};--sum-selected-hover:color-mix(in srgb,${t.accent} 16%,${t.active});
      --sum-hover:color-mix(in srgb,${t.accent} 16%,transparent)
    }`
  }
  function checked(raw,scene='snow') {
    const t=themes[scene]
    const out=t?{...defaults,blur:0,syncFrost:false,shade:t.shade,side:t.alpha}:{...defaults}
    out.tone=readTone(raw?.tone)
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
    return out
  }
  function unpack(record){
    const scene=Object.hasOwn(names,record?.scene)?record.scene:'fjord'
    const profiles={snow:checked(record)}
    for(const k of Object.keys(themes))profiles[k]=checked(record?.profiles?.[k],k)
    return {scene,profiles,threadLine:record?.threadLine===true}
  }
  const prior=old?.snapshot()
  // A hot upgrade from older builds can restore saved fonts and colours without
  // replacing any live wallpaper or unsaved slider changes from that build.
  const legacy=prior&&(!Object.hasOwn(prior.cfg,'font')||!Object.hasOwn(prior.cfg,'tone'))
  const savedSettings=legacy?await storage('read').catch(()=>null):null
  let {scene,profiles,threadLine}=unpack(prior ? prior.record||prior.cfg : await storage('read').catch(()=>null))
  let cfg=profiles[scene]
  function record(){
    const {snow,...others}=profiles
    return {...snow,motion:cfg.motion,threadLine,scene,profiles:others}
  }
  cfg.motion=profiles.snow.motion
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
    section,#note{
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
    #thumb div{position:absolute;inset:0;align-items:flex-end;padding:0 10px 9px 14px;
      background:radial-gradient(ellipse 49% 40px at 12% calc(100% - 23px),var(--glass) 39%,transparent)}
    #title{font-weight:600;margin-bottom:5px}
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
  `)
  shadow.adoptedStyleSheets=[ui]
  shadow.innerHTML=`<section hidden aria-label="星幕外观">
    <div class="row"><strong>星幕 V2</strong><small>Ctrl + Alt + B</small><button id="close" aria-label="关闭">×</button></div>
    <div id="scenes" role="group" aria-label="外观主题">${Object.entries(names).map(([id,name])=>'<button data-scene="'+id+'"><canvas width="172" height="106" aria-hidden="true"></canvas>'+name+'</button>').join('')}</div>
    <div class="motion-label">动效<small id="motionHint"></small></div>
    <div id="motion" role="group" aria-label="动效">${Object.entries(motionNames).map(([k,name])=>'<button data-choice="'+k+'">'+name+'</button>').join('')}</div>
    <div id="thumb"><canvas width="576" height="216"></canvas><div class="row"><span id="title">自定 · 夜空</span>
    <button id="change">更换壁纸</button></div></div>
    <input type="file" hidden accept="image/png,image/jpeg,image/webp,image/avif">
    <div class="row" id="sets">${Object.keys(presets).map(p=>'<button>'+p+'</button>').join('')}</div>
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
  </section><div id="note" hidden></div><div id="rail" aria-hidden="true"></div>`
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
    if(!tuned){
      $('#toneHint').textContent='未能读取壁纸颜色，已沿用主题原色。'
      return
    }
    const dim=cfg.untinted&&original!==panelThemes.daylight&&scene!=='ink'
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
  function artCSS(t,light,untinted){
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
      --sum-text:${t.text};--sum-secondary:${t.secondary};--sum-hint:${t.hint};--sum-link:${t.accent};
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
      --codeblock-syntax-1:${ink?'#934510':'#ffd09a'};--codeblock-syntax-2:${ink?'#215977':'#91d4ff'};
      --codeblock-syntax-3:${t.added};--codeblock-syntax-4:${ink?'#8d374e':'#ffadc4'};--codeblock-syntax-5:${t.syntax}
    }
    html[data-summit] [data-code-block-source] :is(pre,code){
      --syntax1:var(--codeblock-syntax-1);--syntax2:var(--codeblock-syntax-2);--syntax3:var(--codeblock-syntax-3);
      --syntax4:var(--codeblock-syntax-4);--syntax5:var(--codeblock-syntax-5)
    }
    html[data-summit] [data-code-block-source] :is(.token.comment,.hljs-comment){color:${t.hint}!important}
    html[data-summit] [data-code-block-source] pre{color:var(--sum-text)!important;${ink?'box-shadow:inset 2px 0 '+(t.colors?t.accent+'77':'#bf755e77')+';':''}}
    html[data-summit] ${reply} :is(.inline-markdown,[data-markdown-copy="inline-code"],.bg-codex-editor-inline-code-background)${outsideUser}:not(pre *,[data-code-block] *){
      color:${ink?t.text:orbit?(t.colors?t.accent:'#ffcfac'):t.bright}!important
    }
    ${ink?`
    /* Windows draws the system buttons over the page. Tint only their
       reserved width, which follows the host zoom and collapses in fullscreen. */
    @media(prefers-color-scheme:dark){
      html[data-summit][data-codex-os="win32"] ${menuLine}{
        background:linear-gradient(to left,#465954 var(--spacing-token-safe-header-right,0px),rgb(var(--sum-base)) var(--spacing-token-safe-header-right,0px))!important
      }
    }
    html[data-summit] :is(${diffRow},${diffHeader}) :is(.text-codex-description,[class~="text-codex-description/80"]){
      color:#343c38!important
    }
    html[data-summit] :is(${menuLine} .shell-header-controls button,${navigation} .text-heading-sm,${navigation} .sidebar-icon-button,
      [data-app-shell-frame] .text-heading-sm svg[data-no-autosize][viewBox="0 0 322 80"],
      .sidebar-footer-label .text-emphasis,[data-sidebar-profile] .text-codex-icon,${divider} span.inline-flex.text-center){
      color:#000!important
    }
    html[data-summit] main :is(${prose},[data-user-message-bubble]) :is(p,li,blockquote,h1,h2,h3,h4,h5,h6,th,td,strong,.text-token-text-primary,.text-default):not(pre *,[data-code-block] *,a *,button *,[role=menu] *,[role=dialog] *),
    html[data-summit] :is(${sidebarRow},${summaryRow},${diffRow} button,${rightStrip} [role=tab]),
    html[data-summit] [data-user-message-bubble] :is(p,.text-token-text-primary,.text-default),
    html[data-summit] :is([data-codex-composer-root],[data-chatgpt-composer],${composer})
      :is(.ProseMirror,.ProseMirror p,textarea,[contenteditable=true],[contenteditable=plaintext-only]):not([role=menu] *,[role=dialog] *){
      color:#000!important;caret-color:#000!important
    }
    `:''}
    html[data-summit] main:is(.main-surface,[data-app-shell-main-surface]){
      background-image:linear-gradient(90deg,transparent 0%,rgb(var(--sum-base)/var(--sum-wash,0)) 16% 84%,transparent 100%)!important
    }
    html[data-summit]:has(${rightPane}:not([hidden],[aria-hidden=true])) main,
    html[data-summit] main:has([data-turn-key]+[data-turn-key]){--sum-wash:${t.protect}}
    @media(max-width:1080px){html[data-summit] main{--sum-wash:${t.protect}}}
    ${ink!==light?`html[data-summit] [data-code-block-source] pre :is(code,span[style*="color"]){color:var(--sum-text)!important}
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
    const originalTheme=themes[scene]
    for(const btn of buttons)btn.setAttribute('aria-pressed',btn.dataset.scene===scene)
    if(!pending)selectMarker(scene)
    const systemLight=lightMode=isLight()
    const light=originalTheme?scene==='ink':systemLight
    const original=originalTheme||panelThemes[light?'daylight':'snow']
    const tuned=resolvedTone(light)
    syncTone(tuned,original)
    const t=originalTheme&&tuned?{...originalTheme,...tuned}:originalTheme
    // Commit only with the decoded wallpaper. While paused use the host scheme.
    const panelKey=active&&t?scene:systemLight?'daylight':'snow'
    if(controls.dataset.panel!==panelKey)controls.dataset.panel=panelKey
    const opacity=cfg.opacity/100*(light && !t ? .52 : 1)
    wallAlpha=opacity*(1-cfg.shade/100)
    wallBase=tuned?.base||t?.base||(light?'245 244 249':'19 17 22')
    $('label[for=untinted]').hidden=light
    $('#lightHint').hidden=!light
    const untinted=!light && cfg.untinted
    const prefs=active&&tuned?tuned:panelThemes[panelKey], face=readingFace()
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
      --sum-hint:${light?'#514761':'#a5a2a9'};--sum-read:${cfg.shade/100};--sum-opacity:${opacity};--sum-side:${cfg.side/100};--sum-input:${cfg.input/100};
      --sum-blur:${cfg.blur}px;
      ${scene==='snow'&&!light?'--sum-event-ink:rgb(255 255 255 / 65%);':''}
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
    }`+(tuned&&!t?hostToneCSS(tuned,untinted):artCSS(t,systemLight,untinted))+readingCSS(face)+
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
  function coverScene(next){
    if(!enabledMotion()||!mounted||document.hidden||!canvas.animate)return
    if(fade?.entering)return fade.ready
    const soft=cfg.motion==='soft'
    const targetLight=next==='ink'||(next==='snow'&&lightMode)
    const changeTone=targetLight!==(scene==='ink'||(scene==='snow'&&lightMode))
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
      if(!disposed&&mounted&&preview&&k==='snow'&&scene===k&&!cfg.image&&cfg.tone.mode==='auto'&&extracted===null){
        extracted=undefined
        render()
      }
    }).catch(()=>{})
    button.onclick=async()=>{
      if(k===scene){
        stopPending()
        if(!active)changed()
        return
      }
      try{
        if(await paint(profiles[k].image,k)){
          changed()
          status(names[k]+' · 点「保存外观」记住主题和各套参数')
        }
      }catch{status('主题未能载入，已保留当前外观')}
    }
  }
  // Decode off-screen. Only the most recent choice can commit, including a return
  // to the still visible scene while another wallpaper is being decoded.
  async function paint(blob,k=scene,replacement=null,restore=null){
    const id=++serial
    let bitmap
    pending=true
    selectMarker(k)
    $('#save').disabled=true
    for(const b of buttons)b.toggleAttribute('data-pending',b.dataset.scene===k)
    try{
      // Coalesce a burst of clicks before decoding a large wallpaper.
      if(mounted&&k!==scene&&!document.hidden){
        await new Promise(resolve=>setTimeout(resolve,0))
        if(id!==serial||disposed)return false
      }
      const src=blob||(k==='snow'?(preview?defaultImage:decode(defaultImage.split(',')[1],'image/jpeg')):decode(art[k].wall))
      bitmap=await createImageBitmap(src)
      if(id!==serial||disposed)return false
      if(k!==scene&&(!restore||restore.profiles.snow.motion!=='off')){
        try{await coverScene(k)}catch{endSceneFade()}
        if(id!==serial||disposed)return false
      }
      const ratio=Math.min(1,4096/Math.max(bitmap.width,bitmap.height))
      canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio))
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
      const thumb=$('#thumb canvas'), scale=Math.max(thumb.width/canvas.width,thumb.height/canvas.height)
      const w=canvas.width*scale,h=canvas.height*scale
      thumb.getContext('2d').clearRect(0,0,thumb.width,thumb.height)
      thumb.getContext('2d').drawImage(canvas,(thumb.width-w)/2,(thumb.height-h)/2,w,h)
      // Only the modal requests this image. A blob URL keeps large files out
      // of the stylesheet, and is swapped only after a successful decode.
      const nextURL=src instanceof Blob?URL.createObjectURL(src):''
      if(settingsURL)URL.revokeObjectURL(settingsURL)
      settingsURL=nextURL
      if(restore){profiles=restore.profiles;threadLine=restore.threadLine}
      if(replacement)threadLine=false
      if(replacement)profiles[k]=replacement
      profiles[k].motion=restore?profiles.snow.motion:cfg.motion
      scene=k
      cfg=profiles[k]
      $('#title').textContent=blob?'我的壁纸':scene==='snow'?'自定 · 夜空':names[k]
      cfg.image=blob
      extracted=undefined
      return true
    }finally{
      bitmap?.close()
      if(id===serial){
        pending=false
        selectMarker(scene)
        $('#save').disabled=false
        for(const b of buttons)b.removeAttribute('data-pending')
        try{revealScene()}catch{endSceneFade()}
      }
    }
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
    cfg.motion=b.dataset.choice;setMotion()
    status('已切换动效，点「保存外观」记住选择')
  }
  $('#threadLine').onchange=e=>{
    threadLine=e.target.checked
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
    try{if(await paint(f))changed()}catch{status('图片解码失败，仍保留原壁纸')}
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
    try{await storage('save',record());status(preview?'已保存到预览页，与客户端分开':'已保存到本机，使用星幕入口时自动载入')}
    catch{status('保存失败，当前效果仅本次有效')}
  }
  $('#undo').onclick=async()=>{
    try{
      const last=await storage('undo')
      if(!last)return status('还没有上次记录')
      const next=unpack(last)
      if(await paint(next.profiles[next.scene].image,next.scene,null,next)){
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
    try{await paint(cfg.image)}catch{await paint(null)}
  }
  function abandon(){
    if(settingsURL)URL.revokeObjectURL(settingsURL)
    return false
  }
  if(document.getElementById('summit-controls')!==previous)return abandon()
  const last=old?.snapshot()
  if(last){
    if(last.cfg.image!==cfg.image||(last.record?.scene||'snow')!==scene)return abandon()
    const latest=unpack(last.record||last.cfg)
    profiles=latest.profiles
    threadLine=latest.threadLine
    if(savedSettings){
      const saved=unpack(savedSettings).profiles
      for(const k of Object.keys(profiles)){
        if(!Object.hasOwn(last.cfg,'tone'))profiles[k].tone=saved[k].tone
        if(!Object.hasOwn(last.cfg,'font')){
          profiles[k].font=saved[k].font
          profiles[k].fontName=saved[k].fontName
        }
      }
    }
    cfg=profiles[scene]
    cfg.motion=profiles.snow.motion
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
    if((e.ctrlKey && e.altKey && e.code==='KeyB' && !e.shiftKey) || (e.key==='Escape' && !panel.hidden)){
      e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)toggle()
    }
  }
  shadow.addEventListener('keydown',e=>e.stopPropagation())
  function dispose(){
    disposed=true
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
    snapshot:()=>({cfg:{...cfg},record:record(),active,hidden:panel.hidden,scroll:panel.scrollTop,focus:shadow.activeElement?.id,priorFocus,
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
    else if(active && panel.hidden)info('星幕 V2 · 外观已更新')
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
