// GPT-6.3 is selectable, the choice is saved, and the phone layout does not overflow. Sends no model request.
import http from 'node:http'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE)
const home=JSON.parse(readFileSync('.state/test.json')).state
const auth=http.createServer((q,r)=>r.end(JSON.stringify({uid:'fixture',role:'admin'}))).listen(28836,'127.0.0.1')
const url='http://127.0.0.1:28833/admin/dsh/',browser=await chromium.launch({executablePath:process.env.CHROME})
try{for(const width of [1280,390]){
 const c=await browser.newContext({viewport:{width,height:800},locale:'zh-CN'});await c.addCookies([{name:'test_session',value:'a'.repeat(43),url}])
 const p=await c.newPage();await p.goto(url);await p.waitForTimeout(4500)
 for(let i=0;i<4&&await p.locator('[role=dialog]:visible').count();i++){await p.keyboard.press('Escape');await p.waitForTimeout(600)
  const b=p.locator('[role=dialog]:visible').getByRole('button').last();if(await b.count())await b.click().catch(()=>{});await p.waitForTimeout(800)}
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow at '+width)
 await p.screenshot({path:'.state/view-'+width+'.png'})
 if(width===1280){
  await p.getByText('请选择模型').click();await p.waitForTimeout(1200)
  await p.getByText('GPT-6.3 Astra').first().click();await p.waitForTimeout(1500)
  const saved=readFileSync(home+'/.dsh/profiles/web/cordis.patch.yml','utf8')
  assert.match(saved,/provider: openai-codex/);assert.match(saved,/model: gpt-6\.3-astra/)
 }
}}finally{await browser.close();auth.close()}
