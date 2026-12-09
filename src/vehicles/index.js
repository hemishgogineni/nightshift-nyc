import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { buildCar, cars } from './model.js'
export { cars } from './model.js'
const clamp=T.MathUtils.clamp
const mix=T.MathUtils.lerp

export async function createVehicle(scene,world,R){
  let selected=0,color='#c6cacc',model, assetVersion=0
  const group=new T.Group();scene.add(group)
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,1.15,0).setCanSleep(false).setLinearDamping(.045).setAngularDamping(1.35).setCcdEnabled(true))
  const collider=world.createCollider(R.ColliderDesc.cuboid(.9,.265,2.03).setTranslation(0,.03,0).setMass(1450).setFriction(.38).setRestitution(.09),body)
  const ctrl=world.createVehicleController(body)
  ctrl.indexUpAxis=1;ctrl.setIndexForwardAxis=2
  const down={x:0,y:-1,z:0},axle={x:-1,y:0,z:0}
  let speed=0,rpm=920,steer=0,forwardSpeed=0,spin=0,slip=0,impact=0,grounded=0,cameraReady=false,wetness=0
  const velocity=new T.Vector3(),lastVelocity=new T.Vector3(),localVelocity=new T.Vector3(),inverseRot=new T.Quaternion()
  const lastPos=new T.Vector3(),lastRot=new T.Quaternion(),nowPos=new T.Vector3(),nowRot=new T.Quaternion()
  const forward=new T.Vector3(),target=new T.Vector3(),desired=new T.Vector3(),look=new T.Vector3(),horizontal=new T.Vector3()
  const turnImpulse=new T.Vector3(),lift={x:0,y:0,z:0}
  const cameraOrigin=new T.Vector3(),cameraDirection=new T.Vector3()
  const cameraRay=new R.Ray(cameraOrigin,cameraDirection)
  let shakeTime=0
  const headlamps=[], lightingTarget=new T.Object3D()
  lightingTarget.position.set(0,-.2,-24);group.add(lightingTarget)
  for(const side of [-1,1]){
    const light=new T.SpotLight(0xd9edff,58,65,.44,.58,1.1)
    light.position.set(side*.77,.16,-2.05);light.target=lightingTarget;headlamps.push(light);group.add(light)
  }
  function setNight(n){for(const light of headlamps){light.intensity=62*n;light.visible=n>.04}}
  setNight(0)
  function disposeModel(m){
    const materials=new Set()
    m.root.traverse(o=>{if(!o.isMesh)return;o.geometry.dispose();for(const mat of [].concat(o.material))materials.add(mat)})
    materials.forEach(m=>m.dispose());group.remove(m.root)
  }
  async function useGLB(url,identity){
    try{
      const asset=await new GLTFLoader().loadAsync(url)
      if(identity!==assetVersion)return
      const mesh=asset.scene;const names=['Wheel_FL','Wheel_FR','Wheel_RL','Wheel_RR']
      for(let i=0;i<4;i++){const wheel=mesh.getObjectByName(names[i]);if(!wheel)continue
        const spinGroup=model.wheels[i].spin
        spinGroup.children.forEach(c=>c.visible=false);spinGroup.add(wheel);wheel.position.set(0,0,0)
      }
      mesh.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;if(/paint/i.test(o.material?.name||'')){o.material.dispose();o.material=model.paint}else if(/brakelight/i.test(o.material?.name||'')){o.material.dispose();o.material=model.tail}})
      model.chassis.visible=false;model.root.add(mesh)
    }catch(err){console.warn('Car asset unavailable. Using procedural body.',err.message)}
  }
  function setModel(index){
    selected=clamp(Math.floor(index),0,cars.length-1)
    if(model)disposeModel(model)
    model=buildCar(selected,color);group.add(model.root);assetVersion++
    const {track,axleZ,radius,config}=model
    collider.setHalfExtents({x:config.width*.455,y:.265,z:config.length*.436})
    for(let i=0;i<4;i++){
      const mount={x:(i%2?1:-1)*track,y:.11,z:(i<2?-1:1)*axleZ}
      if(i>=ctrl.numWheels())ctrl.addWheel(mount,down,axle,.33,radius)
      else {ctrl.setWheelChassisConnectionPointCs(i,mount);ctrl.setWheelRadius(i,radius)}
      ctrl.setWheelSuspensionStiffness(i,32);ctrl.setWheelSuspensionCompression(i,4.1)
      ctrl.setWheelSuspensionRelaxation(i,4.6);ctrl.setWheelMaxSuspensionTravel(i,.18)
      ctrl.setWheelMaxSuspensionForce(i,14500);ctrl.setWheelFrictionSlip(i,1.55)
      ctrl.setWheelSideFrictionStiffness(i,1)
    }
    if(config.glb && typeof window!=='undefined')void useGLB(config.glb,assetVersion)
  }
  setModel(0)
  function setPaint(hex){color=hex;model.paint.color.set(hex)}
  function reset(x=0,z=0,heading=0,height=1.05){
    nowPos.set(x,height,z);nowRot.setFromAxisAngle(down,-heading)
    body.setTranslation(nowPos,true);body.setRotation(nowRot,true)
    body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true)
    lastPos.copy(nowPos);lastRot.copy(nowRot);group.position.copy(nowPos);group.quaternion.copy(nowRot)
    lastVelocity.set(0,0,0);cameraReady=false;steer=0;impact=0;speed=0;rpm=920;spin=0
  }
  reset()
  function step(dt,input){
    lastPos.copy(body.translation());lastRot.copy(body.rotation())
    velocity.copy(body.linvel());inverseRot.copy(lastRot).invert();localVelocity.copy(velocity).applyQuaternion(inverseRot)
    speed=Math.hypot(localVelocity.x,localVelocity.z)*3.6;forwardSpeed=-localVelocity.z
    impact=Math.max(impact*Math.exp(-dt*16),Math.max(0,velocity.distanceTo(lastVelocity)-.72))
    lastVelocity.copy(velocity)
    const throttle=clamp(input.throttle||0,0,1),brake=clamp(input.brake||0,0,1)
    const reversing=brake>0&&forwardSpeed<.9,braking=!reversing&&brake>0
    const gear=clamp(Math.floor(speed/37)+1,1,6),gearedSpeed=speed-(gear-1)*37
    rpm=mix(rpm,clamp(1050+gearedSpeed*107+throttle*680+(gear-1)*240,900,7900),1-Math.exp(-dt*8))
    steer=mix(steer,(input.steer||0)*(.51/(1+speed*.013)),1-Math.exp(-dt*7))
    const eng=(throttle*model.config.power*2050*clamp(1-speed/246,0,1)-(reversing?brake*1100*clamp(1+forwardSpeed/12,0,1):0))
    const lateral=Math.abs(localVelocity.x)/Math.max(2,Math.abs(forwardSpeed))
    slip=clamp((lateral-.08)*1.9+(input.handbrake&&speed>13?.45:0),0,1)
    grounded=0
    for(let i=0;i<4;i++){
      const front=i<2,lock=!front&&input.handbrake
      ctrl.setWheelSteering(i,front?-steer:0)
      ctrl.setWheelEngineForce(i,-eng*(front?.91:1.09))
      ctrl.setWheelBrake(i,lock?410:braking?brake*(front?185:142):throttle||reversing?0:1.2)
      ctrl.setWheelFrictionSlip(i,(lock?.48:1.92- .42*clamp(lateral,0,1))*(1-.29*wetness))
      ctrl.setWheelSideFrictionStiffness(i,lock?.43:.99)
      if(ctrl.wheelIsInContact(i))grounded++
    }
    ctrl.updateVehicle(dt,R.QueryFilterFlags.EXCLUDE_SENSORS)
    if(input.boost){lift.y=body.mass()*dt*(velocity.y<8?17:9.2);body.applyImpulse(lift,true)}
    if(grounded<2&&(input.roll||input.pitch)){
      turnImpulse.set((input.pitch||0)*1850,0,-(input.roll||0)*1350).applyQuaternion(lastRot).multiplyScalar(dt)
      body.applyTorqueImpulse(turnImpulse,true)
    }
    spin-=forwardSpeed/model.radius*dt
    model.tail.emissiveIntensity=(braking||input.handbrake)?6:1.25
  }
  function sync(alpha=1){
    nowPos.copy(body.translation());nowRot.copy(body.rotation())
    group.position.lerpVectors(lastPos,nowPos,alpha);group.quaternion.slerpQuaternions(lastRot,nowRot,alpha)
    for(let i=0;i<4;i++){const w=model.wheels[i];w.steer.position.y=.11-(ctrl.wheelSuspensionLength(i)??.33);w.steer.rotation.y=i<2?-steer:0;w.spin.rotation.x=spin}
  }
  function updateCamera(camera,dt,cockpit=false){
    model.cabinView.visible=cockpit
    model.steeringWheel.rotation.z=steer*1.8
    forward.set(0,0,-1).applyQuaternion(group.quaternion)
    horizontal.set(forward.x,0,forward.z)
    if(horizontal.lengthSq()<.01)horizontal.set(0,0,-1);else horizontal.normalize()
    if(cockpit){
      desired.set(-.34,.59,-.22).applyQuaternion(group.quaternion).add(group.position)
      target.copy(forward).multiplyScalar(22).add(desired)
    }else{
      desired.copy(horizontal).multiplyScalar(-6.7-Math.min(speed/110,1.5)).add(group.position)
      desired.y+=2.55;target.copy(horizontal).multiplyScalar(4.3).add(group.position);target.y+=.59
    }
    if(!cockpit){
      cameraOrigin.copy(group.position);cameraOrigin.y+=.62
      cameraDirection.subVectors(desired,cameraOrigin)
      const distance=cameraDirection.length()
      cameraDirection.multiplyScalar(1/distance)
      const hit=world.castRay(cameraRay,distance,true,R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,collider,body)
      if(hit)desired.copy(cameraOrigin).addScaledVector(cameraDirection,Math.max(.15,hit.toi-.2))
    }
    shakeTime+=dt
    const shake=Math.min(impact*.016,.14)
    target.x+=Math.sin(shakeTime*91)*shake;target.y+=Math.sin(shakeTime*117)*shake
    const ease=cameraReady?1-Math.exp(-dt*(cockpit?50:6.6)):1
    camera.position.lerp(desired,ease);look.lerp(target,ease);camera.lookAt(look);cameraReady=true
    const fov=mix(camera.fov,(cockpit?72:54)+Math.min(speed/10,13),ease)
    if(Math.abs(camera.fov-fov)>.008){camera.fov=fov;camera.updateProjectionMatrix()}
  }
  return {group,body,controller:ctrl,reset,setPaint,setModel,step,sync,updateCamera,setNight,setWetness(n){wetness=clamp(n,0,1)},get speed(){return speed},get rpm(){return rpm},get impact(){return impact},get slip(){return slip},get brakeLights(){return model.tail},get grounded(){return grounded}}
}
