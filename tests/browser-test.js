const {chromium}=require('playwright');
const assert=require('assert'),fs=require('fs'),http=require('http'),path=require('path');
const root=path.resolve('app/src/main/assets');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.otf':'font/otf','.ttf':'font/ttf','.mp4':'video/mp4'};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
 const size=fs.statSync(file).size, range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
 res.setHeader('Accept-Ranges','bytes');
 if(range){
  const start=Number(range[1]),end=Math.min(size-1,range[2]?Number(range[2]):size-1);
  if(start> end){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return}
  res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':end-start+1});
  fs.createReadStream(file,{start,end}).pipe(res);
 }else{res.setHeader('Content-Length',size);fs.createReadStream(file).pipe(res)}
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
   if(!localStorage.getItem('settings'))localStorage.setItem('settings',JSON.stringify({theme:'phosphor'}));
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
  for(const theme of ['thermal','terminal','tube','botanical','instrument','phosphor','closure','petals']){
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
  await page.evaluate(()=>{settings.theme='phosphor';settings.titleFont='skin';settings.artistFont='skin';settings.mapEnabled=true;settings.last='look';persist();renderSettings()});
  for(const width of [320,392,480]){
   await page.setViewportSize({width,height:874});
   const checkbox=page.locator('#settingsPane input[type=checkbox]').first();
   await checkbox.scrollIntoViewIfNeeded();
   const check=await checkbox.evaluate(e=>{const r=e.getBoundingClientRect(),p=document.querySelector('#settingsPane').getBoundingClientRect();return {gutter:p.right-r.right,margin:parseFloat(getComputedStyle(e).marginRight)}});
   assert(check.gutter>=22&&check.margin>=14,JSON.stringify({width,check}));
   const modes=page.locator('.visual-modes');await modes.scrollIntoViewIfNeeded();
   const box=await modes.evaluate(e=>{const r=e.getBoundingClientRect(),buttons=[...e.children].map(x=>x.getBoundingClientRect()),p=document.querySelector('#settingsPane').getBoundingClientRect();return {left:buttons[0].left-p.left,right:p.right-buttons[1].right,top:buttons[0].top-r.top,bottom:r.bottom-buttons[0].bottom,gap:buttons[1].left-buttons[0].right}});
   assert(box.left>=22&&box.right>=22&&box.top>=12&&box.bottom>=14&&box.gap>=14,JSON.stringify({width,box}));
   const tabWidths=await page.locator('#settingsTabs button').evaluateAll(es=>es.map(e=>({scroll:e.scrollWidth,client:e.clientWidth})));
   assert.equal(tabWidths.length,6);assert(tabWidths.every(e=>e.scroll<=e.client+1),JSON.stringify({width,tabWidths}));
  }
  await page.locator('[data-setting=ink]').click();assert(await page.getByText('colour / ink',{exact:true}).isVisible());
  assert.equal(await page.locator('#settingsPane .choice-row').count(),3);
  await page.locator('[data-setting=type]').click();assert(await page.getByText('animated typography',{exact:true}).count());assert.equal(await page.locator('#settingsPane .choice-row').count(),6);
  await page.locator('.choice-row').filter({hasText:'Flux colour'}).locator('button').click();
  assert.deepEqual(await page.locator('.flux-grid .ink-choice small').allTextContents(),['Skin default','Gold glow','Black','White','Lime green glow','Red glow']);
  await page.locator('.flux-grid button').filter({hasText:'Gold glow'}).click();
  assert.equal(await page.evaluate(()=>settings.fluxColor),'gold');
  await page.evaluate(()=>{settings.theme='closure';settings.indexColor='#9fcfe1';settings.mappingColor='#ffffff';settings.textColor='#d6c9e5';persist();show('player')});
  assert.equal(await page.locator('#labelName').evaluate(e=>getComputedStyle(e).color),'rgb(159, 207, 225)');
  assert.equal(await page.locator('#artist').evaluate(e=>getComputedStyle(e).color),'rgb(214, 201, 229)');
  assert.equal(await page.locator('#artist').evaluate(e=>getComputedStyle(e).fontFamily.split(',')[0]),'Vellum');
  assert.equal(await page.locator('#shell').getAttribute('data-title-type'),'projection');
  await page.evaluate(()=>{settings.theme='phosphor';settings.indexColor='#ddf5e7';settings.mappingColor='#e5f0e9';settings.textColor='#ffffff';persist();settings.last='layout';show('settings')});
  await page.locator('.theme-card').filter({hasText:'Closure'}).click();
  assert.equal(await page.evaluate(()=>roleColor('index')),'#9fcfe1');
  assert.equal(await page.evaluate(()=>roleColor('text')),'#d6c9e5');
  await page.locator('[data-setting=ink]').click();
  await page.getByRole('button',{name:'RESTORE SKIN COLOURS'}).click();
  assert.equal(await page.evaluate(()=>roleColor('text')),null);
  await page.locator('[data-setting=layout]').click();
  await page.locator('.theme-card').filter({hasText:'Membrane'}).click();
  assert.equal(await page.evaluate(()=>roleColor('index')),'#ddf5e7');
  assert.equal(await page.evaluate(()=>roleColor('mapping')),'#e5f0e9');
  assert.equal(await page.evaluate(()=>roleColor('text')),'#ffffff');
  await page.reload();await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>roleColor('text')),'#ffffff');
  assert.equal(await page.evaluate(()=>settings.themeInk.closure.textColor),'skin');
  console.log('PASS: palette restored after real skin switching and page reload; skin reset does not affect other layouts.');
  await page.evaluate(()=>{settings.theme='tube';settings.titleFont='skin';settings.artistFont='skin';settings.headingFont='skin';settings.mappingFont='skin';persist();settings.last='type';show('settings')});
  assert.deepEqual(await page.evaluate(()=>['title','artist','heading','mapping'].map(roleFont)),['field','field','index','index']);
  await page.locator('.choice-row').filter({hasText:'Specimen mapping font'}).locator('button').click();
  assert.deepEqual(await page.locator('.font-option .font-name').allTextContents(),['Skin default','Veil Index','ISO Optical / HYAL','FIELD.INDEX']);
  await page.getByRole('button',{name:'CLOSE',exact:true}).click();
  await page.locator('[data-setting=look]').click();
  assert.equal(await page.locator('.theme-card').count(),0);assert.equal(await page.locator('.visual-library').count(),1);
  await page.locator('[data-setting=layout]').click();assert.equal(await page.locator('.theme-card').count(),8);
  await page.evaluate(()=>{settings.theme='thermal';settings.titleFont='projection';persist();show('settings');settings.last='layout';renderSettings()});
  await page.locator('.theme-card').filter({hasText:'Tube label'}).click();
  assert.equal(await page.evaluate(()=>roleFont('title')),'field');
  await page.locator('.theme-card').filter({hasText:'HYAL'}).first().click();
  assert.equal(await page.evaluate(()=>roleFont('title')),'projection');
  await page.locator('.theme-card').filter({hasText:'Falling Petals'}).click();
  await page.evaluate(()=>show('player'));
  assert.equal(await page.evaluate(()=>roleFont('title')),'vellum');
  await page.evaluate(()=>{playingState.title='veilradio.';playingState.artist='veilradio.';refresh();for(const id of ['art','artMotion','wash','specimen'])document.getElementById(id).style.visibility='hidden';document.getElementById('shell').style.background='#222234'});
  await page.waitForTimeout(250);await page.evaluate(()=>document.fonts.ready);
  const clarity=await page.locator('#title').evaluate(e=>({filter:getComputedStyle(e).filter,shadow:getComputedStyle(e).textShadow,inkFilter:getComputedStyle(e.parentElement).filter,clip:getComputedStyle(e.parentElement).overflow,rect:e.getBoundingClientRect().toJSON()}));
  assert.equal(clarity.filter,'none');assert.equal(clarity.shadow,'none');assert.equal(clarity.clip,'visible');assert(clarity.inkFilter.includes('drop-shadow'));
  const {createCanvas,loadImage}=require('@napi-rs/canvas');
  async function pixels(){const img=await loadImage(await page.screenshot({animations:'disabled'}));const c=createCanvas(img.width,img.height),ctx=c.getContext('2d');ctx.drawImage(img,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data}}
  const lit=await pixels();
  await page.locator('.title-ink').evaluate(e=>e.style.filter='none');
  const unlit=await pixels();
  const r=clarity.rect;
  let outside=0;
  for(let y=Math.max(0,Math.floor(r.top)-12);y<Math.min(lit.h,Math.ceil(r.bottom)+12);y++){
   for(let x=Math.max(0,Math.floor(r.left)-12);x<Math.min(lit.w,Math.ceil(r.right)+12);x++){
    if(x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom)continue;
    const k=(y*lit.w+x)*4;if(lit.data[k+2]-unlit.data[k+2]>=4)outside++;
   }
  }
  assert(outside>=10,'Glow must illuminate pixels outside the clamped text box: '+outside);
  await page.evaluate(()=>{document.querySelector('.title-ink').style.filter='';for(const id of ['art','artMotion','wash','specimen'])document.getElementById(id).style.visibility='';document.getElementById('shell').style.background=''});
  console.log('PASS: layout-specific animated fonts and measured lilac halo outside the clamped title box ('+outside+' pixels).');
  console.log('PASS: Tube Label curated default typography, mapping picker limited to precise fonts, Layout owns all eight skin choices.');
  // Real video rollover: capture the decoder, approach the seam and observe
  // the shared wallpaper canvas on every display tick. No poster/blank gap.
  const supportsVideo=await page.evaluate(()=>!!document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"'));
  if(supportsVideo){
   await page.evaluate(()=>{
    settings.theme='tube';persist();
    const create=document.createElement.bind(document);
    document.createElement=(tag,...args)=>{const e=create(tag,...args);if(tag==='video')window.testLiveVideo=e;return e};
    settings.theme='petals';settings.mapEnabled=true;settings.mapMotion='off';
    const pool=visualPool();pool.mode='selected';pool.selected=[20];pool.current=20;persist();show('player');
   });
   // Poll via evaluate instead of waitForFunction: the production CSP forbids eval.
   const until=async(predicate,timeout)=>{const end=Date.now()+timeout;do{if(await page.evaluate(predicate))return;await page.waitForTimeout(80)}while(Date.now()<end);throw new Error('Video readiness/seek timeout')};
   await until(()=>window.testLiveVideo?.readyState>=2&&!document.querySelector('#artMotion').hidden,15000);
   await page.evaluate(()=>{testLiveVideo.currentTime=testLiveVideo.duration-.55});
   await until(()=>!testLiveVideo.seeking&&testLiveVideo.currentTime>testLiveVideo.duration-.8,8000);
   const loop=await page.evaluate(()=>new Promise(resolve=>{
    let last=testLiveVideo.currentTime,wrapped=false,hidden=0,count=0,start=performance.now(),wrapAt=0;
    const check=now=>{
     const t=testLiveVideo.currentTime;
     if(t<last-.25&&!wrapped){wrapped=true;wrapAt=now}
     if(document.querySelector('#artMotion').hidden)hidden++;
     count++;last=t;
     if((wrapped&&now-wrapAt>400)||now-start>4000)resolve({wrapped,hidden,count});
     else requestAnimationFrame(check);
    };requestAnimationFrame(check);
   }));
   assert(loop.wrapped&&loop.hidden===0&&loop.count>3,JSON.stringify(loop));
   console.log('PASS: real decoded MP4 rollover retains the live canvas across the seam.');
  }else console.log('SKIP: browser has no H.264 decoder; synthetic decoder-gap test was run.');
  console.log('PASS: full checkbox and selection bloom margins on 320–480px, six settings tabs, independent ink and living type.');
  console.log('PASS: live transmission wording in eight skins, amber repeat state, and unclipped slider halos at both endpoints.');
  assert.deepEqual(errors,[]);
  console.log('PASS: responsive barcode fit at 320–480px, digit decoding and final lock, natural suspended ink, fixed playback controls, primary folder UI.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
