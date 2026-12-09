import * as T from 'three';

const material = (color, roughness=.7, metalness=.04) => new T.MeshPhysicalMaterial({color,roughness,metalness});
function texture(canvas) {
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  return map;
}
function canvas(size,h=size) {
  const c=document.createElement('canvas');
  c.width=size; c.height=h;
  return [c,c.getContext('2d')];
}
function facade(style) {
  const [day,d]=canvas(512),[emissive,e]=canvas(512);
  const wall=['#536069','#645954','#444e57','#8c8176'][style];
  d.fillStyle=wall;d.fillRect(0,0,512,512);e.fillStyle='#000';e.fillRect(0,0,512,512);
  let seed=style+8;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let y=0;y<8;y++) for(let x=0;x<8;x++){
    const a=x*64,b=y*64,stone=style===1||style===3;
    const sx=a+(stone?11:3),sy=b+(stone?10:3),w=stone?41:58,h=stone?41:53;
    d.fillStyle=stone?'#363633':'#263742';d.fillRect(sx-2,sy-2,w+4,h+4);
    const value=Math.floor(27+rnd()*40);
    d.fillStyle='rgb('+value+','+(value+12)+','+(value+19)+')';d.fillRect(sx,sy,w,h);
    const shade=Math.floor(rnd()*h*.7);
    d.fillStyle='rgba(165,171,164,.27)';d.fillRect(sx,sy,w,shade);
    d.fillStyle='rgba(235,228,202,.26)';d.fillRect(sx,sy,w,2);
    d.fillStyle=wall;d.fillRect(sx+w*.48,sy,2,h);
    d.fillStyle='rgba(18,24,27,.32)';d.fillRect(a,b+60,64,4);
    if(rnd()>.46) {
      e.fillStyle=['#ddb889','#a4b9ba','#edd6ac','#8d7055'][Math.floor(rnd()*4)];
      e.fillRect(sx+1,sy+shade+1,w-2,h-shade-2);
      e.fillStyle='#202021';e.fillRect(sx+w*.48,sy,2,h);
      if(rnd()>.5)e.fillRect(sx+3,sy+h-9,w*.36,9);
    }
  }
  const mat=material('#ffffff',.33,.4);
  mat.map=texture(day);mat.emissiveMap=texture(emissive);mat.emissive.set(0xffffff);mat.emissiveIntensity=.18;
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      float span = abs(normal.z) > 0.5 ? length(instanceMatrix[0].xyz) : length(instanceMatrix[2].xyz);
      vec2 bays = vec2(max(1., round(span/3.0)),max(1., round(length(instanceMatrix[1].xyz)/3.3))) / 8.;
      vMapUv *= bays; vEmissiveMapUv *= bays;
    `);
  };
  return mat;
}
function advertisement(i) {
  const [c,g]=canvas(512,256);
  const palettes=[['#ed4d25','#f5d7a9'],['#d1d6cb','#16362d'],['#1d335b','#a1d8e4'],['#582039','#ffe7ce']];
  const [bg,fg]=palettes[i];
  g.fillStyle=bg;g.fillRect(0,0,512,256);g.fillStyle=fg;
  g.save();g.globalAlpha=.25;
  for(let k=0;k<10;k++){g.lineWidth=7;g.strokeStyle=fg;g.beginPath();g.arc(475,50,15+k*18,0,Math.PI*2);g.stroke()}
  g.restore();g.font='bold 17px sans-serif';g.fillText(['BOWERY RECORDS','PUBLIC GARDEN','EAST RIVER','CINEMA HOUSE'][i],22,41);
  g.font='900 76px sans-serif';g.fillText(['AFTER','GROW','TIDAL','LATE'][i],18,129);
  g.fillText(['HOURS','WILD','RADIO','SHOW'][i],18,204);
  const map=texture(c),mat=material('#ffffff',.48,.12);mat.map=map;mat.emissiveMap=map;mat.emissive.set(0xffffff);mat.emissiveIntensity=.6;
  return mat;
}
export function cityMaterials(){
  const [c,g]=canvas(256), pixels=g.createImageData(256,256);
  let seed=12;
  for(let j=0;j<pixels.data.length;j+=4){seed=Math.imul(seed,1664525)+1013904223>>>0;const v=76+(seed>>>28);pixels.data.set([v,v+1,v+3,255],j);}
  g.putImageData(pixels,0,0);
  const road=material('#8a8d8f',.96,.06);road.map=texture(c);road.map.repeat.set(6,6);
  road.userData.wet={value:0};road.userData.night={value:0};
  road.onBeforeCompile=shader=>{
    shader.uniforms.cityWet=road.userData.wet;shader.uniforms.cityNight=road.userData.night;
    shader.vertexShader='varying vec3 streetPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      streetPoint=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
    `);
    shader.fragmentShader='varying vec3 streetPoint; uniform float cityWet, cityNight;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec2 pos=streetPoint.xz;
      float puddle=smoothstep(-.35,.35,sin(pos.x*.51+cos(pos.y*.63)*1.7)+.46*sin(pos.y*1.3+pos.x*.82));
      roughnessFactor=mix(roughnessFactor,.055,cityWet*puddle*.88);
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec2 cell=mod(streetPoint.xz+vec2(50.,0.),100.)-vec2(50.,0.);
      vec2 deltaA=cell-vec2(9.95,24.);
      vec2 deltaB=cell-vec2(-9.95,72.);
      float pool=exp(-.042*dot(deltaA,deltaA))+exp(-.042*dot(deltaB,deltaB));
      vec3 reflected=reflect(normalize(streetPoint-cameraPosition),vec3(0.,1.,0.));
      vec2 hit=streetPoint.xz+reflected.xz*6.65/max(.015,reflected.y);
      vec2 tile=mod(hit+vec2(50.,0.),100.)-vec2(50.,0.);
      float lampDistance=min(length((tile-vec2(9.95,24.))*vec2(1.,.70)),length((tile-vec2(-9.95,72.))*vec2(1.,.70)));
      float shine=exp(-lampDistance*.84);
      totalEmissiveRadiance+=vec3(1.,.67,.32)*cityNight*(.095*pool+cityWet*shine*(.5+puddle*.8));
    `);
  };
  const light=(color)=>{const m=material(color);m.emissive.set(color);m.emissiveIntensity=1;return m};
  return {road, stone:material('#8e9093'), dark:material('#373d40'), roof:material('#666b70'), cream:material('#e4d9b7'),white:material('#e8e8dc'),yellow:material('#dbac46'),
  pole:material('#424e54',.45,.62),cable:material('#75898d',.4,.57),brick:material('#996751'),leaf:material('#344c3b'),leaf2:material('#435c44'),bark:material('#55443d'),water:material('#304f5c',.22,.65),
  lamp:light('#ffdfae'),red:light('#e53425'),green:light('#57d6a1'),
  facades:[0,1,2,3].map(facade),ads:[0,1,2,3].map(advertisement)};
}
