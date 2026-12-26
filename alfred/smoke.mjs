import http from 'node:http'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE)
const auth=http.createServer((req,res)=>res.end(JSON.stringify({uid:req.headers.cookie.endsWith('a')?'fixture':'other',role:'admin'}))).listen(28832,'127.0.0.1')
const browser=await chromium.launch({executablePath:process.env.CHROME})
const url='http://127.0.0.1:28833/admin/dsh/'
try{
 const cookie='test_session='+'a'.repeat(43)
 assert.equal((await fetch(url)).status,401)
 assert.equal((await fetch(url,{headers:{cookie:'test_session='+'b'.repeat(43)}})).status,403)
 assert.equal((await fetch(url,{headers:{cookie,origin:'https://invalid.example'}})).status,403)
 const p=await browser.newPage()
 await p.context().addCookies([{name:'test_session',value:'a'.repeat(43),url}])
 let received=0
 p.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname.slice(0,80))})
 p.on('websocket',w=>{console.log('WS',new URL(w.url()).pathname);w.on('framereceived',()=>received++)})
 p.on('pageerror',e=>console.log(e.message.slice(0,100)))
 await p.goto(url);await p.waitForTimeout(4500)
 console.log((await p.locator('body').innerText()).slice(0,160),received)
 await p.screenshot({path:'.state/preview.png'})
 assert.ok(received)
}finally{await browser.close();auth.close()}
