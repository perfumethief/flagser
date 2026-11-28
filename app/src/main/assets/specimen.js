/* Offline specimen mapping. Inset pixels are sampled from the live wallpaper,
   not drawn from a baked annotation image. Coordinates are normalized source positions. */
(() => {
 'use strict';
 const canvas=document.getElementById('specimen'), ctx=canvas.getContext('2d',{alpha:true});
 const shell=document.getElementById('shell'), panel=document.querySelector('.player-deck');
 const motionLayer=document.getElementById('artMotion'), motionCtx=motionLayer?.getContext?.('2d',{alpha:false});
 let video=null, videoAsset='', videoFailed=false;
 // Keep the last valid decoded frame through the WebView decoder's loop seek.
 let videoFramePainted=false,lastVideoTime=null,seamCanvas=null,seamStart=null;
 const seamSeconds=.24;
 let img=null, asset='', token=0, items=[], started=0, lastFrame=0, frame=0, config={}, seed=0;
 let width=0,height=0,dpr=1,cover={x:0,y:0,scale:1};
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const random=(s)=>()=>{s|=0;s=s+0x6D2B79F5|0;let x=Math.imul(s^s>>>15,1|s);x=x+Math.imul(x^x>>>7,61|x)^x;return ((x^x>>>14)>>>0)/4294967296};
 const playerVisible=()=>shell.dataset.tab==='player' && !shell.classList.contains('compact-mode') && !document.hidden && img?.complete && img.naturalWidth;
 const visible=()=>config.enabled && playerVisible();
 const wantsVideo=()=>!!(video && !videoFailed && playerVisible() && !reduce.matches);
 const living=()=>!!(motionCtx && playerVisible() && !reduce.matches &&
    (config.wallpaperMotion || wantsVideo()));
 // A muted local video decoder is used only while its artwork is visible.
 // The canvas remains the single source of truth for all magnified samples.
 function setVideo(url){
   if(url===videoAsset)return;
   if(video){video.onloadeddata=null;video.onerror=null;video.pause();video.removeAttribute('src');video.load()}
   video=null;videoAsset=url;videoFailed=false;hideMotion();
   if(!url)return;
   const v=document.createElement('video');video=v;
   v.muted=true;v.defaultMuted=true;v.loop=true;v.playsInline=true;v.preload='metadata';
   v.setAttribute('playsinline','');
   v.onloadeddata=()=>{if(video===v&&wantsVideo()&&!frame&&!videoFramePainted)layout()};
   v.onerror=()=>{if(video===v){videoFailed=true;hideMotion();layout()}};
   v.src=url;
 }
 function syncVideo(){
   if(!video)return;
   if(!wantsVideo()){if(!video.paused)video.pause();return}
   if(video.paused){try{video.play()?.catch(()=>{if(wantsVideo()){hideMotion()}})}catch(e){}}
 }
 function resetVideoFrame(){videoFramePainted=false;lastVideoTime=null;seamStart=null;seamCanvas=null}
 function hideMotion(){if(motionLayer)motionLayer.hidden=true;resetVideoFrame()}
 function sourceFrame(){return motionLayer&&!motionLayer.hidden&&motionCtx?{image:motionLayer,w:motionLayer.width,h:motionLayer.height}:{image:img,w:img.naturalWidth,h:img.naturalHeight}}
 function imageCover(s){const scale=Math.max(width/s.w,height/s.h);return {x:(width-s.w*scale)/2,y:(height-s.h*scale)/2,scale}}
 // The visible wallpaper and the crops share this exact rendered frame.
 function renderMotion(t){
   if(!living()){hideMotion();return}
   if(config.wallpaperVideo){
     // The video may momentarily report HAVE_METADATA or seeking at rollover.
     // Keep the exact displayed frame/crops instead of flashing the poster.
     if(!video||video.readyState<2||video.seeking)return;
     const w=video.videoWidth,h=video.videoHeight;
     if(!w||!h)return;
     const scale=Math.max(width/w,height/h),time=Number.isFinite(video.currentTime)?video.currentTime:0;
     if(videoFramePainted&&lastVideoTime!==null&&time<lastVideoTime-.25){
       // Softly resolve genuine end-to-start differences. The crop source stays
       // the composited wallpaper canvas, never an independently timed decoder.
       seamCanvas=document.createElement('canvas');seamCanvas.width=motionLayer.width;seamCanvas.height=motionLayer.height;
       seamCanvas.getContext('2d').drawImage(motionLayer,0,0);seamStart=t;
     }
     try{
       motionCtx.globalAlpha=1;
       motionCtx.drawImage(video,(width-w*scale)/2,(height-h*scale)/2,w*scale,h*scale);
       if(seamCanvas&&seamStart!==null){
         const progress=Math.min(1,Math.max(0,(t-seamStart)/seamSeconds));
         if(progress<1){motionCtx.globalAlpha=1-ease(progress);motionCtx.drawImage(seamCanvas,0,0,width,height);motionCtx.globalAlpha=1}
         else{seamCanvas=null;seamStart=null}
       }
       motionLayer.hidden=false;videoFramePainted=true;lastVideoTime=time;
     }catch(e){motionCtx.globalAlpha=1;/* retain the previous canvas on a decoder gap */}
     return
   }
   const film=config.wallpaperMotion==='film',zoom=1.035+(film?.012:.007)*(1+Math.sin(t*.42)),s=Math.max(width/img.naturalWidth,height/img.naturalHeight)*zoom;
   const ox=(width-img.naturalWidth*s)/2+(film?2.8:2)*Math.sin(t*.45),oy=(height-img.naturalHeight*s)/2+2*Math.cos(t*.31);
   // A continuous, slow optical distortion, with overlapping strips to prevent seams.
   motionCtx.clearRect(0,0,width,height);
   const step=8;
   for(let y=0;y<height;y+=step){
     const band=Math.min(step+1,height-y),p=y/height;
     const dx=(film?4.8:2.5)*Math.sin(p*9-t*.62)+1.0*Math.sin(p*17+t*.35);
     const dy=(film?1.7:1.1)*Math.sin(p*7+t*.43);
     motionCtx.drawImage(img,(-ox-dx)/s,(y-oy-dy)/s,width/s,band/s,0,y,width,band);
   }
   motionLayer.hidden=false;
 }
 const clear=()=>{ctx.clearRect(0,0,width,height)};
 const ease=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};
 function resize(){
   width=shell.clientWidth;height=shell.clientHeight;dpr=Math.min(devicePixelRatio||1,2);
   canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
   if(motionCtx){
     const md=Math.min(dpr,1.5),mw=Math.round(width*md),mh=Math.round(height*md);
     if(motionLayer.width!==mw||motionLayer.height!==mh){motionLayer.width=mw;motionLayer.height=mh;hideMotion()}
     motionCtx.setTransform(md,0,0,md,0,0);
   }
 }
 function layout(){
   cancelAnimationFrame(frame);frame=0;resize();clear();items=[];
   syncVideo();if(!playerVisible()){hideMotion();return}
   if(!living())hideMotion();
   started=performance.now();lastFrame=0;
   if(seamStart!==null){seamStart=0}
   if(living())renderMotion(0);
   if(!visible()){if(living())frame=requestAnimationFrame(draw);return}
   const base=shell.getBoundingClientRect(), deck=panel.getBoundingClientRect();
   const top=Math.max(100,document.querySelector('header').getBoundingClientRect().bottom-base.top+34), bottom=Math.min(height-100,deck.top-base.top-41);
   const free=bottom-top;
   if(free<90||width<180){if(living())frame=requestAnimationFrame(draw);return}
   const src=sourceFrame();cover=imageCover(src);const scale=cover.scale;
   // Low-resolution analysis selects high-gradient details once per composition.
   const sample=document.createElement('canvas');sample.width=120;sample.height=Math.max(120,Math.round(120*height/width));
   const sctx=sample.getContext('2d',{willReadFrequently:true});
   sctx.drawImage(src.image,cover.x*sample.width/width,cover.y*sample.height/height,src.w*scale*sample.width/width,src.h*scale*sample.height/height);
   const px=sctx.getImageData(0,0,sample.width,sample.height).data;
   const gray=(x,y)=>{const k=(y*sample.width+x)*4;return px[k]*.25+px[k+1]*.6+px[k+2]*.15};
   const num=Math.max(1,Math.min(4,Number(config.count)||3)), rng=random(seed||1);
   const size=Math.min(width*.29,free/(num>2?2.3:1.55),148);
   const slots=num===1?[[.5,.44]]:num===2?[[.23,.22],[.76,.72]]:num===3?[[.22,.18],[.77,.47],[.34,.81]]:[[.22,.17],[.77,.35],[.25,.68],[.77,.84]];
   const rects=slots.map(([cx,cy],i)=>{
     const side=size*(.89+rng()*.13);let x=Math.max(16,Math.min(width-side-16,cx*width-side/2+(rng()-.5)*9));let y=top+Math.max(8,Math.min(free-side-3,(free-side)*cy+(rng()-.5)*10));return {x,y,side};
   });
   for(const [i,r] of rects.entries()){
     let candidates=[];
     for(let gy=3;gy<sample.height-3;gy+=3)for(let gx=3;gx<sample.width-3;gx+=3){
       let x=gx*width/sample.width,y=gy*height/sample.height;
       if(y<top+12||y>bottom-12||x<25||x>width-25)continue;
       if(rects.some(q=>x>q.x-12&&x<q.x+q.side+12&&y>q.y-14&&y<q.y+q.side+13))continue;
       if(items.some(o=>Math.hypot(x-o.sx,y-o.sy)<size*.65))continue;
       const dx=gray(gx+1,gy)-gray(gx-1,gy),dy=gray(gx,gy+1)-gray(gx,gy-1);
       candidates.push({x,y,score:Math.hypot(dx,dy)*(.65+.7*rng())-Math.hypot(x-r.x-r.side/2,y-r.y-r.side/2)*.026});
     }
     candidates.sort((a,b)=>b.score-a.score);
     const choice=candidates[0]||{x:Math.min(width-25,Math.max(25,r.x+r.side/2)),y:Math.min(bottom-10,Math.max(top+10,r.y+r.side/2))};
     items.push({...r,sx:choice.x,sy:choice.y,phase:rng()*Math.PI*2,id:i+1});
   }
   started=performance.now();lastFrame=0;frame=requestAnimationFrame(draw);
 }
 function draw(now){
   frame=0;if(!playerVisible()){clear();hideMotion();syncVideo();return}
   const live=living(),animate=visible()&&config.motion!=='off'&&!reduce.matches,dynamic=config.motion==='dynamic';
   const fps=live?(config.wallpaperVideo?30:24):dynamic?30:20;
   if((animate||live)&&lastFrame&&now-lastFrame<1000/fps){frame=requestAnimationFrame(draw);return}
   lastFrame=now;clear();
   const t=(now-started)/1000;
   if(live)renderMotion(t);else hideMotion();
   if(!visible()){if(live)frame=requestAnimationFrame(draw);return}
   const src=sourceFrame();cover=imageCover(src);
   const baseZoom=Number(config.zoom)||2.8, opacity=(Number(config.opacity)||0)/100;
   const ink=config.ink||(shell.dataset.theme==='terminal'?'#e2fff1':'#18392e');
   ctx.lineWidth=.65;ctx.shadowColor=config.glow||'transparent';ctx.shadowBlur=config.glow?6:0;ctx.font='10px '+(config.font||'Index')+', monospace';ctx.strokeStyle=ink;ctx.fillStyle=ink;
   const states=items.map((r,i)=>{
     let wave=animate?Math.sin(t*(dynamic?.85:.35)+r.phase):0;
     let wave2=animate?Math.cos(t*(dynamic?.65:.27)+r.phase):0;
     return {...r,xs:r.sx+wave*(dynamic?8:3),ys:r.sy+wave2*(dynamic?7:3),zoom:Math.max(1.2,baseZoom+(i-1)*.22+wave*(dynamic?.25:.10)),alpha:opacity*(animate?ease((t-i*.35)/1.1):1)};
   });
   // Draw fine registration paths underneath the sampled frames.
   for(const r of states){
     ctx.globalAlpha=r.alpha*.78;
     const edge=r.xs>r.x+r.side/2?r.x+r.side:r.x, ey=r.y+r.side/2,bend=(edge+r.xs)/2;
     ctx.beginPath();ctx.moveTo(edge,ey);ctx.lineTo(bend,ey);ctx.lineTo(r.xs,r.ys);ctx.stroke();
     const k=4+(animate?Math.sin(t*1.2+r.phase)*.65:0);
     ctx.beginPath();ctx.moveTo(r.xs-k,r.ys);ctx.lineTo(r.xs+k,r.ys);ctx.moveTo(r.xs,r.ys-k);ctx.lineTo(r.xs,r.ys+k);ctx.stroke();
     ctx.strokeRect(r.xs-2,r.ys-2,4,4);
     const val=(r.xs/width).toFixed(3)+' / '+(r.ys/height).toFixed(3);
     ctx.textAlign=r.xs>width*.62?'right':'left';ctx.fillText(val,r.xs+(r.xs>width*.62?-7:7),r.ys+(r.id%2===0?15:-7));
   }
   for(const r of states){
     const side=r.side/(cover.scale*r.zoom);
     const ix=Math.max(0,Math.min(src.w-side,(r.xs-cover.x)/cover.scale-side/2));
     const iy=Math.max(0,Math.min(src.h-side,(r.ys-cover.y)/cover.scale-side/2));
     ctx.globalAlpha=r.alpha;
     ctx.shadowBlur=0;ctx.drawImage(src.image,ix,iy,side,side,r.x,r.y,r.side,r.side);ctx.shadowBlur=config.glow?6:0;
     ctx.strokeRect(r.x,r.y,r.side,r.side);
     ctx.textAlign='left';ctx.fillText('[ F_'+String(r.id).padStart(2,'0')+' / '+r.zoom.toFixed(1)+'x ]',r.x,r.y-5);
   }
   ctx.globalAlpha=1;ctx.shadowBlur=0;
   if(animate||live)frame=requestAnimationFrame(draw);
 }
 function update(url,nextConfig){
   const before=JSON.stringify(config);config=Object.assign({},nextConfig);setVideo(config.wallpaperVideo||'');
   if(url!==asset){hideMotion();cancelAnimationFrame(frame);frame=0;asset=url;const id=++token;img=new Image();const next=img;next.onload=()=>{if(id===token){seed=(Math.random()*2147483647)|0;layout()}};next.onerror=()=>{if(id===token){clear();items=[]}};next.src=url;clear();return}
   if(before!==JSON.stringify(config))layout();
 }
 function regenerate(){seed=(Math.random()*2147483647)|0;layout()}
 window.Specimen={update,regenerate,layout};
 new ResizeObserver(layout).observe(shell);new ResizeObserver(layout).observe(panel);
 document.addEventListener('visibilitychange',layout);
 reduce.addEventListener?.('change',layout);
})();
