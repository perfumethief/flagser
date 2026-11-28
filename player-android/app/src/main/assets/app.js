'use strict';
const $=s=>document.getElementById(s), shell=$('shell'), bridge=window.Native;
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}, save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const native=(fn,...args)=>{try{return bridge?.[fn](...args)}catch(e){console.warn(fn,e)}};
const parse=(str,fallback)=>{try{return JSON.parse(str)}catch{return fallback}};
let settings=Object.assign({skin:'original',nav:'capsule',glass:'horizon',repeat:'brackets',ink:'dark',art:0,experimental:false,streaming:false,last:'layout',discord:'1575781282145632357'},read('settings',{}));
let playlists=read('playlists',[]), tracks=[], state={}, telegram={}, folders=[], tab='player', sub='all', detail=null, query='', art=1, lastTrack='', previousLibrary='', previousFolders='', previousScan=false, seeking=false, toastTimer;
const skins={original:'Original veil',petal:'Petal cabinet',spine:'Spine',obsidian:'Obsidian',pearl:'Pearl',datum:'Datum',iris:'Iris',veiled:'Veiled'};
const navs={capsule:'Current capsule',trace:'Upper trace',underscore:'Underscore',frame:'Veil frame',signal:'Signal',glyphs:'Glyphs',horizon:'Horizon',keys:'Outline keys',brackets:'Brackets'};
const glasses={horizon:'True Horizon',ice:'Ice sheet',clear:'Crystal clear',milk:'Milk glass',grey:'Grey veil',mist:'Mist'};
const repeatStyles={brackets:'Brackets',porcelain:'Porcelain',rim:'Luminous rim',paper:'Paper cut'};
const node=(tag,cls,txt)=>{let e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
function btn(label,fn,cls=''){const e=node('button',cls,label);e.type='button';e.onclick=fn;return e}
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2100)}
function persist(){save('settings',settings);applySettings()}
function applySettings(){shell.dataset.skin=settings.skin;shell.dataset.nav=settings.nav;shell.dataset.glass=settings.glass;$('repeat').dataset.repeat=settings.repeat;shell.style.setProperty('--player-ink',settings.ink==='white'?'#fff':settings.ink==='black'?'#111014':'#403843');applyArt();renderNav()}
function applyArt(){const i=settings.art||art;const url='url("art/'+i+'.webp")';$('art').style.backgroundImage=url;shell.style.setProperty('--cover',url)}
function renderNav(){const list=['player','playlists',...(settings.experimental?['expemode']:[]),...(settings.streaming?['streaming']:[]),'settings'];$('nav').replaceChildren(...list.map(t=>btn(t.toUpperCase(),()=>show(t),t===tab?'active':'')))}
function show(t){if(!$(t))return;tab=t;shell.dataset.tab=t;for(const p of document.querySelectorAll('.page'))p.hidden=p.id!==t;renderNav();if(t==='playlists')renderLibrary();if(t==='settings')renderSettings()}
const secs=ms=>{let s=Math.floor(Math.max(0,ms||0)/1000);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
function current(){return tracks.find(t=>t.id===state.id)||{title:state.title||'your music.',artist:state.artist||'a softer listening room'}}
function spotify(){let t=current();if(!state.id)return;native('copy','https://open.spotify.com/search/'+encodeURIComponent([t.artist,t.title].filter(Boolean).join(' ')));toast('Spotify search link copied')}
function playList(list,id){if(!state.ready){toast('Playback starting. Try again.');return}const ix=list.findIndex(t=>t.id===id);if(ix<0)return;native('queue',JSON.stringify(list.map(t=>t.id)),ix);show('player')}
function togglePlay(){if(!state.id&&tracks.length)playList(tracks,tracks[0].id);else if(!tracks.length)show('playlists');else native('toggle')}
const PLAY='<svg viewBox="0 0 24 24"><path d="m9 5 12 7-12 7Z"/></svg>', PAUSE='<svg viewBox="0 0 24 24"><path d="M8 5h3v14H8zM15 5h3v14h-3z"/></svg>';
function refresh(){
 const lib=native('library')||'[]', fd=native('folders')||'[]';
 if(lib!==previousLibrary){previousLibrary=lib;tracks=parse(lib,[]);if(tab==='playlists')renderLibrary()}
 if(fd!==previousFolders){previousFolders=fd;folders=parse(fd,[]);if(tab==='playlists'&&sub==='import')renderLibrary()}
 state=parse(native('state'),{});telegram=parse(native('telegram'),{});
 if(previousScan!==!!state.scanning){previousScan=!!state.scanning;if(tab==='playlists')renderLibrary();if(!previousScan)toast('Library synced')}
 const t=current();$('title').textContent=t.title;$('artist').textContent=t.artist||'';$('compactTitle').textContent=state.id?[t.artist,t.title].filter(Boolean).join(' — '):'veilradio.';
 if(state.id&&state.id!==lastTrack){if(lastTrack&&!settings.art){art=art%7+1;applyArt()}lastTrack=state.id;if(tab==='playlists')updatePlayingRows()}
 $('play').innerHTML=state.playing?PAUSE:PLAY;$('play').setAttribute('aria-label',state.playing?'Pause':'Play');$('cplay').textContent=state.playing?'Ⅱ':'▶';
 if(!seeking){$('seek').max=Math.max(1,state.duration||1);$('seek').value=state.position||0;$('elapsed').textContent=secs(state.position);$('total').textContent=secs(state.duration)}
 $('repeat').classList.toggle('on',!!state.repeat);$('repeat').setAttribute('aria-pressed',!!state.repeat);$('shuffle').classList.toggle('on',!!state.shuffle);$('shuffle').setAttribute('aria-pressed',!!state.shuffle);
 $('discord').textContent=telegram.title?'TELEGRAM / LIVE':'DISCORD / OFF';$('discord').classList.toggle('detected',!!telegram.title);
 if(document.activeElement!==$('volume'))$('volume').value=Math.round((state.volume??1)*100);$('volumeLabel').textContent=$('volume').value+'%';
 $('abStatus').textContent=(state.a>=0?'A '+secs(state.a):'A —')+'  /  '+(state.b>=0?'B '+secs(state.b):'B —');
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
function selector(card,label,key,values){let row=node('label','',label), select=node('select');for(const [k,v] of Object.entries(values)){let option=node('option','',v);option.value=k;option.selected=settings[key]===k;select.append(option)}select.onchange=()=>{settings[key]=select.value;persist()};row.append(select);card.append(row)}
function renderSettings(){let pane=$('settingsPane');pane.replaceChildren();document.querySelectorAll('[data-setting]').forEach(e=>e.classList.toggle('active',e.dataset.setting===settings.last));
 if(settings.last==='layout'){let card=node('div','setting');card.append(node('h2','','player layouts.'));let grid=node('div','swatches');for(const [key,label] of Object.entries(skins)){let b=btn('',()=>{settings.skin=key;persist();renderSettings()},'skin-card'+(key===settings.skin?' active':''));
 let thumb=node('span','thumb '+key,'Nameless');thumb.append(node('small','','‹     ▶     ›'));b.append(thumb,node('span','',label.toUpperCase()));grid.append(b)}card.append(grid);pane.append(card);
 let n=node('div','setting');n.append(node('h2','','navigation.'));selector(n,'NAV BAR','nav',navs);selector(n,'NAV BAR BG','glass',glasses);selector(n,'REPEAT ACTIVE','repeat',repeatStyles);pane.append(n);
 let f=node('div','setting');f.append(node('h2','','features.'));toggleSetting(f,'EXPERIMENTAL', 'experimental');toggleSetting(f,'STREAMING','streaming');f.append(btn('ENABLE MEDIA NOTIFICATIONS',()=>native('notifications')));pane.append(f)
 }else if(settings.last==='look'){let card=node('div','setting');card.append(node('h2','','visual library.'));selector(card,'FONT COLOUR','ink',{white:'White',dark:'Dark grey',black:'Black'});let grid=node('div','swatches');grid.append(btn('ROTATE / 07',()=>{settings.art=0;persist();renderSettings()},'art-choice'+(!settings.art?' active':'')));for(let i=1;i<=7;i++){let b=btn('0'+i,()=>{settings.art=i;persist();renderSettings()},'art-choice'+(settings.art===i?' active':''));b.style.backgroundImage='url(art/'+i+'.webp)';grid.append(b)}card.append(grid);pane.append(card)
 }else{let card=node('div','setting');card.append(node('h2','','discord presence.'),node('p','note','Android Rich Presence is not connected yet. The Discord Social SDK must be integrated before Veilradio can publish activity.'));
 let input=field(settings.discord,'Discord application ID');input.onchange=()=>{settings.discord=input.value.trim();persist()};card.append(input);pane.append(card);
 let tg=node('div','setting');tg.append(node('h2','','telegram.'),node('p','note','Optional notification access lets Veilradio detect Telegram music via Android media sessions. We do not read chat messages. Nothing is sent to Discord yet.'));let status=node('p','note','Not connected');status.id='telegramStatus';tg.append(status,btn('OPEN NOTIFICATION ACCESS',()=>native('telegramPermission')));pane.append(tg)
 }pane.append(node('p','note','VEILRADIO. / ANDROID 1.05'));
}
document.querySelectorAll('[data-sub]').forEach(b=>b.onclick=()=>{sub=b.dataset.sub;detail=null;query='';renderLibrary()});document.querySelectorAll('[data-setting]').forEach(b=>b.onclick=()=>{settings.last=b.dataset.setting;persist();renderSettings()});
$('play').onclick=$('cplay').onclick=togglePlay;$('next').onclick=$('cnext').onclick=()=>native('next');$('previous').onclick=$('cprev').onclick=()=>native('previous');$('title').onclick=$('compactTitle').onclick=spotify;
$('repeat').onclick=()=>native('repeat',!state.repeat);$('shuffle').onclick=()=>native('shuffle',!state.shuffle);
$('seek').onpointerdown=()=>seeking=true;$('seek').oninput=()=>{$('elapsed').textContent=secs(+$('seek').value);seeking=true};$('seek').onchange=()=>{native('seek',+$('seek').value);seeking=false};$('seek').onpointercancel=()=>seeking=false;
$('more').onclick=()=>{shell.classList.add('compact-mode');$('compact').hidden=false};$('expand').onclick=()=>{shell.classList.remove('compact-mode');$('compact').hidden=true};
$('discord').onclick=()=>{settings.last='sharing';persist();show('settings')};
$('volume').oninput=()=>{$('volumeLabel').textContent=$('volume').value+'%';native('volume',+$('volume').value/100)};$('bluetooth').onclick=()=>native('audioSettings');
function fx(){let speed=+$('speed').value,pitch=+$('pitch').value;$('speedLabel').textContent=speed.toFixed(2)+'×';$('pitchLabel').textContent=pitch+' ST';native('effects',speed,Math.pow(2,pitch/12))};$('speed').oninput=$('pitch').oninput=fx;$('resetFx').onclick=()=>{$('speed').value=1;$('pitch').value=0;fx()};
$('loopA').onclick=()=>{if(state.id)native('loop',state.position,-1)};$('loopB').onclick=()=>{if(state.a>=0&&state.position>state.a)native('loop',state.a,state.position);else toast('Set A before B')};$('loopClear').onclick=()=>native('loop',-1,-1);
applySettings();show('player');refresh();setInterval(refresh,450);
