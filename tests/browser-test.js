const {chromium}=require('playwright');
const assert=require('assert'),fs=require('fs'),http=require('http'),path=require('path');
const root=path.resolve('app/src/main/assets');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.otf':'font/otf','.ttf':'font/ttf','.mp4':'video/mp4'};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const exe=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium'].find(x=>fs.existsSync(x));
 const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:392,height:874},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   window.playingState={ready:true,id:'01',title:'fragged aht',artist:'Wokeups',position:56000,duration:120000,playing:true,repeat:true,primaryStatus:'ready'};
   window.Native={state:()=>JSON.stringify(window.playingState),library:()=>JSON.stringify([{id:'01',title:'fragged aht',artist:'Wokeups'},{id:'02',title:'who got me / left behind',artist:'Wokeups'}]),folders:()=>'[]',customArt:()=>'[]',customFonts:()=>'[]',telegram:()=>'{}'};
   localStorage.setItem('settings',JSON.stringify({theme:'phosphor'}));
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');
  await page.waitForTimeout(1400);await page.evaluate(()=>document.fonts.ready);
  for(const theme of ['phosphor','thermal','tube']){
   await page.evaluate(t=>{settings.theme=t;persist()},theme);
   for(const width of [320,360,392,412,480]){
    await page.setViewportSize({width,height:874});await page.waitForTimeout(100);
    const box=await page.evaluate(()=>{
     const b=document.querySelector('.barcode'),t=document.querySelector('#barcodeText'),s=document.querySelector('.song'),r=b.getBoundingClientRect(),d=s.getBoundingClientRect();
     return {right:r.right,songRight:d.right,deckRight:document.querySelector('.player-deck').getBoundingClientRect().right,client:t.clientWidth,scroll:t.scrollWidth,digits:t.textContent.length}
    });
    assert(box.scroll<=box.client&&box.right<=box.songRight+.2&&box.right<=box.deckRight+.2&&box.digits===12,JSON.stringify({theme,width,box}))
   }
  }
  await page.setViewportSize({width:392,height:874});
  await page.evaluate(()=>{settings.theme='phosphor';persist();playingState.id='02'});
  await page.locator('#barcodeText.resolving').waitFor({state:'attached'});
  const candidates=[];
  for(let i=0;i<7;i++){candidates.push(await page.locator('#barcodeText').innerText());await page.waitForTimeout(110)}
  await page.locator('#barcodeText.stamp').waitFor({state:'attached'});
  const locked=await page.locator('#barcodeText').innerText();await page.waitForTimeout(450);assert.equal(await page.locator('#barcodeText').innerText(),locked);assert(new Set(candidates).size>=4);
  await page.evaluate(()=>{settings.theme='botanical';persist()});
  const snap=()=>page.evaluate(()=>({sheet:getComputedStyle(document.querySelector('.song')).transform,filter:getComputedStyle(document.querySelector('.song-main')).filter,controls:document.querySelector('.playdeck').getBoundingClientRect().y}));
  const start=await snap();await page.waitForTimeout(1400);const end=await snap();
  assert(start.sheet!==end.sheet&&end.filter==='none'&&Math.abs(start.controls-end.controls)<.1,JSON.stringify({start,end}));
  await page.evaluate(()=>{show('playlists');sub='import';renderLibrary()});
  assert(await page.getByText('PRIMARY / Download/veilplayer',{exact:true}).isVisible());

  // Both playback states must fit every visual family, not just the default.
  for(const theme of ['thermal','terminal','tube','botanical','instrument','phosphor','closure']){
   await page.evaluate(t=>{settings.theme=t;settings.labelStyle='transmission';playingState.playing=true;persist();refresh();show('player')},theme);
   for(const width of [320,392,480]){
    await page.setViewportSize({width,height:874});
    let label=await page.evaluate(()=>{const e=document.querySelector('#labelName'),r=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect();return {text:e.textContent,visible:getComputedStyle(e).display!=='none',scroll:e.scrollWidth,client:e.clientWidth,right:r.right,parentRight:p.right}});
    assert(label.text==='connected to ether'&&label.visible&&label.scroll<=label.client+1&&label.right<=label.parentRight+2,JSON.stringify({theme,width,label}));
   }
   await page.evaluate(()=>{playingState.playing=false;refresh()});
   assert.equal(await page.locator('#labelName').textContent(),'transmission / standby');
  }
  await page.setViewportSize({width:392,height:874});
  await page.evaluate(()=>{settings.theme='tube';playingState.repeat=true;persist();refresh()});
  assert.equal(await page.locator('#repeatNotch').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(21, 57, 61)');
  assert.equal(await page.locator('#repeat .signal-dot').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 246, 182)');
  assert.equal(await page.locator('#repeat .signal-dot').evaluate(e=>getComputedStyle(e).animationName),'tube-amber-signal');
  await page.evaluate(()=>{playingState.repeat=false;refresh()});
  assert(!(await page.locator('#repeatNotch').getAttribute('class')).includes('active'));
  await page.evaluate(()=>{settings.theme='closure';settings.last='look';persist();show('settings')});
  for(const width of [320,392,480]){
   await page.setViewportSize({width,height:874});
   const sliders=page.locator('.range-control input[type=range]');
   assert.equal(await sliders.count(),3);
   for(let i=0;i<3;i++){
    const slider=sliders.nth(i);await slider.scrollIntoViewIfNeeded();
    for(const [key,fill] of [['Home','0%'],['End','100%']]){
     await slider.focus();await slider.press(key);
     const box=await slider.evaluate(e=>{const w=e.parentElement,thumb=w.querySelector('.range-thumb'),r=w.getBoundingClientRect(),t=thumb.getBoundingClientRect(),p=document.querySelector('#settingsPane').getBoundingClientRect();return {fill:w.style.getPropertyValue('--range-fill'),left:t.left,right:t.right,controlLeft:r.left,controlRight:r.right,paneLeft:p.left,paneRight:p.right,opacity:getComputedStyle(e).opacity}});
     assert(box.fill===fill&&box.left>=box.controlLeft-.5&&box.right<=box.controlRight+.5&&box.left>=box.paneLeft-.5&&box.right<=box.paneRight+.5&&box.opacity==='0',JSON.stringify({width,i,key,box}));
    }
   }
  }
  console.log('PASS: live transmission wording in seven skins, amber repeat state, and unclipped slider halos at both endpoints.');
  assert.deepEqual(errors,[]);
  console.log('PASS: responsive barcode fit at 320–480px, digit decoding and final lock, natural suspended ink, fixed playback controls, primary folder UI.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
