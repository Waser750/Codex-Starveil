// Offline fixtures only. These files are never injected by start.py.
(() => {
  const $=selector=>document.querySelector(selector)
  const shell=$('#side'), scene=$('#scene'), strip=$('#right-strip'), split=$('#split')
  const landing=shell.firstElementChild
  // Keep the panel shell mounted between changes, like the desktop.
  const side=document.createElement('aside')
  side.id='side'
  side.dataset.appShellFocusArea='right-panel'
  side.hidden=side.inert=true
  side.setAttribute('aria-hidden','true')
  side.innerHTML='<div><div class="absolute inset-0 min-h-0 min-w-0 overflow-hidden"><div class="absolute left-0"><div class="flex h-full flex-col overflow-hidden overscroll-y-contain [contain:layout_paint]"></div></div></div></div>'
  shell.replaceWith(side)
  split.classList.add('conversation-header-control')
  split.ariaPressed='false'
  split.setAttribute('aria-controls',side.id)
  strip.setAttribute('aria-hidden','true')
  const body=side.querySelector('.overscroll-y-contain')
  const tabMarkup=strip.innerHTML
  const files=['观测计划.md','冬季星图.csv','拍摄参数.md','星野示例.jpg']
  const viewers={
    file:'<div class="sim-files"><div><strong>打开文件</strong><p>从工作区目录树中选择文件</p></div><nav><input placeholder="筛选文件…" aria-label="筛选文件">'+files.map(f=>'<button>▤　'+f+'</button>').join('')+'</nav></div>',
    diff:'<h3>观测计划.md</h3><pre>  01　冬季观星计划\n<span class="remove">− 02　21:30 出发</span>\n<span class="add">+ 02　20:45 出发</span>\n+ 03　检查相机和三脚架</pre>',
    terminal:'<pre>PS &gt; 观测记录\n\n　冬季星图.csv\n　拍摄参数.md\n\nPS &gt; ▍</pre>',
    web:'<h3>冬季星空图鉴</h3><p>天狼星　·　南河三　·　参宿四</p><img src="default.jpg" alt="示例星空">',
    chat:'<h3>侧边聊天</h3><div class="user" data-user-message-bubble>今晚的观测条件如何？</div><p>建议选择远离城市灯光、视野开阔的地方。</p><div class="composer-surface-chrome">继续这段对话</div>'
  }
  function summary(empty){
    const wrap=document.createElement('div')
    wrap.className='group/summary-panel'
    wrap.dataset.summaryPanelVariant='summary'
    wrap.dataset.summaryPanelDensity='default'
    if(empty){wrap.innerHTML='<p>暂无输出内容或来源</p>';return wrap}
    for(const [name,rows] of [['输出内容',files.slice(0,2)],['来源',['星野示例.jpg','星表摘录.csv','冬季观测记录.md','查看全部']]]){
      const group=document.createElement('section')
      group.innerHTML='<header class="sticky top-2"><button aria-expanded="true">'+name+'</button><span>−</span></header><div data-slot="thread-summary-panel-item-group"></div>'
      const list=group.lastElementChild
      for(const label of rows){
        const row=document.createElement('button')
        row.dataset.slot='thread-summary-panel-item-button'
        row.dataset.summaryRow='file'
        row.textContent='▤　'+label
        row.onclick=()=>open('file')
        list.append(row)
      }
      group.querySelector('header').onclick=()=>{
        list.hidden=!list.hidden
        group.querySelector('button').setAttribute('aria-expanded',String(!list.hidden))
        group.querySelector('span').textContent=list.hidden?'＋':'−'
      }
      wrap.append(group)
    }
    return wrap
  }
  function open(key){
    scene.value=key
    side.hidden=key==='closed'
    side.inert=side.hidden
    side.setAttribute('aria-hidden',String(side.hidden))
    split.ariaPressed=String(!side.hidden)
    strip.setAttribute('aria-hidden',String(side.hidden))
    split.textContent=side.hidden?'分屏预览':'收起分屏'
    if(side.hidden)return
    document.getElementById('summit-controls')?.shadowRoot.querySelector('section:not([hidden]) #close')?.click()
    const isSummary=key==='summary'||key==='empty'
    strip.toggleAttribute('data-app-shell-panel-header',isSummary)
    strip.classList.toggle('group/content-titlebar',!isSummary)
    if(isSummary){
      side.dataset.pipObstacle='thread-summary-panel'
      strip.removeAttribute('data-app-shell-focus-area')
      strip.innerHTML='<strong>摘要</strong><button aria-label="关闭摘要">×</button>'
      strip.lastElementChild.onclick=()=>open('closed')
      body.replaceChildren(summary(key==='empty'))
    }else{
      delete side.dataset.pipObstacle
      strip.dataset.appShellFocusArea='right-panel'
      strip.innerHTML=tabMarkup
      strip.firstElementChild.textContent=scene.selectedOptions[0].textContent
      if(key==='new')body.replaceChildren(landing)
      else{
        const page=document.createElement('div')
        page.className='sim-viewer'
        page.dataset.viewer=key
        page.innerHTML=viewers[key]
        body.replaceChildren(page)
        if(key==='file'){
          const input=page.querySelector('input')
          input.oninput=()=>page.querySelectorAll('nav button').forEach(b=>b.hidden=!b.textContent.includes(input.value))
          page.querySelectorAll('nav button').forEach(b=>b.onclick=()=>page.querySelector('strong').textContent=b.textContent)
        }
      }
    }
    strip.lastElementChild.dataset.appShellTabCloseButton=''
  }
  document.addEventListener('click',event=>{
    const target=event.target.closest('[data-open]')
    if(target)open(target.dataset.open)
  })
  $('.diff button').onclick=()=>open('diff')
  $('.diff').querySelectorAll('.file').forEach(b=>b.onclick=()=>open('file'))
  for(const row of document.querySelectorAll('[data-sidebar-cycle-item]')){
    row.onclick=event=>{
      event.preventDefault()
      const previous=$('[data-sidebar-active-conversation]')
      previous.querySelector('[aria-current]').removeAttribute('aria-current')
      previous.removeAttribute('data-sidebar-active-conversation')
      row.parentElement.dataset.sidebarActiveConversation='true'
      row.setAttribute('aria-current','page')
      $('#chat-title').textContent=row.textContent
    }
  }
  split.onclick=()=>open(side.hidden?'new':'closed')
  scene.onchange=()=>open(scene.value)
  $('#pane-width').oninput=e=>$('#root').style.setProperty('--requested-width',e.target.value+'%')
})()
