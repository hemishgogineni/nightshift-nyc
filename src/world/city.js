import * as T from 'three';
import {cityMaterials} from './materials.js';

const GRID=100, VIEW=4, DETAIL=2;
function hash(x,z,s=0){
  let h=Math.imul(x+1013,374761393)+Math.imul(z+277,668265263)+Math.imul(s+53,1274126177)|0;
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
export function district(x,z){
  if(z<-400)return 'Brooklyn Waterfront';
  if(z< -300)return 'East River';
  if(z>225 && z<355 && x>=-150 && x<=350)return 'East Side Parkway';
  if(x>200)return 'Navy Yard';
  if(x< -200||z>200)return 'Brownstone Row';
  return 'Midtown';
}

export function createCity(scene,world,RAPIER){
  const m=cityMaterials(),box=new T.BoxGeometry(1,1,1),crown=new T.IcosahedronGeometry(1,1),cyl=new T.CylinderGeometry(.5,.5,1,10);
  const temp=new T.Object3D(),from=new T.Vector3(),to=new T.Vector3(),axis=new T.Vector3(0,1,0),id=new T.Quaternion(),parts=new Map(),colliders=new Map();
  const ground=world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.halfspace?RAPIER.ColliderDesc.halfspace({x:0,y:1,z:0}):RAPIER.ColliderDesc.cuboid(1e5,.5,1e5).setTranslation(0,-.5,0),ground);

  function batch(key,geo,mat){
    parts.set(key,{geo,mat,data:[],used:0,mesh:null});
  }
  for(const name of ['road','stone','dark','roof','cream','white','yellow','pole','brick','water','lamp','red','green','cable','bark'])batch(name,box,m[name]);
  batch('leaf',crown,m.leaf);batch('leaf2',crown,m.leaf2);batch('tank',cyl,m.dark);
  for(let i=0;i<4;i++){batch('f'+i,box,m.facades[i]);batch('ad'+i,box,m.ads[i]);}
  let activeKey=null,creating=false;
  function collider(x,y,z,w,h,d,angle=0){
    if(!creating)return;
    const desc=RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z);
    if(angle)desc.setRotation({x:0,y:0,z:Math.sin(angle/2),w:Math.cos(angle/2)});
    colliders.get(activeKey).push(world.createCollider(desc,ground));
  }
  function record(key){
    const b=parts.get(key);
    if(b.used===b.data.length)b.data.push(new T.Matrix4());
    b.data[b.used++].copy(temp.matrix);
  }
  function add(key,x,y,z,w,h,d,ry=0,rz=0){
    temp.position.set(x,y,z);temp.scale.set(w,h,d);temp.rotation.set(0,ry,rz);temp.updateMatrix();record(key);
  }
  function strut(x1,y1,z1,x2,y2,z2,r){
    from.set(x1,y1,z1);to.set(x2,y2,z2).sub(from);
    temp.position.copy(from).addScaledVector(to,.5);temp.scale.set(r,to.length(),r);
    temp.quaternion.setFromUnitVectors(axis,to.normalize());temp.updateMatrix();record('cable');temp.quaternion.copy(id);
  }
  function tree(x,z,size){
    add('bark',x,1.7,z,.36,3.4,.36);
    add('leaf',x,4.5,z,2.1*size,3*size,2.1*size);
    add('leaf2',x+.65,5.25,z+.45,1.6*size,2.2*size,1.7*size);
  }
  function streetlamp(x,z,sign){
    add('pole',x,3.4,z,.13,6.8,.13);
    add('pole',x+sign*.88,6.79,z,1.9,.15,.14);
    add('lamp',x+sign*1.65,6.7,z,.86,.13,.38);
  }
  function roads(x,z,near,river){
    add('road',x,-.055,z+50,22,.1,100);
    add('road',x+50,-.052,z,100,.10,22);
    if(!near)return;
    for(let j=19;j<=85;j+=13){
      add('white',x-5.5,.015,z+j,.13,.018,4.7);add('white',x+5.5,.015,z+j,.13,.018,4.7);
      add('white',x+j,.015,z+5.5,4.7,.018,.13);add('white',x+j,.015,z-5.5,4.7,.018,.13);
    }
    for(const offset of [-.16,.16]){
      add('yellow',x+offset,.017,z+50,.12,.02,75);
      add('yellow',x+50,.016,z+offset,75,.02,.12);
    }
    for(let i=-8;i<=8;i+=2){
      for(const o of [-12,12]){
        add('white',x+i,.016,z+o,.73,.02,2.7);add('white',x+o,.017,z+i,2.7,.02,.73);
      }
    }
    if(!river){streetlamp(x+11.6,z+24,-1);streetlamp(x-11.6,z+72,1);}
    add('pole',x+11.9,3.45,z+11.9,.23,6.9,.23);add('pole',x+7.45,6.8,z+11.9,9,.16,.16);
    add('dark',x+3.2,6.37,z+11.9,.58,1.3,.55);add('green',x+3.2,6.02,z+12.2,.3,.26,.07);
    add('dark',x+11.9,5.9,z+11.9,.61,1.2,.58);add('red',x+12.23,6.21,z+11.9,.07,.26,.3);
  }
  function bridge(x,z,near){
    add('water',x+50,-2.9,z+50,101,.2,100);
    for(const side of [-1,1]){
      const bx=x+side*10.8;
      add('stone',bx,.46,z+50,.56,.92,97);collider(bx,.46,z+50,.56,.92,97);
      add('pole',bx,1.35,z+50,.15,.14,97);
      for(const dz of [15,85]){
        add('stone',bx,10,z+dz,2.3,22,3);
        add('cream',bx,21,z+dz,2.95,.9,3.7);
        add('stone',x,17.8,z+dz,21,1.2,2.6);
      }
      if(near)for(let j=0;j<10;j++){
        const a=15+j*7, b=a+7, height=k=>6+15*((k-50)/35)**2;
        strut(bx,height(a),z+a,bx,height(b),z+b,.22);
        strut(bx,1,z+a,bx,height(a),z+a,.085);
      }
    }
  }
  function buildings(i,j,x,z,near){
    const area=district(x+50,z+50),downtown=area==='Midtown',industrial=area==='Navy Yard',brown=area==='Brownstone Row'||area==='Brooklyn Waterfront';
    add('stone',x+50,.075,z+50,77.8,.15,77.8);
    for(let a=0;a<2;a++)for(let b=0;b<2;b++){
      const k=2*a+b,px=x+32+a*36,pz=z+32+b*36,r=hash(i,j,k),w=23+6*r,d=23+6*hash(i,j,k+8);
      const height=downtown?30+105*r*r:industrial?8+10*r:11+15*r;
      const style=downtown?(r>.66?2:r>.28?0:3):(industrial?2:1);
      add('f'+style,px,height*.5+.2,pz,w,height,d);collider(px,height*.5,pz,w,height,d);
      add('roof',px,height+.25,pz,w+.3,.6,d+.3);
      if(downtown && r>.5){
        add('f'+style,px,height+5,pz,w*.78,9.8,d*.79);
        add('roof',px,height+10,pz,w*.8,.6,d*.8);
        if(r>.88)add('pole',px,height+16,pz,.42,12,.42);
      }else if(near){
        add('dark',px+2,height+1.1,pz+1,5,1.8,3.3);
        if(brown&&r>.42)add('tank',px-6,height+2.6,pz-3,3.7,4.4,3.7);
      }
      if(near){
        const facex=px+(a?1:-1)*(w/2+.12);
        add('dark',facex,2.3,pz,.48,4.5,d-1.2);
        for(let v=-1;v<=1;v++)add('cream',facex+(a?.24:-.24),2.15,pz+v*5.7,.14,2.8,.17);
        const zfront=pz+(b?1:-1)*(d*.5+.2);
        add('dark',px,3.7,zfront,w-1,1.2,1.8);
        if(downtown && (r>.65 || (i===0&&j===-1&&k===0)))add('ad'+Math.floor(hash(i,j,k+44)*4),facex,10.1,pz,.6,7.5,14.5,0);
        if(brown&&r>.2)for(let f=1;f<Math.floor(height/3.4);f++)add('pole',px+2,f*3.35,zfront,4.7,.15,1.1);
      }
    }
    if(near){for(const v of [26,52,77]){tree(x+13.6,z+v,.8+hash(i,j,v)*.3);tree(x+v,z+86,.85);}
      add('dark',x+15,.65,z+45,.9,1.3,.8);
      add('bark',x+16,.57,z+58,.7,.15,2.4);add('pole',x+16,.27,z+58,.4,.55,1.6);
    }
  }
  function parkway(i,j,x,z){
    if(j!==3||i< -1||i>2)return;
    const rise=i===-1?6:i===2?-6:0;
    const h=rise?3.04:6.04,A=Math.atan2(rise,100),len=Math.hypot(100,rise);
    add('road',x+50,h-.22,z+1,len,.44,16,0,A);collider(x+50,h-.22,z+1,len,.44,16,A);
    for(const side of [-1,1]){
      add('stone',x+50,h+.38,z+1+side*8,len,.75,.6,0,A);
      collider(x+50,h+.38,z+1+side*8,len,.75,.6,A);
    }
    if(!rise){add('stone',x+50,2.8,z+1,3.6,5.6,2.8);collider(x+50,2.8,z+1,3.6,5.6,2.8);}
    for(let n=0;n<8;n++)add('white',x+6+12*n,h+.018+(6+12*n-50)*rise/100,z+1,5,.02,.17,0,A);
  }
  let centerX=Infinity,centerZ=Infinity;
  function build(cx,cz){
    centerX=cx;centerZ=cz;
    const keep=new Set();
    for(const batch of parts.values())batch.used=0;
    for(let i=cx-VIEW;i<=cx+VIEW;i++)for(let j=cz-VIEW;j<=cz+VIEW;j++){
      const x=i*GRID,z=j*GRID,near=Math.abs(i-cx)<=DETAIL&&Math.abs(j-cz)<=DETAIL,river=j===-4;
      activeKey=i+','+j;creating=near&&!colliders.has(activeKey);if(near)keep.add(activeKey);if(creating)colliders.set(activeKey,[]);
      roads(x,z,near,river);
      if(river)bridge(x,z,near);else buildings(i,j,x,z,near);
      parkway(i,j,x,z);
    }
    for(const [key,items] of colliders)if(!keep.has(key)){for(const item of items)world.removeCollider(item,true);colliders.delete(key);}
    for(const [key,b] of parts){
      const size=b.used;
      if(!b.mesh||b.mesh.instanceMatrix.count<size){
        if(b.mesh){scene.remove(b.mesh);b.mesh.dispose();}
        b.mesh=new T.InstancedMesh(b.geo,b.mat,Math.max(8,Math.ceil(size*1.25)));
        b.mesh.name='City '+key;b.mesh.castShadow=/^f[0-3]$|leaf|stone|roof/.test(key);
        b.mesh.receiveShadow=true;scene.add(b.mesh);
      }
      b.mesh.count=size;
      for(let k=0;k<size;k++)b.mesh.setMatrixAt(k,b.data[k]);
      b.mesh.instanceMatrix.needsUpdate=true;b.mesh.computeBoundingSphere();
    }
  }
  build(0,0);
  const traffic=createTraffic(scene,world,RAPIER,m,box);
  let lastNight=-4,lastWet=-4;
  return {district,update(x,z,dt,night=0,wet=0){
    const cx=Math.floor(x/GRID),cz=Math.floor(z/GRID);if(cx!==centerX||cz!==centerZ)build(cx,cz);
    if(Math.abs(night-lastNight)>.015){lastNight=night;for(const f of m.facades)f.emissiveIntensity=.08+night*1.4;
      for(const ad of m.ads)ad.emissiveIntensity=.42+night*.85;m.lamp.emissiveIntensity=.7+night*3;m.road.userData.night.value=night;}
    if(Math.abs(wet-lastWet)>.02){lastWet=wet;m.road.roughness=.92-wet*.76;m.road.clearcoat=wet*.95;m.road.clearcoatRoughness=.13;m.road.userData.wet.value=wet;}
    traffic(x,z,dt);
  }};
}

function createTraffic(scene,world,RAPIER,m,box){
  const n=16, mesh=(geo,mat,count)=>{
    const batch=new T.InstancedMesh(geo,mat,count);batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.frustumCulled=false;scene.add(batch);return batch;
  };
  const paint=new T.MeshPhysicalMaterial({color:0xffffff,metalness:.55,roughness:.32,clearcoat:1});
  const glass=new T.MeshPhysicalMaterial({color:'#243642',metalness:.55,roughness:.2});
  const bodymesh=mesh(box,paint,n),glassmesh=mesh(box,glass,n),hood=mesh(box,paint,n),rim=mesh(box,m.dark,n*4),lights=mesh(box,m.lamp,n*2),tail=mesh(box,m.red.clone(),n*2);
  const paintColors=['#88969c','#b9bcba','#344a58','#c69b39','#67453f','#31383e'];
  const d=new T.Object3D(),rot=new T.Quaternion(),up=new T.Vector3(0,1,0);
  const cars=[];
  for(let i=0;i<n;i++){
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,-12,0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(.95,.64,2.14).setTranslation(0,.76,0),body);
    bodymesh.setColorAt(i,new T.Color(paintColors[i%paintColors.length]));hood.setColorAt(i,new T.Color(paintColors[i%paintColors.length]));
    cars.push({x:0,z:0,sign:i%2?1:-1,alongX:Math.floor(i/2)%2===1,index:i,body,v:11,reset:true});
  }
  const position={x:0,y:0,z:0};
  function place(batch,index,x,y,z,sx,sy,sz,car,angle){
    d.position.set(car.x+x*Math.cos(angle)+z*Math.sin(angle),car.height+y,car.z-x*Math.sin(angle)+z*Math.cos(angle));
    d.rotation.set(0,angle,0);d.scale.set(sx,sy,sz);d.updateMatrix();batch.setMatrixAt(index,d.matrix);
  }
  const trafficBatches=[bodymesh,glassmesh,hood,rim,lights,tail];
  let phase=0;
  return (px,pz,dt)=>{
    phase=(phase+dt)%20;
    const goZ=phase<10;
    m.red.emissive.set(goZ?'#e53425':'#56e9a8');m.red.color.copy(m.red.emissive);
    m.green.emissive.set(goZ?'#56e9a8':'#e53425');m.green.color.copy(m.green.emissive);
    for(const c of cars){
      const reset=c.reset||Math.abs(px-c.x)>235||Math.abs(pz-c.z)>235;
      if(reset){
        const i=c.index,s=c.sign;
        const center=Math.round((c.alongX?pz:px)/100)*100;
        const lane=center+((Math.floor(i/4)%3)-1)*100+(c.alongX?s:-s)*(i%4<2?3:7.8);
        const distance=(c.reset?[-188,-121,74,161][Math.floor(i/4)]:-s*209)+(i%4)*5;
        c.x=c.alongX?px+distance:lane;c.z=c.alongX?lane:pz+distance;c.reset=false;
        position.x=c.x;position.y=0;position.z=c.z;c.body.setTranslation(position,true);
      }
      const flow=c.alongX?c.x:c.z,ahead=((-(flow*c.sign)%100)+100)%100;
      let target=9+c.index%6;
      if((c.alongX?goZ:!goZ)&&ahead>10&&ahead<25)target=Math.min(target,Math.max(0,(ahead-14)*1.15));
      const gap=(c.alongX?px-c.x:pz-c.z)*c.sign,side=Math.abs(c.alongX?pz-c.z:px-c.x);
      if(gap>0&&gap<18&&side<2.2)target=Math.min(target,Math.max(0,(gap-6)*1.3));
      for(const other of cars){
        if(other===c||c.alongX!==other.alongX||c.sign!==other.sign)continue;
        const gap=(c.alongX?other.x-c.x:other.z-c.z)*c.sign,side=Math.abs(c.alongX?c.z-other.z:c.x-other.x);
        if(gap>0&&gap<17&&side<1.8)target=Math.min(target,Math.max(0,(gap-6)*1.1));
      }
      c.v+=Math.max(-dt*8,Math.min(dt*2.3,target-c.v));
      if(c.alongX)c.x+=c.v*c.sign*dt;else c.z+=c.v*c.sign*dt;
      const parkway=c.alongX&&Math.abs(c.z-301)<7.65&&c.x>=-100&&c.x<=300;
      c.height=parkway?Math.min(6.04,(c.x+100)*.06+.04,(300-c.x)*.06+.04):0;
      const angle=c.alongX?-c.sign*Math.PI/2:c.sign===1?Math.PI:0;
      rot.setFromAxisAngle(up,angle);position.x=c.x;position.y=c.height;position.z=c.z;
      c.body.setNextKinematicTranslation(position);c.body.setNextKinematicRotation(rot);
      place(bodymesh,c.index,0,.71,0,1.94,.65,4.4,c,angle);
      place(glassmesh,c.index,0,1.22,.16,1.61,.55,2.26,c,angle);
      place(hood,c.index,0,1.5,.18,1.64,.11,1.8,c,angle);
      for(let k=0;k<4;k++)place(rim,c.index*4+k,k%2?.91:-.91,.35,k<2?-1.33:1.35,.22,.57,.66,c,angle);
      for(let k=0;k<2;k++){
        place(lights,c.index*2+k,k?.70:-.70,.84,-2.21,.4,.12,.05,c,angle);
        place(tail,c.index*2+k,k?.70:-.70,.85,2.21,.43,.12,.05,c,angle);
      }
    }
    for(const b of trafficBatches)b.instanceMatrix.needsUpdate=true;
  };
}
