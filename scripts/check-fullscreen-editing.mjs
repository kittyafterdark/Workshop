import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { fixture } from './workshop-fixture.mjs'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright')
const front = await readFile(new URL('../dist/frontend.js', import.meta.url)), back = await readFile(new URL('../dist/backend.js', import.meta.url))
function replaceOne(source, anchor, replacement) {
  assert.equal(source.split(anchor).length, 2, `unique fixture anchor: ${anchor}`)
  return source.replace(anchor, replacement)
}
// Simulate the actual Spindle geometry writer; never edit host/core source or account data.
let html = replaceOne(fixture, '</style>', `:root{--lumiverse-ui-scale:1;--app-scaled-viewport-width:calc(100vw / var(--lumiverse-ui-scale));--app-interactive-viewport-height:calc(var(--app-viewport-height,100dvh) / var(--lumiverse-ui-scale) - var(--app-interactive-safe-top,0px))}body{zoom:var(--lumiverse-ui-scale)}</style>`)
html = replaceOne(html, "c.setAttribute('role','dialog');", `back.style.width='var(--app-scaled-viewport-width)';const syncGeometry=()=>{const scale=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lumiverse-ui-scale'))||1,w=innerWidth,h=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-viewport-height'))||innerHeight,g=w<=900?24:40;Object.assign(c.style,{width:Math.min(options.width||420,(w-g)/scale)+'px',maxHeight:Math.min(options.maxHeight||520,(h-g)/scale)+'px'})};window.addEventListener('resize',syncGeometry);window.visualViewport?.addEventListener('resize',syncGeometry);const observer=new MutationObserver(syncGeometry);observer.observe(document.documentElement,{attributes:true,attributeFilter:['style']});c.setAttribute('role','dialog');`)
const stress = replaceOne(html, 'const responses=new Set();', "preset.blocks=Array.from({length:300},(_,i)=>({...block(i===0?'one':'block-'+i,('Prompt {{var::value}} '+i+' ').repeat(40)),name:i===0?'one':'Prompt '+i}));const responses=new Set();")
const server = createServer((req,res) => { res.setHeader('Content-Type',req.url.endsWith('.js')?'text/javascript':'text/html');res.end(req.url==='/frontend.js'?front:req.url==='/backend.js'?back:req.url==='/stress'?stress:html) })
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
const browser = await chromium.launch({headless:true})
const url = `http://127.0.0.1:${server.address().port}`
try {
  const page = await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]; page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url); await page.getByRole('button',{name:'Open Workshop',exact:true}).click()
  const check = async (width,height,top=0) => {
    await page.waitForFunction(({width,height,top})=>{const r=document.querySelector('.workshop-shell').getBoundingClientRect();return Math.abs(r.width-width)<2&&Math.abs(r.height-height)<2&&Math.abs(r.y-top)<2},{width,height,top})
  }
  await check(1440,900)
  await page.setViewportSize({width:1000,height:700}); await check(1000,700)
  await page.setViewportSize({width:1600,height:1000}); await check(1600,1000)
  await page.evaluate(()=>document.documentElement.style.setProperty('--lumiverse-ui-scale','1.25')); await check(1600,1000)
  await page.evaluate(()=>document.documentElement.style.setProperty('--lumiverse-ui-scale','1'))
  await page.setViewportSize({width:390,height:844}); await check(390,790,54)
  await page.evaluate(()=>document.documentElement.style.setProperty('--app-viewport-height','500px')); await check(390,446,54)
  await page.evaluate(()=>{document.documentElement.style.removeProperty('--app-viewport-height');window.visualViewport.dispatchEvent(new Event('resize'))}); await check(390,790,54)
  const settled = await page.evaluate(async()=>{const c=document.querySelector('.workshop-shell').parentElement.parentElement;let count=0;const o=new MutationObserver(r=>count+=r.length);o.observe(c,{attributes:true,attributeFilter:['style']});await new Promise(r=>setTimeout(r,100));o.disconnect();return count})
  assert.equal(settled,0,'fullscreen enforcement must be idle after geometry settles')
  await page.evaluate(()=>{window.closedContainer=document.querySelector('.workshop-shell').parentElement.parentElement})
  await page.getByRole('button',{name:'Close Workshop',exact:true}).click()
  assert.equal(await page.evaluate(async()=>{window.closedContainer.style.width='123px';await new Promise(requestAnimationFrame);return window.closedContainer.style.width}),'123px','teardown removes the sizing observer')
  assert.deepEqual(errors,[]); await page.close()
  console.log('PASS fullscreen: shrink/grow, UI scale, safe top, keyboard viewport shrink/restore, idle observer, teardown')
  for(const mode of ['native','agent']) {
    const page=await browser.newPage({viewport:{width:390,height:844}})
    const errors=[];page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/api/v1/connections/*/models',r=>r.fulfill({json:{models:['Fixture model']}}))
    await page.goto(url+'/stress');await page.getByRole('button',{name:'Open Workshop',exact:true}).click()
    if(mode==='agent')await page.getByRole('button',{name:'Agent',exact:true}).click()
    else {await page.getByRole('button',{name:'Open prompts',exact:true}).click();await page.locator('[data-block-id="one"]').click()}
    const result=await page.evaluate(async mode=>{
      const input=document.querySelector(mode==='agent'?'[data-agent="content"]':'[aria-label="Native content"]')
      const original=input.value
      let mutations=0;const o=new MutationObserver(r=>mutations+=r.length)
      for(const name of ['prompt-list','variable-list'])o.observe(document.querySelector(`[data-role="${name}"]`),{childList:true,subtree:true})
      for(let i=0;i<20;i++){input.value+='x';input.dispatchEvent(new Event('input',{bubbles:true}))}
      await new Promise(r=>setTimeout(r,160));o.disconnect()
      return {original,text:input.value,mutations,context:document.querySelector('[data-agent="context"]')?.textContent||''}
    },mode)
    assert.equal(result.mutations,0,'typing must not rebuild closed drawers')
    assert.equal(result.context,'','closed inspector must not serialize the preset')
    if(mode==='agent') {
      const inspector=page.locator('[data-agent="context"]').locator('..')
      await inspector.locator('summary').click()
      await page.waitForFunction(text=>document.querySelector('[data-agent="context"]').textContent.includes(text),result.text)
      await inspector.locator('summary').click()
      await page.waitForFunction(()=>document.querySelector('[data-agent="context"]').textContent==='')
      await page.getByLabel('Draft content',{exact:true}).fill(result.original)
      assert.equal(await page.locator('[data-action="apply-drafts"]').isDisabled(),true,'undoing manual edits removes the draft')
      // Leave immediately after input: native editor must receive the captured text before deferred UI work.
      await page.getByLabel('Draft content',{exact:true}).fill('Last agent keystroke')
      await page.getByRole('button',{name:'Leave agent',exact:true}).click()
      await page.getByRole('button',{name:'Keep drafts and leave',exact:true}).click()
      await page.getByRole('button',{name:'Open prompts',exact:true}).click();await page.locator('[data-block-id="one"]').click()
      assert.equal(await page.getByLabel('Native content',{exact:true}).inputValue(),'Last agent keystroke')
    } else {
      // Trigger input and navigation in the same JS task, before the presentation timer can run.
      await page.evaluate(()=>{const input=document.querySelector('[aria-label="Native content"]');input.value='Immediate native draft';input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-action="mobile-left"]').click();document.querySelector('[data-block-id="block-1"]').click()})
      await page.getByRole('button',{name:'Open prompts',exact:true}).click();await page.locator('[data-block-id="one"]').click()
      assert.equal(await page.getByLabel('Native content',{exact:true}).inputValue(),'Immediate native draft')
    }
    assert.equal(await page.evaluate(()=>window.writes),0)
    if(mode==='native') {
      await page.evaluate(()=>{const input=document.querySelector('[aria-label="Native content"]');input.value='Save and Apply latest native text';input.dispatchEvent(new Event('input',{bubbles:true}));[...document.querySelector('[data-role="editor-mount"]').querySelectorAll('button')].find(b=>b.textContent==='Save').click();document.querySelector('[data-action="apply-drafts"]').click()})
      await page.waitForFunction(()=>window.writes===1)
      assert.equal(await page.evaluate(()=>window.snapshot().blocks.find(b=>b.id==='one').content),'Save and Apply latest native text')
    }

    assert.deepEqual(errors,[]);await page.close()
    console.log(`PASS ${mode}: 300 prompts, closed drawers untouched, lazy inspector, latest draft retained across navigation/leave`)
  }
} finally {await browser.close();server.close()}
