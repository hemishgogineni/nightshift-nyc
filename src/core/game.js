import * as T from 'three';
import R from '@dimforge/rapier3d-compat';
import {createPipeline} from '../render/pipeline.js';
import {createCity} from '../world/city.js';
import {createVehicle} from '../vehicles/index.js';
const times={Dusk:.72,Day:.50,Night:.02,Dawn:.27};
export async function createGame(canvas,prefs,mission,audio){
  await R.init();
  const world=new R.World({x:0,y:-9.81,z:0}),p=await createPipeline(canvas);
  const city=createCity(p.scene,world,R),car=await createVehicle(p.scene,world,R);
  const marker=new T.Mesh(new T.TorusGeometry(4.2,.09,6,64),new T.MeshBasicMaterial({color:0xd6ff46,toneMapped:false}));
  p.scene.add(marker);marker.visible=false;
  let clock=times[prefs.time],acc=0,quality,model=0,paint,az=.55,el=.28,distance=7;
  const center=new T.Vector3(),look=new T.Vector3();
  function settings(){if(quality!==prefs.quality)p.setQuality(quality=prefs.quality);if(model!==prefs.model)car.setModel(model=prefs.model);if(paint!==prefs.paint)car.setPaint(paint=prefs.paint)}
  function reset(){const v=car.group.position;car.reset(Math.round(v.x/100)*100+3,Math.round(v.z/100)*100+16);acc=0}
  car.reset(3,16);settings();
  function frame(dt,input){
    dt=Math.min(dt,.1);clock=(clock+dt/1200)%1;const pos=car.group.position,wet=prefs.weather==='Rain'?1:0;
    const night=p.updateEnvironment(dt,clock,wet,pos.x,pos.z);car.setWetness(wet);car.setNight(night);
    acc+=dt;while(acc>=1/60){city.update(pos.x,pos.z,1/60,night,wet);car.step(1/60,input);world.step();acc-=1/60}
    car.sync(acc*60);if(pos.y< -8)reset();car.updateCamera(p.camera,dt,prefs.cockpit);mission.tick(pos.x,pos.z,dt);
    marker.visible=!!mission.target;
    if(marker.visible){const target=mission.target;marker.position.set(target[0],3.7,target[1]);marker.quaternion.copy(p.camera.quaternion)}
    audio.update(dt,car.speed,car.rpm,input);if(car.impact>1.5)audio.impact(car.impact/12);
    p.render(dt,car.speed);
  }
  function photo(){center.copy(car.group.position);center.y+=.65;look.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));p.camera.position.copy(center).addScaledVector(look,distance);p.camera.lookAt(center);p.render(1/60,0)}
  function orbit(dx,dy){az-=dx*.009;el=Math.max(.06,Math.min(1.45,el+dy*.008));photo()}
  function zoom(d){distance=Math.max(2.8,Math.min(30,distance+d*.012));photo()}
  function capture(){photo();canvas.toBlob(blob=>{if(!blob)return;const a=document.createElement('a');a.download='nightshift-photo.png';a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)},'image/png')}
  return {frame,car,stats:p.stats,settings,reset,photo,orbit,zoom,capture,resize:p.resize,district:city.district,setTime(v){clock=times[v]},get clock(){return clock}};
}
