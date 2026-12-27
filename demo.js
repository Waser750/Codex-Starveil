// Only loaded from the offline simulator. Never sent to the desktop.
function previewMotion(){
  const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
  const skin=s=>$('#summit-controls').shadowRoot.querySelector(s)
  const rows=all('#app-shell-sidebar [data-sidebar-cycle-item]')
  const app=document.documentElement
  const tour=$('#tour'), label=$('#tour-label'), bar=$('.bar')
  app.classList.add('demo')
  $('#root').dataset.demo=''
  bar.dataset.demo=''
  // Leave the full view clear on entry, retain the settings hotkey.
  const panel=show=>{if(skin('section').hidden===show)skin('#close').click()}
  panel(false)
  const icon=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="17" height="17"><path d="'+d+'"/></svg>'
  $('#appearance').innerHTML=icon('M3 7h9m4 0h5M3 17h4m4 0h10M16 7a2 2 0 1 0-4 0 2 2 0 1 0 4 0ZM11 17a2 2 0 1 0-4 0 2 2 0 1 0 4 0Z')+'调节外观'
  const input=$('.composer-placeholder')
  input.contentEditable='plaintext-only';input.textContent='';input.role='textbox'
  input.ariaLabel='本地试写';input.dataset.placeholder='继续这段对话…'
  const tools=$('footer.preview div')
  tools.innerHTML='<button id="more" data-composer-navigation-target="add-context" data-state="closed" aria-expanded="false" aria-controls="demo-pop" aria-haspopup="menu" aria-label="更多选项">'+icon('M12 4v16M4 12h16')+'</button><span>仅本页试写</span><button id="send" aria-label="试写消息">'+icon('M12 20V4m-7 7 7-7 7 7')+'</button>'
  const more=$('#more')
  const place=document.createElement('div')
  place.className='fixed -translate-y-full'
  place.id='demo-pop'
  document.body.append(place)
  function menu(show){
    if(show===!!place.childElementCount)return
    more.ariaExpanded=String(show)
    more.dataset.state=show?'open':'closed'
    if(!show){place.replaceChildren();return}
    const box=$('footer.preview').getBoundingClientRect()
    place.style.cssText='left:'+box.left+'px;top:'+(box.top-8)+'px;width:'+box.width+'px;--room:'+Math.max(60,box.top-16)+'px'
    place.innerHTML='<div data-composer-overlay-floating-ui="true"><div class="contents"><div role="menu" aria-label="更多选项"><button role="menuitem" data-open="file">打开文件</button><button role="menuitem" data-open="summary">查看对话摘要</button><button role="menuitem" id="example">填入示例文字</button></div></div></div>'
    $('#example').onclick=()=>{input.textContent='今晚适合用哪一支镜头？';input.focus()}
    place.querySelector('[role=menu]').onclick=()=>menu(false)
  }
  more.onclick=()=>menu(!place.childElementCount)
  document.addEventListener('pointerdown',e=>{if(!place.contains(e.target)&&!more.contains(e.target))menu(false)})
  document.addEventListener('keydown',e=>{
    if(!place.childElementCount||!(e.target===more||place.contains(e.target)))return
    if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return
    e.preventDefault()
    const items=all('#demo-pop [role=menuitem]'), i=items.indexOf(e.target)
    items[(e.key==='ArrowDown'?i+1:(i<0?0:i)-1+items.length)%items.length].focus({preventScroll:true})
  })
  window.addEventListener('resize',()=>menu(false))
  $('#send').onclick=()=>{
    if(!input.textContent.trim()){input.focus();return}
    const bubble=document.createElement('div')
    bubble.className='user';bubble.dataset.userMessageBubble='';bubble.textContent=input.textContent
    const reply=document.createElement('p')
    reply.textContent='这条内容仅在离线预览中显示。'
    $('article').append(bubble,reply);input.textContent='';input.focus()
    $('article').scrollTop=$('article').scrollHeight
  }
  input.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#send').click()}}
  $('#theme').onclick=()=>{
    const isLight=app.classList.toggle('light')
    app.classList.toggle('dark',!isLight)
  }
  const scene=key=>{$('#scene').value=key;$('#scene').dispatchEvent(new Event('change'))}
  const focus=n=>rows[n].focus({preventScroll:true})
  const select=n=>{focus(n);rows[n].click()}
  let controller=null
  const show=(text,fn)=>()=>{label.textContent=text;fn()}
  // All steps drive the preview's existing controls. Pointer, wheel and keyboard input cancel playback.
  const steps=[
    [0,show('跟随光标',()=>{panel(false);scene('closed');select(0)})],
    [520,()=>focus(1)],[790,()=>focus(2)],[935,()=>select(1)],[1530,()=>select(2)],
    [2160,show('聚焦输入框',()=>input.focus())],
    [2840,show('打开操作菜单',()=>$('#more').click())],
    [3510,show('收起菜单',()=>more.click())],
    [3880,show('展开摘要',()=>{input.blur();scene('summary')})],
    [4660,show('查看文件',()=>scene('file'))],
    [5600,show('收起分屏',()=>$('#split').click())],
    [6300,show('外观面板',()=>panel(true))],
    [7190,show('利落',()=>skin('[data-choice=brisk]').click())],
    [7850,show('柔和',()=>skin('[data-choice=soft]').click())],
    [8610,()=>panel(false)],[8920,()=>panel(true)],[9500,()=>panel(false)]
  ]
  function play(){
    if(controller){controller();return}
    if(!app.hasAttribute('data-summit-motion')){
      label.textContent='动效已暂停';panel(true);return
    }
    const prior={row:rows.find(r=>r.ariaCurrent==='page'),scene:$('#scene').value,motion:skin('#motion [aria-pressed=true]'),open:!skin('section').hidden}
    const timers=[],abort=new AbortController()
    const stop=restore=>{
      abort.abort();timers.forEach(clearTimeout);controller=null
      label.textContent='';tour.textContent='▶　演示动效';tour.ariaPressed='false'
      menu(false)
      if(skin('#motion [aria-pressed=true]')!==prior.motion)prior.motion.click()
      if(restore){
        prior.row?.click();scene(prior.scene);panel(prior.open)
        if(!prior.open)tour.focus({preventScroll:true})
      }
    }
    controller=()=>stop(true)
    tour.ariaPressed='true';tour.textContent='■　停止演示'
    for(const [delay,fn] of steps)timers.push(setTimeout(fn,delay))
    timers.push(setTimeout(()=>stop(true),10080))
    const interrupt=e=>{
      if(!controller || e.target===tour&&e.type==='pointerdown')return
      if(e.isTrusted)stop(false)
    }
    for(const name of ['pointerdown','wheel','keydown'])document.addEventListener(name,interrupt,{capture:true,passive:true,signal:abort.signal})
  }
  tour.onclick=play
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return
    if(controller)controller()
    if(place.childElementCount){menu(false);more.focus({preventScroll:true})}
  })
}
