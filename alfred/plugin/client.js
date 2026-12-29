window.__ModuleLoader__.load({id:'@alfred/dsh-chatgpt',factory:require=>{
const module={exports:{}},{jsx,jsxs}=require('react/jsx-runtime'),{useEffect,useRef,useState,useSyncExternalStore}=require('react')
const zh=/^zh/i.test(document.documentElement.lang||navigator.language)
const T=zh?{
 title:'ChatGPT 账号',close:'关闭',signin:'登录 ChatGPT',reset:'重置',refresh:'刷新',logout:'退出登录',sure:'确认退出？',
 add:'添加账号',active:'使用中',use:'切换',forget:'移除',confirm:'确认移除？',conflict:'账号状态已变化，请刷新后重试',working:'处理中…',
 hint:'切换后，所有对话的下一次请求都使用新账号。',intro:'用你的 ChatGPT 订阅运行 GPT-6.3，不需要 API 密钥。',
 s1:'1. 打开登录页面',s2:'2. 输入验证码',copy:'复制',copied:'已复制',wait:'等待你在浏览器中确认…',cancel:'取消',expired:'登录已失效，请重新登录',unavailable:'额度暂时读取失败，不影响对话',failed:'登录没有完成，请重试。如果页面提示未启用，请在 ChatGPT 的安全设置里允许设备代码登录。',cancelled:'登录已取消或超时。',blocked:'额度已用完',offline:'连接失败，请刷新页面。'
}:{
 title:'ChatGPT accounts',close:'Close',signin:'Sign in to ChatGPT',reset:'Resets',refresh:'Refresh',logout:'Sign out',sure:'Sign out?',
 add:'Add account',active:'In use',use:'Switch',forget:'Remove',confirm:'Remove?',conflict:'Account state changed. Refresh and retry.',working:'Working…',
 hint:'All chats use the new account on their next request.',intro:'Run GPT-6.3 on your ChatGPT subscription. No API key needed.',
 s1:'1. Open the sign-in page',s2:'2. Enter this code',copy:'Copy',copied:'Copied',wait:'Waiting for confirmation in your browser…',cancel:'Cancel',expired:'Sign-in expired. Sign in again.',unavailable:'Usage is temporarily unavailable. Chats are not affected.',failed:'Sign-in did not finish. Try again. If the page says it is disabled, allow device code login in ChatGPT security settings.',cancelled:'Sign-in was cancelled or timed out.',blocked:'Quota used up',offline:'Connection failed. Reload the page.'
}
let data=null,busy=false,timer=0,serial=0;const listeners=new Set()
const emit=next=>{data=next;listeners.forEach(f=>f())}
const subscribe=f=>{listeners.add(f);if(listeners.size===1)load();return()=>{listeners.delete(f);if(!listeners.size)clearTimeout(timer)}}
const plan=()=>{clearTimeout(timer);if(listeners.size)timer=setTimeout(()=>load(),data?.login?.running?2000:60000)}
async function call(query,method){
 const request=++serial
 try{const url=new URL('api/alfred/chatgpt'+query,document.baseURI)
  const r=await fetch(url,method?{method,headers:{'content-type':'application/json'},body:'{}'}:{})
  if(r.status===409)return emit({...data,working:false,conflict:true})
  if(!r.ok)throw 0;const result=await r.json();if(request===serial)emit(result)}catch{if(request===serial)emit({...data,working:false,offline:true})}
}
async function load(force){if(busy||data?.working)return;if(document.hidden&&!force)return plan();busy=true;try{await call(force?'?refresh':'')}finally{busy=false;plan()}}
async function act(action,id){if(data.working)return;emit({...data,working:true});await call('?action='+action+(id?'&id='+id:''),'POST');plan()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&listeners.size)load()})
const span=s=>s%86400?Math.round(s/3600)+'h':s/86400+'d'
const time=ms=>new Date(ms).toLocaleString('en-US',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).replace(',','')
const tone=n=>n<=10?'low':n<=30?'mid':''
function Copy({text}){const[done,set]=useState(false);return jsx('button',{type:'button',onClick:async()=>{try{await navigator.clipboard.writeText(text);set(true);setTimeout(()=>set(false),1500)}catch{}},children:done?T.copied:T.copy})}
function Account({account:a,duplicate}){
 const[sure,setSure]=useState(false),q=a.quota,plan=q?.plan||a.plan
 const remove=()=>{if(sure)act(a.active?'logout':'forget',a.id);setSure(!sure)}
 const label=a.active?T.logout:T.forget,confirm=a.active?T.sure:T.confirm
 const name=a.email&&!duplicate?a.email:(a.email||'GPT')+' · '+a.id.slice(0,6)
 return jsxs('section',{className:'alq-account','data-active':a.active,children:[
   jsxs('div',{className:'alq-row',children:[jsx('span',{className:'alq-name',children:name}),jsx('span',{className:'alq-plan',children:plan})]}),
   q?.windows?.map(w=>{
    const percent=Math.round(w.remaining)+'%'
    return jsxs('div',{className:'alq-row',children:[jsx('span',{children:span(w.seconds)+(zh?' 剩余 '+percent:' '+percent+' left')}),jsx('span',{children:T.reset+' '+time(w.resetAt)})]},w.seconds)
   }),
   q?.blocked&&!q.windows?.some(w=>w.remaining===0)&&jsx('span',{className:'alq-err',children:T.blocked}),
   q?.error&&jsx('p',{className:'alq-err',children:T[q.error]}),
   jsxs('div',{className:'alq-actions',children:[
    a.active?jsx('span',{children:T.active}):jsx('button',{type:'button',onClick:()=>act('activate',a.id),children:T.use}),
    jsx('button',{type:'button',className:a.active?'alq-logout':'',onClick:remove,children:sure?confirm:label}),
    sure&&jsx('button',{type:'button',onClick:()=>setSure(false),children:T.cancel})]})]})
}
function Panel({s,onClose}){
 const l=s.login,e=(s.offline&&'offline')||(s.conflict&&'conflict')||l?.error,accounts=s.accounts||[]
 return jsxs('div',{className:'alq-panel',role:'dialog','aria-label':T.title,children:[
  jsxs('div',{className:'alq-row alq-title',children:[T.title,jsx('button',{type:'button',className:'alq-close',title:T.close,'aria-label':T.close,onClick:onClose,children:'×'})]}),
  s.working&&jsx('p',{role:'status',children:T.working}),
  e&&jsx('p',{className:'alq-err',role:'status',children:T[e]}),
  l?.running?jsxs('div',{children:[l.code&&jsxs('div',{children:[jsx('p',{children:jsx('a',{href:l.url,target:'_blank',rel:'noreferrer',children:T.s1})}),jsxs('p',{className:'alq-code',children:[T.s2,jsx('code',{children:l.code}),jsx(Copy,{text:l.code})]})]}),jsx('p',{children:T.wait}),jsx('div',{className:'alq-actions',children:jsx('button',{type:'button',disabled:s.working,onClick:()=>act('cancel'),children:T.cancel})})]})
  :jsxs('fieldset',{disabled:s.working,children:[!accounts.length&&jsx('p',{children:T.intro}),
   accounts.map(a=>jsx(Account,{account:a,duplicate:accounts.some(b=>b.id!==a.id&&b.email===a.email)},a.id+':'+a.active)),
   jsxs('div',{className:'alq-actions',children:[jsx('button',{type:'button',onClick:()=>act('login'),children:accounts.length?T.add:T.signin}),jsx('button',{type:'button',onClick:()=>load(true),children:T.refresh})]}),
   accounts.length>1&&jsx('small',{children:T.hint})]})]})
}
function Quota({compact}){
 const s=useSyncExternalStore(subscribe,()=>data),[open,setOpen]=useState(false),root=useRef(null),[pos,setPos]=useState({})
 useEffect(()=>{if(!open)return;const out=e=>{if(!root.current?.contains(e.target))setOpen(false)},key=e=>{if(e.key==='Escape')setOpen(false)};document.addEventListener('pointerdown',out);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',out);document.removeEventListener('keydown',key)}},[open])
 if(!s)return null
 const w=s.quota?.windows,label=!s.signedIn?T.signin:w?'GPT '+w.map(x=>span(x.seconds)+' '+Math.round(x.remaining)+'%').join(' · '):'GPT —'
 const toggle=()=>{const r=root.current.getBoundingClientRect(),up=r.top>innerHeight/2;const offset=up?innerHeight-r.top+6:r.bottom+6;setPos({'--alq-left':r.left+'px',[up?'bottom':'top']:offset,'--alq-offset':offset+'px'});if(!open)load(true);setOpen(!open)}
 const close=()=>{setOpen(false);root.current.querySelector('.alq-chip').focus()}
 return jsxs('div',{ref:root,className:'alq'+(compact?' alq-compact':''),children:[jsx('button',{type:'button',className:'alq-chip '+(w?tone(Math.min(...w.map(x=>x.remaining))):''),'aria-expanded':open,title:T.title,onClick:toggle,children:compact?label:[jsx('span',{children:'GPT'},'g'),...[18000,604800].map(n=>{const v=w?.find(x=>x.seconds===n);return jsx('span',{children:v?Math.round(v.remaining)+'%':!s.signedIn&&n===18000?'登录':'—'},n)})]}),open&&jsx('div',{className:'alq-pop',style:pos,children:jsx(Panel,{s,onClose:close})})]})
}
const rows=window.__alfredMiniRows??=new Map()
function Mini({wide}){
 const [,update]=useState(0)
 useEffect(()=>{const sync=()=>update(n=>n+1);window.addEventListener('alfred-mini-change',sync);sync();return()=>window.removeEventListener('alfred-mini-change',sync)},[])
 if(wide===false)return null
 return jsxs('section',{className:'ami',children:[
 jsxs('div',{className:'ami-head',children:[jsx('span',{children:zh?'剩余额度':'Remaining'}),jsx('span',{children:'5h'}),jsx('span',{children:'7d'})]}),
 jsx(Quota,{}),...Array.from(rows,([id,View])=>jsx(View,{},id))]})
}
module.exports.inject=['slots']
module.exports.apply=ctx=>{
 ctx.slots.inject('sidebar.footer.action',()=>ctx.slots.register({name:'sidebar.footer.action',id:'alfred-chatgpt',order:-20},props=>jsx(Mini,{wide:props?.wide})))
 ctx.slots.inject('conversation.session.header.utilities',()=>ctx.slots.register({name:'conversation.session.header.utilities',id:'alfred-chatgpt',order:-20},()=>jsx(Quota,{compact:true})))
}
return module.exports},meta:()=>({stylesheets:{'client.css':{text:()=>`
.ami{flex:1 1 0;min-width:0;margin:4px 6px;padding:4px;border:1px solid #8883;border-radius:10px;background:#8881;color:var(--dsw-alias-label-primary);container-type:inline-size}
.ami .alq{display:flex;width:100%}
.ami .ami-head,.ami button.alq-chip{box-sizing:border-box;display:grid;width:100%;min-width:0;grid-template-columns:minmax(0,1fr) 25% 25%;align-items:center;text-align:right;padding:4px 7px;line-height:19px;font-size:12px;color:inherit;font-variant-numeric:tabular-nums}
.ami .ami-head{font-size:11px;color:var(--dsw-alias-label-secondary);padding-block:1px}
.ami :is(.ami-head,.alq-chip)>span:first-child{text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ami button.alq-chip span:first-child{font-weight:550}
.ami button.alq-chip:hover{background:#8882}
@container (max-width:175px){.ami button.alq-chip,.ami .ami-head{font-size:11px;padding-inline:2px}}
@container (max-width:139px){.ami .ami-head{display:none}.ami button.alq-chip{grid-template-columns:1fr 1fr;text-align:center}.ami button.alq-chip span:first-child{grid-column:1/-1;text-align:center}}
.alq{display:inline-flex;min-width:0}.alq-compact{display:none}
.alq-chip{border:0;background:transparent;border-radius:var(--dsw-radius-sm,6px);padding:3px 8px;font:inherit;font-size:12px;line-height:20px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);cursor:pointer;white-space:nowrap}
.alq-chip:hover,.alq-chip[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover)}
.alq-chip.mid{color:#b7791f}.alq-chip.low{color:#d64545}
.alq-pop{--width:min(320px,100vw - 24px);position:fixed;z-index:1200;width:var(--width);left:clamp(12px,var(--alq-left),100vw - var(--width) - 12px)}
.alq-panel{--line:1px solid var(--dsw-alias-border-l2,#8885);--muted:var(--dsw-alias-label-secondary,GrayText);box-sizing:border-box;padding:12px;border-radius:8px;background:var(--dsw-alias-bg-base,Canvas);color:var(--dsw-alias-label-primary,CanvasText);border:var(--line);box-shadow:0 4px 14px #0002;font-size:13px;line-height:19px;white-space:normal;max-height:calc(100dvh - var(--alq-offset) - 12px);overflow:auto;overscroll-behavior:contain;overflow-wrap:anywhere}
.alq-panel p{margin:6px 0}.alq-panel small{color:var(--muted);font-size:12px}
.alq-panel fieldset,.alq-account{display:flex;flex-direction:column;gap:8px;border:0;padding:0;margin:0;min-width:0}
.alq-account{border:var(--line);border-radius:6px;padding:8px;gap:4px;color:var(--muted);font-variant-numeric:tabular-nums}
.alq-account[data-active=true]{background:var(--dsw-alias-interactive-bg-hover,#8881)}
.alq-row,.alq-actions{display:flex;align-items:center;gap:4px 8px;flex-wrap:wrap}.alq-row{justify-content:space-between}
.alq-title{font-size:14px;font-weight:500;margin-bottom:10px}.alq-name{color:var(--dsw-alias-label-primary,CanvasText);flex:1;min-width:0}.alq-plan{text-transform:capitalize}
.alq-panel button{border:var(--line);background:transparent;color:inherit;border-radius:4px;padding:2px 8px;font:inherit;cursor:pointer}
.alq-panel .alq-close{border:0;padding:0;width:24px;height:24px;font:20px/24px sans-serif;color:var(--muted)}
.alq-panel .alq-logout{margin-left:auto;border:0;font-size:12px;padding:2px 4px}
@media(hover:hover){.alq-panel button:hover{background:var(--dsw-alias-interactive-bg-hover,#8882)}}
.alq-panel button:disabled{opacity:.6;cursor:wait}.alq-panel a{color:var(--dsw-alias-brand-primary,#3b6cf6)}
.alq-code{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.alq-code code{font-size:17px;font-weight:600;letter-spacing:1px}.alq-panel .alq-err{color:#d64545}
@media(max-width:768px){.alq-compact{display:inline-flex}}`}}})});
