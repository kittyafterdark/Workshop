import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { fixture } from './workshop-fixture.mjs'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright')
const front = await readFile(new URL('../dist/frontend.js', import.meta.url)), back = await readFile(new URL('../dist/backend.js', import.meta.url))
function replaceOne(text, anchor, value) { assert.equal(text.split(anchor).length,2,anchor); return text.replace(anchor,value) }
let html = replaceOne(fixture, 'const responses=new Set();', `
preset.blocks=[{...block('cat','Header'),marker:'category',name:'Writing guidance'},
{...block('one','{{var::style}}'),name:'Style prompt',group:'cat',variables:[{id:'style',name:'style',label:'Style',type:'select',defaultValue:'short',options:[{id:'short',label:'Short',value:'small'},{id:'long',label:'Long',value:'Extensive detailed writing guidance '.repeat(30)}]}]},
{...block('two',''),name:'Empty prompt',group:'cat'}, {...block('root','Root text'),name:'Root prompt'}];
window.activeChat='fixture-chat'; const responses=new Set();`)
html = replaceOne(html, 'window.mountWorkshop=()=>setup({host:', `window.mountWorkshop=()=>setup({tokens:{
async countMessages(messages){window.tokenCalls=(window.tokenCalls||0)+1;if(window.tokenDelay)await new Promise(r=>window.releaseTokens=r);if(window.tokenFailure)throw Error('Fixture tokenizer unavailable');return {token_count:messages.reduce((n,m)=>n+m.content.length,0)}},
async countText(text){if(window.nullCount)return {token_count:null};return {token_count:text.length}}
},host:`)
html = replaceOne(html, "sendToBackend(data){(window.frontendRequests||=[]).push(data.type);", `sendToBackend(data){if(data.type==='workshop:assemble'){const choice=data.promptVariables.one?.style||'short';const content=choice==='long'?'Extensive detailed writing guidance '.repeat(30):'small';const entries=[{type:'prompt',name:'Writing guidance',blockId:'cat',content:'Header'}, {type:'prompt',name:'Style prompt',blockId:'one',content}, {type:'prompt',name:'Root prompt',blockId:'root',content:'Root text'}, {type:'chat_history',name:'Chat history',firstMessageIndex:3,messageCount:1}];queueMicrotask(()=>{for(const fn of responses)fn({type:'workshop:assembly-result',requestId:data.requestId,result:{messages:entries.map(e=>({role:'system',content:e.content??'History'})),breakdown:entries}})});return;}(window.frontendRequests||=[]).push(data.type);`)
const server = createServer((req,res) => { res.setHeader('Content-Type',req.url.endsWith('.js')?'text/javascript':'text/html');res.end(req.url==='/frontend.js'?front:req.url==='/backend.js'?back:html) })
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
if (process.argv.includes('--serve')) { console.log(`Token fixture: http://127.0.0.1:${server.address().port}`); await new Promise(()=>{}) }
const browser = await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})})
await mkdir(new URL('../test-evidence/token-graph/',import.meta.url),{recursive:true})
try {
 for(const width of [1440,768,390]) {
  const page=await browser.newPage({viewport:{width,height:1000},hasTouch:width<900})
  const errors=[];page.on('pageerror',error=>errors.push(error.message))
  await page.goto(`http://127.0.0.1:${server.address().port}`)
  await page.getByRole('button',{name:'Open Workshop',exact:true}).click()
  await page.locator('[data-preview-tab=tokens]').click()
  const graph=page.getByRole('region',{name:'Token usage graph'})
  await graph.getByRole('button',{name:'Pin configuration',exact:true}).waitFor()
  await page.waitForFunction(()=>!document.querySelector('.workshop-token-tools button[type=button]')?.disabled)
  await graph.getByRole('button',{name:'Writing guidance 11 tokens',exact:true}).press('Enter')
  assert.equal(await graph.getByRole('button',{name:'Header · Writing guidance 6 tokens',exact:true}).count(),1)
  assert.equal(await graph.getByRole('button',{name:'Empty prompt 0 tokens',exact:true}).count(),1)
  await graph.getByRole('button',{name:'Pin configuration',exact:true}).click()
  if(width<900)await page.getByRole('button',{name:'Open variables',exact:true}).click()
  const mock=page.getByLabel('Mock Style',{exact:true})
  if(!await mock.isVisible())await page.locator('.workshop-mock-group summary').first().click()
  await mock.selectOption('long')
  if(width<900)await page.locator('[data-action=mobile-right]').click()
  await graph.getByRole('button',{name:/Style prompt 1,080 tokens/}).waitFor()
  assert.match(await graph.textContent(),/\+1,075 vs pinned/)
  await page.screenshot({path:fileURLToPath(new URL(`../test-evidence/token-graph/focus-${width}.png`,import.meta.url)),fullPage:true})
  await graph.getByRole('button',{name:'Style prompt 1,080 tokens · +1,075 vs pinned',exact:true}).click()
  assert.equal(await page.getByLabel('Native content',{exact:true}).inputValue(),'{{var::style}}')
  await graph.getByRole('button',{name:'All categories',exact:true}).click()
  await graph.getByRole('button',{name:'Runtime / other sources 7 tokens · +0 vs pinned',exact:true}).click()
  assert.equal(await graph.getByRole('button',{name:'Chat history 7 tokens · +0 vs pinned',exact:true}).isDisabled(),true)
  assert.equal(await page.evaluate(()=>window.writes),0)
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)
  assert.equal(overflow,false)
  await page.evaluate(()=>{window.tokenFailure=true})
  await page.getByRole('button',{name:'Refresh preview',exact:true}).click()
  await graph.getByRole('status').filter({hasText:'Fixture tokenizer unavailable'}).waitFor()
  assert.equal(await graph.getByRole('button',{name:'Pin configuration',exact:true}).isDisabled(),true)
  await page.evaluate(()=>{window.tokenFailure=false;window.tokenDelay=true})
  await page.getByRole('button',{name:'Refresh preview',exact:true}).click()
  await page.waitForFunction(()=>!!window.releaseTokens)
  await page.getByRole('button',{name:'Close Workshop',exact:true}).click()
  await page.evaluate(()=>window.releaseTokens())
  await page.waitForTimeout(100)
  assert.deepEqual(errors,[])
  console.log(`PASS category/header/prompt graphs, mock config delta, navigation, error, unmount, no writes/overflow: ${width}px`)
  await page.close()
 }
}finally{await browser.close();server.close()}
