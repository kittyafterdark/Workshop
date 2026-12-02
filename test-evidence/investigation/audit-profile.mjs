import {readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {fixture} from '../../scripts/workshop-fixture.mjs';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const rawFront=await readFile(new URL('../../dist/frontend.js',import.meta.url)), back=await readFile(new URL('../../dist/backend.js',import.meta.url));
let front=rawFront.toString('utf8');
for(const name of ['recomputeDerived','renderPrompts','renderVariables','setDraftStatus','currentBackupSnapshot']){
 const anchor=`function ${name}() {`;
 if(front.split(anchor).length!==2)throw Error('Ambiguous profiling anchor '+name);
 front=front.replace(anchor,`function ${name}(){const start=performance.now();try{return ${name}Audit(...arguments)}finally{if(window.auditTimes)(window.auditTimes['${name}']??=[]).push(performance.now()-start)}} function ${name}Audit() {`);
}
// Model only the documented host modal geometry refresh, using synthetic host/preset data.
const marker="c.setAttribute('role','dialog');";
if(fixture.split(marker).length!==2)throw Error('Ambiguous modal fixture anchor');
const html=fixture.replace(marker,`const geometry=()=>{const w=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-viewport-width'))||innerWidth,h=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-viewport-height'))||innerHeight,g=innerWidth<=900?24:40;Object.assign(c.style,{width:Math.min(options.width||420,w-g)+'px',maxHeight:Math.min(options.maxHeight||520,h-g)+'px'})};window.addEventListener('resize',geometry);const geometryObserver=new MutationObserver(geometry);geometryObserver.observe(document.documentElement,{attributes:true,attributeFilter:['style']});${marker}`);
const server=createServer((req,res)=>{res.setHeader('Content-Type',req.url.endsWith('.js')?'text/javascript':'text/html');res.end(req.url==='/frontend.js'?front:req.url==='/backend.js'?back:html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true});const output={layout:[],editing:[]};
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});await page.goto(`http://127.0.0.1:${server.address().port}`);await page.getByRole('button',{name:'Open Workshop',exact:true}).click();
 const bounds=async label=>output.layout.push({label,viewport:page.viewportSize(),...await page.locator('.workshop-shell').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,containerStyle:el.parentElement.parentElement.getAttribute('style')}})});
 await bounds('initial');await page.setViewportSize({width:1000,height:700});await page.waitForTimeout(60);await bounds('resize smaller');await page.setViewportSize({width:1600,height:1000});await page.waitForTimeout(60);await bounds('resize larger');
 await page.evaluate(()=>document.documentElement.style.setProperty('--app-viewport-height','650px'));await page.waitForTimeout(60);await bounds('simulated host viewport-variable update to 650px');await page.close();
 for(const mode of ['native','agent'])for(const count of [100]){
  const page=await browser.newPage({viewport:{width:390,height:844}});await page.route('**/api/v1/connections/*/models',r=>r.fulfill({json:{models:['Fixture model']}}));  await page.route('**/fixture-stress',r=>r.fulfill({contentType:'text/html',body:html.replace('const responses=new Set();',`preset.blocks=Array.from({length:${count}},(_,i)=>({...block(i===0?'one':'block-'+i,('Prompt text {{var::missing}} '+i+' ').repeat(40)),name:i===0?'one':'Prompt '+i}));const responses=new Set();`)}));
  await page.goto(`http://127.0.0.1:${server.address().port}/fixture-stress`);await page.getByRole('button',{name:'Open Workshop',exact:true}).click();
  if(mode==='agent')await page.getByRole('button',{name:'Agent',exact:true}).click();else{await page.getByRole('button',{name:'Open prompts',exact:true}).click();await page.locator('[data-block-id="one"]').click();}
  const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:6});
  const sample=await page.evaluate(async mode=>{window.auditTimes={};const target=document.querySelector(mode==='agent'?'[data-agent="content"]':'[aria-label="Native content"]');let adds=0,removes=0;const observer=new MutationObserver(records=>{for(const r of records){adds+=r.addedNodes.length;removes+=r.removedNodes.length}});for(const selector of ['[data-role="prompt-list"]','[data-role="variable-list"]'])observer.observe(document.querySelector(selector),{childList:true,subtree:true});const ms=[];for(let i=0;i<15;i++){const start=performance.now();target.value+='x';target.dispatchEvent(new Event('input',{bubbles:true}));ms.push(performance.now()-start);await new Promise(requestAnimationFrame)}observer.disconnect();ms.sort((a,b)=>a-b);return {timingBreakdown:Object.fromEntries(Object.entries(window.auditTimes).map(([name,values])=>[name,{calls:values.length,totalMs:values.reduce((a,b)=>a+b,0)}])),medianMs:ms[7],p95Ms:ms[14],addedNodes:adds,removedNodes:removes,navHidden:!document.querySelector('.workshop-shell').classList.contains('mobile-left-open'),contextCharacters:document.querySelector('[data-agent="context"]')?.textContent.length||0}},mode);
  output.editing.push({mode,blocks:count,cpuSlowdown:6,events:15,...sample});console.log(JSON.stringify(output.editing.at(-1)));await page.close();
 }
 console.log(JSON.stringify(output.layout));await writeFile(new URL('./profile-findings.json',import.meta.url),JSON.stringify(output,null,2));
}finally{await browser.close();server.close()}
