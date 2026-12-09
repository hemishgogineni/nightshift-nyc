import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { makeEnvironment,makeSky,makeRain } from './lighting.js';
import { drivingPost } from './post.js';

const presets={low:[1,.60,512,false,false,0,0],medium:[1.3,.66,1024,true,false,.55,.12],high:[1.65,.72,1536,true,true,.9,.22],ultra:[2,.76,2048,true,true,1,.40]};
const clamp=T.MathUtils.clamp;

export async function createPipeline(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.info.autoReset=false;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(58,1,.15,1400);
  scene.fog=new T.FogExp2(0x968d88,.002);
  const dayEnv=makeEnvironment(renderer,false), nightEnv=makeEnvironment(renderer,true);
  scene.environment=dayEnv.texture;
  const sun=new T.DirectionalLight(0xffdfb0,3.3);sun.castShadow=true;
  sun.shadow.camera.left=-52;sun.shadow.camera.right=52;sun.shadow.camera.top=52;sun.shadow.camera.bottom=-52;
  sun.shadow.camera.near=1;sun.shadow.camera.far=260;sun.shadow.bias=-.00024;sun.shadow.normalBias=.06;
  const hemisphere=new T.HemisphereLight(0xcddef7,0x5c5656,1.0);
  const sky=makeSky(),rain=makeRain();scene.add(sun,sun.target,hemisphere,sky,rain);
  const raw=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:true});
  raw.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
  const composer=new EffectComposer(renderer), picture=new TexturePass(raw.texture), post=new ShaderPass(drivingPost);
  post.uniforms.depthMap.value=raw.depthTexture;
  const bloom=new UnrealBloomPass(new T.Vector2(1,1),.19,.48,1.12);
  const output=new OutputPass(),smaa=new SMAAPass();
  composer.addPass(picture);composer.addPass(post);composer.addPass(bloom);composer.addPass(smaa);composer.addPass(output);
  const skyU=sky.material.uniforms, rainU=rain.material.uniforms, vp=new T.Matrix4();
  const daySky=new T.Color(.24,.46,.72),dayHorizon=new T.Color(.90,.90,.85),duskSky=new T.Color(.14,.21,.37),duskHorizon=new T.Color(1.0,.46,.20),
    nightSky=new T.Color(.008,.014,.037),nightHorizon=new T.Color(.065,.081,.128),cloudSky=new T.Color(.13,.16,.20),cloudHorizon=new T.Color(.38,.43,.48),
    sunDay=new T.Color(1,.90,.77),sunDusk=new T.Color(1,.56,.29),moon=new T.Color(.46,.66,1.),hemiNight=new T.Color(.19,.29,.54),hemiDay=new T.Color(.77,.85,1.);
  let renderFrames=0,budgetMode=false;
  let preset=presets.high,quality='high',scale=1,elapsed=0,tally=0,frames=0,w=0,h=0,ratio=0,history=false,adjustDelay=2,night=0;
  const stats={fps:0,drawCalls:0,calls:0,triangles:0,geometries:0,textures:0,memory:0,pixelRatio:1,quality:'high'};
  function resize(){
    const width=Math.max(1,canvas.clientWidth||window.innerWidth),height=Math.max(1,canvas.clientHeight||window.innerHeight);
    const pixelRatio=Math.min(window.devicePixelRatio||1,preset[0])*scale;
    if(width===w && height===h && Math.abs(pixelRatio-ratio)<.001)return;
    w=width;h=height;ratio=pixelRatio;stats.pixelRatio=ratio;
    renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);
    composer.setPixelRatio(ratio);composer.setSize(w,h);raw.setSize(Math.max(1,Math.floor(w*ratio)),Math.max(1,Math.floor(h*ratio)));
    post.uniforms.pixels.value.set(1/raw.width,1/raw.height);camera.aspect=w/h;camera.updateProjectionMatrix();history=false;
  }
  function setQuality(name){
    quality=String(name).toLowerCase();if(quality==='med')quality='medium';preset=presets[quality]||presets.high;
    stats.quality=quality;scale=1;budgetMode=false;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;adjustDelay=2;bloom.enabled=preset[3];smaa.enabled=preset[4];post.uniforms.ao.value=preset[5];post.uniforms.blur.value=preset[6];
    if(sun.shadow.mapSize.x!==preset[2]){sun.shadow.mapSize.setScalar(preset[2]);sun.shadow.map?.dispose();sun.shadow.map=null;}
    resize();
  }
  function updateEnvironment(dt,time01,wet,x=0,z=0){
    const t=((time01%1)+1)%1,angle=(t-.25)*Math.PI*2,alt=Math.sin(angle);
    night=1-T.MathUtils.smoothstep(alt,-.16,.16);
    const dusk=(1-T.MathUtils.smoothstep(Math.abs(alt),.025,.54))*(1-night*.8),moist=clamp(Number(wet)||0,0,1);
    post.uniforms.wet.value=moist*preset[5];
    skyU.sunDir.value.set(Math.cos(angle)*.75,alt,Math.cos(angle)*.66).normalize();
    skyU.zenith.value.copy(daySky).lerp(duskSky,dusk).lerp(nightSky,night).lerp(cloudSky,moist*.68*(1-night*.91));
    skyU.horizon.value.copy(dayHorizon).lerp(duskHorizon,dusk).lerp(nightHorizon,night).lerp(cloudHorizon,moist*.82*(1-night*.93));
    skyU.night.value=night;skyU.wet.value=moist;skyU.clock.value=elapsed;
    scene.fog.color.copy(skyU.horizon.value);scene.fog.density=.0018+.0023*moist+.0006*night;
    scene.environment=night>.52?nightEnv.texture:dayEnv.texture;scene.environmentIntensity=night>.52?.72:1.0-.48*night;
    sun.color.copy(sunDay).lerp(sunDusk,dusk).lerp(moon,night);
    sun.intensity=(3.45*(1-night)+.37*night)*(1-.72*moist);
    const sx=Math.round(x/2)*2,sz=Math.round(z/2)*2;
    sun.target.position.set(sx,0,sz);sun.position.set(sx+Math.cos(angle)*94,Math.max(.24,Math.abs(alt))*110,sz+Math.cos(angle)*80);
    hemisphere.color.copy(hemiDay).lerp(hemiNight,night);hemisphere.intensity=.78-.39*night;
    renderer.toneMappingExposure=1.02+night*.16;rain.visible=moist>.005;rainU.clock.value=elapsed;rainU.intensity.value=moist;rainU.center.value.set(x,z);
    return night;
  }
  function render(dt=1/60,speed=0){
    const frameDt=clamp(dt,.0001,.25);elapsed+=frameDt;tally+=frameDt;frames++;adjustDelay-=frameDt;
    if(tally>=.8){stats.fps=Math.round(frames/tally);if(adjustDelay<=0){const old=scale;
      if(stats.fps<54){scale=Math.max(Math.min(preset[1],.52),scale*(stats.fps<44?.80:.92));if(scale<.78)budgetMode=true;}else if(stats.fps>=60)scale=Math.min(1,scale+.02);
      if(scale>.93)budgetMode=false;
      bloom.enabled=preset[3]&&!budgetMode;smaa.enabled=preset[4]&&!budgetMode;post.uniforms.blur.value=budgetMode?0:preset[6];
      if(old!==scale)resize();adjustDelay=2.4;}tally=0;frames=0;}
    sky.position.copy(camera.position);camera.updateMatrixWorld();vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    post.uniforms.vp.value.copy(vp);post.uniforms.eye.value.copy(camera.position);post.uniforms.invVP.value.copy(vp).invert();if(!history)post.uniforms.prevVP.value.copy(vp);
    post.uniforms.shutter.value=clamp(Math.abs(speed)/45,0,1)*.24;post.uniforms.clock.value=elapsed;
    renderer.shadowMap.needsUpdate=renderFrames++%(budgetMode?4:2)===0;renderer.info.reset();renderer.setRenderTarget(raw);renderer.clear();renderer.render(scene,camera);renderer.setRenderTarget(null);
    composer.render(dt);post.uniforms.prevVP.value.copy(vp);history=true;
    stats.calls=stats.drawCalls=renderer.info.render.calls;stats.triangles=renderer.info.render.triangles;
    stats.geometries=renderer.info.memory.geometries;stats.textures=renderer.info.memory.textures;
    stats.memory=globalThis.performance?.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null;
  }
  setQuality('high');updateEnvironment(0,.36,0,0,0);
  return {scene,camera,renderer,render,updateEnvironment,setQuality,resize,stats};
}
