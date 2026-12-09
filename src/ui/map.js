const tile=100,scale=.35;
export function makeMap(canvas){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  return function draw(pos,q,target){
    const sx=x=>w/2+(x-pos.x)*scale,sz=z=>h/2+(z-pos.z)*scale;
    c.fillStyle='#1b2625';c.fillRect(0,0,w,h);c.fillStyle='#1c414a';c.fillRect(0,sz(-400),w,100*scale);
    c.strokeStyle='#526060';c.lineWidth=4;c.beginPath();
    for(let x=Math.floor((pos.x-w/scale/2)/tile)*tile;sx(x)<w;x+=tile){c.moveTo(sx(x),0);c.lineTo(sx(x),h)}
    for(let z=Math.floor((pos.z-h/scale/2)/tile)*tile;sz(z)<h;z+=tile){c.moveTo(0,sz(z));c.lineTo(w,sz(z))}c.stroke();
    if(target){const x=Math.min(w-7,Math.max(7,sx(target[0]))),y=Math.min(h-7,Math.max(7,sz(target[1])));c.strokeStyle='#e3fa51';c.setLineDash([3,4]);c.lineWidth=1;c.beginPath();c.moveTo(w/2,h/2);c.lineTo(x,y);c.stroke();c.setLineDash([]);c.fillStyle='#e3fa51';c.fillRect(x-3,y-3,6,6)}
    c.save();c.translate(w/2,h/2);c.rotate(Math.atan2(-2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y)));c.fillStyle='#e4fb55';c.beginPath();c.moveTo(0,-8);c.lineTo(6,6);c.lineTo(0,3);c.lineTo(-6,6);c.closePath();c.fill();c.restore();c.fillStyle='#e7ece3';c.font='bold 11px Arial';c.fillText('N',7,14)
  }
}
