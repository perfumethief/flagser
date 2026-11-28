const fs=require('fs'),vm=require('vm'),assert=require('assert');
class Element{
 constructor(tag='div',id=''){this.id=id;this.tagName=tag;this.className='';this.children=[];this.value='';this.dataset={};this.textContent='';this.open=false;this.style={setProperty:(key,value)=>this.style[key]=value};this.classList={toggle:(cls,on)=>{let a=new Set(this.className.split(' ').filter(Boolean));on?a.add(cls):a.delete(cls);this.className=[...a].join(' ')},add:cls=>this.classList.toggle(cls,true),remove:cls=>this.classList.toggle(cls,false)};}
 append(...a){this.children.push(...a)}
 replaceChildren(...a){this.children=a}
 setAttribute(k,v){this[k]=v}
 addEventListener(){}
 showModal(){this.open=true}
 close(){this.open=false}
}
const ids=Object.fromEntries([...fs.readFileSync('app/src/main/assets/index.html','utf8').matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element('div',m[1])]));
let map=new Map(),floatConfig,custom='[]';
const document={getElementById:k=>ids[k]||null,createElement:t=>new Element(t),querySelectorAll:q=>q==='.page'?['player','playlists','settings'].map(k=>ids[k]):[],addEventListener(){},fonts:{add(){}}};
const Native={customFonts:()=>custom,customArt:()=>'[]',library:()=>'[]',folders:()=>'[]',state:()=>'{}',telegram:()=>'{}',floatPlayer:j=>floatConfig=JSON.parse(j)};
const ctx=vm.createContext({document,window:{Native,Specimen:{update(){},layout(){},regenerate(){}}},localStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},setInterval(){},setTimeout(){},clearTimeout(){},console,FontFace:class{load(){return Promise.resolve()}}});
vm.runInContext(fs.readFileSync('app/src/main/assets/app.js','utf8'),ctx);
const run=code=>vm.runInContext(code,ctx);
const descendants=e=>[e,...e.children.flatMap(descendants)];const cards=(id,cls)=>descendants(ids[id]).filter(e=>e.className.split(' ').includes(cls));
run("settings.last='layout';show('settings')");
assert.equal(cards('settingsPane','theme-card').length,6);
for(let i=0;i<6;i++){cards('settingsPane','theme-card')[i].onclick();assert.equal(run("settings.theme"),Object.keys(run('themeSpecs'))[i]);}
run("settings.last='type';renderSettings();selectFont('title')");
assert(ids.dialog.open);cards('dialogBody','font-option')[4].onclick();
assert.equal(run("settings.titleFont"),'iso'); assert.equal(run("settings.artistFont"),'skin');
run("selectFont('artist')");cards('dialogBody','font-option')[5].onclick();
assert.equal(run("settings.artistFont"),'phosphor');assert.equal(run("settings.titleFont"),'iso');
run("selectFont('heading')");cards('dialogBody','font-option')[2].onclick();assert.equal(run("settings.headingFont"),'dry');
run("settings.last='look';renderSettings();selectMotion()");assert.equal(cards('dialogBody','motion-option').length,3);cards('dialogBody','motion-option')[2].onclick();assert.equal(run('settings.mapMotion'),'dynamic');assert.equal(ids.dialog.open,false);
run("settings.last='layout';renderSettings();selectFloating()");assert.equal(cards('dialogBody','choice-card').length,3);cards('dialogBody','choice-card')[2].onclick();run('floatPlayer()');assert.equal(floatConfig.theme,'phosphor');assert.equal(floatConfig.style,'pocket');assert(floatConfig.titleFont.includes('ISO-Optical'));assert(floatConfig.artistFont.includes('Phosphor'));assert(floatConfig.headingFont.includes('Dry'));
custom='[{"id":"f-123.ttf","name":"Test specimen"}]';run('syncCustomFonts()');assert.equal(run("typography['f-123.ttf'].name"),'Test specimen');run("settings.titleFont='f-123.ttf';persist();floatPlayer()");assert.equal(floatConfig.titleFont,'user-font/f-123.ttf'); assert.equal(JSON.parse(map.get('settings')).titleFont,'f-123.ttf');
console.log('PASS: six skin choices; independent typography and persistence; motion/floating popups; native floating config; dynamic custom font registration.');
