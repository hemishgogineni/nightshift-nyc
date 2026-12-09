import {createInput} from './core/input.js';
import {createMission} from './core/missions.js';
import {createSound} from './audio/sound.js';
import {makeMap} from './ui/map.js';
const $=id=>document.getElementById(id);
const names=['Meridian GT','Vantage RS','Apex Touring','Vector X','Arc Prototype'];
const colors=['#444b50','#a32321','#d4d4ca','#285976','#c59b43','#233a2d'];
const prefs={quality:'High',time:'Dusk',weather:'Clear',volume:.65,muted:false,model:0,paint:colors[0],wins:0,cockpit:false};
try{Object.assign(prefs,JSON.parse(localStorage.getItem('nightshift-1')||'{}'))}catch{}
prefs.model=Math.max(0,Math.min(names.length-1,Number(prefs.model)||0,Number(prefs.wins)||0));
function save(){try{localStorage.setItem('nightshift-1',JSON.stringify(prefs))}catch{}}
const audio=createSound(),drawMap=makeMap($('map'));
let game,mode='menu',screen='',debug=false,toastTimer,last=0,hudTime=0,drag=false,opener=null;
function notify(s){$('toast').textContent=s;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',3500)}
const mission=createMission((name,t)=>{prefs.wins++;save();notify(name+' complete · '+t.toFixed(1)+' s'+(prefs.wins<5?' · '+names[prefs.wins]+' unlocked':''));objective()});
function homeValues(){$('activeCar').textContent=names[prefs.model];$('conditions').textContent=prefs.time+' / '+prefs.weather;$('volume').classList.toggle('off',prefs.muted);$('volume').setAttribute('aria-pressed',String(!prefs.muted));audio.setVolume(prefs.muted?0:prefs.volume)}
function objective(){$('objective').innerHTML=mission.name?'<span></span> <button data-go="cancelMission">End run</button>':'Free roam · <button data-go="mission">Start mission</button>';if(mission.name)$('objective').firstChild.textContent=mission.label}
function setMode(v){mode=v;$('menu').hidden=v!=='menu';$('hud').hidden=v!=='drive';$('photoBar').hidden=v!=='photo';$('debug').hidden=!debug||!['drive','photo','pause'].includes(v);if(v==='drive'){input.clear();document.activeElement?.blur();audio.start();objective()}else audio.suspend()}
const select=(label,key,opts)=>'<label class="field">'+label+'<select data-pref="'+key+'">'+opts.map(v=>'<option '+(prefs[key]===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>';
const button=(go,title,cls='minor')=>'<button class="'+cls+'" data-go="'+go+'">'+title+'</button>';
function panel(which){
  if(!$('panel').hidden&&screen===which)return;
  if($('panel').hidden)opener=document.activeElement;
  screen=which;if(mode==='drive'||mode==='photo')setMode('pause');
  const title={settings:'Settings',garage:'Garage',pause:'Paused',controls:'Controls',error:'Engine unavailable'}[which];
  let body='';
  if(which==='garage'){
    body=names.map((name,i)=>'<button class="vehicleRow '+(prefs.model===i?'active':'')+'" data-model="'+i+'" '+(prefs.wins<i?'disabled':'')+'><b>'+name+'</b><span>'+(prefs.model===i?'Selected':prefs.wins<i?'Unlock at '+i+' mission'+(i>1?'s':''):'Select')+'</span></button>').join('')+'<div class="field">Paint<div class="swatches">'+colors.map((c,i)=>'<button aria-label="'+['Graphite','Red','Pearl','Blue','Gold','Forest'][i]+' paint" class="swatch '+(prefs.paint===c?'active':'')+'" data-paint="'+c+'" style="background:'+c+'"></button>').join('')+'</div></div>';
  }else if(which==='settings'){
    body=select('Graphics quality','quality',['Low','Medium','High','Ultra'])+select('Time of day','time',['Dawn','Day','Dusk','Night'])+select('Weather','weather',['Clear','Rain'])+'<label class="field">Master volume<input type="range" min="0" max="100" value="'+Math.round(prefs.volume*100)+'" data-pref="volume"></label>';
  }else if(which==='controls'){
    body=[['Accelerate / brake or reverse','W / S','RT / LT'],['Steer','A / D','Left stick'],['Handbrake','Space','B'],['Lift / air rotation','↑ · I/K · Q/E','LB · Right stick'],['Camera / reset','C / R','Y / Back'],['Photo / capture','F / Enter','D-pad ↑ / A'],['Pause','Esc','Start'],['Performance overlay','F3','']].map(([a,b,c])=>'<div class="binding"><span>'+a+'</span><kbd>'+b+(c?' · '+c:'')+'</kbd></div>').join('');
  }else if(which==='pause')body='<div class="menuList">'+button('resume','Resume drive','primary')+button('garage','Garage')+button('settings','Settings')+button('controls','Controls')+button('photo','Photo mode')+button('home','Main menu')+'</div>';
  else body='<p class="help error">This browser could not start the 3D renderer. Enable hardware acceleration and WebGL2, then try again.</p>'+button('home','Main menu');
  $('dialog').innerHTML='<div class="dialogHead"><h2 id="dialogTitle">'+title+'</h2><button class="close" data-go="close" aria-label="Close">×</button></div>'+body;$('panel').hidden=false;$('dialog').querySelector('button')?.focus()
}
function closePanel(){const previous=screen;screen='';$('panel').hidden=true;if(mode==='pause'){if(previous==='pause'){setMode('drive')}else panel('pause')}else opener?.focus?.()}
async function start(){if(mode==='loading')return;setMode('loading');$('loading').hidden=false;
  try{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));if(!game){const mod=await import('./core/game.js');game=await mod.createGame($('viewport'),prefs,mission,audio)}game.settings();game.setTime(prefs.time);setMode('drive');last=performance.now()}
  catch(e){console.error(e);setMode('menu');panel('error')}finally{$('loading').hidden=true}}
function action(a){
  if(a==='debug'){debug=!debug;$('debug').hidden=!debug||!game||mode==='menu';return}
  if(a==='pause'){if(!$('panel').hidden)closePanel();else if(mode==='drive')panel('pause');else if(mode==='photo')setMode('drive');return}
  if(a==='capture'&&mode==='photo'){game.capture();return}
  if(a==='photo'&&game&&mode!=='menu'){if(mode==='photo')setMode('drive');else{screen='';$('panel').hidden=true;setMode('photo');game.photo()}return}
  if(mode!=='drive')return;if(a==='camera'){prefs.cockpit=!prefs.cockpit;save()}if(a==='reset'){game.reset();notify('Vehicle reset')}
}
const input=createInput(action);
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el)return;
 if(el.id==='drive'){start();return}
 if(el.id==='volume'){prefs.muted=!prefs.muted;save();homeValues();return}
 if(el.id==='capture'){game.capture();return}if(el.id==='exitPhoto'){setMode('drive');return}
 if(el.hasAttribute('data-model')||el.dataset.paint){if(el.dataset.paint)prefs.paint=el.dataset.paint;else prefs.model=Number(el.dataset.model);save();homeValues();game?.settings();screen='';panel('garage');return}
 const a=el.dataset.go;if(!a)return;
 if(['controls','settings','garage','pause'].includes(a)){panel(a);return}
 if(a==='close'){closePanel();return}if(a==='resume'){screen='';$('panel').hidden=true;setMode('drive');return}
 if(a==='home'||a==='menu'){screen='';$('panel').hidden=true;setMode('menu');return}
 if(a==='photo'){action(a);return}if(a==='mission'){mission.begin(prefs.wins);objective();notify('Drive through the lime checkpoints')}if(a==='cancelMission'){mission.cancel();objective()}
});
document.addEventListener('input',e=>{const k=e.target.dataset.pref;if(!k)return;prefs[k]=k==='volume'?Number(e.target.value)/100:e.target.value;if(k==='volume')prefs.muted=false;save();homeValues();game?.settings();if(k==='time')game?.setTime(prefs.time)});
document.addEventListener('keydown',e=>{if(e.key!=='Tab'||$('panel').hidden)return;const list=$('dialog').querySelectorAll('button:not(:disabled),input,select'),first=list[0],end=list[list.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();end.focus()}else if(!e.shiftKey&&document.activeElement===end){e.preventDefault();first.focus()}});
window.addEventListener('resize',()=>{game?.resize();if(mode==='photo')game.photo()});
window.addEventListener('blur',()=>{if(mode==='drive')panel('pause')});
$('viewport').addEventListener('pointerdown',e=>{if(mode==='photo'){drag=true;e.target.setPointerCapture(e.pointerId)}});$('viewport').addEventListener('pointermove',e=>{if(drag&&mode==='photo')game.orbit(e.movementX,e.movementY)});$('viewport').addEventListener('pointerup',()=>drag=false);$('viewport').addEventListener('wheel',e=>{if(mode==='photo')game.zoom(e.deltaY)});
function loop(now){requestAnimationFrame(loop);const dt=Math.min(.2,(now-last)/1000);last=now;const state=input.read();if(mode!=='drive'||!game)return;game.frame(dt,state);hudTime+=dt;if(hudTime<.12)return;hudTime=0;
 const car=game.car,p=car.group.position;$('speed').textContent=String(Math.round(car.speed)).padStart(3,'0');$('tach').value=car.rpm;$('revs').textContent=Math.round(car.rpm)+' RPM';$('district').textContent=game.district(p.x,p.z);drawMap(p,car.group.quaternion,mission.target);
 if(mission.target)$('objective').firstChild.textContent=mission.label+' · '+Math.round(Math.hypot(p.x-mission.target[0],p.z-mission.target[1]))+' m';
 if(debug){const s=game.stats;$('debug').textContent=s.fps+' FPS · '+s.quality+' @ '+s.pixelRatio.toFixed(2)+'×\n'+s.drawCalls+' draw calls · '+s.triangles.toLocaleString()+' triangles\n'+s.geometries+' geometries · '+s.textures+' textures'+(s.memory?' · '+s.memory+' MiB heap':'')}
}
homeValues();requestAnimationFrame(loop);
