import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { fixture } from './workshop-fixture.mjs'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright')
const frontend = await readFile(new URL('../dist/frontend.js', import.meta.url)), backend = await readFile(new URL('../dist/backend.js', import.meta.url))
function replaceOne(source, anchor, replacement) { assert.equal(source.split(anchor).length, 2, anchor); return source.replace(anchor, replacement) }
let html = replaceOne(fixture, '<html>', '<html><meta name="viewport" content="width=device-width, initial-scale=1">')
html = replaceOne(html, 'const responses=new Set();', `preset.blocks=Array.from({length:33},(_,i)=>({...block(i===0?'one':'block-'+i,['{{if::{{var::DM_ENABLED}}}}','Payload rules apply. '+('Use lowercase tags and preserve structured blocks. '.repeat(5)),'{{if::'+('x'.repeat(180))+'}}','{{/if}}'].join(String.fromCharCode(10))),name:'⋮ → DM paths: branching accordion · section '+(i+1)}));const responses=new Set();`)
html = replaceOne(html, 'window.referenceReads=[];', `window.referencePresets=[{id:'fixture',name:'Mounted',prompt_order:[]},{id:'reference',name:'⋆ KittyLotus — saved reference with a deliberately long preset name',prompt_order:structuredClone(preset.blocks).map(b=>({...b,content:b.content.replace('Payload rules apply.','Previous payload rules apply.')}))},{id:'identical',name:'Identical saved preset',prompt_order:structuredClone(preset.blocks)}];window.referenceReads=[];`)
const server = createServer((req,res)=>{res.setHeader('Content-Type',req.url.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8');res.end(req.url==='/frontend.js'?frontend:req.url==='/backend.js'?backend:html)})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const browser=await chromium.launch({headless:true})
try {
  for(const width of [1440,773,390]) {
    const page=await browser.newPage({viewport:{width,height:1000},hasTouch:width===390,isMobile:width===390})
    const errors=[];page.on('pageerror',e=>errors.push(e.message))
    await page.goto(`http://127.0.0.1:${server.address().port}`)
    await page.getByRole('button',{name:'Open Workshop',exact:true}).click()
    if(width<=900)await page.getByRole('button',{name:'Open prompts',exact:true}).click()
    await page.locator('[data-block-id="one"]').click()
    await page.getByLabel('Native content',{exact:true}).fill('Unsynced native edit '+('unbroken'.repeat(80)))
    await page.getByRole('button',{name:'Reference',exact:true}).click()
    const view=page.getByRole('region',{name:'Reference preset',exact:true}), picker=view.getByLabel('Reference preset',{exact:true})
    await picker.locator('option[value="reference"]').waitFor({state:'attached'});await picker.selectOption('reference')
    await view.getByRole('button',{name:'Compare with current draft',exact:true}).click()
    const changed=view.getByLabel('Changed prompt',{exact:true})
    await changed.waitFor();assert.equal(await changed.locator('option').count(),33)
    assert.equal(await view.getByRole('searchbox').count(),0,'read-mode search is actually hidden in Compare')
    assert.equal(await view.locator('.workshop-agent-changes, .workshop-agent-diff-scroll').count(),0,'reference comparison does not reuse nested agent cards')
    await view.getByRole('table').getByText(/Unsynced native edit/).waitFor()
    assert.equal(await view.getByRole('button',{name:'Previous change',exact:true}).isDisabled(),true)
    await changed.selectOption('23');assert.equal(await view.locator('.workshop-reference-count').textContent(),'24 / 33')
    await view.getByRole('button',{name:'Next change',exact:true}).press('Enter')
    assert.equal(await view.getByLabel('Changed prompt',{exact:true}).inputValue(),'24')
    await view.getByRole('button',{name:'Previous change',exact:true}).click()
    assert.equal(await view.getByLabel('Changed prompt',{exact:true}).inputValue(),'23')
    if(width>900)await page.getByRole('button',{name:'Move preview to the side',exact:true}).click()
    const geometry=await view.evaluate(el=>{
      const content=el.querySelector('.workshop-reference-diff-content'),table=el.querySelector('table'),cell=table.querySelector('tbody tr td:last-child')
      return {width:el.clientWidth,scroll:el.scrollWidth,contentWidth:content.clientWidth,contentScroll:content.scrollWidth,tableWidth:table.getBoundingClientRect().width,wrap:getComputedStyle(cell).whiteSpace,breaks:getComputedStyle(cell).overflowWrap}
    })
    assert.ok(geometry.scroll<=geometry.width+1,JSON.stringify(geometry))
    assert.ok(geometry.contentScroll<=geometry.contentWidth+1,JSON.stringify(geometry))
    assert.equal(geometry.wrap,'pre-wrap');assert.equal(geometry.breaks,'anywhere')
    assert.equal(await view.locator('.workshop-reference-diff').getByRole('heading').count(),0,'no repeated change headings')
    if(process.env.SANDBOX_SCREENSHOT_DIR){await mkdir(process.env.SANDBOX_SCREENSHOT_DIR,{recursive:true});await view.screenshot({path:join(process.env.SANDBOX_SCREENSHOT_DIR,`reference-compare-${width}.png`)})}
    // Metadata uses a deliberate compact disclosure and retains all values.
    await page.evaluate(()=>{window.referencePresets[1].prompt_order[23].role='assistant'})
    await page.getByRole('button',{name:'Refresh reference preset',exact:true}).click()
    const metadata=view.getByRole('button',{name:/Metadata/})
    await metadata.waitFor();await metadata.click();await view.getByText('assistant → system',{exact:true}).waitFor()
    // Large changes remain bounded initially, with complete content on demand.
    await page.evaluate(()=>{window.referencePresets[1].prompt_order[0].content=Array.from({length:620},(_,i)=>'Removed line '+i).join(String.fromCharCode(10))})
    await page.getByRole('button',{name:'Refresh reference preset',exact:true}).click()
    await view.getByLabel('Changed prompt',{exact:true}).selectOption('0')
    await view.getByRole('button',{name:/Show remaining/}).waitFor()
    assert.equal(await view.locator('tbody tr').count(),500)
    await view.getByRole('button',{name:/Show remaining/}).press('Enter')
    assert.ok(await view.locator('tbody tr').count()>620)
    assert.equal(await view.getByRole('table').evaluate(el=>el===document.activeElement),true)
    await page.evaluate(()=>{window.referencePresets[2].prompt_order[0].content=document.querySelector('[aria-label="Native content"]').value})
    await picker.selectOption('identical')
    await view.getByText('No prompt differences. Preset settings and variable definitions are excluded.',{exact:true}).waitFor()
    // Returning to Read restores search and reader; selecting nothing clears comparison honestly.
    await view.getByRole('button',{name:'Read reference',exact:true}).click()
    assert.equal(await view.getByRole('searchbox',{name:'Search reference prompts',exact:true}).isVisible(),true)
    await view.getByRole('button',{name:'Compare with current draft',exact:true}).click()
    await picker.selectOption('');await view.getByText('Choose a saved preset above. Comparison is read-only.',{exact:true}).waitFor()
    assert.equal(await page.evaluate(()=>window.writes),0);assert.deepEqual(errors,[])
    console.log(`PASS Reference comparison ${width}px: 33 changes, long names/macros, wrapped cells, no horizontal overflow, compact navigation, unsynced native text, metadata, bounded large diff, modes and read-only isolation`)
    await page.close()
  }
}finally{await browser.close();server.close()}
