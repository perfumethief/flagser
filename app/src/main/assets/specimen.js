/* Offline specimen mapping. Inset pixels are sampled from the live wallpaper,
   not drawn from a baked annotation image. Coordinates are normalized source positions. */
(() => {
 'use strict';
 const canvas=document.getElementById('specimen'), ctx=canvas.getContext('2d',{alpha:true});
 const shell=document.getElementById('shell'), panel=document.querySelector('.player-deck');
 let img=null, asset='', token=0, items=[], started=0, lastFrame=0, frame=0, config={}, seed=0;
 let width=0,height=0,dpr=1,cover={x:0,y:0,scale:1};
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const random=(s)=>()=>{s|=0;s=s+0x6D2B79F5|0;let x=Math.imul(s^s>>>15,1|s);x=x+Math.imul(x^x>>>7,61|x)^x;return ((x^x>>>14)>>>0)/4294967296};
 const visible=()=>config.enabled && shell.dataset.tab==='player' && !shell.classList.contains('compact-mode') && !document.hidden && img?.complete && img.naturalWidth;
 const clear=()=>{ctx.clearRect(0,0,width,height)};
 const ease=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};
 function resize(){
   width=shell.clientWidth;height=shell.clientHeight;dpr=Math.min(devicePixelRatio||1,2);
   canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
 }
 function layout(){
   cancelAnimationFrame(frame);frame=0;resize();clear();items=[];
   if(!visible())return;
   const base=shell.getBoundingClientRect(), deck=panel.getBoundingClientRect();
   const top=Math.max(100,document.querySelector('header').getBoundingClientRect().bottom-base.top+34), bottom=Math.min(height-100,deck.top-base.top-41);
   const free=bottom-top;
   if(free<90||width<180)return;
   const scale=Math.max(width/img.naturalWidth,height/img.naturalHeight);
   cover={x:(width-img.naturalWidth*scale)/2,y:(height-img.naturalHeight*scale)/2,scale};
   // Low-resolution analysis selects high-gradient details once per composition.
   const sample=document.createElement('canvas');sample.width=120;sample.height=Math.max(120,Math.round(120*height/width));
   const sctx=sample.getContext('2d',{willReadFrequently:true});
   sctx.drawImage(img,cover.x*sample.width/width,cover.y*sample.height/height,img.naturalWidth*scale*sample.width/width,img.naturalHeight*scale*sample.height/height);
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
   frame=0;if(!visible()){clear();return}
   const animate=config.motion!=='off'&&!reduce.matches, dynamic=config.motion==='dynamic';
   const fps=dynamic?30:20;
   if(animate&&now-lastFrame<1000/fps){frame=requestAnimationFrame(draw);return}
   lastFrame=now;clear();
   const t=(now-started)/1000, baseZoom=Number(config.zoom)||2.8, opacity=(Number(config.opacity)||0)/100;
   const ink=config.ink||(shell.dataset.theme==='terminal'?'#e2fff1':'#18392e');
   ctx.lineWidth=.65;ctx.font='10px '+(config.font||'Index')+', monospace';ctx.strokeStyle=ink;ctx.fillStyle=ink;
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
     const ix=Math.max(0,Math.min(img.naturalWidth-side,(r.xs-cover.x)/cover.scale-side/2));
     const iy=Math.max(0,Math.min(img.naturalHeight-side,(r.ys-cover.y)/cover.scale-side/2));
     ctx.globalAlpha=r.alpha;
     ctx.drawImage(img,ix,iy,side,side,r.x,r.y,r.side,r.side);
     ctx.strokeRect(r.x,r.y,r.side,r.side);
     ctx.textAlign='left';ctx.fillText('[ F_'+String(r.id).padStart(2,'0')+' / '+r.zoom.toFixed(1)+'x ]',r.x,r.y-5);
   }
   ctx.globalAlpha=1;
   if(animate)frame=requestAnimationFrame(draw);
 }
 function update(url,nextConfig){
   const before=JSON.stringify(config);config=Object.assign({},nextConfig);
   if(url!==asset){asset=url;const id=++token;img=new Image();const next=img;next.onload=()=>{if(id===token){seed=(Math.random()*2147483647)|0;layout()}};next.onerror=()=>{if(id===token){clear();items=[]}};next.src=url;clear();return}
   if(before!==JSON.stringify(config))layout();
 }
 function regenerate(){seed=(Math.random()*2147483647)|0;layout()}
 window.Specimen={update,regenerate,layout};
 new ResizeObserver(layout).observe(shell);new ResizeObserver(layout).observe(panel);
 document.addEventListener('visibilitychange',layout);
 reduce.addEventListener?.('change',layout);
})();
