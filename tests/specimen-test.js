const fs=require('fs'),vm=require('vm'),path=require('path');
const {createCanvas,Image,GlobalFonts}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'../app/src/main/assets');
const assert=require('assert');
GlobalFonts.registerFromPath(path.join(root,'fonts','Veil-Index-Regular.woff'),'Index');
const canvas=createCanvas(412,915), ctx=canvas.getContext('2d');
const motionCanvas=createCanvas(412,915);motionCanvas.hidden=true;
const drawCalls=[],realDraw=ctx.drawImage.bind(ctx);ctx.drawImage=(...args)=>{drawCalls.push(args);return realDraw(...args)};
const reduced={matches:false,addEventListener(){}};
let fakeVideo;
function createVideo(){
 const v=createCanvas(360,800);
 v.videoWidth=360;v.videoHeight=800;v.readyState=2;v.paused=true;v.currentTime=0;v.seeking=false;
 v.setAttribute=()=>{};v.removeAttribute=()=>{};v.load=()=>{};
 v.play=()=>{v.paused=false;return Promise.resolve()};v.pause=()=>{v.paused=true};
 v.getContext('2d').fillStyle='#124baf';v.getContext('2d').fillRect(0,0,360,800);
 fakeVideo=v;return v;
}
const box=(x,y,w,h)=>({left:x,top:y,width:w,height:h,right:x+w,bottom:y+h});
const shell={dataset:{tab:'player',theme:'thermal'},clientWidth:412,clientHeight:915,getBoundingClientRect:()=>box(0,0,412,915),classList:{contains:()=>false}};
const panel={getBoundingClientRect:()=>box(18,626,376,244)};
const header={getBoundingClientRect:()=>box(0,0,412,65)};
const frames=new Map();let frameId=0;
class LocalImage extends Image {
 set src(v){super.src=fs.readFileSync(path.join(root,v));}
}
const mctx=vm.createContext({console,Math,Number,String,JSON,performance:{now:()=>0},devicePixelRatio:1,Image:LocalImage,document:{getElementById:id=>id==='specimen'?canvas:id==='artMotion'?motionCanvas:shell,querySelector:q=>q==='header'?header:panel,createElement:tag=>tag==='video'?createVideo():createCanvas(1,1),hidden:false,addEventListener(){}},window:{},matchMedia:()=>reduced,ResizeObserver:class{observe(){}},requestAnimationFrame:f=>{frames.set(++frameId,f);return frameId},cancelAnimationFrame:i=>frames.delete(i)});
vm.runInContext(fs.readFileSync(path.join(root,'specimen.js'),'utf8'),mctx);
const mapping=mctx.window.Specimen; const config={enabled:true,motion:'off',count:3,zoom:2.8,opacity:90};
const pixels=()=>ctx.getImageData(0,0,canvas.width,canvas.height).data;
function render(now=2000){const pending=[...frames.values()];frames.clear();drawCalls.length=0;pending.forEach(f=>f(now));}
async function main(){
 mapping.update('art/8.webp',config);
 await new Promise(r=>setTimeout(r,200));
 render();
 let a=pixels();let count=0,below=0;for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){let op=a[(y*canvas.width+x)*4+3];if(op){count++;if(y>=626)below++}}
 assert(count>4000,'mapping did not render');assert(!below,'mapping overlapped player controls');
 fs.writeFileSync('/tmp/hermetic-map-test.png',canvas.toBuffer('image/png'));
 mapping.update('art/8.webp',{...config,enabled:false});render();
 assert(!pixels().some((v,i)=>i%4===3&&v>0),'disable did not clear');
 mapping.update('art/8.webp',{...config,motion:'subtle',count:4});render();
 assert(pixels().some((v,i)=>i%4===3&&v>0),'animated mapping did not render');
 assert(frames.size,'animation loop did not schedule');
 shell.dataset.tab='settings';mapping.layout();render();
 assert(frames.size===0,'animation loop was not stopped off player');
 console.log('PASS: real image crop mapping, non-overlap, on/off, animation scheduling and hidden-tab shutdown.');
 shell.dataset.tab='player';
 mapping.update('art/9.webp',{...config,wallpaperMotion:'iris'});
 await new Promise(r=>setTimeout(r,200));render(1000);
 assert(!motionCanvas.hidden);assert(frames.size,'live artwork requires a frame loop even with specimen drift off');
 const a1=motionCanvas.toBuffer('image/png'),crops1=drawCalls.filter(c=>c[0]===motionCanvas).map(c=>c.slice(1));
 assert.equal(crops1.length,3,'all crop draws must read from the shared motion canvas');
 const p1=Buffer.from(pixels());render(4200);
 const a2=motionCanvas.toBuffer('image/png'),crops2=drawCalls.filter(c=>c[0]===motionCanvas).map(c=>c.slice(1));
 assert(!a1.equals(a2),'animated wallpaper did not change');
 assert(!p1.equals(Buffer.from(pixels())),'fixed-position crop did not update');
 assert.deepEqual(crops1,crops2,'turning off specimen motion must keep sample positions locked');
 mapping.update('art/9.webp',{...config,enabled:false,wallpaperMotion:'iris'});render(6000);
 assert(!motionCanvas.hidden&&frames.size);assert(!pixels().some((v,i)=>i%4===3&&v>0),'hidden mapping must not stop wallpaper');
 reduced.matches=true;mapping.layout();render(8000);assert(motionCanvas.hidden);assert(!frames.size);
 reduced.matches=false;mapping.layout();render(10000);assert(!motionCanvas.hidden);
 shell.dataset.tab='settings';mapping.layout();render(12000);assert(motionCanvas.hidden&&!frames.size);
 console.log('PASS: live background and specimen pixels share the exact canvas; stationary boxes follow live frames; mapping off, reduced-motion and hidden-page behavior.');
 shell.dataset.tab='player';
 mapping.update('art/20.webp',{...config,wallpaperVideo:'motion/20.mp4'});
 await new Promise(r=>setTimeout(r,200));
 render(14000);
 assert(fakeVideo.loop&&fakeVideo.muted&&fakeVideo.playsInline&&!fakeVideo.paused);
 assert(!motionCanvas.hidden);
 const v1=motionCanvas.toBuffer('image/png');
 const vc1=drawCalls.filter(c=>c[0]===motionCanvas).map(c=>c.slice(1));
 assert.equal(vc1.length,3);
 fakeVideo.getContext('2d').fillStyle='#b865da';fakeVideo.getContext('2d').fillRect(0,0,360,800);
 render(14100);
 assert(!v1.equals(motionCanvas.toBuffer('image/png')),'decoded video frame not drawn');
 assert.deepEqual(vc1,drawCalls.filter(c=>c[0]===motionCanvas).map(c=>c.slice(1)));
 // Model an Android WebView dropping its decoded frame during the native loop.
 fakeVideo.currentTime=7.95;render(14180);
 const lastFramePixels=motionCanvas.toBuffer('image/png');
 fakeVideo.readyState=1;fakeVideo.seeking=true;fakeVideo.currentTime=0;
 render(14250);
 assert(!motionCanvas.hidden&&frames.size,'loop gap must retain the live wallpaper and frame scheduler');
 assert(lastFramePixels.equals(motionCanvas.toBuffer('image/png')),'poster flashed during loop seek');
 assert.equal(drawCalls.filter(c=>c[0]===motionCanvas).length,3,'specimen must still read the retained live frame');
 fakeVideo.getContext('2d').fillStyle='#47c990';fakeVideo.getContext('2d').fillRect(0,0,360,800);
 fakeVideo.readyState=2;fakeVideo.seeking=false;fakeVideo.currentTime=.01;
 render(14300);
 assert(lastFramePixels.equals(motionCanvas.toBuffer('image/png')),'first restarted frame should begin from the previous visible frame');
 fakeVideo.currentTime=.15;render(14450);
 const mixed=motionCanvas.toBuffer('image/png');assert(!mixed.equals(lastFramePixels),'seam blend did not progress');
 fakeVideo.currentTime=.35;render(14700);
 const restart=motionCanvas.toBuffer('image/png');assert(!restart.equals(mixed),'seam blend did not settle');
 assert(!motionCanvas.hidden&&frames.size);
 assert.deepEqual(vc1,drawCalls.filter(c=>c[0]===motionCanvas).map(c=>c.slice(1)),'loop transition changed the locked specimen mapping');
 console.log('PASS: native loop-seek interruption retains wallpaper and crop frames, then gently blends into restarted decoder without flashing a still.');
 shell.dataset.tab='settings';mapping.layout();
 assert(fakeVideo.paused&&motionCanvas.hidden&&!frames.size,'decoder continued outside player');
 shell.dataset.tab='player';mapping.layout();assert(!fakeVideo.paused);
 reduced.matches=true;mapping.layout();render(14200);assert(fakeVideo.paused&&!frames.size);
 reduced.matches=false;mapping.layout();
 const old=fakeVideo;
 mapping.update('art/8.webp',config);assert(old.paused);
 console.log('PASS: silent video loops, exact video-to-specimen crop registration, locked samples, pausing, reduced-motion and release on artwork change.');
}
main().catch(e=>{console.error(e);process.exit(1)});
