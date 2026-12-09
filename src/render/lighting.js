import * as T from 'three';

// A linear, half-float equirectangular panorama. The bright sky, skyline and
// individual lit windows remain above SDR white before PMREM convolution.
export function makeEnvironment(renderer, night) {
  const w = 512, h = 256;
  const pixels = new Uint16Array(w * h * 4);
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < h; y++) {
    const elev = ((y + .5) / h - .5) * Math.PI;
    for (let x = 0; x < w; x++) {
      const az = ((x + .5) / w - .5) * 2 * Math.PI;
      const block = Math.floor(x / 8), roof = .055 + hash(block) ** 2 * .48;
      let r, g, b;
      if (elev < 0) {
        const v = .10 + .11 * Math.cos(elev);
        r = v * (night ? .22 : .75); g = v * (night ? .29 : .76); b = v * (night ? .43 : .78);
      } else if (elev < roof) {
        const pane = (x % 8 > 0 && y % 3 !== 0 && hash(x + 73 * y) > .54);
        const lit = pane ? (night ? 2.6 : .78) * (.4 + hash(block + 6)) : .08 + hash(block) * .10;
        const warm = hash(block + 7) > .46;
        r = lit * (warm ? 1.5 : .67); g = lit * (warm ? .89 : .86); b = lit * (warm ? .48 : 1.08);
      } else {
        const horizon = Math.exp(-3 * elev);
        const sun = Math.max(0, Math.cos(elev) * Math.cos(.37) * Math.cos(az + .81) + Math.sin(elev) * Math.sin(.37));
        const glare = Math.pow(sun, 45) * 2.5 + Math.pow(sun, 2400) * 48;
        r = night ? .026 + horizon * .095 : .30 + 1.16 * horizon + glare;
        g = night ? .045 + horizon * .115 : .53 + .81 * horizon + glare * .83;
        b = night ? .095 + horizon * .16 : .91 + .43 * horizon + glare * .58;
      }
      const i = (y * w + x) * 4;
      pixels[i] = T.DataUtils.toHalfFloat(r); pixels[i+1] = T.DataUtils.toHalfFloat(g);
      pixels[i+2] = T.DataUtils.toHalfFloat(b); pixels[i+3] = T.DataUtils.toHalfFloat(1);
    }
  }
  const source = new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType);
  source.mapping = T.EquirectangularReflectionMapping;
  source.colorSpace = T.LinearSRGBColorSpace;
  source.magFilter = T.LinearFilter; source.minFilter = T.LinearFilter; source.needsUpdate = true;
  const pmrem = new T.PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(source);
  source.dispose(); pmrem.dispose();
  return target;
}

export function makeSky() {
  const material = new T.ShaderMaterial({ side:T.BackSide, depthWrite:false, fog:false,
    uniforms:{zenith:{value:new T.Color()},horizon:{value:new T.Color()},sunDir:{value:new T.Vector3()},night:{value:0},wet:{value:0},clock:{value:0}},
    vertexShader:`varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir; uniform vec3 zenith,horizon,sunDir; uniform float night,wet,clock;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){vec3 d=normalize(dir);float y=max(d.y,0.);vec3 col=mix(horizon,zenith,pow(y,.53));
        vec2 uv=d.xz/max(.075,y)*.7+vec2(clock*.0008,0.);float clouds=noise(uv)*.52+noise(uv*2.15)*.30+noise(uv*5.2)*.18;
        float veil=smoothstep(.38,.84,clouds)*smoothstep(.01,.18,y);
        col=mix(col,mix(horizon,vec3(.22,.25,.3),wet),veil*(.24+.54*wet));
        float s=max(0.,dot(d,sunDir)); col+=vec3(1.9,1.17,.62)*(pow(s,68.)*.6+smoothstep(.99976,.99996,s)*5.)*(1.-wet)*(1.-night);
        float lunar=dot(d,-sunDir);col+=vec3(.67,.75,.92)*(smoothstep(.99984,.99997,lunar)*1.6+pow(max(lunar,0.),145.)*.085)*night*(1.-wet);
        vec2 stars=vec2(atan(d.z,d.x),asin(d.y))*560.; vec2 cell=floor(stars);float point=1.-smoothstep(.02,.28,length(fract(stars)-.5));
        col+=vec3(.65,.77,.97)*step(.995,hash(cell))*point*night*(1.-wet)*smoothstep(.05,.4,y);
        gl_FragColor=vec4(col,1.);}` });
  const dome = new T.Mesh(new T.SphereGeometry(980,32,12), material);
  dome.renderOrder=-100; dome.frustumCulled=false;
  return dome;
}

export function makeRain() {
  const count=1100, pos=new Float32Array(count*6);
  let seed=29271;
  const random=()=>{seed=(1664525*seed+1013904223)>>>0; return seed/4294967296;};
  for(let i=0;i<count;i++) {
    const j=i*6, x=(random()-.5)*86, y=random()*33, z=(random()-.5)*86;
    pos[j]=x;pos[j+1]=y;pos[j+2]=z;pos[j+3]=x+.08;pos[j+4]=y+.82;pos[j+5]=z+.035;
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(pos,3));
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false, uniforms:{clock:{value:0},intensity:{value:0},center:{value:new T.Vector2()}},
    vertexShader:`uniform float clock;uniform vec2 center; varying float fade; void main(){vec3 p=position;float tip=mod(float(gl_VertexID),2.);vec3 len=vec3(.08,.82,.035);p-=tip*len;p.xz=mod(p.xz-center+vec2(43.)-clock*vec2(2.,.9),86.)-43.+center;p.y=mod(p.y-clock*20.,33.);p+=tip*len;vec4 mv=modelViewMatrix*vec4(p,1.);fade=clamp(1.-length(p.xz-center)/43.,0.,1.);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying float fade; uniform float intensity; void main(){gl_FragColor=vec4(.64,.75,.91,.28*fade*intensity);}`});
  const mesh=new T.LineSegments(geometry,material);mesh.frustumCulled=false;mesh.renderOrder=7;return mesh;
}
