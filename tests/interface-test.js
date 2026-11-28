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
let map=new Map(),floatConfig,currentSpecimen,custom='[]',timers=new Map(),nextTimer=0;
const document={getElementById:k=>ids[k]||null,createElement:t=>new Element(t),querySelectorAll:q=>q==='.page'?['player','playlists','settings'].map(k=>ids[k]):[],addEventListener(){},fonts:{add(){}}};
const Native={customFonts:()=>custom,customArt:()=>'[]',library:()=>'[]',folders:()=>'[]',state:()=>'{}',telegram:()=>'{}',floatPlayer:j=>floatConfig=JSON.parse(j)};
const ctx=vm.createContext({document,window:{Native,Specimen:{update(url,config){currentSpecimen={url,config}},layout(){},regenerate(){}}},localStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},setInterval(){},setTimeout(fn){let id=++nextTimer;timers.set(id,fn);return id},clearTimeout(id){timers.delete(id)},console,FontFace:class{load(){return Promise.resolve()}}});
vm.runInContext(fs.readFileSync('app/src/main/assets/app.js','utf8'),ctx);
const run=code=>vm.runInContext(code,ctx);
const descendants=e=>[e,...e.children.flatMap(descendants)];const cards=(id,cls)=>descendants(ids[id]).filter(e=>e.className.split(' ').includes(cls));
run("settings.last='layout';show('settings')");
assert.equal(cards('settingsPane','theme-card').length,8);
for(let i=0;i<8;i++){cards('settingsPane','theme-card')[i].onclick();assert.equal(run("settings.theme"),Object.keys(run('themeSpecs'))[i]);}
run("settings.theme='phosphor';settings.last='type';renderSettings();selectFont('title')");
assert(ids.dialog.open);cards('dialogBody','font-option')[4].onclick();
assert.equal(run("settings.titleFont"),'iso'); assert.equal(run("settings.artistFont"),'skin');
run("selectFont('artist')");cards('dialogBody','font-option')[5].onclick();
assert.equal(run("settings.artistFont"),'phosphor');assert.equal(run("settings.titleFont"),'iso');
run("selectFont('heading')");cards('dialogBody','font-option')[2].onclick();assert.equal(run("settings.headingFont"),'dry');
run("settings.last='look';renderSettings();selectMotion()");assert.equal(cards('dialogBody','motion-option').length,3);cards('dialogBody','motion-option')[2].onclick();assert.equal(run('settings.mapMotion'),'dynamic');assert.equal(ids.dialog.open,false);
run("settings.last='layout';renderSettings();selectFloating()");assert.equal(cards('dialogBody','choice-card').length,3);cards('dialogBody','choice-card')[2].onclick();run('floatPlayer()');assert.equal(floatConfig.theme,'phosphor');assert.equal(floatConfig.style,'pocket');assert(floatConfig.titleFont.includes('ISO-Optical'));assert(floatConfig.artistFont.includes('Phosphor'));assert(floatConfig.headingFont.includes('Dry'));
custom='[{"id":"f-123.ttf","name":"Test specimen"}]';run('syncCustomFonts()');assert.equal(run("typography['f-123.ttf'].name"),'Test specimen');run("settings.titleFont='f-123.ttf';persist();floatPlayer()");assert.equal(floatConfig.titleFont,'user-font/f-123.ttf'); assert.equal(JSON.parse(map.get('settings')).themeType.phosphor.titleFont,'f-123.ttf');
console.log('PASS: eight skin choices; independent typography and persistence; motion/floating popups; native floating config; dynamic custom font registration.');

const bank=()=>Array.from(run('rotationList()'));
run("settings.theme='phosphor';settings.last='look';setVisualMode('skin')");
assert.deepEqual(bank(),[11]);
assert.equal(cards('settingsPane','skin-required').length,1);
assert.equal(cards('settingsPane','art-choice').length,19);
run("toggleArtwork(11)");assert.deepEqual(bank(),[11]);
run("toggleArtwork(8);toggleArtwork(9)");assert.deepEqual(bank(),[11,8,9]);
assert.equal(run('currentArtwork()'),9);
run('advanceArtwork()');assert.equal(run('currentArtwork()'),11);
run('advanceArtwork()');assert.equal(run('currentArtwork()'),8);
run('floatPlayer()');assert.equal(floatConfig.art,8);
run("setVisualMode('all')");assert.equal(bank().length,18);
run("toggleArtwork(8)");assert.equal(bank().length,17);assert(!bank().includes(8));assert(bank().includes(11));
run("settings.theme='botanical';setVisualMode('skin')");assert.deepEqual(bank(),[9]);
run("toggleArtwork(10);settings.theme='phosphor'");assert.equal(bank().length,17);
run("settings.theme='botanical'");assert.deepEqual(bank(),[9,10]);
run("customArts=['u-test.webp'];toggleArtwork('u-test.webp')");assert(bank().includes('u-test.webp'));
run("removeArtworkFromPools('u-test.webp')");assert.deepEqual(bank(),[9,10]);assert.equal(run('currentArtwork()'),9);
run("settings.theme='tube';setVisualMode('skin')");
assert.deepEqual(bank(),[8]);
assert.equal(JSON.parse(map.get('settings')).visualPools.phosphor.selected.includes(11),true);
run("let testSlider=node('input');testSlider.min=1;testSlider.max=4;testSlider.value=3;updateRangeGlow(testSlider)");
assert(Math.abs(parseFloat(run("testSlider.style['--range-fill']"))-66.66667)<.0001);
console.log('PASS: glowing slider fill, independent visual banks, all/subset rotation, pinned original, wraparound, custom deletion, persistence and floating artwork.');

run("settings.theme='closure';settings.last='look';settings.titleFont='skin';settings.artistFont='skin';setVisualMode('skin');floatPlayer()");
assert.deepEqual(bank(),[12]);assert.equal(run("roleFont('title')"),'projection');assert.equal(run("roleFont('artist')"),'vellum');assert.equal(floatConfig.art,'12');assert.equal(floatConfig.theme,'closure');assert.equal(ids.shell.dataset.titleType,'projection');
run("settings.titleFont='projection';persist()");assert.equal(ids.shell.dataset.titleType,'projection');assert.equal(run("typography.projection.family"),'PhosphorMatrix');
run("selectFont('artist')");assert(!cards('dialogBody','font-option').some(card=>descendants(card).some(x=>x.textContent==='Flux / Projection')));
console.log('PASS: Hermetic Closure curated wallpaper, Flux Projection title and Vellum artist defaults, persistent pinned selection, and native floating palette routing.');

run("settings.theme='botanical';settings.titleFont='skin';setVisualMode('skin')");assert.equal(run("roleFont('title')"),'faded');
run("toggleArtwork(13);floatPlayer()");assert.deepEqual(bank(),[9,13]);assert.equal(run("artworkUrl(13)"),'art/9.webp');assert.equal(floatConfig.art,'9');
run("settings.theme='closure';setVisualMode('skin');toggleArtwork(14);floatPlayer()");assert.deepEqual(bank(),[12,14]);assert.equal(floatConfig.art,'12');
console.log('PASS: Botanical Voucher Faded Veilwriter default and optional living art selection with native poster fallback.');

run("tracks=[{id:'a',title:'Medallo',artist:'Blessd'},{id:'b',title:'TENGO FE',artist:'Feid'},{id:'c',title:'Desesperados',artist:'Rauw Alejandro'}];playlists=[{id:'p',name:'Test',ids:['a']}];chooseSongs(playlists[0])");
assert.equal(ids.dialog.dataset.kind,'song-picker');
assert.equal(cards('dialogBody','select-song').length,3);
assert.equal(cards('dialogBody','select-song')[0].children[0].checked,true);
assert.equal(cards('dialogBody','select-song')[0].children[1].children[0].textContent,'Medallo');
const pickerCheck=cards('dialogBody','select-song')[1].children[0];pickerCheck.checked=true;pickerCheck.onchange();
const pickerSearch=cards('dialogBody','search')[0];pickerSearch.value='Rauw';pickerSearch.oninput();
assert.equal(cards('dialogBody','select-song').length,1);
const lastCheck=cards('dialogBody','select-song')[0].children[0];lastCheck.checked=true;lastCheck.onchange();
assert.equal(ids.dialogFooter.children[0].textContent,'3 SELECTED');
ids.dialogFooter.children[1].onclick();
assert.deepEqual(Array.from(run('playlists[0].ids')),['a','b','c']);
run("editSong(tracks[0])");assert.equal(ids.dialog.dataset.kind,'standard');
run("close();settings.last='look';$('settingsPane').scrollTop=237;renderSettingsKeepPosition()");
assert.equal(ids.settingsPane.scrollTop,237);
const stylesheet=fs.readFileSync('app/src/main/assets/style.css','utf8');
assert(/\.archive>\.document\{[^}]*flex:1 1 0;[^}]*min-height:0;[^}]*overflow:hidden/.test(stylesheet));
assert(/#libraryPane,#settingsPane\{[^}]*min-height:0;[^}]*overflow-y:auto/.test(stylesheet));
assert(/\.select-song input\[type=checkbox\]\{appearance:none/.test(stylesheet));
assert(/\.select-song input\[type=checkbox\]:checked\{[^}]*--selection-halo/.test(stylesheet));
console.log('PASS: bounded archive/settings sheet, preserved inner scroll, skin-native multi-select, filtering without selection loss, and modal state reset.');

run("settings.theme='phosphor';setVisualMode('skin');toggleArtwork(20);floatPlayer()");
assert.deepEqual(bank(),[11,20]);
assert.equal(currentSpecimen.url,'art/20.webp');
assert.equal(currentSpecimen.config.wallpaperVideo,'motion/20.mp4');
assert.equal(currentSpecimen.config.ink,'#e2fff1');
assert.equal(ids.shell.dataset.artTone,'skin');
assert.equal(floatConfig.art,'20');
run("toggleArtwork(16);floatPlayer()");
assert.deepEqual(bank(),[11,16,20]);
assert.equal(currentSpecimen.config.wallpaperVideo,'motion/16.mp4');
assert.equal(floatConfig.art,'16');
run("toggleArtwork(16)");
assert.equal(currentSpecimen.config.wallpaperVideo,'');
assert.equal(ids.shell.dataset.artTone,'skin');
console.log('PASS: both built-in MP4 specimens, curated rotation, adaptive annotation contrast, and floating-player still fallback.');

run("settings.last='type';renderSettings();selectFont('mapping')");cards('dialogBody','font-option').find(c=>descendants(c).some(e=>e.textContent==='Veil Index')).onclick();assert.equal(run("settings.mappingFont"),'index');assert.notEqual(run("settings.mappingFont"),run("settings.headingFont"));
run("selectInk('mapping')");assert.equal(cards('dialogBody','ink-choice').length,Object.keys(run('inkPalette')).length);run("settings.mappingColor='#ffffff';persist()");assert.equal(currentSpecimen.config.ink,'#ffffff');
run("settings.last='layout';settings.theme='closure';renderSettings();saveThemeSlot(0);settings.theme='thermal';loadThemeSlot(0)");assert.equal(run("settings.theme"),'closure');assert.equal(run("themeSlots().length"),3);
run("generateAccession()");assert(/^\d{12}$/.test(ids.barcodeText.textContent));
run("settings.theme='thermal';setVisualMode('skin');toggleArtwork(17);floatPlayer()");assert.equal(currentSpecimen.config.wallpaperVideo,'motion/17.mp4');assert.equal(floatConfig.art,'17');
run("toggleArtwork(19);floatPlayer()");assert.equal(currentSpecimen.url,'art/19.webp');assert.equal(floatConfig.art,'19');assert.equal(currentSpecimen.config.wallpaperVideo,'');
console.log('PASS: separate specimen type and color, three saved forms, fixed twelve-digit stamp, organza video and vitrine still.');

// Capture the actual sequence, including cancellation on a rapid track skip.
timers.clear();
run("generateAccession()");
assert(/^\d{12}$/.test(ids.barcodeText.textContent));
assert(ids.barcodeText.className.includes('resolving'));
const seen=[], step=()=>{let pair=timers.entries().next().value;if(pair){timers.delete(pair[0]);pair[1]();return true}return false};
while(step()){seen.push(ids.barcodeText.textContent);assert(seen.length<60)}
const settled=ids.barcodeText.textContent;
assert.equal(seen.length,24);
assert(new Set(seen).size>10);
for(let i=0;i<seen.length;i++){const lock=Math.floor((i+1)/2);assert.equal(seen[i].slice(0,lock),settled.slice(0,lock))}
assert(ids.barcodeText.className.includes('stamp')&&!ids.barcodeText.className.includes('resolving'));
run("generateAccession()");step();run("generateAccession()");assert.equal(timers.size,1);
while(step()){} assert(/^\d{12}$/.test(ids.barcodeText.textContent));assert.equal(timers.size,0);
run("window.matchMedia=()=>({matches:true});generateAccession()");assert.equal(timers.size,0);assert(ids.barcodeText.className.includes('stamp'));
run("state.primaryStatus='permission';sub='import';show('playlists')");
assert(descendants(ids.libraryPane).some(e=>e.textContent==='ALLOW MUSIC ACCESS'));
run("state.primaryStatus='ready';renderLibrary()");
assert(descendants(ids.libraryPane).some(e=>e.textContent.includes('Automatic import')));
console.log('PASS: 12-digit decoding, stable locked positions, rapid skips, reduced motion, primary folder state and permission control.');

// Transmission wording replaces the legacy accession preference, including saved forms.
run("state.playing=false;settings.labelStyle='accession';updateTransmissionLabel()");
assert.equal(run("settings.labelStyle"),'transmission');
assert.equal(ids.labelName.textContent,'transmission / standby');
run("state.playing=true;updateTransmissionLabel()");
assert.equal(ids.labelName.textContent,'connected to ether');
assert(ids.labelName.className.includes('connected'));
run("settings.labelStyle='vitrine';state.playing=false;updateTransmissionLabel()");
assert.equal(ids.labelName.textContent,'vitrine');
run("settings.last='look';renderSettings()");
const rangeRows=cards('settingsPane','range-row');assert.equal(rangeRows.length,3);
for(const row of rangeRows){const control=descendants(row).find(e=>e.className==='range-control');const input=control.children[1];input.value=input.min;input.oninput();assert.equal(control.style['--range-fill'],'0%');input.value=input.max;input.oninput();assert.equal(control.style['--range-fill'],'100%')}
console.log('PASS: live transmission status, old preference migration, custom standby wording, native range inputs and visual fill across bounds.');

// Curated static/animated title defaults and independent ink channels.
run("settings.theme='phosphor';settings.titleFont='skin';settings.artistFont='skin';persist()");
assert.equal(run("roleFont('title')"),'phosphor');
run("selectFont('title')");assert(!cards('dialogBody','font-option').some(card=>descendants(card).some(x=>x.textContent==='Flux / Projection')));
run("selectFont('title','animated')");assert.equal(cards('dialogBody','font-option').length,2);cards('dialogBody','font-option')[1].onclick();assert.equal(run("roleFont('title')"),'projection');
run("settings.theme='closure';settings.titleFont='skin';persist();settings.last='ink';renderSettings()");
assert.equal(run("roleFont('title')"),'projection');assert.equal(run("roleFont('artist')"),'vellum');
run("settings.indexColor='#000000';settings.mappingColor='#ffffff';settings.textColor='#9fcfe1';persist();floatPlayer()");
assert.equal(run("roleColor('title')"),'#9fcfe1');assert.equal(run("roleColor('artist')"),'#9fcfe1');assert.equal(run("roleColor('heading')"),'#9fcfe1');assert.equal(run("roleColor('index')"),'#000000');assert.equal(currentSpecimen.config.ink,'#ffffff');assert.equal(floatConfig.indexColor,'#000000');
assert.equal(ids.shell.dataset.projectionInk,'#9fcfe1');
run("saveThemeSlot(1);settings.indexColor='skin';settings.mappingColor='skin';settings.textColor='skin';loadThemeSlot(1)");
assert.equal(run("roleColor('index')"),'#000000');assert.equal(run("roleColor('mapping')"),'#ffffff');assert.equal(run("roleColor('text')"),'#9fcfe1');
descendants(ids.settingsPane).find(e=>e.textContent==='RESTORE SKIN COLOURS').onclick();
assert.equal(run("roleColor('text')"),null);assert.equal(run("roleColor('mapping')"),null);assert.equal(run("roleColor('index')"),null);assert.equal(run("roleFont('title')"),'projection');
assert.equal(run("migratedInk({titleColor:'#ffffff',mappingColor:'#000000'}).textColor"),'#ffffff');
assert.equal(run("migratedInk({textColor:'skin',titleColor:'#ffffff'}).textColor"),'skin');
console.log('PASS: distinct static and animated title pickers, curated Flux/Vellum defaults, independent ink palette, saved forms and skin-only reset.');

// Each skin has a distinct palette, including saved forms, reset, and restart.
run("settings.theme='phosphor';settings.indexColor='#ddf5e7';settings.mappingColor='#ffffff';settings.textColor='#9fcfe1';persist()");
run("settings.theme='closure';settings.indexColor='#fff1ed';settings.mappingColor='#d6c9e5';settings.textColor='#e9dac6';persist()");
run("settings.theme='tube';persist()");
assert.equal(run("roleColor('index')"),null);assert.equal(run("roleColor('mapping')"),null);assert.equal(run("roleColor('text')"),null);
run("settings.theme='phosphor';persist();floatPlayer()");
assert.equal(run("roleColor('index')"),'#ddf5e7');assert.equal(run("roleColor('mapping')"),'#ffffff');assert.equal(run("roleColor('text')"),'#9fcfe1');
assert.equal(floatConfig.indexColor,'#ddf5e7');assert.equal(currentSpecimen.config.ink,'#ffffff');
run("settings.theme='closure';persist();settings.last='ink';renderSettings()");
assert.equal(run("roleColor('index')"),'#fff1ed');assert.equal(run("roleColor('mapping')"),'#d6c9e5');assert.equal(run("roleColor('text')"),'#e9dac6');
run("saveThemeSlot(2)");
descendants(ids.settingsPane).find(e=>e.textContent==='RESTORE SKIN COLOURS').onclick();
assert.equal(run("roleColor('index')"),null);assert.equal(run("roleColor('text')"),null);
run("settings.theme='phosphor';persist()");
assert.equal(run("roleColor('text')"),'#9fcfe1');assert.equal(run("roleColor('index')"),'#ddf5e7');
run("loadThemeSlot(2)");
assert.equal(run("settings.theme"),'closure');assert.equal(run("roleColor('text')"),'#e9dac6');
assert.equal(run("settings.themeInk.phosphor.textColor"),'#9fcfe1');
const stored=JSON.parse(map.get('settings'));
assert.equal(stored.themeInk.closure.textColor,'#e9dac6');assert.equal(stored.themeInk.phosphor.indexColor,'#ddf5e7');assert(!('indexColor' in stored));
assert.equal(run("themeInkFrom({theme:'closure',indexColor:'#ffffff',textColor:'#000000'}).closure.textColor"),'#000000');
assert.equal(run("themeInkFrom({theme:'closure',indexColor:'#ffffff',textColor:'#000000'}).phosphor"),undefined);
assert.deepEqual(JSON.parse(run("JSON.stringify(themeInkFrom(JSON.parse(JSON.stringify(settings))))")),stored.themeInk);
run("settings.theme='closure';settings.titleFont='skin';settings.fluxColor='gold';persist();floatPlayer();selectFluxColour()");
assert.equal(cards('dialogBody','ink-choice').length,6);
assert.equal(ids.shell.dataset.projectionInk,'#ffffd6');assert.equal(ids.shell.dataset.projectionHalo,'#f6ff90');assert.equal(floatConfig.titleColor,'#ffffd6');
const fluxChoices=cards('dialogBody','ink-choice');
fluxChoices[4].onclick();assert.equal(run("settings.fluxColor"),'lime');assert.equal(ids.shell.dataset.projectionInk,'#8dff37');assert.equal(ids.shell.dataset.projectionHalo,'#42ff00');
assert.equal(run("roleColor('text')"),'#e9dac6');
run("saveThemeSlot(2);settings.theme='phosphor';settings.fluxColor='red';persist();settings.theme='closure';persist()");
assert.equal(run("settings.fluxColor"),'lime');
run("settings.fluxColor='black';persist();loadThemeSlot(2)");
assert.equal(run("settings.fluxColor"),'lime');assert.equal(run("settings.themeInk.phosphor.fluxColor"),'red');
console.log('PASS: five independent Flux colours, with isolated per-skin persistence and personal forms.');
console.log('PASS: independent skin palettes switch, persist, reset, migrate and restore from personal forms without cross-skin leakage.');

// Mapping uses only the curated precision faces, including all skin defaults.
run("settings.last='type';settings.mappingFont='skin';renderSettings();selectFont('mapping')");
const mappingChoices=cards('dialogBody','font-option').map(c=>descendants(c).find(e=>e.className==='font-name').textContent);
assert.deepEqual(mappingChoices,['Skin default','Veil Index','ISO Optical / HYAL','FIELD.INDEX']);run('close()');
run("settings.theme='tube';settings.titleFont='skin';settings.artistFont='skin';settings.headingFont='skin';settings.mappingFont='skin';persist()");
assert.equal(run("roleFont('title')"),'field');assert.equal(run("roleFont('artist')"),'field');assert.equal(run("roleFont('heading')"),'index');assert.equal(run("roleFont('mapping')"),'index');
for(const t of Object.keys(run('themeSpecs'))){
 run("settings.theme="+JSON.stringify(t)+";settings.mappingFont='vellum';persist()");
 assert.equal(run('settings.mappingFont'),'skin');assert(run("mappingFonts.has(roleFont('mapping'))"));
}
run("settings.last='layout';renderSettings()");assert.equal(cards('settingsPane','theme-card').length,8);
run("settings.last='look';renderSettings()");assert.equal(cards('settingsPane','theme-card').length,0);assert.equal(cards('settingsPane','visual-library').length,1);assert.equal(cards('settingsPane','range-row').length,3);
console.log('PASS: mapping precision-font whitelist, saved override recovery, Tube Label defaults and skin picker only in Layout.');

// Removed layout migrates to Falling Petals; its glass still remains optional art.
run("settings.theme='vitrine';persist();setVisualMode('skin');floatPlayer()");
assert.equal(run('settings.theme'),'petals');
assert.deepEqual(bank(),[20]);assert.equal(currentSpecimen.config.wallpaperVideo,'motion/20.mp4');assert.equal(currentSpecimen.config.ink,'#ffffff');assert.equal(currentSpecimen.config.glow,'');assert.equal(floatConfig.theme,'petals');assert.equal(floatConfig.art,'20');
assert(run('artworkList()').includes(19));
run("settings.theme='thermal';settings.visualPools.thermal={mode:'selected',selected:[8,15,18],current:18};persist()");
assert.deepEqual(bank(),[8]);assert.equal(run('currentArtwork()'),8);
assert(!run('artworkList()').includes(15)&&!run('artworkList()').includes(18));
assert.deepEqual(Array.from(run('Object.values(themes)')),['HYAL','Console','Tube label','Organza','Instrument','Membrane','Closure','Falling Petals']);
console.log('PASS: retired Etched Glass layout falls back to Falling Petals; optional still survives; clean live footage and no specimen glow.');

// All four roles, including living Flux, follow their own layout and saved forms.
run("settings.theme='thermal';settings.titleFont='projection';settings.artistFont='vellum';settings.headingFont='index';settings.mappingFont='iso';persist()");
run("settings.theme='tube';persist();floatPlayer()");
assert.equal(run("roleFont('title')"),'field');assert.equal(ids.shell.dataset.titleType,'field');assert.equal(run("roleFont('artist')"),'field');
run("settings.theme='thermal';persist();floatPlayer()");
assert.equal(run("roleFont('title')"),'projection');assert.equal(ids.shell.dataset.titleType,'projection');assert.equal(run("roleFont('artist')"),'vellum');assert.equal(run("roleFont('heading')"),'index');assert.equal(run("roleFont('mapping')"),'iso');
assert(floatConfig.titleFont.includes('Phosphor-Matrix'));
run("saveThemeSlot(0);settings.titleFont='skin';settings.artistFont='skin';settings.headingFont='skin';settings.mappingFont='skin';persist();settings.theme='tube';loadThemeSlot(0)");
assert.equal(run("settings.theme"),'thermal');assert.equal(run("roleFont('title')"),'projection');
run("settings.last='type';renderSettings()");
descendants(ids.settingsPane).find(e=>e.textContent==='RESTORE SKIN TYPOGRAPHY').onclick();
assert.equal(run("roleFont('title')"),'faded');assert.equal(run("settings.themeType.tube.titleFont"),'skin');
run("settings.theme='closure';persist()");
assert.equal(run("roleFont('title')"),'projection'); // deliberate design default
const oldType=run("themeTypeFrom({theme:'tube',titleFont:'projection',artistFont:'vellum',headingFont:'index',mappingFont:'iso'})");
assert.equal(oldType.tube.titleFont,'projection');assert.equal(oldType.closure,undefined);
assert(!('titleFont' in JSON.parse(map.get('settings'))));
assert.deepEqual(JSON.parse(run("JSON.stringify(themeTypeFrom(JSON.parse(JSON.stringify(settings))))")),JSON.parse(map.get('settings')).themeType);
console.log('PASS: all four font roles and living type persist per layout; legacy font migration, independent reset, custom forms and restart.');
