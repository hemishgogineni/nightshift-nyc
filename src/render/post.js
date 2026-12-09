import * as T from 'three';

export const drivingPost = {
  uniforms:{ tDiffuse:{value:null}, depthMap:{value:null}, pixels:{value:new T.Vector2(1,1)},
    clipPlanes:{value:new T.Vector2(.15,1400)}, invVP:{value:new T.Matrix4()}, prevVP:{value:new T.Matrix4()}, vp:{value:new T.Matrix4()}, eye:{value:new T.Vector3()}, wet:{value:0},
    shutter:{value:0}, focus:{value:32}, blur:{value:.16}, ao:{value:1}, clock:{value:0}},
  vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform sampler2D tDiffuse,depthMap;uniform vec2 pixels,clipPlanes; uniform mat4 invVP,prevVP,vp; uniform vec3 eye; uniform float wet;
    uniform float shutter,focus,blur,ao,clock; varying vec2 uv0;
    float linearZ(float d){return clipPlanes.x*clipPlanes.y/(clipPlanes.y-d*(clipPlanes.y-clipPlanes.x));}
    void main(){vec2 uv=uv0;float depth=texture2D(depthMap,uv).r;float z=linearZ(depth);
      vec3 color=texture2D(tDiffuse,uv).rgb; vec2 motion=vec2(0.);
      if(shutter>.001 && depth<.99999){vec4 p=invVP*vec4(uv*2.-1.,depth*2.-1.,1.);vec4 old=prevVP*p;
        motion=clamp(uv-(old.xy/old.w*.5+.5),vec2(-.03),vec2(.03))*shutter;}
      float coc=min(1.,abs(z-focus)/max(z,1.)*.35)*blur;
      if(coc>.01 || dot(motion,motion)>.000000001){vec3 sum=color; for(int j=1;j<=4;j++){
        float a=float(j)*2.399963;vec2 offset=vec2(cos(a),sin(a))*coc*pixels*2.+motion*(float(j)/4.-.5);
        sum+=texture2D(tDiffuse,clamp(uv+offset,0.,1.)).rgb;}color=sum*.2;}
      if(ao>.01 && z<110.){ vec2 radius=pixels*clamp(160./z,1.8,17.); float occ=0.;
        for(int i=0;i<4;i++){float a=float(i)*1.570796+.35;vec2 o=vec2(cos(a),sin(a))*radius;
          float d=z-linearZ(texture2D(depthMap,uv+o).r);occ+=smoothstep(.035, .48,d)*(1.-smoothstep(.65,2.8,d));}
        color*=1.-occ*.09*ao;}
      if(wet>.02 && z<92. && depth<.99997){
        vec4 world=invVP*vec4(uv*2.-1.,depth*2.-1.,1.);vec3 p=world.xyz/world.w;
        if(abs(p.y)<.16){vec3 viewDir=normalize(p-eye),ray=reflect(viewDir,vec3(0.,1.,0.));
          float fresnel=pow(1.-clamp(-viewDir.y,0.,1.),2.);float reach=.5,prior=0.;
          for(int i=0;i<13;i++){vec4 q=vp*vec4(p+vec3(0.,.12,0.)+ray*reach,1.);
            if(q.w<=.1)break;vec2 hit=q.xy/q.w*.5+.5;
            if(any(lessThan(hit,vec2(.002)))||any(greaterThan(hit,vec2(.998))))break;
            float obstacle=linearZ(texture2D(depthMap,hit).r),gap=q.w-obstacle;
            if(gap>0. && gap<max(1.1,(reach-prior)*1.5)){
              vec2 edge=min(hit,1.-hit);float fade=smoothstep(0.,.09,min(edge.x,edge.y));
              color=mix(color,texture2D(tDiffuse,hit).rgb,wet*fresnel*fade*.53);break;}
            prior=reach;reach=reach*1.42+.30;}}}
      vec2 q=uv*2.-1.;color*=1.-.10*dot(q,q);float grain=fract(sin(dot(gl_FragCoord.xy+fract(clock)*73.,vec2(12.9898,78.233)))*43758.5453)-.5;
      gl_FragColor=vec4(max(vec3(0.),color*(1.+grain*.014)),1.);}`
};
