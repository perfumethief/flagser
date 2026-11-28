const fs=require('fs'),vm=require('vm'),path=require('path');
const {createCanvas,Image,GlobalFonts}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'../app/src/main/assets');
const assert=require('assert');
GlobalFonts.registerFromPath(path.join(root,'fonts','Veil-Index-Regular.woff'),'Index');
const canvas=createCanvas(412,915), ctx=canvas.getContext('2d');
const box=(x,y,w,h)=>({left:x,top:y,width:w,height:h,right:x+w,bottom:y+h});
const shell={dataset:{tab:'player',theme:'thermal'},clientWidth:412,clientHeight:915,getBoundingClientRect:()=>box(0,0,412,915),classList:{contains:()=>false}};
const panel={getBoundingClientRect:()=>box(18,626,376,244)};
const header={getBoundingClientRect:()=>box(0,0,412,65)};
const frames=new Map();let frameId=0;
class LocalImage extends Image {
 set src(v){super.src=fs.readFileSync(path.join(root,v));}
}
const mctx=vm.createContext({console,Math,Number,String,JSON,performance:{now:()=>0},devicePixelRatio:1,Image:LocalImage,document:{getElementById:id=>id==='specimen'?canvas:shell,querySelector:q=>q==='header'?header:panel,createElement:()=>createCanvas(1,1),hidden:false,addEventListener(){}},window:{},matchMedia:()=>({matches:false,addEventListener(){}}),ResizeObserver:class{observe(){}},requestAnimationFrame:f=>{frames.set(++frameId,f);return frameId},cancelAnimationFrame:i=>frames.delete(i)});
vm.runInContext(fs.readFileSync(path.join(root,'specimen.js'),'utf8'),mctx);
const mapping=mctx.window.Specimen; const config={enabled:true,motion:'off',count:3,zoom:2.8,opacity:90};
const pixels=()=>ctx.getImageData(0,0,canvas.width,canvas.height).data;
function render(){const pending=[...frames.values()];frames.clear();pending.forEach(f=>f(2000));}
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
}
main().catch(e=>{console.error(e);process.exit(1)});
