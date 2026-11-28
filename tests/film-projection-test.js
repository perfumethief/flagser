const fs=require('fs'),vm=require('vm'),assert=require('assert');
let frames=new Map(),counter=0,arcs=[],fills=[],mediaChanged,visibilityChanged;
const ctx={clearRect(){arcs=[]},drawImage(){},beginPath(){},arc(x,y,r){arcs.push([x,y,r])},fill(){fills.push(this.fillStyle)},setTransform(){},createRadialGradient(){return{addColorStop(){}}},fillRect(){}};
const bounds={left:20,top:100,width:300,height:42};
const container={getBoundingClientRect:()=>bounds,classList:{add(){},remove(){}}};
const title={textContent:'veilradio.',firstChild:{},parentElement:container,getBoundingClientRect:()=>bounds,closest:()=>({getBoundingClientRect:()=>({left:5,top:55,width:330,height:180})})};
const canvas={hidden:true,style:{},getContext:()=>ctx};
const shell={dataset:{theme:'closure',titleType:'projection',tab:'player'},classList:{contains:()=>false}};
const ids={shell,title,filmProjection:canvas};let start=0;
const document={hidden:false,getElementById:k=>ids[k],createElement:()=>({getContext:()=>ctx}),addEventListener:(name,fn)=>visibilityChanged=fn,createRange:()=>({setStart(n,v){start=v},setEnd(){},getBoundingClientRect:()=>({left:bounds.left+start*21.6,top:bounds.top,width:21.6,height:40})}),fonts:{check:()=>true,ready:Promise.resolve()}};
const reduced={matches:false,addEventListener(n,fn){mediaChanged=fn}};
const window={matchMedia:()=>reduced,devicePixelRatio:2,addEventListener(){}};
const code=fs.readFileSync('app/src/main/assets/film-projection.js','utf8');
const glyphs=JSON.parse(code.match(/const glyphs=(.*?);\n/)[1]);const total=[...title.textContent].reduce((a,c)=>a+glyphs[c].length,0);
vm.runInNewContext(code,{document,window,Image:class{},ResizeObserver:class{observe(){}},getComputedStyle:()=>({fontSize:'36px',lineHeight:'42px'}),requestAnimationFrame:fn=>{frames.set(++counter,fn);return counter},cancelAnimationFrame:i=>frames.delete(i),performance:{now:()=>100},console});
window.FilmProjection.sync();
assert.equal(canvas.hidden,false);assert.equal(arcs.length,total);assert.equal(frames.size,1);
let old=arcs.map(a=>a.slice());let [id,fn]=[...frames][0];frames.delete(id);fn(200);assert.equal(arcs.length,old.length);
assert(arcs.some((p,i)=>p[0]!==old[i][0]));assert(arcs.every((p,i)=>Math.abs(p[0]-old[i][0])<1&&Math.abs(p[1]-old[i][1])<1),'subpixel motion only');
for(const [variant,core] of [['gold','#fff0a7'],['black','#000000'],['white','#ffffff'],['lime','#baff75'],['red','#ff645b']]){
 shell.dataset.fluxColor=variant;shell.dataset.projectionInk=core;fills=[];window.FilmProjection.sync();
 assert.equal(arcs.length,total);assert(fills.every(c=>c===core),'Flux cores match '+variant);
}
reduced.matches=true;mediaChanged();assert.equal(frames.size,0);assert(!canvas.hidden);assert.equal(arcs.length,total);
shell.dataset.tab='settings';window.FilmProjection.sync();assert(canvas.hidden);assert.equal(frames.size,0);
shell.dataset.tab='player';title.textContent='漢字';window.FilmProjection.sync();assert(canvas.hidden);
title.textContent='veilradio.';shell.dataset.titleType='optical';window.FilmProjection.sync();assert(canvas.hidden);
console.log('PASS: exact Flux glyph emitters, subpixel refraction, reduced motion, hidden-tab shutdown and other-font/unsupported-script fallback.');
