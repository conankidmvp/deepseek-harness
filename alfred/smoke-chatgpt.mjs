// Isolated check of the ChatGPT plugin: seeded fake grant, fixture usage endpoint, real device-code start.
import http from 'node:http'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE)
const auth=http.createServer((q,r)=>r.end(JSON.stringify({uid:q.headers.cookie.endsWith('a')?'fixture':'other',role:'admin'}))).listen(28836,'127.0.0.1')
const home=JSON.parse(readFileSync('.state/test.json')).state
let seen=0
const usage=http.createServer((q,r)=>{seen++;assert.match(q.headers.authorization,/^Bearer fake-(access|second)$/);const now=Math.floor(Date.now()/1000);r.end(JSON.stringify({plan_type:'plus',rate_limit:{allowed:true,limit_reached:false,primary_window:{used_percent:q.headers.authorization.endsWith('second')?60:18,limit_window_seconds:18000,reset_at:now+7200},secondary_window:{used_percent:75,limit_window_seconds:604800,reset_at:now+300000}}}))}).listen(28834,'127.0.0.1')
const url='http://127.0.0.1:28833/admin/dsh/',api=url+'api/alfred/chatgpt',cookie='test_session='+'a'.repeat(43)
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 assert.equal((await fetch(api)).status,401)
 assert.equal((await fetch(api,{headers:{cookie:'test_session='+'b'.repeat(43)}})).status,403)
 assert.equal((await fetch(api+'?action=logout',{method:'POST',headers:{cookie,'content-type':'application/json',origin:'https://invalid.example'}})).status,403)
 const text=await (await fetch(api,{headers:{cookie}})).text();console.log(text);assert.ok(!/fake-|refresh/.test(text))
 const ctx=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-CN'});const p=await ctx.newPage()
 await ctx.addCookies([{name:'test_session',value:'a'.repeat(43),url}])
 p.on('pageerror',e=>console.log('PAGEERROR',e.message.slice(0,200)));p.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text().slice(0,250))})
 await p.goto(url);await p.waitForTimeout(5000)
 const chip=p.locator('.alq-chip:visible').first();console.log('chip',await chip.innerText())
 await p.screenshot({path:'.state/first.png'});console.log('dialog',(await p.locator('[role=dialog]:visible').allInnerTexts()).join(' || ').slice(0,700).replace(/\n+/g,' | '))
 for(let i=0;i<4&&await p.locator('[role=dialog]:visible').count();i++){await p.keyboard.press('Escape');await p.waitForTimeout(600)
  const b=p.locator('[role=dialog]:visible').getByRole('button').last();if(await b.count())await b.click().catch(()=>{});await p.waitForTimeout(800)}
 await chip.click({timeout:5000});await p.waitForTimeout(800);console.log((await p.locator('.alq-panel').innerText()).replace(/\n+/g,' | '))
 await p.screenshot({path:'.state/chatgpt-quota.png'})
 const button=re=>p.locator('.alq-panel').getByRole('button',{name:re})
 assert.equal(await p.locator('.alq-account').count(),2)
 const active=JSON.parse(text).accounts.find(a=>a.active)
 const action=query=>fetch(api+'?action='+query,{method:'POST',headers:{cookie,'content-type':'application/json',origin:new URL(url).origin}})
 assert.equal((await action('forget&id='+active.id)).status,409)
 for(const remaining of [40,82]){
  await button(/^(切换|Switch)$/).click()
  await p.locator('.alq-chip:visible').first().filter({hasText:remaining+'%'}).waitFor({timeout:5000})
  assert.equal((await (await fetch(api,{headers:{cookie}})).json()).quota.windows[0].remaining,remaining)
 }
 await button(/^(移除|Remove)$/).click();await button(/确认移除|Remove\?/).click()
 await p.locator('.alq-account').nth(1).waitFor({state:'detached'})
 assert.ok(!readFileSync(home+'/.dsh/.credentials.yaml','utf8').includes('fake-second'))
 await p.getByText(/退出登录|Sign out/).click();await p.getByText(/确认退出|Sign out\?/).click();await p.waitForTimeout(800)
 assert.ok(!readFileSync(home+'/.dsh/.credentials.yaml','utf8').includes('fake-access'))
 await p.locator('.alq-panel').getByText(/登录 ChatGPT|Sign in to ChatGPT/).last().click();await p.waitForTimeout(5000)
 const panel=await p.locator('.alq-panel').innerText();console.log('login panel',panel.replace(/[A-Z0-9]{4}-[A-Z0-9]{4,5}/,'<CODE>').replace(/\n+/g,' | '))
 console.log('link',await p.locator('.alq-panel a').getAttribute('href').catch(()=>null))
 await p.locator('.alq-panel code').evaluate(n=>{n.textContent='XXXX-XXXXX'}).catch(()=>{});await p.screenshot({path:'.state/chatgpt-login.png'})
 await p.getByText(/^(取消|Cancel)$/).click();await p.waitForTimeout(1200);console.log('after cancel',(await p.locator('.alq-panel').innerText()).replace(/\n+/g,' | '))
 console.log('usage calls',seen,'cred mode',(statSync(home+'/.dsh/.credentials.yaml').mode&0o777).toString(8))
}finally{await browser.close();auth.close();usage.close()}
