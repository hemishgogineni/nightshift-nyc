import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Set a glb URL to replace that car's procedural body. Optional moving nodes
// are named Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR (local X axle, Y up, -Z front).
export const cars = [
  {name:'Meridian GT', width:1.95,length:4.68,height:1.28,power:1,glb:'./assets/cars/meridian-gt.glb'},
  {name:'Vantage RS', width:2.02,length:4.51,height:1.17,power:1.16,glb:null},
  {name:'Apex Touring', width:1.96,length:4.97,height:1.43,power:1.08,glb:null},
  {name:'Vector X', width:2.07,length:4.85,height:1.58,power:1.22,glb:null},
  {name:'Arc Prototype', width:2.09,length:4.62,height:1.12,power:1.34,glb:null},
]
const material=(color,metalness,roughness,extra={})=>new T.MeshPhysicalMaterial({color,metalness,roughness,...extra})
const p=(x,y,z)=>new T.Vector3(x,y,z)
function loft(rows){
  const xyz=[],idx=[],n=rows[0].length
  for(const row of rows) for(const v of row) xyz.push(...v)
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){
    const a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n
    idx.push(a,b,c,b,d,c)
  }
  for(let i=1;i<n-1;i++){idx.push(0,i+1,i);const a=(rows.length-1)*n;idx.push(a,a+i,a+i+1)}
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(idx);g.computeVertexNormals()
  return g
}
function batch(root){
  const buckets=new Map()
  function add(m,g){if(!buckets.has(m))buckets.set(m,[]);g.deleteAttribute('uv');buckets.get(m).push(g.index?g.toNonIndexed():g);if(g.index)g.dispose()}
  function box(m,w,h,l,x,y,z){add(m,new T.BoxGeometry(w,h,l).translate(x,y,z))}
  function bar(m,a,b,r){const diff=b.clone().sub(a),g=new T.CylinderGeometry(r,r,diff.length(),6)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(p(0,1,0),diff.normalize())).translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);add(m,g)}
  function finish(){for(const [mat,gs] of buckets){const object=new T.Mesh(mergeGeometries(gs),mat);object.castShadow=true;object.receiveShadow=true;root.add(object);gs.forEach(g=>g.dispose())}}
  return {add,box,bar,finish}
}
export function buildCar(index,color){
  const config=cars[index], truck=index===3, racing=index===1||index===4
  const W=config.width/2,L=config.length/2,H=config.height-.53
  const root=new T.Group(), chassis=new T.Group();root.add(chassis)
  const paint=material(color,.84,.21,{clearcoat:1,clearcoatRoughness:.09})
  const trim=material(0x10141a,.57,.3), chrome=material(0xa4b1bd,.95,.21)
  const glass=material(0x192a35,.63,.095,{clearcoat:1,ior:1.52})
  const lamp=material(0xe2f4ff,.24,.15,{emissive:0xc7eaff,emissiveIntensity:3})
  const tail=material(0xc20313,.28,.18,{emissive:0xff091c,emissiveIntensity:1.3})
  const rubber=material(0x17191b,.04,.83), disc=material(0x626771,.85,.39),caliper=material(0xd74218,.45,.34)
  paint.name='BodyPaint';tail.name='BrakeLight';lamp.name='Headlight';glass.name='Glass'
  const b=batch(chassis), axleZ=L*.61,radius=truck?.37:.345,track=W-.085
  // Transverse sections form hood crown, shoulder creases and rounded bumpers.
  // Close spacing around each axle cuts the rocker line into circular arches.
  const samples=[-1,-.98,-.91,-.83,-.78,-.73,-.68,-.61,-.54,-.49,-.44,-.40,-.2,0,.2,.40,.44,.49,.54,.61,.68,.73,.78,.83,.91,.98,1]
  const rows=samples.map(t=>{
    const z=t*L,w=W*(1-.15*Math.pow(Math.abs(t),5)),arch=Math.min(Math.abs(z-axleZ),Math.abs(z+axleZ))
    const low=arch<radius+.054?-.19+Math.sqrt((radius+.054)**2-arch**2):-.27
    const shoulder=.235+(truck?.13:0)+.063*Math.exp(-((arch/.52)**2))-.125*Math.abs(t)**4
    const top=shoulder+(.057+.083*(1-Math.abs(t)))
    return [[-w*.83,-.27,z],[-w*.975,low,z],[-w,shoulder-.055,z],[-w*.94,shoulder,z],[-w*.76,top,z],[0,top+.026,z],[w*.76,top,z],[w*.94,shoulder,z],[w,shoulder-.055,z],[w*.975,low,z],[w*.83,-.27,z]]
  })
  // Clockwise viewed from the rear gives outward normals for the loft algorithm.
  b.add(paint,loft(rows.map(row=>row.reverse())))
  const cabin=[[-.51,.83,.288],[-.42,.825,.40],[-.20,.725,H*.945],[.02,.715,H],[.19,.73,H*.965],[.35,.78,H*.72],[.57,.82,.31]]
  const shell=cabin.map(([t,w,h])=>[[-W*w,.265,t*L],[-W*(w-.022),h-.038,t*L],[-W*(w-.09),h,t*L],[0,h+.039,t*L],[W*(w-.09),h,t*L],[W*(w-.022),h-.038,t*L],[W*w,.265,t*L]].reverse())
  b.add(glass,loft(shell))
  // Narrow roof skin leaves the windshield and rear glazing exposed.
  b.add(paint,loft(cabin.slice(2,5).map(([t,w,h])=>[[-W*(w-.05),h-.018,t*L],[-W*(w-.093),h+.012,t*L],[0,h+.047,t*L],[W*(w-.093),h+.012,t*L],[W*(w-.05),h-.018,t*L]].reverse())))
  for(const s of [-1,1]){
    const pt=(i)=>p(s*W*(cabin[i][1]-.019),cabin[i][2]-.028,L*cabin[i][0])
    for(let i=0;i<cabin.length-1;i++)b.bar(paint,pt(i),pt(i+1),.017)
    b.bar(trim,p(s*.81*W,.292,-L*.47),p(s*.82*W,.29,L*.54),.019)
    b.bar(trim,p(s*.815*W,.286,.08*L),p(s*.704*W,H*.985,.05*L),.034)
    b.bar(trim,p(s*.81*W,.29,.42*L),pt(4),.023)
    b.box(trim,.075,.087,1.88,s*(W-.025),-.239,0)
    b.bar(trim,p(s*W*.78,.34,-.71),p(s*(W+.075),.412,-.63),.031)
    b.add(paint,new T.SphereGeometry(1,12,7).scale(.12,.068,.15).translate(s*(W+.108),.425,-.64))
    b.box(chrome,.038,.026,.177,s*W*.981,.212,.2)
    b.bar(lamp,p(s*W*.53,.118,-L*.993),p(s*W*.83,.149,-L*.971),.016)
    b.bar(lamp,p(s*W*.83,.149,-L*.971),p(s*W*.895,.167,-L*.905),.015)
    b.bar(tail,p(s*W*.28,.146,L*1.001),p(s*W*.823,.155,L*.987),.019)
    b.bar(tail,p(s*W*.823,.155,L*.987),p(s*W*.93,.176,L*.922),.018)
    b.box(trim,.32,.093,.027,s*W*.64,-.036,-L)
    for(let j=0;j<3;j++)b.box(chrome,.25,.009,.015,s*W*.64,-.066+j*.03,-L-.018)
    b.add(chrome,new T.CylinderGeometry(.059,.065,.12,12).rotateX(Math.PI/2).translate(s*W*.73,-.163,L-.027))
  }
  b.box(trim,1.38,.086,.037,0,-.104,-L)
  b.box(trim,W*1.87,.042,.21,0,-.237,-L+.064)
  b.box(trim,W*1.82,.119,.10,0,-.18,L-.031)
  b.box(trim,.49,.142,.027,0,-.033,L+.009)
  b.box(chrome,.32,.015,.01,0,-.021,L+.024)
  for(let j=-3;j<=3;j++)b.box(trim,.022,.094,.31,j*.18,-.237,L-.13)
  if(racing){
    b.box(trim,W*1.9,.044,.21,0,.404,L*.93)
    for(const s of [-1,1])b.box(trim,.041,.21,.104,s*.53,.31,L*.91)
  }
  b.finish()
  const wheels=[]
  for(let i=0;i<4;i++){
    const sign=i%2?1:-1,steer=new T.Group(),spin=new T.Group();steer.position.set(sign*track,-.19,i<2?-axleZ:axleZ);steer.add(spin);root.add(steer)
    const kit=batch(spin),face=sign*.116
    const cyl=(r,width,segments,x)=>new T.CylinderGeometry(r,r,width,segments).rotateZ(Math.PI/2).translate(x,0,0)
    kit.add(rubber,cyl(radius,.218,32,0))
    kit.add(trim,cyl(radius*.8,.014,32,face))
    kit.add(disc,cyl(radius*.63,.015,28,face+sign*.008))
    kit.add(chrome,new T.TorusGeometry(radius*.75,.014,5,32).rotateY(Math.PI/2).translate(face+sign*.018,0,0))
    for(let j=0;j<10;j++){const a=j*Math.PI/5+(j%2)*.11,r=radius*.72
      kit.bar(chrome,p(face+sign*.032,Math.sin(a-.20)*.059,Math.cos(a-.20)*.059),p(face+sign*.015,Math.sin(a)*r,Math.cos(a)*r),.017)}
    kit.add(chrome,cyl(.063,.023,12,face+sign*.035));kit.finish()
    const cb=batch(steer);cb.box(caliper,.025,.11,.049,face+sign*.014,0,radius*.50);cb.finish()
    wheels.push({steer,spin})
  }
  const cabinView=new T.Group();cabinView.visible=false;root.add(cabinView)
  const interior=batch(cabinView),leather=material(0x11171e,.08,.72)
  interior.add(leather,new T.BoxGeometry(1.62,.12,.43).translate(0,.35,-.8))
  interior.add(trim,new T.BoxGeometry(.46,.15,.055).translate(-.34,.43,-.806))
  const instrument=material(0x97e9dd,.1,.25,{emissive:0x72cfc9,emissiveIntensity:1.3})
  for(const x of [-.448,-.24]){
    interior.add(instrument,new T.TorusGeometry(.049,.0028,4,24,Math.PI*1.5).rotateZ(-Math.PI*.25).translate(x,.438,-.772))
    interior.bar(lamp,p(x,.438,-.767),p(x-.022,.465,-.767),.0025)
  }
  for(let j=0;j<5;j++)interior.box(trim,.19,.006,.035,.12,.354+j*.013,-.574)
  interior.finish()
  const steeringWheel=new T.Group();steeringWheel.position.set(-.34,.37,-.605)
  steeringWheel.rotation.x=-.16;cabinView.add(steeringWheel)
  const sw=batch(steeringWheel)
  sw.add(leather,new T.TorusGeometry(.143,.015,8,36))
  for(const a of [0,Math.PI,Math.PI*1.5])sw.bar(trim,p(0,0,0),p(Math.cos(a)*.14,Math.sin(a)*.14,0),.013)
  sw.box(leather,.115,.071,.045,0,.003,0);sw.finish()
  return {root,chassis,wheels,paint,tail,track,axleZ,radius,config,cabinView,steeringWheel}
}
