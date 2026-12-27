window.__ModuleLoader__.load({id:'@alfred/dsh-chatgpt',factory:require=>{
const module={exports:{}},{jsx,jsxs}=require('react/jsx-runtime'),{useEffect,useRef,useState,useSyncExternalStore}=require('react')
const zh=/^zh/i.test(document.documentElement.lang||navigator.language)
const T=zh?{title:'ChatGPT 套餐额度',signin:'登录 ChatGPT',left:'剩余',reset:'重置',plan:'套餐',model:'模型',updated:'更新于',refresh:'刷新',logout:'退出登录',sure:'确认退出？',shared:'使用同一 ChatGPT 账号的应用共用这份额度。',intro:'用你的 ChatGPT 订阅运行 GPT-6.3，不需要 API 密钥。',s1:'1. 打开登录页面',s2:'2. 输入验证码',copy:'复制',copied:'已复制',wait:'等待你在浏览器中确认…',cancel:'取消',expired:'登录已失效，请退出后重新登录。',unavailable:'额度暂时读取失败，不影响对话。',failed:'登录没有完成，请重试。如果页面提示未启用，请在 ChatGPT 的安全设置里允许设备代码登录。',cancelled:'登录已取消或超时。',blocked:'额度已用完，请等待重置。',offline:'连接失败，请刷新页面。',h:'小时',d:'天'}
:{title:'ChatGPT plan usage',signin:'Sign in to ChatGPT',left:'left',reset:'resets',plan:'Plan',model:'Model',updated:'Updated',refresh:'Refresh',logout:'Sign out',sure:'Sign out?',shared:'Apps using the same ChatGPT account share this quota.',intro:'Run GPT-6.3 on your ChatGPT subscription. No API key needed.',s1:'1. Open the sign-in page',s2:'2. Enter this code',copy:'Copy',copied:'Copied',wait:'Waiting for confirmation in your browser…',cancel:'Cancel',expired:'Sign-in expired. Sign out, then sign in again.',unavailable:'Usage is temporarily unavailable. Chats are not affected.',failed:'Sign-in did not finish. Try again. If the page says it is disabled, allow device code login in ChatGPT security settings.',cancelled:'Sign-in was cancelled or timed out.',blocked:'Quota used up. Wait for the reset.',offline:'Connection failed. Reload the page.',h:'h',d:'d'}
Object.assign(T,zh?{add:'添加账户',active:'当前账户',use:'切换',forget:'移除',confirm:'确认移除？',conflict:'账户状态已变化，请刷新后重试',working:'处理中…'}:{add:'Add account',active:'Current account',use:'Switch',forget:'Remove',confirm:'Remove?',conflict:'Account state changed. Refresh and retry.',working:'Working…'})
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
const span=s=>s%86400?Math.round(s/3600)+T.h:s/86400+T.d
const time=ms=>new Date(ms).toLocaleString(zh?'zh-CN':undefined,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
const tone=n=>n<=10?'low':n<=30?'mid':''
function Copy({text}){const[done,set]=useState(false);return jsx('button',{type:'button',onClick:async()=>{try{await navigator.clipboard.writeText(text);set(true);setTimeout(()=>set(false),1500)}catch{}},children:done?T.copied:T.copy})}
function Account({account:a,model}){
 const[sure,setSure]=useState(false),q=a.quota,plan=q?.plan||a.plan
 const remove=()=>{if(sure)act(a.active?'logout':'forget',a.id);setSure(!sure)}
 const label=a.active?T.logout:T.forget,confirm=a.active?T.sure:T.confirm
 return jsxs('section',{className:'alq-account',children:[jsx('strong',{children:a.email||'GPT'}),jsx('small',{children:' · '+a.id.slice(0,6)}),
   a.active&&jsx('div',{children:T.active}),
   q?.windows?.map(w=>jsxs('div',{className:'alq-row',children:[jsxs('div',{children:[jsx('span',{children:span(w.seconds)}),jsx('b',{children:T.left+' '+Math.round(w.remaining)+'%'})]}),jsx('div',{className:'alq-bar',children:jsx('i',{className:tone(w.remaining),style:{width:w.remaining+'%'}})}),jsx('small',{children:T.reset+' '+time(w.resetAt)})]},w.seconds)),
   q?.blocked&&jsx('p',{className:'alq-err',children:T.blocked}),
   q?.error&&jsx('p',{className:'alq-err',children:T[q.error]}),
   jsxs('dl',{children:[plan&&jsx('dt',{children:T.plan}),plan&&jsx('dd',{children:plan}),a.active&&jsx('dt',{children:T.model}),a.active&&jsx('dd',{children:model}),q?.at&&jsx('dt',{children:T.updated}),q?.at&&jsx('dd',{children:time(q.at)})]}),
   jsxs('div',{className:'alq-actions',children:[!a.active&&jsx('button',{type:'button',onClick:()=>act('activate',a.id),children:T.use}),jsx('button',{type:'button',onClick:remove,children:sure?confirm:label}),sure&&jsx('button',{type:'button',onClick:()=>setSure(false),children:T.cancel})]})]})
}
function Panel({s}){
 const l=s.login,e=(s.offline&&'offline')||(s.conflict&&'conflict')||l?.error,accounts=s.accounts||[]
 return jsxs('div',{className:'alq-panel',role:'dialog','aria-label':T.title,children:[jsx('strong',{children:T.title}),
  s.working&&jsx('p',{role:'status',children:T.working}),
  e&&jsx('p',{className:'alq-err',role:'status',children:T[e]}),
  l?.running?jsxs('div',{children:[l.code&&jsxs('div',{children:[jsx('p',{children:jsx('a',{href:l.url,target:'_blank',rel:'noreferrer',children:T.s1})}),jsxs('p',{className:'alq-code',children:[T.s2,jsx('code',{children:l.code}),jsx(Copy,{text:l.code})]})]}),jsx('p',{children:T.wait}),jsx('div',{className:'alq-actions',children:jsx('button',{type:'button',disabled:s.working,onClick:()=>act('cancel'),children:T.cancel})})]})
  :jsxs('fieldset',{disabled:s.working,children:[!accounts.length&&jsx('p',{children:T.intro}),
   jsxs('div',{className:'alq-actions',children:[jsx('button',{type:'button',onClick:()=>act('login'),children:accounts.length?T.add:T.signin}),jsx('button',{type:'button',onClick:()=>load(true),children:T.refresh})]}),
   accounts.map(a=>jsx(Account,{account:a,model:s.model},a.id+':'+a.active)),
   accounts.length>0&&jsx('small',{children:T.shared})]})]})
}
function Quota({compact}){
 const s=useSyncExternalStore(subscribe,()=>data),[open,setOpen]=useState(false),root=useRef(null),[pos,setPos]=useState({})
 useEffect(()=>{if(!open)return;const out=e=>{if(!root.current?.contains(e.target))setOpen(false)},key=e=>{if(e.key==='Escape')setOpen(false)};document.addEventListener('pointerdown',out);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',out);document.removeEventListener('keydown',key)}},[open])
 if(!s)return null
 const w=s.quota?.windows,label=!s.signedIn?T.signin:w?'GPT '+w.map(x=>span(x.seconds)+' '+Math.round(x.remaining)+'%').join(' · '):'GPT —'
  const toggle=()=>{const r=root.current.getBoundingClientRect(),up=r.top>innerHeight/2,left=Math.max(12,Math.min(r.left,innerWidth-312));const offset=up?innerHeight-r.top+6:r.bottom+6;setPos({left,[up?'bottom':'top']:offset,'--alq-offset':offset+'px'});if(!open)load(true);setOpen(!open)}
 return jsxs('div',{ref:root,className:'alq'+(compact?' alq-compact':''),children:[jsx('button',{type:'button',className:'alq-chip '+(w?tone(Math.min(...w.map(x=>x.remaining))):''),'aria-expanded':open,title:T.title,onClick:toggle,children:label}),open&&jsx('div',{className:'alq-pop',style:pos,children:jsx(Panel,{s})})]})
}
module.exports.inject=['slots']
module.exports.apply=ctx=>{
 ctx.slots.inject('sidebar.footer.action',()=>ctx.slots.register({name:'sidebar.footer.action',id:'alfred-chatgpt',order:-20},()=>jsx(Quota,{})))
 ctx.slots.inject('conversation.session.header.utilities',()=>ctx.slots.register({name:'conversation.session.header.utilities',id:'alfred-chatgpt',order:-20},()=>jsx(Quota,{compact:true})))
}
return module.exports},meta:()=>({stylesheets:{'client.css':{text:()=>`
.alq{display:inline-flex;min-width:0}.alq-compact{display:none}
.alq-chip{border:0;background:transparent;border-radius:var(--dsw-radius-sm,6px);padding:3px 8px;font:inherit;font-size:12px;line-height:20px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);cursor:pointer;white-space:nowrap}
.alq-chip:hover,.alq-chip[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover)}
.alq-chip.mid{color:#b7791f}.alq-chip.low{color:#d64545}
.alq-pop{position:fixed;z-index:1200;width:300px;max-width:calc(100vw - 24px)}
.alq-panel{box-sizing:border-box;padding:14px;border-radius:12px;background:var(--dsw-alias-bg-base,Canvas);color:var(--dsw-alias-label-primary,CanvasText);border:1px solid var(--dsw-alias-border-l2,#8884);box-shadow:0 8px 28px #0003;font-size:13px;line-height:20px;white-space:normal}
.alq-panel p{margin:8px 0}.alq-panel small{color:var(--dsw-alias-label-secondary);font-size:12px}
.alq-panel{max-height:calc(100dvh - var(--alq-offset) - 12px);overflow:auto;overscroll-behavior:contain;overflow-wrap:anywhere}.alq-panel fieldset{border:0;padding:0;margin:0;min-width:0}.alq-panel strong,.alq-panel b{font-weight:500}.alq-panel button:disabled{opacity:.6;cursor:wait}.alq-account{border-top:1px solid var(--dsw-alias-border-l2,#8884);padding-top:10px;margin:12px 0}.alq-panel .alq-actions{flex-wrap:wrap}
.alq-row{margin:10px 0}.alq-row>div:first-child{display:flex;justify-content:space-between}
.alq-bar{height:6px;border-radius:3px;background:var(--dsw-alias-border-l2,#8883);overflow:hidden;margin:4px 0}.alq-bar i{display:block;height:100%;background:#2f9e6e}.alq-bar i.mid{background:#d69e2e}.alq-bar i.low{background:#d64545}
.alq-panel dl{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin:10px 0}.alq-panel dt{color:var(--dsw-alias-label-secondary)}.alq-panel dd{margin:0;text-align:right}
.alq-actions{display:flex;gap:8px;margin-top:10px}.alq-panel button{border:1px solid var(--dsw-alias-border-l2,#8886);background:transparent;color:inherit;border-radius:8px;padding:4px 10px;font:inherit;cursor:pointer}.alq-panel a{color:var(--dsw-alias-brand-primary,#3b6cf6)}
.alq-code{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.alq-code code{font-size:17px;font-weight:600;letter-spacing:1px}.alq-panel .alq-err{color:#d64545}
@media(max-width:768px){.alq-compact{display:inline-flex}}`}}})});
