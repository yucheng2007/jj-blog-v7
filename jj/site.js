'use strict';
(()=>{
const $=(s,p=document)=>p.querySelector(s),$$=(s,p=document)=>Array.from(p.querySelectorAll(s))
const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s+/g,'')
const pathname=p=>{try{return decodeURIComponent(new URL(p,location.origin).pathname).replace(/\/?$/,'/')}catch{return p}}
const base=new URL('../',document.currentScript.src).pathname
const project=base==='/'?'':base.slice(0,-1)
const storageKey=key=>project?project+':'+key:key
const current=pathname(location.pathname)
const openPage=p=>{if(p&&p.startsWith('/')&&!p.startsWith('//'))location.assign(project+p)}
const old=location.hash.match(/^#\/([^?]*)(.*)$/)
if(old&&current===base){
 const routes={'books':'books','archive':'blog','saved':'saved','about':'about'}
 const k=old[1]
 if(routes[k]){location.replace(base+routes[k]+'/'+old[2]);return}
 if(k.startsWith('read/')){location.replace(base+'blog/'+k.slice(5).replace(/\//g,'')+'/');return}
}
const make=(tag,label,attrs={})=>{const e=document.createElement(tag);e.textContent=label;Object.keys(attrs).forEach(k=>e.setAttribute(k,attrs[k]));return e}
let hideTimer
const announce=s=>{const a=$('#live');a.textContent=s;clearTimeout(hideTimer);hideTimer=setTimeout(()=>a.textContent='',2450)}
function get(key,fallback){try{return localStorage.getItem(storageKey(key))??fallback}catch{return fallback}}
function put(k,v){try{localStorage.setItem(storageKey(k),v);return true}catch{return false}}
let saved=new Set()
try{saved=new Set(JSON.parse(get('jj-local-reads','[]')).map(s=>pathname(s.startsWith('/')?s:base+'blog/'+s+'/')))}catch{}
function sync(){
 for(const b of $$('button[data-save]')){
 const on=saved.has(pathname(b.dataset.save)),label=on?'取消收藏':'收藏'
 b.title=label;b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',label+' '+(b.dataset.readerTitle||b.closest('.item')?.querySelector('h3')?.innerText||$('h1')?.innerText||'文章'))
 }
 $('.quick i').hidden=!saved.size
}
let index
function catalog(){return index??=fetch(base+'index.json').then(r=>{if(!r.ok)throw Error('index');return r.json()}).then(a=>a.map(x=>({...x,words:normalize([x.title,x.categories,x.tags,x.contents].join(' '))}))).catch(()=>{index=null;return []})}
const titleRank=(title,q)=>{
 const text=normalize(title).replace(/[《》]/g,''),needle=q.join('')
 if(text===needle)return 0
 if(text.startsWith(needle))return 1
 if(q.every(t=>text.includes(t)))return 2
 return 3
}
const order=(array,q,label)=>{
 if(!q.length)return array
 const weight=new Map(array.map(x=>[x,titleRank(label(x),q)]))
 return array.sort((a,b)=>weight.get(a)-weight.get(b))
}
const terms=q=>q.replace(/[《》]/g,'').trim().split(/\s+/).map(normalize).filter(Boolean)
const match=(q,s)=>q.every(t=>s.includes(t))
const finder=$('#finder'),hits=$('#hits'),field=$('#find'),zoom=$('#zoom')
let searchNo=0
async function search(){
 const id=++searchNo,q=terms(field.value)
 const rows=await catalog()
 if(id!==searchNo)return
 const arr=order(rows.filter(r=>match(q,r.words)),q,r=>r.title)
 hits.replaceChildren(make('p',!rows.length?'搜尋索引暫時無法讀取，請稍後再試。':q.length?'找到 '+arr.length+' 篇文章':'最近文章'))
 for(const r of arr.slice(0,8)){const a=make('a',r.title,{href:r.path});a.append(make('time',r.date));hits.append(a)}
 if(arr.length>8)hits.append(make('a','查看全部結果 ›',{href:base+'search/?q='+encodeURIComponent(field.value)}))
}
function find(){if(zoom.open||finder.open)return;finder.showModal();field.focus();field.select();search()}
field.addEventListener('input',search)
window.addEventListener('keydown',e=>{if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.matches?.('input,textarea,select')){e.preventDefault();find()}})
let refresh=()=>{}
const panel=$('[data-collection]')
if(panel){
 const kind=panel.dataset.collection,books=kind==='books',stash=kind==='saved'
 const holder=$('#matching'),tail=$('#remaining'),nav=$('.dynamic'),q=$('#filter'),year=$('#year')
 const rows=[...$$('.item',holder),...$$('.item',tail.content)]
 const args=new URLSearchParams(location.search)
 const fkey=books?'tag':'c'
 let cat=args.get(fkey)||'',list=args.get('v')==='list',page=Math.max(1,parseInt(args.get('p'),10)||1),words=new Map(),ticket=0
 if(!$$('[data-filter]').some(b=>b.dataset.filter===cat))cat=''
 q.value=args.get('q')||args.get('s')||'';year.value=args.get('year')||'';if(year.selectedIndex<0)year.selectedIndex=0
 const setArgs=()=>{
 const v=new URLSearchParams()
 for(const [k,s] of Object.entries({[fkey]:cat,year:year.value,q:q.value.trim(),v:list?'list':'',p:page>1?page:''}))if(s)v.set(k,s)
 history.replaceState(null,'',location.pathname+(v.size?'?'+v:''))
 }
 function pager(title,n,active=false){
 const b=make('button',title);if(active)b.setAttribute('aria-current','page')
 b.onclick=()=>{page=n;refresh();panel.scrollIntoView({block:'start'})};nav.append(b)
 }
 refresh=async function(reset=false){
 const now=++ticket
 if(reset)page=1
 const parts=terms(q.value)
 let limited=false
 if(parts.length&&!words.size){
 const idx=await catalog();if(ticket!==now)return
 words=new Map(idx.map(r=>[pathname(r.path),r.words]));limited=!idx.length
 }
 const out=rows.filter(el=>{
 const {path,tags,category,year:y}=el.dataset
 const key=pathname(path)
 if(stash&&!saved.has(key))return false
 if(year.value&&year.value!==y)return false
 if(cat){const choices=(books?tags:category).split('|').filter(Boolean)
 if(!(cat==='未分類'&&!choices.length)&&!choices.map(normalize).includes(normalize(cat)))return false}
 return !parts.length||match(parts,words.get(key)||normalize(el.textContent))
 })
 order(out,parts,el=>el.querySelector('h3')?.textContent||'')
 const size=books&&!list?15:10,pages=Math.ceil(out.length/size)
 page=Math.min(page,Math.max(1,pages));setArgs()
 for(const b of $$('[data-filter]'))b.setAttribute('aria-pressed',b.dataset.filter===cat)
 for(const b of $$('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===(list?'list':'grid'))
 $('.count',panel).textContent=out.length+' 篇'
 $('.number',panel).textContent=limited?'目前只比對標題和摘要。':''
 holder.classList.toggle('gridBooks',books&&!list)
 holder.replaceChildren(...out.slice((page-1)*size,page*size))
 if(!out.length){const p=make('div','',{class:'empty'});p.append(make('h2',stash&&!saved.size?'還沒有收藏':'找不到符合的文章'))
 if(stash&&!saved.size)p.append(make('a','前往閱讀書櫃',{href:base+'books/'}))
 else{const clear=make('button','清除篩選',{class:'secondary'});clear.onclick=()=>{year.value='';q.value='';cat='';refresh(true)};p.append(clear)}
 holder.append(p)}
 nav.replaceChildren();if(pages>1){
 if(page>1)pager('上一頁',page-1)
 for(let n=1;n<=pages;n++)if(n===1||n===pages||Math.abs(page-n)<2)pager(''+n,n,n===page)
 if(page<pages)pager('下一頁',page+1)}
 sync()
 }
 q.addEventListener('input',()=>refresh(true));year.onchange=()=>refresh(true)
 for(const b of $$('[data-view]'))b.onclick=()=>{list=b.dataset.view==='list';refresh(true)}
 for(const b of $$('[data-filter]'))b.onclick=()=>{cat=b.dataset.filter;refresh(true)}
 refresh()
}
const prose=$('.prose')
let size=Math.min(23,Math.max(16,parseInt(get('jj-font','18'),10)||18)),sections=[]
if(prose){
 prose.style.setProperty('--reading',size+'px')
 sections=$$('h2,h3,h4',prose).filter(h=>h.textContent.trim())
 const toc=$('.toc nav'),mobile=$('.mobileToc'),seen=new Set()
 sections.forEach((h,i)=>{
 if(!h.id||seen.has(h.id))h.id='section-'+(i+1);seen.add(h.id)
 const a=make('a',h.textContent.replace(/^[▌▍▎▏■◼\s]+/,'').trim(),{href:'#'+encodeURIComponent(h.id)})
 toc.append(a);$('nav',mobile).append(a.cloneNode(true))
 })
 mobile.hidden=!sections.length
 $('.toc').hidden=!sections.length
 $('summary',mobile).textContent='本文目錄 · '+sections.length+' 節'
 for(const a of $$('a',mobile))a.addEventListener('click',()=>{mobile.open=false})
 for(const a of $$('a',prose)){
 try{const u=new URL(a.href);if(u.origin===location.origin&&u.hash&&!u.pathname)a.href=u.hash}catch{}
 }
 for(const e of $$('img',prose)){
 e.loading='lazy';e.decoding='async';if(!e.alt)e.alt=$('h1').textContent+' 內文圖'
 if(!e.closest('a')){e.setAttribute('role','button');e.tabIndex=0;e.setAttribute('aria-label','放大圖片 '+e.alt);e.dataset.picture='';e.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();e.click()}}}
 }
 for(const el of $$('table',prose)){const wrap=make('div','',{class:'tableWrap',tabindex:'0'});el.replaceWith(wrap);wrap.append(el)}
 try{let ref=new URL(document.referrer);if(ref.origin===location.origin&&ref.pathname.startsWith(base)&&/^(books|saved|search|blog)\/$/.test(ref.pathname.slice(base.length)))for(const a of $$('[data-return]')){a.href=ref.pathname+ref.search;a.textContent=ref.pathname===base+'books/'?'返回書櫃':'返回列表'}}catch{}
}
function showImage(btn){
 const img=btn.matches('img')?btn:$('img',btn),pic=new Image()
 pic.alt=img.alt;pic.src=img.currentSrc||img.src
 $('.canvas').classList.remove('big');$('.canvas').replaceChildren(pic);$('[data-size]').textContent='放大圖片';zoom.showModal()
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button,[data-picture],[data-search]')
 if(!b)return
 if(b.hasAttribute('data-search')){e.preventDefault();find()}
 if(b.hasAttribute('data-close'))b.closest('dialog').close()
 if(b.hasAttribute('data-save')){
 const path=pathname(b.dataset.save),on=!saved.has(path)
 if(on)saved.add(path);else saved.delete(path)
 announce(put('jj-local-reads',JSON.stringify([...saved]))?(on?'已加入我的收藏':'已取消收藏'):'已更新本次瀏覽的收藏')
 sync();if(panel?.dataset.collection==='saved')refresh()
 }
 if(b.hasAttribute('data-picture'))showImage(b)
 if(b.hasAttribute('data-size')){const big=$('.canvas').classList.toggle('big');b.textContent=big?'符合螢幕':'放大圖片'}
 if(b.hasAttribute('data-font')){size=Math.min(23,Math.max(16,size+Number(b.dataset.font)));prose.style.setProperty('--reading',size+'px');put('jj-font',size+'');announce('內文字級 '+size+' px')}
 if(b.hasAttribute('data-copy')){try{await navigator.clipboard.writeText(location.href.split('#')[0]);announce('已複製文章網址')}catch{announce('請從瀏覽器網址列複製連結')}}
 if(b.id==='up')scrollTo(0,0)
})
for(const dialog of [zoom,finder])dialog.addEventListener('click',e=>{if(e.target===dialog||e.target.matches('.canvas'))dialog.close();else if(dialog===zoom&&e.target.matches('img'))$('[data-size]').click()})
function progress(){
 $('#up').hidden=scrollY<540
 if(!prose)return
 $('#progress').style.transform='scaleX('+Math.max(0,Math.min(1,(scrollY+innerHeight-prose.offsetTop)/Math.max(1,prose.offsetHeight)))+')'
 let pos=0;sections.forEach((el,i)=>{if(el.getBoundingClientRect().top<180)pos=i})
 $$('.toc nav a').forEach((a,i)=>a.classList.toggle('current',pos===i))
}
let pending=false
addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(()=>{progress();pending=false})}},{passive:true})
addEventListener('pageshow',e=>{if(e.persisted){try{saved=new Set(JSON.parse(get('jj-local-reads','[]')))}catch{}sync();if(panel)refresh()}})
sync();progress()
// Enhance the server-rendered fallback only on articles and the first homepage.
const lead=$('.home .feature')
if((prose && $('.story .related')) || lead){
 const assets=new URL('./',document.currentScript.src)
 const css=make('link','',{rel:'stylesheet',href:new URL('reader-1.css',assets).href})
 document.head.append(css)
 import(new URL('reader-1.js',assets).href).then(({start})=>{
   // The reader calls sync after each render, just before attaching the home shelf.
   let photos
   async function syncCards(){
     sync()
     const posts=await catalog()
     photos??=new Map(posts.filter(p=>!p.book && p.thumbnail).map(p=>[p.path,p.thumbnail]))
     for(const a of $$('.jr-pick > a')){
       const art=$('.jr-art:not(.jr-book):not(.jr-photo)',a)
       const src=photos.get(a.getAttribute('href'))
       if(!art || !src || !(src.startsWith(base+'jj/images/') || src.startsWith(base+'images/')))continue
       const icon=art.firstElementChild,original=art.className
       const img=make('img','',{alt:'',loading:'lazy',decoding:'async'})
       img.addEventListener('error',()=>{
         art.className=original
         art.replaceChildren(icon)
       },{once:true})
       art.className='jr-art jr-photo'
       art.replaceChildren(img)
       img.src=src
     }
   }
   start({catalog,pathname,base,current,get,put,announce,sync:syncCards,lead,prose,make,$})
 }).catch(()=>{/* Preserve the standard Hugo article navigation and related links. */})
}
})()
