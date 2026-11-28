'use strict';
const $=s=>document.getElementById(s), shell=$('shell'), bridge=window.Native;
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}, save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const native=(fn,...args)=>{try{return bridge?.[fn](...args)}catch(e){console.warn(fn,e)}};
const parse=(str,fallback)=>{try{return JSON.parse(str)}catch{return fallback}};
let settings=Object.assign({theme:'thermal',art:8,themeArt:{thermal:8,terminal:10},mapEnabled:true,mapMotion:'subtle',mapCount:3,mapZoom:2.8,mapOpacity:78,last:'look',titleFont:'skin',artistFont:'skin',headingFont:'skin',floatingStyle:'strip',discord:'1575781282145632357'},read('settings',{}));
let customArts=[],previousArtList='',playlists=read('playlists',[]),tracks=[],state={},telegram={},folders=[],tab='player',sub='all',detail=null,query='',art=8,lastTrack='',previousLibrary='',previousFolders='',previousScan=false,seeking=false,toastTimer;
const themeSpecs={
 thermal:{name:'Thermal archive',art:8,plate:'OPTICAL PLATE / 01',title:'faded',artist:'dry',heading:'faded',dark:false,ink:'#26372d',paper:'#f4f2e0'},
 terminal:{name:'Command console',art:10,plate:'AUDIO TERMINAL / 02',title:'faded',artist:'dry',heading:'faded',dark:true,ink:'#ddf5e7',paper:'#071e1b'},
 tube:{name:'Tube label',art:8,plate:'HYAL / 03',title:'iso',artist:'index',heading:'iso',dark:false,ink:'#18382b',paper:'#f6f3e2'},
 botanical:{name:'Botanical voucher',art:9,plate:'HERBARIUM / 04',title:'optical',artist:'dry',heading:'optical',dark:false,ink:'#353241',paper:'#f0e8ee'},
 instrument:{name:'ISO instrument',art:10,plate:'MIGRATIO / 05',title:'iso',artist:'index',heading:'iso',dark:true,ink:'#e5f0e9',paper:'#132d30'},
 phosphor:{name:'Phosphor trace',art:11,plate:'VITREUM / 06',title:'phosphor',artist:'index',heading:'iso',dark:true,ink:'#c9fff0',paper:'#061b17'}
};
const themes=Object.fromEntries(Object.entries(themeSpecs).map(([k,v])=>[k,v.name]));
const typography={
 skin:{name:'Skin default',family:null,file:null,desc:'The typeface curated for this visual family'},
 faded:{name:'Faded Veilwriter',family:'Veilwriter',file:'fonts/Veilwriter-Faded.ttf',desc:'Soft, weathered thermal impression'},
 dry:{name:'Dry Veilwriter',family:'VeilwriterDry',file:'fonts/Veilwriter-Dry.ttf',desc:'Clean archive typewriter'},
 index:{name:'Veil Index',family:'Index',file:'fonts/Veil-Index-Regular.otf',desc:'Precision specimen annotations'},
 iso:{name:'ISO Optical / HYAL',family:'ISOOptical',file:'fonts/Veilradio-ISO-Optical.otf',desc:'Precision-engineering letterforms'},
 phosphor:{name:'Phosphor Matrix',family:'PhosphorMatrix',file:'fonts/Veilradio-Phosphor-Matrix.otf',desc:'Luminous vector dot matrix'},
 optical:{name:'Optical Serif',family:'Optical',file:'Optical.otf',desc:'The original delicate editorial serif'},
 wire:{name:'Wire Veil',family:'WireVeil',file:'fonts/WireVeil-Regular.otf',desc:'Fluid technological letterforms'},
 aqua:{name:'Aqua Cell',family:'AquaCell',file:'fonts/AquaCell-Regular.otf',desc:'Liquid, cellular forms'}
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
const roleKey={title:'titleFont',artist:'artistFont',heading:'headingFont'};
const activeTheme=()=>themeSpecs[settings.theme]||themeSpecs.thermal;
const roleFont=role=>typography[settings[roleKey[role]]]?.family?settings[roleKey[role]]:activeTheme()[role];
function applyTypography(){
 for(const role of Object.keys(roleKey)){
  const f=typography[roleFont(role)];shell.style.setProperty('--'+role+'-font',f.family+', Index, sans-serif');
 }
}
const artworkNames={1:'Iridescent veil',2:'Botanical plate',3:'Rose specimen',4:'Silken membrane',5:'Petal study',6:'Green dew',7:'Petal blur',8:'HYAL',9:'ENVELOPPE',10:'MIGRATIO',11:'VITREUM'};
const node=(tag,cls,txt)=>{let e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
function btn(label,fn,cls=''){const e=node('button',cls,label);e.type='button';e.onclick=fn;return e}
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2100)}
function persist(){save('settings',settings);applySettings()}
function applySettings(){if(!themeSpecs[settings.theme])settings.theme='thermal';shell.dataset.theme=settings.theme;shell.dataset.dark=String(activeTheme().dark);shell.dataset.float=settings.floatingStyle;
 $('registerPlate').textContent=activeTheme().plate;applyTypography();applyArt();renderNav()}
function artworkList(){return [8,9,10,11,1,2,3,4,5,6,7,...customArts]}
function artworkUrl(i){return typeof i==='number'?'art/'+i+'.webp':/^(u-[a-z0-9-]+\.webp)$/.test(i)?'/user-art/'+i:'art/8.webp'}
function applyArt(){const i=settings.art||art,url=artworkUrl(i);$('art').style.backgroundImage='url("'+url+'")';window.Specimen.update(url,{enabled:settings.mapEnabled,motion:settings.mapMotion,count:settings.mapCount,zoom:settings.mapZoom,opacity:settings.mapOpacity,ink:activeTheme().dark?'#e2fff1':activeTheme().ink,theme:settings.theme,font:typography[roleFont('heading')].family})}
function renderNav(){const names={player:'player',playlists:'archive',settings:'settings'};$('nav').replaceChildren(...Object.keys(names).map(t=>btn(names[t],()=>show(t),'nav-item'+(t===tab?' active':''))))}
function show(t){if(!$(t))return;tab=t;shell.dataset.tab=t;for(const p of document.querySelectorAll('.page'))p.hidden=p.id!==t;renderNav();if(t==='playlists')renderLibrary();if(t==='settings')renderSettings();window.Specimen.layout()}
const secs=ms=>{let s=Math.floor(Math.max(0,ms||0)/1000);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
function current(){return tracks.find(t=>t.id===state.id)||{title:state.title||'your music.',artist:state.artist||'a softer listening room'}}
function spotify(){let t=current();if(!state.id)return;native('copy','https://open.spotify.com/search/'+encodeURIComponent([t.artist,t.title].filter(Boolean).join(' ')));toast('Spotify search link copied')}
function playList(list,id){if(!state.ready){toast('Playback starting. Try again.');return}const ix=list.findIndex(t=>t.id===id);if(ix<0)return;native('queue',JSON.stringify(list.map(t=>t.id)),ix);show('player')}
function togglePlay(){if(!state.id&&tracks.length)playList(tracks,tracks[0].id);else if(!tracks.length)show('playlists');else native('toggle')}
const PLAY='<svg viewBox="0 0 24 24"><path d="m9 5 12 7-12 7Z"/></svg>', PAUSE='<svg viewBox="0 0 24 24"><path d="M8 5h3v14H8zM15 5h3v14h-3z"/></svg>';
function refresh(){
 if(syncCustomFonts()){applyTypography();if(tab==='settings'&&settings.last==='type'&&!$('dialog').open)renderSettingsKeepPosition()}
 const lib=native('library')||'[]', fd=native('folders')||'[]', custom=native('customArt')||'[]';
 if(custom!==previousArtList){previousArtList=custom;customArts=parse(custom,[]).filter(i=>typeof i==='string'&&/^u-[a-z0-9-]+\.webp$/.test(i));const list=artworkList();if(settings.art&&!list.includes(settings.art)){settings.art=0;save('settings',settings)}if(!list.includes(art))art=8;applyArt();if(tab==='settings'&&settings.last==='look'){const y=$('settings').scrollTop;renderSettings();$('settings').scrollTop=y}}
 if(lib!==previousLibrary){previousLibrary=lib;tracks=parse(lib,[]);if(tab==='playlists')renderLibrary()}
 if(fd!==previousFolders){previousFolders=fd;folders=parse(fd,[]);if(tab==='playlists'&&sub==='import')renderLibrary()}
 state=parse(native('state'),{});telegram=parse(native('telegram'),{});
 if(previousScan!==!!state.scanning){previousScan=!!state.scanning;if(tab==='playlists')renderLibrary();if(!previousScan)toast('Library synced')}
 const t=current();$('title').textContent=t.title;$('artist').textContent=t.artist||'';$('accession').textContent=state.id?'ID '+String(Math.max(0,tracks.findIndex(q=>q.id===state.id))+1).padStart(3,'0'):'ID —';$('compactTitle').textContent=state.id?[t.artist,t.title].filter(Boolean).join(' — '):'veilradio.';
 if(state.id&&state.id!==lastTrack){if(lastTrack&&!settings.art){const list=artworkList();art=list[(list.indexOf(art)+1)%list.length];applyArt()}lastTrack=state.id;if(tab==='playlists')updatePlayingRows()}
 $('play').innerHTML=state.playing?PAUSE:PLAY;$('play').setAttribute('aria-label',state.playing?'Pause':'Play');$('cplay').textContent=state.playing?'Ⅱ':'▶';
 if(!seeking){$('seek').max=Math.max(1,state.duration||1);$('seek').value=state.position||0;$('seek').style.setProperty('--pct',Math.min(100,100*(state.position||0)/Math.max(1,state.duration||1))+'%');$('elapsed').textContent=secs(state.position);$('total').textContent=secs(state.duration)}
 $('repeat').classList.toggle('on',!!state.repeat);$('repeat').setAttribute('aria-pressed',!!state.repeat);$('shuffle').classList.toggle('on',!!state.shuffle);$('shuffle').setAttribute('aria-pressed',!!state.shuffle);
 $('discord').textContent=telegram.title?'TELEGRAM / LIVE':'DISCORD / OFF';$('discord').classList.toggle('detected',!!telegram.title);
 if($('volume')&&document.activeElement!==$('volume')){$('volume').value=Math.round((state.volume??1)*100);$('volumeLabel').textContent=$('volume').value+'%'}

 if(state.error&&state.error!==refresh.lastError){toast(state.error)}refresh.lastError=state.error||'';
 if(tab==='settings'&&settings.last==='sharing'&&$('telegramStatus'))$('telegramStatus').textContent=telegram.title?[telegram.artist,telegram.title].filter(Boolean).join(' — '):telegram.connected?'Listening for Telegram playback…':'Notification access not enabled';
}
function updatePlayingRows(){document.querySelectorAll('.track').forEach(e=>e.classList.toggle('playing',e.dataset.id===state.id))}
function searchMatch(t,q){return (t.title+' '+t.artist).toLowerCase().includes(q.toLowerCase())}
function playlistSave(){save('playlists',playlists);renderLibrary()}
function renderLibrary(){
 document.querySelectorAll('[data-sub]').forEach(e=>e.classList.toggle('active',e.dataset.sub===sub));const pane=$('libraryPane');pane.replaceChildren();
 if(sub==='import'){let card=node('div','setting');card.append(node('h2','','import music.'),node('p','note','Add individual tracks or choose a folder. Folders are remembered and scanned again whenever you press Sync.'));
 let row=node('div','inline');row.append(btn('+ FILES',()=>native('importFiles')),btn('+ FOLDER',()=>native('addFolder')),btn('↻ SYNC',()=>native('sync')));card.append(row);
 card.append(node('p','note',state.scanning?'Scanning…':tracks.length+' files in your library'));for(const f of folders){let name;try{name=decodeURIComponent(f).split('/tree/').pop()}catch{name=f}card.append(node('p','folder',name))}
 pane.append(card);return}
 if(sub==='playlists'&&!detail){let card=node('div','list-panel');let head=node('div','rowhead');head.append(node('span','',playlists.length+' PLAYLISTS'),btn('+ NEW',createPlaylist));card.append(head);if(!playlists.length)card.append(node('p','empty','Make a little collection of your favourites.'));
 for(const p of playlists){let b=btn(p.name+'  ·  '+p.ids.length,()=>{detail=p.id;query='';renderLibrary()},'playlist-button');card.append(b)}
 pane.append(card);return}
 const p=detail?playlists.find(x=>x.id===detail):null;let list=p?p.ids.map(id=>tracks.find(t=>t.id===id)).filter(Boolean):sub==='unsorted'?tracks.filter(t=>!playlists.some(p=>p.ids.includes(t.id))):tracks;
 const card=node('div','list-panel'), h=node('div','rowhead'), actions=node('div','inline');h.append(node('span','',p?p.name.toUpperCase():list.length+' TRACKS / '+(sub==='unsorted'?'UNSORTED':'ALL LOCAL')));
 if(p){actions.append(btn('‹ BACK',()=>{detail=null;renderLibrary()}),btn('+ ADD',()=>chooseSongs(p)),btn('× DELETE',()=>confirmDelete(p)));}else actions.append(btn('+ IMPORT',()=>native('importFiles')),btn('↻',()=>native('sync')));
 h.append(actions);card.append(h);const search=node('input','search');search.placeholder='search songs or artists';search.type='search';search.value=query;card.append(search);
 let rows=node('div');card.append(rows);const draw=()=>{rows.replaceChildren();const filtered=list.filter(t=>searchMatch(t,query));if(!filtered.length)rows.append(node('p','empty',list.length?'No matching songs.':'No music here yet. Import some audio.'));
 filtered.forEach((t,i)=>{let r=node('div','track');r.dataset.id=t.id;r.classList.toggle('playing',t.id===state.id);let title=btn('',()=>playList(list,t.id),'tracktext');title.append(node('strong','',t.title),node('small','',t.artist));let timer;
 title.addEventListener('contextmenu',e=>{e.preventDefault();editSong(t)});title.addEventListener('pointerdown',()=>timer=setTimeout(()=>editSong(t),550));for(const ev of ['pointerup','pointercancel','pointerleave'])title.addEventListener(ev,()=>clearTimeout(timer));
 r.append(node('span','number',String(i+1).padStart(2,'0')),title,btn('⋯',()=>songActions(t,p),'add'));rows.append(r)})};search.oninput=()=>{query=search.value;draw()};draw();pane.append(card);
}
function modal(kicker,title,build){$('dialogKicker').textContent=kicker;$('dialogTitle').textContent=title;$('dialogBody').replaceChildren();$('dialogFooter').replaceChildren();build($('dialogBody'),$('dialogFooter'));if(!$('dialog').open)$('dialog').showModal()}
const close=()=>$('dialog').close();
function field(value,placeholder){let e=node('input','field');e.value=value;e.placeholder=placeholder;return e}
function createPlaylist(){modal('VEILRADIO / NEW PLAYLIST','a little collection.',(body,foot)=>{let input=field('','playlist name');body.append(input);foot.append(btn('CANCEL',close),btn('CREATE',()=>{let name=input.value.trim();if(!name)return;playlists.push({id:Date.now().toString(36),name,ids:[]});close();playlistSave();detail=playlists.at(-1).id;renderLibrary()}))})}
function confirmDelete(p){modal('VEILRADIO / ARCHIVE','delete playlist?',(body,foot)=>{body.append(node('p','note','Your music files stay untouched.'));foot.append(btn('CANCEL',close),btn('DELETE',()=>{playlists=playlists.filter(x=>x.id!==p.id);detail=null;close();playlistSave()}))})}
function chooseSongs(p){const selected=new Set(p.ids);modal('VEILRADIO / ADD TO PLAYLIST','choose your songs.',(body,foot)=>{let input=node('input','search');input.placeholder='search songs or artists';input.type='search';let list=node('div','multi-list'), count=node('span','note',selected.size+' SELECTED');body.append(input,list);function draw(){list.replaceChildren();for(const t of tracks.filter(t=>searchMatch(t,input.value))){let row=node('label','select-song'), check=node('input');check.type='checkbox';check.checked=selected.has(t.id);check.onchange=()=>{check.checked?selected.add(t.id):selected.delete(t.id);count.textContent=selected.size+' SELECTED'};let text=node('span','',t.title);text.append(node('small','',t.artist));row.append(check,text);list.append(row)}}input.oninput=draw;draw();foot.append(count,btn('DONE',()=>{p.ids=[...selected];close();playlistSave()}))})}
function editSong(t){modal('VEILRADIO / LOCAL METADATA','edit song.',(body,foot)=>{let artist=field(t.artist,'Artist'), title=field(t.title,'Song title');body.append(node('span','eyebrow','ARTIST'),artist,node('span','eyebrow','SONG TITLE'),title,node('p','note','Changes are saved in Veilradio only. Your audio file stays untouched.'));foot.append(btn('CANCEL',close),btn('SAVE',()=>{if(!title.value.trim())return;native('edit',t.id,title.value.trim(),artist.value.trim());close()}))})}
function songActions(t,p){modal('VEILRADIO / LOCAL ARCHIVE',t.title,(body,foot)=>{body.append(btn('EDIT METADATA',()=>editSong(t)));if(p)body.append(btn('REMOVE FROM PLAYLIST',()=>{p.ids=p.ids.filter(id=>id!==t.id);close();playlistSave()}));for(const pl of playlists.filter(x=>x!==p))body.append(btn('+ '+pl.name,()=>{if(!pl.ids.includes(t.id))pl.ids.push(t.id);close();playlistSave();toast('Added to '+pl.name)}));foot.append(btn('DONE',close))})}
function toggleSetting(card,label,k){let row=node('label','',label), check=node('input');check.type='checkbox';check.checked=!!settings[k];check.onchange=()=>{settings[k]=check.checked;persist()};row.append(check);card.append(row)}
function renderSettingsKeepPosition(){const y=$('settings').scrollTop;renderSettings();$('settings').scrollTop=y}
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
   card.setAttribute('aria-pressed',String(settings.mapMotion===key));const visual=node('div','motion-demo '+key);visual.style.backgroundImage='url("'+artworkUrl(settings.art||art)+'")';const crop=node('i','motion-crop');crop.style.backgroundImage=visual.style.backgroundImage;visual.append(crop,node('small','','[ F_01 / 2.8x ]'));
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
   preview.append(node('span','float-crop'),node('div','float-title','crystallic heart'),node('span','float-transport','‹  ▶  ›'));const copy=node('div','choice-copy');copy.append(node('strong','',v.name),node('small','',v.desc));card.append(preview,copy,node('span','choice-check',settings.floatingStyle===key?'●':'○'));list.append(card)
  }body.append(list);foot.append(btn('CLOSE',close))
 })
}
function selectFont(role){
 const key=roleKey[role], sample=role==='title'?'crystallic heart':role==='artist'?'perfumethief':'[ OPTICAL PLATE / 01 ]';
 modal('HERMETIC / TYPE SPECIMENS',role==='heading'?'heading typeface.':role+' typeface.',(body,foot)=>{
  const list=node('div','choice-list font-list');for(const [id,f] of Object.entries(typography)){
   const selected=(settings[key]||'skin')===id;
   const card=btn('',()=>{settings[key]=id;persist();close();renderSettingsKeepPosition()},'choice-card font-option'+(selected?' selected':''));
   card.setAttribute('aria-pressed',String(selected));const copy=node('div','font-copy');const specimen=node('span','type-sample',sample);specimen.style.fontFamily=(f.family||typography[activeTheme()[role]].family)+', Index, sans-serif';
   copy.append(node('span','font-name',f.name),specimen,node('small','',f.desc));card.append(copy,node('span','choice-check',selected?'●':'○'));list.append(card)
  }body.append(list);foot.append(btn('+ IMPORT FONT',()=>{close();native('importFont')}),btn('CLOSE',close))
 })
}
function fontSettings(pane){
 const card=node('div','setting');card.append(node('h2','','role typography'));
 for(const role of Object.keys(roleKey)){
  const saved=typography[settings[roleKey[role]]]||typography.skin;
  choiceRow(card,role==='heading'?'Headings':role[0].toUpperCase()+role.slice(1),saved.name,()=>selectFont(role));
 }
 const specimen=node('div','type-preview');specimen.append(node('span','preview-heading','HERMETIC / TYPE SPECIMEN'),node('div','preview-title','crystallic heart'),node('div','preview-artist','perfumethief'));card.append(specimen,btn('+ IMPORT OTF / TTF',()=>native('importFont')),btn('RESTORE SKIN TYPOGRAPHY',()=>{for(const k of Object.values(roleKey))settings[k]='skin';persist();renderSettingsKeepPosition()}));pane.append(card)
}
function chooseArtwork(id){const y=$('settings').scrollTop;settings.art=id;settings.themeArt={...settings.themeArt,[settings.theme]:id};persist();renderSettings();$('settings').scrollTop=y}
function artworkChoice(id,ix){
 const custom=typeof id==='string',b=btn(String(ix+1).padStart(2,'0'),()=>{if(!b._longPressed)chooseArtwork(id);b._longPressed=false},'art-choice'+(settings.art===id?' active':'')+(custom?' custom':''));
 b.style.backgroundImage='url("'+artworkUrl(id)+'")';b.setAttribute('aria-label',custom?'Your image '+(ix-10):'Original artwork '+id);
 if(custom){let timer=null,x=0,y=0;const cancel=()=>{clearTimeout(timer);timer=null};const remove=()=>{cancel();if(b._longPressed)return;b._longPressed=true;native('deleteArt',id);toast('Image removed')};b.addEventListener('pointerdown',e=>{b._longPressed=false;x=e.clientX;y=e.clientY;cancel();timer=setTimeout(remove,650)});b.addEventListener('pointermove',e=>{if(Math.abs(e.clientX-x)+Math.abs(e.clientY-y)>12)cancel()});for(const ev of ['pointerup','pointercancel','pointerleave'])b.addEventListener(ev,cancel);b.addEventListener('contextmenu',e=>{e.preventDefault();remove()})}
 return b
}
function rangeSetting(card,label,key,min,max,step,suffix=''){
 const row=node('label','',label), value=node('span','',settings[key]+suffix), slider=node('input');slider.type='range';slider.min=min;slider.max=max;slider.step=step;slider.value=settings[key];slider.setAttribute('aria-label',label);
 slider.oninput=()=>{settings[key]=Number(slider.value);value.textContent=slider.value+suffix;persist()};row.append(value,slider);card.append(row)
}
function themePicker(pane){
 const card=node('div','setting');card.append(node('h2','','visual family'));const grid=node('div','theme-grid');
 for(const [key,t] of Object.entries(themeSpecs)){
  const b=btn('',()=>{settings.theme=key;settings.art=settings.themeArt?.[key]??t.art;persist();renderSettingsKeepPosition()},'theme-card'+(settings.theme===key?' active':''));
  b.setAttribute('aria-pressed',String(settings.theme===key));const thumb=node('span','theme-thumb '+key);thumb.style.backgroundImage='url('+artworkUrl(t.art)+')';
  const lab=node('div','thumb-label');lab.append(node('small','',t.plate),node('span','thumb-title','crystallic heart'),node('small','','perfumethief'));lab.style.fontFamily=typography[t.title].family;const transport=node('span','thumb-transport','‹     ▶     ›');thumb.append(lab,transport);b.append(thumb,node('span','',t.name));grid.append(b);
 }
 card.append(grid,node('p','note','SIX FORMS / Save an individual wallpaper for each.'));pane.append(card)
}
function renderSettings(){
 const pane=$('settingsPane');pane.replaceChildren();document.querySelectorAll('[data-setting]').forEach(e=>e.classList.toggle('active',e.dataset.setting===settings.last));
 if(settings.last==='layout'){
  themePicker(pane);let f=node('div','setting');f.append(node('h2','','window / system'),node('p','note','Hermetic floating player inherits the selected skin and typography.'));choiceRow(f,'Floating form',floatingOptions[settings.floatingStyle]?.name||'Specimen strip',selectFloating);f.append(btn('FLOAT OVER APPS',floatPlayer),btn('ENABLE MEDIA NOTIFICATIONS',()=>native('notifications')));pane.append(f);
 }else if(settings.last==='look'){
  themePicker(pane);let m=node('div','setting');m.append(node('h2','','specimen mapping'));toggleSetting(m,'Specimen overlay','mapEnabled');choiceRow(m,'Animation',motionOptions[settings.mapMotion]?.name||'Subtle',selectMotion);rangeSetting(m,'Specimens','mapCount',1,4,1);rangeSetting(m,'Magnification','mapZoom',1.5,4,.1,'x');rangeSetting(m,'Opacity','mapOpacity',20,100,1,'%');m.append(btn('[ REGENERATE COMPOSITION ]',()=>{window.Specimen.regenerate();show('player')}));pane.append(m);
  let card=node('div','setting');card.append(node('h2','','visual library'));let grid=node('div','swatches');grid.append(btn('ROTATE / '+String(artworkList().length).padStart(2,'0'),()=>chooseArtwork(0),'art-choice'+(!settings.art?' active':'')),btn('+ YOUR IMAGES',()=>native('importArt'),'art-choice add-art'));for(const [ix,i] of artworkList().entries()){let b=artworkChoice(i,ix);b.textContent=artworkNames[i]||('YOUR IMAGE '+(ix-10));b.dataset.image='true';grid.append(b)}card.append(grid,node('p','note','Hold one of your own images to remove it. Built-in artwork is protected.'));pane.append(card);
 }else if(settings.last==='type'){
  fontSettings(pane);
 }else if(settings.last==='audio'){
  let card=node('div','setting');card.append(node('h2','','audio output'));let label=node('label','','Volume'), val=node('span','',Math.round((state.volume??1)*100)+'%'), slider=node('input');val.id='volumeLabel';slider.id='volume';slider.type='range';slider.min=0;slider.max=100;slider.value=Math.round((state.volume??1)*100);slider.oninput=()=>{val.textContent=slider.value+'%';native('volume',+slider.value/100)};label.append(val,slider);card.append(label,btn('BLUETOOTH / SYSTEM ROUTING',()=>native('audioSettings')));pane.append(card);
 }else{
  let card=node('div','setting');card.append(node('h2','','discord presence'),node('p','note','Android Rich Presence is not connected yet. SDK integration is required.'));let input=field(settings.discord,'Discord application ID');input.onchange=()=>{settings.discord=input.value.trim();persist()};card.append(input);pane.append(card);
  let tg=node('div','setting');tg.append(node('h2','','telegram'),node('p','note','Optional notification access detects Telegram media sessions, not chat messages. Nothing is sent to Discord.'));let status=node('p','note','Not connected');status.id='telegramStatus';tg.append(status,btn('OPEN NOTIFICATION ACCESS',()=>native('telegramPermission')));pane.append(tg)
 }pane.append(node('p','note','VEILRADIO. / HERMETIC • 01.05'));
}
document.querySelectorAll('[data-sub]').forEach(b=>b.onclick=()=>{sub=b.dataset.sub;detail=null;query='';renderLibrary()});document.querySelectorAll('[data-setting]').forEach(b=>b.onclick=()=>{settings.last=b.dataset.setting;persist();renderSettings()});
$('play').onclick=$('cplay').onclick=togglePlay;$('next').onclick=$('cnext').onclick=()=>native('next');$('previous').onclick=$('cprev').onclick=()=>native('previous');$('title').onclick=$('compactTitle').onclick=spotify;
$('repeat').onclick=()=>native('repeat',!state.repeat);$('shuffle').onclick=()=>native('shuffle',!state.shuffle);
$('seek').onpointerdown=()=>seeking=true;$('seek').oninput=()=>{$('elapsed').textContent=secs(+$('seek').value);$('seek').style.setProperty('--pct',100*(+$('seek').value)/Math.max(1,+$('seek').max)+'%');seeking=true};$('seek').onchange=()=>{native('seek',+$('seek').value);seeking=false};$('seek').onpointercancel=()=>seeking=false;
function floatPlayer(){if(bridge){native('floatPlayer',JSON.stringify({art:String(settings.art||art),theme:settings.theme,style:settings.floatingStyle,titleFont:typography[roleFont('title')].file,artistFont:typography[roleFont('artist')].file,headingFont:typography[roleFont('heading')].file}));return}shell.classList.add('compact-mode');$('compact').hidden=false}
$('logo').onclick=()=>show('player');$('more').onclick=floatPlayer;$('expand').onclick=()=>{shell.classList.remove('compact-mode');$('compact').hidden=true;window.Specimen.layout()};
$('discord').onclick=()=>{settings.last='sharing';persist();show('settings')};
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input:not([type=range]),textarea'))e.preventDefault()});
syncCustomFonts();applySettings();show('player');refresh();setInterval(refresh,450);
