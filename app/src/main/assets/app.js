'use strict';
const $=s=>document.getElementById(s), shell=$('shell'), bridge=window.Native;
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}, save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const native=(fn,...args)=>{try{return bridge?.[fn](...args)}catch(e){console.warn(fn,e)}};
const parse=(str,fallback)=>{try{return JSON.parse(str)}catch{return fallback}};
const storedSettings=read('settings',{});
let settings=Object.assign({theme:'thermal',art:8,themeArt:{thermal:8,terminal:10},visualPools:{},mapEnabled:true,mapMotion:'subtle',mapCount:3,mapZoom:2.8,mapOpacity:78,last:'look',titleFont:'skin',artistFont:'skin',headingFont:'skin',mappingFont:'skin',themeInk:{},themeType:{},customThemes:[null,null,null],labelStyle:'transmission',linkProvider:'spotify',floatingStyle:'strip',discord:'1575781282145632357'},storedSettings);
let customArts=[],previousArtList='',playlists=read('playlists',[]),tracks=[],state={},telegram={},folders=[],tab='player',sub='all',detail=null,query='',lastTrack='',previousLibrary='',previousFolders='',previousScan=false,seeking=false,toastTimer,previousPrimaryStatus="",barcodeTimer;
const themeSpecs={
 thermal:{name:'HYAL',art:8,plate:'HYAL / 01',title:'faded',artist:'dry',heading:'faded',mapping:'index',dark:false,ink:'#26372d',paper:'#f4f2e0'},
 terminal:{name:'Console',art:10,plate:'CONSOLE / 02',title:'faded',artist:'dry',heading:'faded',mapping:'index',dark:true,ink:'#ddf5e7',paper:'#071e1b'},
 tube:{name:'Tube label',art:8,plate:'TUBE LABEL / 03',title:'field',artist:'field',heading:'index',mapping:'index',dark:false,ink:'#18382b',paper:'#f6f3e2'},
 botanical:{name:'Organza',art:9,plate:'ORGANZA / 04',title:'faded',artist:'dry',heading:'optical',mapping:'index',dark:false,ink:'#353241',paper:'#f0e8ee'},
 instrument:{name:'Instrument',art:10,plate:'INSTRUMENT / 05',title:'iso',artist:'index',heading:'iso',mapping:'iso',dark:true,ink:'#e5f0e9',paper:'#132d30'},
 phosphor:{name:'Membrane',art:11,plate:'MEMBRANE / 06',title:'phosphor',artist:'index',heading:'iso',mapping:'iso',dark:true,ink:'#c9fff0',paper:'#061b17'},
 closure:{name:'Closure',art:12,plate:'CLOSURE / 07',title:'projection',artist:'vellum',heading:'field',mapping:'field',dark:true,ink:'#fff1ed',paper:'#413035'},
 petals:{name:'Falling Petals',art:20,plate:'PETALS / 09',title:'vellum',artist:'faded',heading:'field',mapping:'index',dark:true,ink:'#ffffff',paper:'#49445a',mappingInk:'#ffffff',mappingGlow:''}
};
const validTheme=id=>Object.prototype.hasOwnProperty.call(themeSpecs,id);
const resolveTheme=id=>validTheme(id)?id:id==='vitrine'?'petals':'thermal';
settings.theme=resolveTheme(settings.theme);
const themes=Object.fromEntries(Object.entries(themeSpecs).map(([k,v])=>[k,v.name]));
const typography={
 skin:{name:'Skin default',family:null,file:null,desc:'The typeface curated for this visual family'},
 faded:{name:'Faded Veilwriter',family:'Veilwriter',file:'fonts/Veilwriter-Faded.ttf',desc:'Soft, weathered thermal impression'},
 dry:{name:'Dry Veilwriter',family:'VeilwriterDry',file:'fonts/Veilwriter-Dry.ttf',desc:'Clean archive typewriter'},
 index:{name:'Veil Index',family:'Index',file:'fonts/Veil-Index-Regular.otf',desc:'Precision specimen annotations'},
 iso:{name:'ISO Optical / HYAL',family:'ISOOptical',file:'fonts/Veilradio-ISO-Optical.otf',desc:'Precision-engineering letterforms'},
 phosphor:{name:'Flux / Phosphor Matrix',family:'PhosphorMatrix',file:'fonts/Veilradio-Phosphor-Matrix.otf',desc:'Luminous vector dot matrix'},
 optical:{name:'Optical Serif',family:'Optical',file:'Optical.otf',desc:'The original delicate editorial serif'},
 wire:{name:'Wire Veil',family:'WireVeil',file:'fonts/WireVeil-Regular.otf',desc:'Fluid technological letterforms'},
 aqua:{name:'Aqua Cell',family:'AquaCell',file:'fonts/AquaCell-Regular.otf',desc:'Liquid, cellular forms'},
 field:{name:'FIELD.INDEX',family:'FieldIndex',file:'fonts/Veilradio-FieldIndex-Regular.otf',desc:'Early-web scientific classification'},
 vellum:{name:'VELLUM',family:'Vellum',file:'fonts/Veilradio-Vellum-Italic.otf',desc:'Botanical taxonomy / italic'},
 lumen:{name:'LUMEN',family:'Lumen',file:'fonts/Veilradio-Lumen-Regular.otf',desc:'Optical scanner display'},
 projection:{name:'Flux / Projection',family:'PhosphorMatrix',file:'fonts/Veilradio-Phosphor-Matrix.otf',desc:'Individual illuminated dots / subtle optical motion',titleOnly:true}
};
let previousFonts='';
function syncCustomFonts(){
 const raw=native('customFonts')||'[]';if(raw===previousFonts)return false;previousFonts=raw;
 for(const f of parse(raw,[])){
  if(!f||typeof f.id!=='string'||!/^f-[a-z0-9-]+\.(otf|ttf)$/.test(f.id)||typeof f.name!=='string'||typography[f.id])continue;
  const family='Imported'+f.id.replace(/[^a-z0-9]/gi,'');let file='user-font/'+f.id;
  typography[f.id]={name:f.name,family,file,desc:'Imported type specimen'};
  try{const face=new FontFace(family,'url("/'+file+'")');document.fonts.add(face);face.load().then(()=>{window.Specimen.layout()}).catch(()=>{})}catch(e){}
 }
 return true;
}
const roleKey={title:'titleFont',artist:'artistFont',heading:'headingFont',mapping:'mappingFont'};
const roleLabel={title:'Song title',artist:'Artist',heading:'Headings',mapping:'Specimen mapping'};
const activeTheme=()=>themeSpecs[settings.theme]||themeSpecs.thermal;
const mappingFonts=new Set(['index','iso','field']);
const mappingAllowed=id=>id==='skin'||mappingFonts.has(id);
function validType(role,id){
 if(id==='skin')return true;
 if(role==='mapping')return mappingFonts.has(id);
 if(typeof id!=='string')return false;
 const font=Object.prototype.hasOwnProperty.call(typography,id)?typography[id]:null;
 return font?!!font.family&&(!font.titleOnly||role==='title'):/^f-[a-z0-9-]+\.(otf|ttf)$/.test(id);
}
function migratedType(old={}){
 return Object.fromEntries(Object.entries(roleKey).map(([role,key])=>[key,validType(role,old[key])?old[key]:'skin']));
}
function themeTypeFrom(old){
 const bank={};
 if(old.themeType&&typeof old.themeType==='object'&&!Array.isArray(old.themeType)){
  for(const key of Object.keys(themeSpecs))if(old.themeType[key]&&typeof old.themeType[key]==='object')bank[key]=migratedType(old.themeType[key]);
 }else if(validTheme(old.theme)||!old.theme){
  // Pre-bank versions can only identify the last active layout. Import the
  // legacy font overrides into that layout, never every other skin.
  bank[resolveTheme(old.theme)]=migratedType(old);
 }
 return bank;
}
settings.themeType=themeTypeFrom(storedSettings);
function skinType(){
 const key=resolveTheme(settings.theme);
 if(!settings.themeType[key])settings.themeType[key]=migratedType();
 return settings.themeType[key];
}
for(const [role,key] of Object.entries(roleKey)){
 Object.defineProperty(settings,key,{enumerable:false,configurable:true,get:()=>skinType()[key],set:value=>{skinType()[key]=validType(role,value)?value:'skin'}});
}
function normaliseMappingFont(){if(!mappingAllowed(settings.mappingFont))settings.mappingFont='skin'}
const roleFont=role=>{
 const id=settings[roleKey[role]];
 return validType(role,id)&&typography[id]?.family?id:(activeTheme()[role]||activeTheme().heading);
};
const inkPalette={skin:'Skin default', '#ffffff':'Porcelain white','#000000':'Black','#26372d':'Mineral green','#ddf5e7':'Phosphor mint','#353241':'Iris ink','#e5f0e9':'Sea mist','#fff1ed':'Rose veil','#413035':'Membrane wine','#d6c9e5':'Lilac dew','#9fcfe1':'Icy blue','#e9dac6':'Vellum cream','#56666f':'Slate'};
const fluxPalette={skin:{name:'Skin default',core:null,halo:null},gold:{name:'Gold glow',core:'#ffffd6',halo:'#f6ff90'},black:{name:'Black',core:'#000000',halo:null},white:{name:'White',core:'#ffffff',halo:'#f0f5ff'},lime:{name:'Lime green glow',core:'#8dff37',halo:'#42ff00'},red:{name:'Red glow',core:'#ff645b',halo:'#ff2525'}};
const validFlux=id=>Object.prototype.hasOwnProperty.call(fluxPalette,id);
const fluxInk=()=>fluxPalette[settings.fluxColor]?.core||null;
const inkLabels={index:'Index / uppercase',mapping:'Specimen mapping',text:'Other typography'};
const inkKey=role=>role==='index'?'indexColor':role==='mapping'?'mappingColor':'textColor';
function migratedInk(old){
 const valid=c=>Object.prototype.hasOwnProperty.call(inkPalette,c);
 return {fluxColor:validFlux(old.fluxColor)?old.fluxColor:'skin',indexColor:valid(old.indexColor)?old.indexColor:'skin',mappingColor:valid(old.mappingColor)?old.mappingColor:'skin',textColor:valid(old.textColor)?old.textColor:([old.titleColor,old.artistColor,old.headingColor].find(c=>c!=='skin'&&valid(c))||'skin')};
}
// Each visual family holds its own independent ink palette. Legacy global colours
// are retained for the previously selected skin; untouched skins use their defaults.
const inkChannels=['indexColor','mappingColor','textColor','fluxColor'];
function themeInkFrom(old){
 const bank={};
 if(old.themeInk&&typeof old.themeInk==='object'&&!Array.isArray(old.themeInk)){
  for(const key of Object.keys(themeSpecs)){
   if(old.themeInk[key]&&typeof old.themeInk[key]==='object')bank[key]=migratedInk(old.themeInk[key]);
  }
 }else{
  const key=Object.prototype.hasOwnProperty.call(themeSpecs,old.theme)?old.theme:'thermal';
  bank[key]=migratedInk(old);
 }
 return bank;
}
settings.themeInk=themeInkFrom(storedSettings);
function skinInk(){
 const key=Object.prototype.hasOwnProperty.call(themeSpecs,settings.theme)?settings.theme:'thermal';
 if(!settings.themeInk[key])settings.themeInk[key]=migratedInk({});
 return settings.themeInk[key];
}
// Preserve the existing read/write vocabulary for the active skin and personal
// forms, but serialize only the underlying per-skin palettes.
for(const key of inkChannels){
 Object.defineProperty(settings,key,{enumerable:false,configurable:true,get:()=>skinInk()[key],set:value=>{skinInk()[key]=(key==='fluxColor'?validFlux(value):Object.prototype.hasOwnProperty.call(inkPalette,value))?value:'skin'}});
}
for(const legacy of ['titleColor','artistColor','headingColor'])delete settings[legacy];
const roleColor=role=>{const ink=settings[inkKey(role)];return Object.prototype.hasOwnProperty.call(inkPalette,ink)&&ink!=='skin'?ink:null};
const labelStyles={transmission:'transmission / standby',vitrine:'vitrine',matter:'living matter',embedded:'embedded signal',hermetic:'hermetic archive',fractured:'fractured signal'};
function normaliseLabelStyle(){if(!Object.prototype.hasOwnProperty.call(labelStyles,settings.labelStyle))settings.labelStyle='transmission'}
function updateTransmissionLabel(){
 normaliseLabelStyle();
 const wording=state.playing?'connected to ether':labelStyles[settings.labelStyle];
 const el=$('labelName');if(el.textContent!==wording)el.textContent=wording;
 el.classList.toggle('connected',!!state.playing);
}
function applyTypography(){
 for(const role of Object.keys(roleKey)){
  const f=typography[roleFont(role)];shell.style.setProperty('--'+role+'-font',f.family+', Index, sans-serif');shell.style.setProperty('--'+role+'-color',roleColor(role)||'var(--ink)');
 }
 for(const role of ['index','text']){
  shell.dataset[role+'Ink']=roleColor(role)?'custom':'skin';
  shell.style.setProperty('--'+role+'-color',roleColor(role)||'var(--ink)');
 }
 shell.dataset.projectionInk=fluxInk()||roleColor('text')||'skin';
 shell.dataset.fluxColor=settings.fluxColor;
 shell.dataset.projectionHalo=fluxPalette[settings.fluxColor]?.halo||'';
 shell.style.setProperty('--flux-core',fluxInk()||roleColor('text')||'var(--ink)');
 shell.style.setProperty('--flux-halo',fluxPalette[settings.fluxColor]?.halo||'transparent');
}
const artworkNames={1:'Iridescent veil',2:'Botanical plate',3:'Rose specimen',4:'Silken membrane',5:'Petal study',6:'Green dew',7:'Petal blur',8:'HYAL',9:'ENVELOPPE',10:'MIGRATIO',11:'VITREUM',12:'HERMETIC CLOSURE',13:'ENVELOPPE / LIVING',14:'CLOSURE / BREATHING',16:'TULIPA / CONDENSATION',17:'LEXICON / WOVEN MATTER',19:'VITRINE / ETCHED GLASS',20:'FALLING PETALS'};
const motionArt={13:{poster:9,mode:'iris'},14:{poster:12,mode:'film'},16:{poster:16,video:'motion/16.mp4',dark:true},17:{poster:17,video:'motion/17.mp4',dark:true},20:{poster:20,video:'motion/20.mp4'}};
const node=(tag,cls,txt)=>{let e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
function btn(label,fn,cls=''){const e=node('button',cls,label);e.type='button';e.onclick=fn;return e}
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2100)}
function persist(){settings.theme=resolveTheme(settings.theme);normaliseMappingFont();save('settings',settings);applySettings()}
function applySettings(){settings.theme=resolveTheme(settings.theme);shell.dataset.theme=settings.theme;shell.dataset.dark=String(activeTheme().dark);shell.dataset.float=settings.floatingStyle;shell.dataset.titleType=roleFont('title');
 $('registerPlate').textContent=activeTheme().plate;applyTypography();updateTransmissionLabel();applyArt();renderNav();window.FilmProjection?.sync()}
function artworkList(){return [8,9,10,11,12,13,14,16,17,19,20,1,2,3,4,5,6,7,...customArts]}
function artworkUrl(i){return typeof i==='number'?'art/'+(motionArt[i]?.poster||i)+'.webp':/^(u-[a-z0-9-]+\.webp)$/.test(i)?'/user-art/'+i:'art/8.webp'}
// Every visual family has its own bank. Its curated original is an immutable member.
function visualPool(theme=settings.theme){
 const base=themeSpecs[theme]?.art??8;
 if(!settings.visualPools||typeof settings.visualPools!=='object'||Array.isArray(settings.visualPools))settings.visualPools={};
 let pool=settings.visualPools[theme];
 if(!pool||typeof pool!=='object'){
  const legacy=theme===settings.theme?settings.art:settings.themeArt?.[theme];
  pool={mode:legacy===0?'all':'selected',selected:[base,...(legacy&&legacy!==base?[legacy]:[])],current:legacy||base};
  settings.visualPools[theme]=pool;
 }
 pool.mode=pool.mode==='all'?'all':'selected';
 const valid=i=>typeof i==='number'?Object.prototype.hasOwnProperty.call(artworkNames,i):typeof i==='string'&&/^u-[a-z0-9-]+\.webp$/.test(i);
 pool.selected=[...new Set([base,...(Array.isArray(pool.selected)?pool.selected.filter(valid):[])])];
 if(!valid(pool.current))pool.current=base;
 return pool;
}
function rotationList(theme=settings.theme){
 const pool=visualPool(theme),all=artworkList(),base=themeSpecs[theme]?.art??8;
 return [base,...all.filter(i=>i!==base&&(pool.mode==='all'||pool.selected.includes(i)))];
}
function currentArtwork(){
 const pool=visualPool(),list=rotationList();return list.includes(pool.current)?pool.current:list[0];
}
function advanceArtwork(){
 const pool=visualPool(),list=rotationList();if(list.length<2)return;
 pool.current=list[(list.indexOf(currentArtwork())+1)%list.length];save('settings',settings);applyArt();
}
function setVisualMode(mode){
 const pool=visualPool(),base=activeTheme().art;
 if(mode==='skin'){pool.mode='selected';pool.selected=[base];pool.current=base}
 else{pool.mode=mode==='all'?'all':'selected';if(!rotationList().includes(pool.current))pool.current=base}
 persist();renderSettingsKeepPosition();
}
function toggleArtwork(id){
 const pool=visualPool(),base=activeTheme().art;
 if(id===base){pool.current=base;persist();renderSettingsKeepPosition();return}
 if(!artworkList().includes(id))return;
 if(pool.mode==='all'){pool.selected=rotationList();pool.mode='selected'}
 if(pool.selected.includes(id)){
  pool.selected=pool.selected.filter(i=>i!==id);if(pool.current===id)pool.current=base;
 }else{pool.selected.push(id);pool.current=id}
 persist();renderSettingsKeepPosition();
}
function removeArtworkFromPools(id){
 for(const key of Object.keys(themeSpecs)){
  const pool=visualPool(key);pool.selected=pool.selected.filter(i=>i!==id);
  if(pool.current===id)pool.current=themeSpecs[key].art;
 }
 save('settings',settings);
}
function applyArt(){const i=currentArtwork(),url=artworkUrl(i),motion=motionArt[i];shell.dataset.artTone=motion?.dark?'dark':'skin';$('art').style.backgroundImage='url("'+url+'")';window.Specimen.update(url,{enabled:settings.mapEnabled,wallpaperMotion:motion?.mode||'',wallpaperVideo:motion?.video||'',motion:settings.mapMotion,count:settings.mapCount,zoom:settings.mapZoom,opacity:settings.mapOpacity,ink:roleColor('mapping')||(motion?.dark?'#d9eaff':activeTheme().mappingInk||(activeTheme().dark?'#e2fff1':activeTheme().ink)),glow:activeTheme().mappingGlow||'',theme:settings.theme,font:typography[roleFont('mapping')].family})}
function renderNav(){const names={player:'player',playlists:'archive',settings:'settings'};$('nav').replaceChildren(...Object.keys(names).map(t=>btn(names[t],()=>show(t),'nav-item'+(t===tab?' active':''))))}
function show(t){if(!$(t))return;tab=t;shell.dataset.tab=t;for(const p of document.querySelectorAll('.page'))p.hidden=p.id!==t;renderNav();if(t==='playlists')renderLibrary();if(t==='settings')renderSettings();window.Specimen.layout();window.FilmProjection?.sync()}
const secs=ms=>{let s=Math.floor(Math.max(0,ms||0)/1000);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
function current(){return tracks.find(t=>t.id===state.id)||{title:state.title||'your music.',artist:state.artist||'a softer listening room'}}
function musicLink(artistOnly=false){let t=current();if(!state.id)return;let query=encodeURIComponent((artistOnly?[t.artist]:[t.artist,t.title]).filter(Boolean).join(' '));if(!query)return;const youtube=settings.linkProvider==='youtube';native('copy',youtube?'https://www.youtube.com/results?search_query='+query:'https://open.spotify.com/search/'+query);toast((youtube?'YouTube':'Spotify')+' search link copied')}
function spotify(){musicLink()}
function playList(list,id){if(!state.ready){toast('Playback starting. Try again.');return}const ix=list.findIndex(t=>t.id===id);if(ix<0)return;native('queue',JSON.stringify(list.map(t=>t.id)),ix);show('player')}
function togglePlay(){if(!state.id&&tracks.length)playList(tracks,tracks[0].id);else if(!tracks.length)show('playlists');else native('toggle')}
const PLAY='<svg viewBox="0 0 24 24"><path d="m9 5 12 7-12 7Z"/></svg>', PAUSE='<svg viewBox="0 0 24 24"><path d="M8 5h3v14H8zM15 5h3v14h-3z"/></svg>';
function refresh(){
 if(syncCustomFonts()){applyTypography();if(tab==='settings'&&settings.last==='type'&&!$('dialog').open)renderSettingsKeepPosition()}
 const lib=native('library')||'[]', fd=native('folders')||'[]', custom=native('customArt')||'[]';
 if(custom!==previousArtList){previousArtList=custom;customArts=parse(custom,[]).filter(i=>typeof i==='string'&&/^u-[a-z0-9-]+\.webp$/.test(i));applyArt();if(tab==='settings'&&settings.last==='look')renderSettingsKeepPosition()}
 if(lib!==previousLibrary){previousLibrary=lib;tracks=parse(lib,[]);if(tab==='playlists')renderLibrary()}
 if(fd!==previousFolders){previousFolders=fd;folders=parse(fd,[]);if(tab==='playlists'&&sub==='import')renderLibrary()}
 state=parse(native('state'),{});updateTransmissionLabel();if(state.primaryStatus!==previousPrimaryStatus){previousPrimaryStatus=state.primaryStatus;if(tab==='playlists'&&sub==='import')renderLibrary()}telegram=parse(native('telegram'),{});
 if(previousScan!==!!state.scanning){previousScan=!!state.scanning;$('transmission').hidden=!previousScan;if(tab==='playlists')renderLibrary();if(!previousScan)toast('Library synced')}
 const t=current();if($('title').textContent!==t.title)$('title').textContent=t.title;$('artist').textContent=t.artist||'';window.FilmProjection?.sync();$('accession').textContent=state.id?'ID '+String(Math.max(0,tracks.findIndex(q=>q.id===state.id))+1).padStart(3,'0'):'ID —';$('compactTitle').textContent=state.id?[t.artist,t.title].filter(Boolean).join(' — '):'veilradio.';
 if(state.id&&state.id!==lastTrack){generateAccession();if(lastTrack)advanceArtwork();lastTrack=state.id;if(tab==='playlists')updatePlayingRows()}
 $('play').innerHTML=state.playing?PAUSE:PLAY;$('play').setAttribute('aria-label',state.playing?'Pause':'Play');$('cplay').textContent=state.playing?'Ⅱ':'▶';
 if(!seeking){$('seek').max=Math.max(1,state.duration||1);$('seek').value=state.position||0;$('seek').style.setProperty('--pct',Math.min(100,100*(state.position||0)/Math.max(1,state.duration||1))+'%');$('elapsed').textContent=secs(state.position);$('total').textContent=secs(state.duration)}
 $('repeatNotch').classList.toggle('active',!!state.repeat);$('repeat').classList.toggle('on',!!state.repeat);$('repeat').setAttribute('aria-pressed',!!state.repeat);$('shuffle').classList.toggle('on',!!state.shuffle);$('shuffle').setAttribute('aria-pressed',!!state.shuffle);
 $('discord').textContent=telegram.title?'TELEGRAM / LIVE':'DISCORD / OFF';$('discord').classList.toggle('detected',!!telegram.title);
 if($('volume')&&document.activeElement!==$('volume')){$('volume').value=Math.round((state.volume??1)*100);$('volumeLabel').textContent=$('volume').value+'%';updateRangeGlow($('volume'))}

 if(state.error&&state.error!==refresh.lastError){toast(state.error)}refresh.lastError=state.error||'';
 if(tab==='settings'&&settings.last==='sharing'&&$('telegramStatus'))$('telegramStatus').textContent=telegram.title?[telegram.artist,telegram.title].filter(Boolean).join(' — '):telegram.connected?'Listening for Telegram playback…':'Notification access not enabled';
}
function updatePlayingRows(){document.querySelectorAll('.track').forEach(e=>e.classList.toggle('playing',e.dataset.id===state.id))}
function searchMatch(t,q){return (t.title+' '+t.artist).toLowerCase().includes(q.toLowerCase())}
function playlistSave(){save('playlists',playlists);renderLibrary()}
function renderLibrary(){
 document.querySelectorAll('[data-sub]').forEach(e=>e.classList.toggle('active',e.dataset.sub===sub));const pane=$('libraryPane');pane.replaceChildren();
 if(sub==='import'){let card=node('div','setting');card.append(node('h2','','import music.'),node('p','note','PRIMARY / Download/veilplayer'));
 const primary=state.primaryStatus||'checking';
 card.append(node('p','note',primary==='ready'?'Automatic import / This folder is scanned when you open the app and on Sync.':primary==='permission'?'Allow music access once to automatically import the primary folder.':primary==='unavailable'?'Android could not prepare the folder automatically. Connect it with + FOLDER.':'Checking your primary folder…'));
 if(primary==='permission')card.append(btn('ALLOW MUSIC ACCESS',()=>native('allowPrimary')));
 card.append(node('p','note','Other folders and individual files can still be added. If an audio file is not indexed by Android, connect its folder manually.'));
 let row=node('div','inline');row.append(btn('+ FILES',()=>native('importFiles')),btn('+ FOLDER',()=>native('addFolder')),btn('↻ SYNC',()=>native('sync')));card.append(row);
 card.append(node('p','note',state.scanning?'Scanning…':tracks.length+' files in your library'));for(const f of folders){let name;try{name=decodeURIComponent(f).split('/tree/').pop()}catch{name=f}card.append(node('p','folder',name))}
 pane.append(card);return}
 if(sub==='playlists'&&!detail){let card=node('div','list-panel');let head=node('div','rowhead');head.append(node('span','',playlists.length+' PLAYLISTS'),btn('+ NEW',createPlaylist));card.append(head);if(!playlists.length)card.append(node('p','empty','Make a little collection of your favourites.'));
 for(const p of playlists){let b=btn(p.name+'  ·  '+p.ids.length,()=>{detail=p.id;query='';renderLibrary();$('libraryPane').scrollTop=0},'playlist-button');card.append(b)}
 pane.append(card);return}
 const p=detail?playlists.find(x=>x.id===detail):null;let list=p?p.ids.map(id=>tracks.find(t=>t.id===id)).filter(Boolean):sub==='unsorted'?tracks.filter(t=>!playlists.some(p=>p.ids.includes(t.id))):tracks;
 const card=node('div','list-panel'), h=node('div','rowhead'), actions=node('div','inline');h.append(node('span','',p?p.name.toUpperCase():list.length+' TRACKS / '+(sub==='unsorted'?'UNSORTED':'ALL LOCAL')));
 if(p){actions.append(btn('‹ BACK',()=>{detail=null;renderLibrary();$('libraryPane').scrollTop=0}),btn('+ ADD',()=>chooseSongs(p)),btn('× DELETE',()=>confirmDelete(p)));}else actions.append(btn('+ IMPORT',()=>native('importFiles')),btn('↻',()=>native('sync')));
 h.append(actions);card.append(h);const search=node('input','search');search.placeholder='search songs or artists';search.type='search';search.value=query;card.append(search);
 let rows=node('div');card.append(rows);const draw=()=>{rows.replaceChildren();const filtered=list.filter(t=>searchMatch(t,query));if(!filtered.length)rows.append(node('p','empty',list.length?'No matching songs.':'No music here yet. Import some audio.'));
 filtered.forEach((t,i)=>{let r=node('div','track');r.dataset.id=t.id;r.classList.toggle('playing',t.id===state.id);let title=btn('',()=>playList(list,t.id),'tracktext');title.append(node('strong','',t.title),node('small','',t.artist));let timer;
 title.addEventListener('contextmenu',e=>{e.preventDefault();editSong(t)});title.addEventListener('pointerdown',()=>timer=setTimeout(()=>editSong(t),550));for(const ev of ['pointerup','pointercancel','pointerleave'])title.addEventListener(ev,()=>clearTimeout(timer));
 r.append(node('span','number',String(i+1).padStart(2,'0')),title,btn('⋯',()=>songActions(t,p),'add'));rows.append(r)})};search.oninput=()=>{query=search.value;draw()};draw();pane.append(card);
}
function modal(kicker,title,build,kind='standard'){$('dialog').dataset.kind=kind;$('dialogKicker').textContent=kicker;$('dialogTitle').textContent=title;$('dialogBody').replaceChildren();$('dialogFooter').replaceChildren();build($('dialogBody'),$('dialogFooter'));if(!$('dialog').open)$('dialog').showModal()}
const close=()=>$('dialog').close();
function field(value,placeholder){let e=node('input','field');e.value=value;e.placeholder=placeholder;return e}
function createPlaylist(){modal('VEILRADIO / NEW PLAYLIST','a little collection.',(body,foot)=>{let input=field('','playlist name');body.append(input);foot.append(btn('CANCEL',close),btn('CREATE',()=>{let name=input.value.trim();if(!name)return;playlists.push({id:Date.now().toString(36),name,ids:[]});close();playlistSave();detail=playlists.at(-1).id;renderLibrary();$('libraryPane').scrollTop=0}))})}
function confirmDelete(p){modal('VEILRADIO / ARCHIVE','delete playlist?',(body,foot)=>{body.append(node('p','note','Your music files stay untouched.'));foot.append(btn('CANCEL',close),btn('DELETE',()=>{playlists=playlists.filter(x=>x.id!==p.id);detail=null;close();playlistSave()}))})}
function chooseSongs(p){const selected=new Set(p.ids);modal('VEILRADIO / ADD TO PLAYLIST','choose your songs.',(body,foot)=>{let input=node('input','search');input.placeholder='search songs or artists';input.type='search';let list=node('div','multi-list'), count=node('span','note',selected.size+' SELECTED');body.append(input,list);function draw(){list.replaceChildren();for(const t of tracks.filter(t=>searchMatch(t,input.value))){let row=node('label','select-song'), check=node('input');check.type='checkbox';check.checked=selected.has(t.id);check.onchange=()=>{check.checked?selected.add(t.id):selected.delete(t.id);count.textContent=selected.size+' SELECTED'};let text=node('span','selection-copy');text.append(node('strong','',t.title),node('small','',t.artist));row.append(check,text);list.append(row)}}input.oninput=draw;draw();foot.append(count,btn('DONE',()=>{p.ids=[...selected];close();playlistSave()}))},'song-picker')}
function editSong(t){modal('VEILRADIO / LOCAL METADATA','edit song.',(body,foot)=>{let artist=field(t.artist,'Artist'), title=field(t.title,'Song title');body.append(node('span','eyebrow','ARTIST'),artist,node('span','eyebrow','SONG TITLE'),title,node('p','note','Changes are saved in Veilradio only. Your audio file stays untouched.'));foot.append(btn('CANCEL',close),btn('SAVE',()=>{if(!title.value.trim())return;native('edit',t.id,title.value.trim(),artist.value.trim());close()}))})}
function songActions(t,p){modal('VEILRADIO / LOCAL ARCHIVE',t.title,(body,foot)=>{body.append(btn('EDIT METADATA',()=>editSong(t)));if(p)body.append(btn('REMOVE FROM PLAYLIST',()=>{p.ids=p.ids.filter(id=>id!==t.id);close();playlistSave()}));for(const pl of playlists.filter(x=>x!==p))body.append(btn('+ '+pl.name,()=>{if(!pl.ids.includes(t.id))pl.ids.push(t.id);close();playlistSave();toast('Added to '+pl.name)}));foot.append(btn('DONE',close))})}
function toggleSetting(card,label,k){let row=node('label','',label), check=node('input');check.type='checkbox';check.checked=!!settings[k];check.onchange=()=>{settings[k]=check.checked;persist()};row.append(check);card.append(row)}
function renderSettingsKeepPosition(){const pane=$('settingsPane'),y=pane.scrollTop;renderSettings();pane.scrollTop=y}
function choiceRow(card,label,value,onClick){
 const row=node('div','choice-row');row.append(node('span','choice-label',label),btn(value+'  ↗',onClick,'choice-trigger'));card.append(row)
}
const motionOptions={
 off:{name:'Still',desc:'Frozen specimens. No motion.'},
 subtle:{name:'Subtle',desc:'Slow, almost imperceptible optical drift.'},
 dynamic:{name:'Dynamic',desc:'Brighter movement and changing magnification.'}
};
function selectMotion(){
 modal('HERMETIC / SPECIMEN MOTION','motion profile.',(body,foot)=>{
  const list=node('div','choice-list');for(const [key,v] of Object.entries(motionOptions)){
   const card=btn('',()=>{settings.mapMotion=key;persist();close();renderSettingsKeepPosition()},'choice-card motion-option'+(settings.mapMotion===key?' selected':''));
   card.setAttribute('aria-pressed',String(settings.mapMotion===key));const visual=node('div','motion-demo '+key);visual.style.backgroundImage='url("'+artworkUrl(currentArtwork())+'")';const crop=node('i','motion-crop');crop.style.backgroundImage=visual.style.backgroundImage;visual.append(crop,node('small','','[ F_01 / 2.8x ]'));
   const copy=node('div','choice-copy');copy.append(node('strong','',v.name),node('small','',v.desc));card.append(visual,copy,node('span','choice-check',settings.mapMotion===key?'●':'○'));list.append(card)
  }body.append(list);foot.append(btn('CLOSE',close))
 })
}
const floatingOptions={strip:{name:'Specimen strip',desc:'Compact horizontal label and square transport.'},center:{name:'Petal center',desc:'Centered title with a separate playback row.'},pocket:{name:'Archive pocket',desc:'Mini specimen crop next to the track label.'}};
function selectFloating(){
 modal('HERMETIC / FLOATING FORM','floating form.',(body,foot)=>{
  const list=node('div','choice-list');for(const [key,v] of Object.entries(floatingOptions)){
   const card=btn('',()=>{settings.floatingStyle=key;persist();close();renderSettingsKeepPosition()},'choice-card'+(settings.floatingStyle===key?' selected':''));
   card.setAttribute('aria-pressed',String(settings.floatingStyle===key));const preview=node('div','float-demo '+key);
   preview.append(node('span','float-crop'),node('div','float-title','veilradio.'),node('span','float-transport','‹  ▶  ›'));const copy=node('div','choice-copy');copy.append(node('strong','',v.name),node('small','',v.desc));card.append(preview,copy,node('span','choice-check',settings.floatingStyle===key?'●':'○'));list.append(card)
  }body.append(list);foot.append(btn('CLOSE',close))
 })
}
function selectFont(role,kind='static'){
 const key=roleKey[role], sample=role==='heading'||role==='mapping'?'[ VEILRADIO. / 01 ]':'veilradio.';
 modal(kind==='animated'?'HERMETIC / LIVING TYPE':'HERMETIC / TYPE SPECIMENS',kind==='animated'?'animated song title.':roleLabel[role].toLowerCase()+' typeface.',(body,foot)=>{
  const list=node('div','choice-list font-list');for(const [id,f] of Object.entries(typography)){
   if(role==='mapping'&&!mappingAllowed(id))continue;
   if(id!=='skin'&&(kind==='animated'?!f.titleOnly:f.titleOnly))continue;
   if(f.titleOnly&&role!=='title')continue;
   const selected=(settings[key]||'skin')===id;
   const card=btn('',()=>{settings[key]=id;persist();close();renderSettingsKeepPosition()},'choice-card font-option'+(selected?' selected':''));
   card.setAttribute('aria-pressed',String(selected));const copy=node('div','font-copy');const specimen=node('span','type-sample'+(id==='projection'?' projection-sample':''),sample);specimen.style.fontFamily=(f.family||typography[activeTheme()[role]||activeTheme().heading].family)+', Index, sans-serif';
   copy.append(node('span','font-name',f.name),specimen,node('small','',f.desc));card.append(copy,node('span','choice-check',selected?'●':'○'));list.append(card)
  }body.append(list);if(kind==='animated')foot.append(btn('STATIC FONTS',()=>{close();selectFont('title')}));foot.append(btn('CLOSE',close))
 })
}
function fontSettings(pane){
 const card=node('div','setting');card.append(node('h2','','role typography'),node('p','note','Each skin remembers its own typefaces and animated title effect.'));
 for(const role of Object.keys(roleKey)){
  const saved=typography[settings[roleKey[role]]]||typography.skin;
  choiceRow(card,roleLabel[role]+' font',saved.name,()=>selectFont(role));
 }
 const specimen=node('div','type-preview');specimen.append(node('span','preview-heading','[ VEILRADIO. / 01 ]'),node('div','preview-title','veilradio.'),node('div','preview-artist','veilradio.'));card.append(specimen);pane.append(card);
 const animated=node('div','setting');animated.append(node('h2','','animated typography'),node('p','note','Living type / optical motion. Applied to song titles only.'));
 choiceRow(animated,'Song title effect',roleFont('title')==='projection'?'Flux / Projection':'Static / off',()=>selectFont('title','animated'));
 choiceRow(animated,'Flux colour',fluxPalette[settings.fluxColor]?.name||'Skin default',selectFluxColour);
 animated.append(btn('RESTORE SKIN TYPOGRAPHY',()=>{for(const role of Object.keys(roleKey))settings[roleKey[role]]='skin';persist();renderSettingsKeepPosition()}));pane.append(animated)
}
function selectFluxColour(){
 modal('HERMETIC / LIVING INK','flux colour.',(body,foot)=>{
  const grid=node('div','ink-grid flux-grid');
  for(const [id,colour] of Object.entries(fluxPalette)){
   const selected=settings.fluxColor===id;
   const b=btn('',()=>{settings.fluxColor=id;persist();close();renderSettingsKeepPosition()},'ink-choice'+(selected?' selected':''));
   b.setAttribute('aria-pressed',String(selected));
   const chip=node('span','flux-chip','veilradio.');
   chip.dataset.flux=id;chip.style.setProperty('--chip-ink',colour.core||activeTheme().ink);chip.style.setProperty('--chip-halo',colour.halo||'transparent');
   b.append(chip,node('small','',colour.name));grid.append(b)
  }
  body.append(grid,node('p','note','Animated Flux only. Each layout remembers its own colour.'));foot.append(btn('CLOSE',close))
 })
}
function colourSettings(pane){
 const card=node('div','setting');card.append(node('h2','','colour / ink'),node('p','note','Three ink channels, remembered separately for each skin. Skin default restores only this skin’s curated palette.'));
 for(const [role,label] of Object.entries(inkLabels))choiceRow(card,label,inkPalette[settings[inkKey(role)]]||'Skin default',()=>selectInk(role));
 const specimen=node('div','type-preview ink-preview');
 const index=node('span','ink-index-sample','[ VEILRADIO. / 01 ]');index.style.color=roleColor('index')||'var(--ink)';
 const mapping=node('span','ink-mapping-sample','[ F_01 / 2.6x ]');mapping.style.fontFamily='var(--mapping-font)';mapping.style.color=roleColor('mapping')||'var(--ink)';
 specimen.append(index,mapping,node('div','preview-title','veilradio.'),node('div','preview-artist','veilradio.'));card.append(specimen,btn('RESTORE SKIN COLOURS',()=>{for(const role of Object.keys(inkLabels))settings[inkKey(role)]='skin';settings.fluxColor='skin';persist();renderSettingsKeepPosition()}));pane.append(card)
}
function artworkChoice(id,ix){
 const custom=typeof id==='string',locked=id===activeTheme().art,selected=rotationList().includes(id);
 const name=artworkNames[id]||('YOUR IMAGE '+(customArts.indexOf(id)+1));
 const b=btn('',()=>{if(!b._longPressed)toggleArtwork(id);b._longPressed=false},'art-choice'+(selected?' active':'')+(custom?' custom':'')+(locked?' skin-required':''));
 b.style.backgroundImage='url("'+artworkUrl(id)+'")';b.dataset.image='true';if(motionArt[id])b.dataset.motionArt='true';b.setAttribute('aria-label',name+(locked?', skin original, always included':selected?', selected for rotation':', not selected'));b.setAttribute('aria-pressed',String(selected));
 b.append(node('span','art-name',name),node('span','art-indicator',locked?'SKIN':selected?'●':'○'));if(motionArt[id])b.append(node('span','motion-badge','◌ LIVE'));
 if(custom){let timer=null,x=0,y=0;const cancel=()=>{clearTimeout(timer);timer=null};const remove=()=>{cancel();if(b._longPressed)return;b._longPressed=true;removeArtworkFromPools(id);native('deleteArt',id);toast('Image removed')};b.addEventListener('pointerdown',e=>{b._longPressed=false;x=e.clientX;y=e.clientY;cancel();timer=setTimeout(remove,650)});b.addEventListener('pointermove',e=>{if(Math.abs(e.clientX-x)+Math.abs(e.clientY-y)>12)cancel()});for(const ev of ['pointerup','pointercancel','pointerleave'])b.addEventListener(ev,cancel);b.addEventListener('contextmenu',e=>{e.preventDefault();remove()})}
 return b
}
function updateRangeGlow(slider){
 const min=Number(slider.min)||0,max=Number(slider.max)||100,v=Number(slider.value)||0;
 const fill=Math.max(0,Math.min(100,100*(v-min)/Math.max(.0001,max-min)))+'%';
 slider.style.setProperty('--range-fill',fill);
 slider._rangeControl?.style.setProperty('--range-fill',fill);
}
function glowingRange(row,label,value,slider){
 row.classList.add('range-row');slider.setAttribute('aria-label',label);
 const control=node('span','range-control'),visual=node('span','range-visual'),track=node('span','range-track'),thumb=node('span','range-thumb');
 visual.setAttribute('aria-hidden','true');visual.append(track,thumb);control.append(visual,slider);slider._rangeControl=control;
 row.append(node('span','range-name',label),value,control);updateRangeGlow(slider);
}
function rangeSetting(card,label,key,min,max,step,suffix=''){
 const row=node('label'), value=node('span','range-value',settings[key]+suffix), slider=node('input');slider.type='range';slider.min=min;slider.max=max;slider.step=step;slider.value=settings[key];slider.oninput=()=>{settings[key]=Number(slider.value);value.textContent=slider.value+suffix;updateRangeGlow(slider);persist()};glowingRange(row,label,value,slider);card.append(row)
}
function visualLibrary(pane){
 const pool=visualPool(),count=rotationList().length,subsetCount=artworkList().filter(i=>pool.selected.includes(i)).length,card=node('div','setting visual-library');
 card.append(node('h2','','visual library'));
 const modes=node('div','visual-modes');
 for(const [mode,title] of [['all','ALL / '+String(artworkList().length).padStart(2,'0')],['selected','SELECTED / '+String(subsetCount).padStart(2,'0')]]){
  const b=btn(title,()=>setVisualMode(mode),'visual-mode'+(pool.mode===mode?' active':''));b.setAttribute('aria-pressed',String(pool.mode===mode));modes.append(b)
 }
 card.append(modes,node('p','note','PER TRACK / '+count+' '+(count===1?'visual':'visuals')+' selected. The original skin image always stays in your rotation.'));
 const grid=node('div','swatches');
 for(const [ix,id] of artworkList().entries())grid.append(artworkChoice(id,ix));
 grid.append(btn('+ YOUR IMAGES',()=>native('importArt'),'art-choice add-art'));
 card.append(grid,btn('USE SKIN ONLY',()=>setVisualMode('skin'),'visual-reset'),node('p','note','Tap images to include or remove them. Hold your own images to remove the file from Veilradio. Built-in artwork is protected.'));
 pane.append(card);
}
function themePicker(pane){
 const card=node('div','setting');card.append(node('h2','','visual family'));const grid=node('div','theme-grid');
 for(const [key,t] of Object.entries(themeSpecs)){
  const b=btn('',()=>{visualPool();visualPool(key);settings.theme=key;persist();renderSettingsKeepPosition()},'theme-card'+(settings.theme===key?' active':''));
  b.setAttribute('aria-pressed',String(settings.theme===key));const thumb=node('span','theme-thumb '+key);thumb.style.backgroundImage='url('+artworkUrl(t.art)+')';
  const lab=node('div','thumb-label');lab.append(node('small','',t.plate),node('span','thumb-title','veilradio.'),node('small','','veilradio.'));lab.style.fontFamily=typography[t.title].family;const transport=node('span','thumb-transport','‹     ▶     ›');thumb.append(lab,transport);b.append(thumb,node('span','',t.name));grid.append(b);
 }
 card.append(grid,node('p','note',String(Object.keys(themeSpecs).length).padStart(2,'0')+' FORMS / Each skin remembers its own visual selection.'));pane.append(card)
}

function accessionDigits(){return Array.from({length:12},()=>Math.floor(Math.random()*10)).join('')}
function drawAccessionBars(code){
 let pos=0,runs=[];for(const digit of code){const d=Number(digit);for(const w of [1+d%3,1+(d+1)%2,1+(d+2)%3]){runs.push(['currentColor',pos,pos+w]);pos+=w;runs.push(['transparent',pos,pos+1]);pos++}}
 const stops=runs.map(([ink,a,b])=>ink+' '+(100*a/pos).toFixed(3)+'% '+(100*b/pos).toFixed(3)+'%');
 $('barcodeBars').style.setProperty('background','linear-gradient(90deg,'+stops.join(',')+')');
}
function generateAccession(){
 clearTimeout(barcodeTimer);
 const code=accessionDigits(),text=$('barcodeText'),bars=$('barcodeBars');
 text.classList.remove('stamp');text.classList.add('resolving');
 const finish=()=>{text.textContent=code;drawAccessionBars(code);text.classList.remove('resolving');text.classList.add('stamp')};
 if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){finish();return}
 // The stable-width accession is decoded left-to-right. Each digit locks once.
 let step=0;
 const scan=()=>{
  const locked=Math.floor(step/2),candidate=code.slice(0,locked)+accessionDigits().slice(locked);
  text.textContent=candidate;drawAccessionBars(candidate);
  if(locked>=12){finish();return}
  step++;barcodeTimer=setTimeout(scan,48);
 };scan();
}
function selectInk(role){
 modal('HERMETIC / INK SPECIMENS',inkLabels[role].toLowerCase()+' colour.',(body,foot)=>{
  const grid=node('div','ink-grid');
  for(const [ink,name] of Object.entries(inkPalette)){
   const b=btn('',()=>{settings[inkKey(role)]=ink;persist();close();renderSettingsKeepPosition()},'ink-choice'+((settings[inkKey(role)]||'skin')===ink?' selected':''));
   b.setAttribute('aria-pressed',String((settings[inkKey(role)]||'skin')===ink));const chip=node('span','ink-chip','veilradio.');
   chip.style.setProperty('--chip-ink',ink==='skin'?activeTheme().ink:ink);b.append(chip,node('small','',name));grid.append(b);
  }body.append(grid);foot.append(btn('CLOSE',close))
 })
}
function selectLabel(){
 modal('HERMETIC / TRANSMISSION','standby wording.',(body,foot)=>{body.append(node('p','note','While a track plays, the label reads connected to ether.'));for(const [id,txt] of Object.entries(labelStyles)){body.append(btn(txt,()=>{settings.labelStyle=id;persist();close();renderSettingsKeepPosition()},'label-option'+(settings.labelStyle===id?' selected':'')))}foot.append(btn('CLOSE',close))})
}
const presetKeys=['theme','titleFont','artistFont','headingFont','mappingFont','textColor','indexColor','mappingColor','fluxColor','mapEnabled','mapMotion','mapCount','mapZoom','mapOpacity','floatingStyle','labelStyle'];
function themeSlots(){if(!Array.isArray(settings.customThemes))settings.customThemes=[null,null,null];settings.customThemes=settings.customThemes.slice(0,3);while(settings.customThemes.length<3)settings.customThemes.push(null);return settings.customThemes}
function saveThemeSlot(i){const data={};for(const k of presetKeys)data[k]=settings[k];data.pool=JSON.parse(JSON.stringify(visualPool()));themeSlots()[i]=data;persist();renderSettingsKeepPosition();toast('FORM '+(i+1)+' stored')}
function loadThemeSlot(i){const slot=themeSlots()[i];if(!slot||(!validTheme(slot.theme)&&slot.theme!=='vitrine'))return;settings.theme=resolveTheme(slot.theme);for(const k of presetKeys)if(k!=='theme'&&slot[k]!==undefined)settings[k]=slot[k];Object.assign(settings,migratedType(slot),migratedInk(slot));if(slot.pool)settings.visualPools[settings.theme]=JSON.parse(JSON.stringify(slot.pool));persist();renderSettingsKeepPosition();toast('FORM '+(i+1)+' loaded')}
function customThemePicker(pane){
 const card=node('div','setting');card.append(node('h2','','personal forms'),node('p','note','Three private slots preserve your current skin, type, ink, specimen settings and visual rotation.'));
 const grid=node('div','theme-slots');themeSlots().forEach((slot,i)=>{let box=node('div','theme-slot');box.append(node('span','slot-index','FORM / 0'+(i+1)),node('strong','',slot?themeSpecs[resolveTheme(slot.theme)]?.name||'Saved form':'EMPTY'));
  if(slot)box.append(btn('LOAD',()=>loadThemeSlot(i)),btn('REPLACE',()=>modal('HERMETIC / PERSONAL FORM','replace form 0'+(i+1)+'?',(body,foot)=>{body.append(node('p','note','Replace this stored appearance with your current visual settings.'));foot.append(btn('CANCEL',close),btn('SAVE',()=>{close();saveThemeSlot(i)}))})));
  else box.append(btn('SAVE',()=>saveThemeSlot(i)));grid.append(box)
 });card.append(grid);pane.append(card)
}

function renderSettings(){
 const pane=$('settingsPane');pane.replaceChildren();document.querySelectorAll('[data-setting]').forEach(e=>e.classList.toggle('active',e.dataset.setting===settings.last));
 if(settings.last==='layout'){
  themePicker(pane);customThemePicker(pane);let f=node('div','setting');f.append(node('h2','','window / system'),node('p','note','Hermetic floating player inherits the selected skin and typography.'));choiceRow(f,'Floating form',floatingOptions[settings.floatingStyle]?.name||'Specimen strip',selectFloating);choiceRow(f,'Standby wording',labelStyles[settings.labelStyle]||labelStyles.transmission,selectLabel);f.append(btn('FLOAT OVER APPS',floatPlayer),btn('ENABLE MEDIA NOTIFICATIONS',()=>native('notifications')));pane.append(f);
 }else if(settings.last==='look'){
  let m=node('div','setting');m.append(node('h2','','specimen mapping'));toggleSetting(m,'Specimen overlay','mapEnabled');choiceRow(m,'Animation',motionOptions[settings.mapMotion]?.name||'Subtle',selectMotion);rangeSetting(m,'Specimens','mapCount',1,4,1);rangeSetting(m,'Magnification','mapZoom',1.5,4,.1,'x');rangeSetting(m,'Opacity','mapOpacity',20,100,1,'%');m.append(btn('[ REGENERATE COMPOSITION ]',()=>{window.Specimen.regenerate();show('player')}));pane.append(m);
  visualLibrary(pane);
 }else if(settings.last==='type'){
  fontSettings(pane);
 }else if(settings.last==='ink'){
  colourSettings(pane);
 }else if(settings.last==='audio'){
  let card=node('div','setting');card.append(node('h2','','audio output'));let label=node('label'), val=node('span','range-value',Math.round((state.volume??1)*100)+'%'), slider=node('input');val.id='volumeLabel';slider.id='volume';slider.type='range';slider.min=0;slider.max=100;slider.value=Math.round((state.volume??1)*100);updateRangeGlow(slider);slider.oninput=()=>{val.textContent=slider.value+'%';updateRangeGlow(slider);native('volume',+slider.value/100)};glowingRange(label,'Volume',val,slider);card.append(label,btn('BLUETOOTH / SYSTEM ROUTING',()=>native('audioSettings')));pane.append(card);
 }else{
  let links=node('div','setting');links.append(node('h2','','track links'));choiceRow(links,'Copy link service',settings.linkProvider==='youtube'?'YouTube':'Spotify',()=>modal('HERMETIC / TRACK LINKS','link service.',(body,foot)=>{for(const [id,name] of [['spotify','Spotify'],['youtube','YouTube']])body.append(btn(name,()=>{settings.linkProvider=id;persist();close();renderSettingsKeepPosition()}));foot.append(btn('CLOSE',close))}));links.append(node('p','note','Tap the song title or artist to copy its search link without changing the player appearance.'));pane.append(links);
  let card=node('div','setting');card.append(node('h2','','discord presence'),node('p','note','Android Rich Presence is not connected yet. SDK integration is required.'));let input=field(settings.discord,'Discord application ID');input.onchange=()=>{settings.discord=input.value.trim();persist()};card.append(input);pane.append(card);
  let tg=node('div','setting');tg.append(node('h2','','telegram'),node('p','note','Optional notification access detects Telegram media sessions, not chat messages. Nothing is sent to Discord.'));let status=node('p','note','Not connected');status.id='telegramStatus';tg.append(status,btn('OPEN NOTIFICATION ACCESS',()=>native('telegramPermission')));pane.append(tg)
 }pane.append(node('p','note','VEILRADIO. / HERMETIC • 01.12'));
}
document.querySelectorAll('[data-sub]').forEach(b=>b.onclick=()=>{sub=b.dataset.sub;detail=null;query='';renderLibrary();$('libraryPane').scrollTop=0});document.querySelectorAll('[data-setting]').forEach(b=>b.onclick=()=>{settings.last=b.dataset.setting;persist();renderSettings();$('settingsPane').scrollTop=0});
$('play').onclick=$('cplay').onclick=togglePlay;$('next').onclick=$('cnext').onclick=()=>native('next');$('previous').onclick=$('cprev').onclick=()=>native('previous');$('title').onclick=$('compactTitle').onclick=spotify;$('artist').onclick=()=>musicLink(true);
$('repeat').onclick=()=>native('repeat',!state.repeat);$('shuffle').onclick=()=>native('shuffle',!state.shuffle);
$('seek').onpointerdown=()=>seeking=true;$('seek').oninput=()=>{$('elapsed').textContent=secs(+$('seek').value);$('seek').style.setProperty('--pct',100*(+$('seek').value)/Math.max(1,+$('seek').max)+'%');seeking=true};$('seek').onchange=()=>{native('seek',+$('seek').value);seeking=false};$('seek').onpointercancel=()=>seeking=false;
function floatPlayer(){if(bridge){native('floatPlayer',JSON.stringify({art:String(motionArt[currentArtwork()]?.poster||currentArtwork()),theme:settings.theme,style:settings.floatingStyle,titleFont:typography[roleFont('title')].file,artistFont:typography[roleFont('artist')].file,headingFont:typography[roleFont('heading')].file,titleColor:(roleFont('title')==='projection'&&fluxInk())||roleColor('title')||'',artistColor:roleColor('artist')||'',headingColor:roleColor('heading')||'',indexColor:roleColor('index')||''}));return}shell.classList.add('compact-mode');$('compact').hidden=false}
$('logo').onclick=()=>show('player');$('more').onclick=floatPlayer;$('expand').onclick=()=>{shell.classList.remove('compact-mode');$('compact').hidden=true;window.Specimen.layout()};
$('discord').onclick=()=>{settings.last='sharing';persist();show('settings')};
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input:not([type=range]),textarea'))e.preventDefault()});
syncCustomFonts();applySettings();save('settings',settings);show('player');refresh();setInterval(refresh,450);
