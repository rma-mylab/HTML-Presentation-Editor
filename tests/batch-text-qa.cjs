// node tests/batch-text-qa.cjs [chrome|msedge]
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
 const browser=await chromium.launch(process.env.QA_EXECUTABLE?{executablePath:process.env.QA_EXECUTABLE}:{channel:process.argv[2]||'chrome'});
 const page=await browser.newPage({offline:true,viewport:{width:1440,height:1000}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(30000);
 const click=id=>page.locator('#'+id).click(),source=()=>page.locator('#source').textContent();
 const fixture='<!doctype html><html><head><meta charset="utf-8"><style>.slide{display:none}.slide.on{display:block}footer::before{content:"総務部"}.off{display:none}</style></head><body>'+
 [1,2,3].map(n=>'<section class="slide'+(n===1?' on':'')+'"><header><span>総務部</span><b>'+n+'</b></header><p title="総務部">'+n+' &amp; 総務部 総務部</p><div class="off">総務部</div><p>総<b>務部</b></p><footer>総務部</footer></section>').join('')+
 '<script>let s="総務部"</script></body></html>';
 const frame=page.frameLocator('#preview'),inputs=page.locator('#replaceRows input');
 async function load(s){
  await click('paste');await page.fill('#pasteSource',s);await click('pasteLoad');
  await frame.locator('header span').first().waitFor();assert.equal(await source(),s);
 }
 async function find(batch,q,to,count){
  await click('moreButton');await click(batch?'batchText':'findText');
  if(!batch)await page.fill('#replaceFrom',q);
  await page.fill('#replaceTo',to);await page.click('#replaceForm button');
  await page.waitForFunction(()=>!document.querySelector('#replaceInfo').textContent.includes('確認中'));
  console.log(await page.textContent('#replaceInfo'));assert.equal(await inputs.count(),count,await page.textContent('#replaceInfo'));
 }
 try{
  await page.goto(pathToFileURL(resolve(__dirname,'../html-presentation-editor.html')).href,{waitUntil:"domcontentloaded",timeout:60000});
  await load(fixture);console.log("loaded");
  await find(false,'総務部','A<&>',12);
  await inputs.nth(6).check();await click('replaceApply');
  const updated=fixture.replace('2 &amp; 総務部 総務部','2 &amp; 総務部 A&lt;&amp;&gt;');
  assert.equal(await source(),updated);
  await click('undo');assert.equal(await source(),fixture);await click('redo');assert.equal(await source(),updated);
  await click('undo');
  await find(false,'& 総務部','例',3);await inputs.first().check();await click('replaceCancel');assert.equal(await source(),fixture);
  for(const role of ['header span','footer']){
   await frame.locator(role).first().click();
   await find(true,'','企画部',3);
   await inputs.nth(0).check();await inputs.nth(2).check();await click('replaceApply');
   const after=fixture.split('<section').map((v,i)=>[1,3].includes(i)?v.replace(role==='footer'?'<footer>総務部':'<span>総務部',role==='footer'?'<footer>企画部':'<span>企画部'):v).join('<section');
   assert.equal(await source(),after);await click('undo');assert.equal(await source(),fixture);
   await click('redo');assert.equal(await source(),after);await click('undo');
  }
  await load(fixture.replace('<b>2</b></header>','<b>2</b></header><header>総務部</header>'));
  await frame.locator('header span').first().click();await find(true,'','部署',2);await click('replaceCancel');
  const many=fixture.replace('</body>','<div>同文</div>'.repeat(81)+'</body>');
  await load(many);await find(false,'同文','別文',0);assert.match(await page.textContent('#replaceInfo'),/多すぎ/);assert.equal(await source(),many);
  assert.deepEqual(errors,[]);console.log('PASS',browser.version());
 }catch(e){console.error(errors,await page.textContent('#status'),await page.textContent('#replaceInfo'));throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
