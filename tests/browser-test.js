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
  await page.waitForFunction(()=>document.getElementById('barcodeText').classList.contains('resolving'));
  const candidates=[];
  for(let i=0;i<7;i++){candidates.push(await page.locator('#barcodeText').innerText());await page.waitForTimeout(110)}
  await page.waitForFunction(()=>document.getElementById('barcodeText').classList.contains('stamp'));
  const locked=await page.locator('#barcodeText').innerText();await page.waitForTimeout(450);assert.equal(await page.locator('#barcodeText').innerText(),locked);assert(new Set(candidates).size>=4);
  await page.evaluate(()=>{settings.theme='botanical';persist()});
  const snap=()=>page.evaluate(()=>({sheet:getComputedStyle(document.querySelector('.song')).transform,filter:getComputedStyle(document.querySelector('.song-main')).filter,controls:document.querySelector('.playdeck').getBoundingClientRect().y}));
  const start=await snap();await page.waitForTimeout(1400);const end=await snap();
  assert(start.sheet!==end.sheet&&end.filter==='none'&&Math.abs(start.controls-end.controls)<.1,JSON.stringify({start,end}));
  await page.evaluate(()=>{show('playlists');sub='import';renderLibrary()});
  assert(await page.getByText('PRIMARY / Download/veilplayer',{exact:true}).isVisible());
  assert.deepEqual(errors,[]);
  console.log('PASS: responsive barcode fit at 320–480px, digit decoding and final lock, natural suspended ink, fixed playback controls, primary folder UI.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
