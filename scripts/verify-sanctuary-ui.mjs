// Run npm run build and npm run preview first. Set CHROME_PATH and optional STARBORN_SCREENSHOTS.
import {chromium} from 'playwright-core';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const path=process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const base=process.env.STARBORN_VERIFY_URL ?? 'http://127.0.0.1:4173/';
const output=resolve(process.env.STARBORN_SCREENSHOTS ?? 'sanctuary-verification');
mkdirSync(output,{recursive:true});
const browser=await chromium.launch({executablePath:path,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const companion={id:'v',name:'Vesper',born:'1999-08-04T10:30:00.000Z',place:{label:'Perth, Australia',lat:-31.95,lon:115.86,tz:'Australia/Perth'},hatchedAt:'2026-12-01T00:00:00.000Z',lastSeen:'2026-12-13T00:00:00.000Z',cheeredDates:[]};
for (const width of (process.env.STARBORN_VERIFY_WIDTHS ?? "1280,360").split(",").map(Number)) {
 const context=await browser.newContext({viewport:{width,height:800},colorScheme:'dark',isMobile:width===360,hasTouch:width===360});
 await context.addInitScript(roster=>localStorage.setItem('starborn.companions.v2',JSON.stringify({list:[roster],currentId:roster.id})),companion);
 const page=await context.newPage(); await page.clock.setFixedTime(new Date('2026-12-14T03:00:00.000Z'));
 const errors=[],failed=[],requests=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('requestfailed',r=>failed.push(r.url()+':'+r.failure()?.errorText));page.on('response',r=>{if(r.status()>=400)failed.push(r.url()+':'+r.status())});page.on('request',r=>requests.push(r.url()));
 await page.goto(new URL('?flat=1',base).href,{waitUntil:'networkidle',timeout:30000});
 await page.locator('#islandsTab').click();
 const early=requests.filter(x=>x.includes('/models/sanctuary/'));
 console.log(width,'GLB requests before entry',early); if(early.length) process.exitCode=1;
 for(const id of (process.env.STARBORN_WARDROBE_ONLY==='1'?[]:['gothic','reading','greenhouse'])){
   await page.locator('.sanctuary-room[data-room='+id+']').click();
   const dialog=page.locator('.sanctuary-dialog');
   await dialog.waitFor({timeout:30000});
   await page.waitForFunction(()=>document.querySelector('.sanctuary-dialog')?.dataset.ready==='true'||document.querySelector('.sanctuary-fallback')?.hidden===false,{},{timeout:90000});
   console.log(width,id,"ready before screenshot",await dialog.getAttribute("data-ready")); await page.waitForTimeout(250);
   await page.screenshot({path:resolve(output,width+'-'+id+'.png'),timeout:90000});
   const ready=await dialog.getAttribute('data-ready'), overflow=await dialog.evaluate(e=>e.scrollWidth>e.clientWidth+1);
   console.log(width,id,'ready',ready,'overflow',overflow); if(ready!=='true'||overflow) process.exitCode=1;
   await dialog.getByRole('button',{name:'Close',exact:true}).click();
   await dialog.waitFor({state:'detached'});
 }
 await page.locator('#roomTab').click();
 const proxy=page.locator('.game-dress-proxy');
 await (await proxy.isVisible()?proxy:page.locator('summary.shade-title')).click();
 await page.locator('.wardrobe-tab[data-tab=head]').click();await page.waitForTimeout(600);
 const wardrobeOverflow=await page.locator('.wardrobe-sheet').evaluate(e=>e.scrollWidth>e.clientWidth+1);
 const closeVisible=await page.locator('.wardrobe-close').evaluate(e=>{const r=e.getBoundingClientRect(),s=e.closest('.wardrobe-sheet').getBoundingClientRect();return r.top>=s.top&&r.bottom<=s.bottom&&r.left>=s.left&&r.right<=s.right});
 console.log(width,'wardrobe overflow',wardrobeOverflow,'close visible',closeVisible); if(wardrobeOverflow||!closeVisible) process.exitCode=1;
 await page.screenshot({path:resolve(output,width+'-wardrobe.png')});
 if(errors.length||failed.length) process.exitCode=1;
 console.log(width,'errors',JSON.stringify(errors),'failed',JSON.stringify(failed),'GLB requests',requests.filter(x=>x.includes('/models/sanctuary/')));
 await context.close();
}
await browser.close();
