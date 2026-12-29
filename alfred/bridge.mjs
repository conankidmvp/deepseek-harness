import http from 'node:http'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {mkdirSync,readFileSync,rmSync,symlinkSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const host='127.0.0.1',prefix='/admin/dsh/'
const cfg=JSON.parse(readFileSync(process.argv[2]))
const origin=new URL(cfg.origin)
const local=origin.origin==='http://127.0.0.1:28833'
if(!cfg.owner_uid||cfg.origin!==origin.origin||!(local||origin.protocol==='https:'))throw Error('Invalid deployment')
const home=resolve(cfg.state)
mkdirSync(home,{recursive:true,mode:0o700})
// DSH resolves plugins upward from its state directory, which is outside the release.
const link=home+'/node_modules/@alfred/dsh-chatgpt'
mkdirSync(home+'/node_modules/@alfred',{recursive:true,mode:0o700})
rmSync(link,{force:true})
symlinkSync(fileURLToPath(new URL('plugin',import.meta.url)),link)
const child=spawn(fileURLToPath(new URL('node_modules/.bin/dsh',import.meta.url)),
 ['web',...[fileURLToPath(new URL('chatgpt.patch.yml',import.meta.url)),...(local&&cfg.patch?[resolve(cfg.patch)]:[])].flatMap(f=>['--patch',f]),
  '--no-open','--host',host,'--port','0','--trusted-host',origin.host],
 {cwd:home,env:{HOME:home,DSH_HOME:home+'/.dsh',PATH:home+'/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8'},stdio:['ignore','pipe','pipe']})
let cookie,port
function upstream(path,headers,method='GET'){
 return http.request({host,port,path,headers,method,agent:false})
}
for(const stream of [child.stdout,child.stderr])createInterface({input:stream}).on('line',line=>{
 const match=line.match(/http:\/\/127\.0\.0\.1:(\d+)\/\?token=([\w-]+)/)
 // Before readiness only: a failed start would otherwise leave no reason in the log.
 if(!match&&!port&&stream===child.stderr)console.error(line.replace(/token=[\w-]+/g,'token=…').slice(0,500))
 if(!match||port)return
 port=Number(match[1])
 const r=upstream('/?token='+match[2],{host:origin.host})
 r.on('response',res=>{
  res.resume()
  cookie=res.headers['set-cookie']?.[0]?.split(';')[0]
  if(!cookie)throw Error('DSH exchange failed '+res.statusCode)
  console.log('ready')
 })
 r.end()
})
child.on('exit',code=>process.exit(code||1))
process.on('exit',()=>child.kill())
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>process.exit(0))
async function identity(req){
 const name=local?'test_session':'__Secure-alfred_session'
 const c=(req.headers.cookie||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(name+'='))
 if(c.length!==1||!/^[\w-]{43}$/.test(c[0].slice(name.length+1)))return 401
 const r=await fetch('http://127.0.0.1:'+(local?28836:18791)+'/identity/v1/me',{headers:{cookie:c[0],'X-Original-Host':origin.host},signal:AbortSignal.timeout(3000),redirect:'error'})
 if(!r.ok)return 403
 const user=await r.json()
 return user.role==='admin'&&user.uid===cfg.owner_uid?200:403
}
async function handle(req,out,head){
 const ws=!!head
 const deny=n=>ws?out.end('HTTP/1.1 '+n+' Denied\r\nConnection: close\r\n\r\n'):out.writeHead(n).end()
 try{
  const h=req.headers
  if(h.host!==origin.host||!req.url.startsWith(prefix))return deny(404)
  if((ws||h.origin||!['GET','HEAD'].includes(req.method))&&h.origin!==origin.origin)return deny(403)
  if(h['sec-fetch-site']==='cross-site'||(ws&&h.upgrade?.toLowerCase()!=='websocket'))return deny(403)
  const status=await identity(req)
  if(status!==200)return deny(status)
  if(!cookie)return deny(503)
  const path=req.url.slice(prefix.length-1)
  if(path.startsWith('//')||new URL(path,origin).searchParams.has('token'))return deny(400)
  const headers={host:origin.host,cookie}
  for(const k of ['accept','content-type','content-length','range','origin','user-agent','accept-language','sec-websocket-key','sec-websocket-version','sec-websocket-protocol','sec-websocket-extensions'])if(h[k])headers[k]=h[k]
  if(path==='/_dsh/7acc1e50-a45c-445f-a9b0-56ac61c5a07f/quota'&&h['x-quota-view']==='1')headers['x-quota-view']='1'
  if(ws)Object.assign(headers,{upgrade:'websocket',connection:'Upgrade'})
  const proxy=upstream(path,headers,req.method)
  proxy.on('error',()=>out.headersSent?out.destroy():deny(502))
  proxy.on('response',r=>{
   if(ws||r.headers.location){r.resume();return deny(502)}
   const result={'cache-control':'private, no-store','x-frame-options':'DENY','referrer-policy':'no-referrer'}
   for(const k of ['content-type','content-length','content-range','content-disposition','content-encoding','accept-ranges','content-security-policy','cross-origin-opener-policy','cross-origin-embedder-policy'])if(r.headers[k])result[k]=r.headers[k]
   out.writeHead(r.statusCode,result)
   out.on('close',()=>r.destroy())
   r.pipe(out)
  })
  if(ws){
   proxy.on('upgrade',(r,s,extra)=>{
    let reply='HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n'
    for(const k of ['sec-websocket-accept','sec-websocket-protocol','sec-websocket-extensions'])if(r.headers[k])reply+=k+': '+r.headers[k]+'\r\n'
    out.write(reply+'\r\n');if(extra.length)out.write(extra);if(head.length)s.write(head)
    const check=setInterval(async()=>{try{if(await identity(req)===200)return}catch{}out.destroy()},15000)
    out.on('close',()=>{clearInterval(check);s.destroy()});s.on('close',()=>out.destroy())
    out.on('error',()=>s.destroy());s.on('error',()=>out.destroy());s.pipe(out).pipe(s)
   })
   proxy.end()
  }else req.pipe(proxy)
 }catch{deny(503)}
}
http.createServer(handle).on('upgrade',handle).listen(local?28835:28831,host)
