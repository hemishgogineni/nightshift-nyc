const routes=[
  {name:'Midtown sprint',points:[[3,-100],[100,-100],[100,-200]]},
  {name:'Waterfront crossing',points:[[0,-200],[0,-400],[0,-500]]},
  {name:'Navy Yard run',points:[[100,0],[200,0],[300,-100]]},
  {name:'Brownstone circuit',points:[[-100,0],[-200,100],[-300,100],[-300,0]]}
];
export function createMission(onComplete){
  let route=null,index=0,elapsed=0;
  return {
    begin(count){route=routes[count%routes.length];index=0;elapsed=0},
    cancel(){route=null},
    tick(x,z,dt){if(!route)return;elapsed+=dt;const pt=route.points[index];if(Math.hypot(x-pt[0],z-pt[1])>13)return;
      if(++index===route.points.length){const name=route.name;route=null;onComplete(name,elapsed)}},
    get target(){return route?.points[index]},get name(){return route?.name},get label(){return route?route.name+' · '+(index+1)+'/'+route.points.length:''}
  }
}
