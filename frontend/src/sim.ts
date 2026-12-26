export type Vec = { x:number; y:number }
export type Track = { id:string; name:string; width:number; points:Vec[]; color:string; description:string }
export type Car = { x:number; y:number; heading:number; speed:number; yawRate:number; steer:number; throttle:number; brake:number; offTrack:boolean; progress:number; lap:number; lapTime:number; bestLap:number; lastLap:number; crashed:boolean }
export type Telemetry = { offset:number; headingError:number; curvature:number; lookahead:Vec[]; lateralAccel:number; grip:number }

const ellipse = (rx:number, ry:number, n=180, wobble=0) => Array.from({length:n},(_,i)=>{
  const a=i/n*Math.PI*2
  const r=1+wobble*Math.sin(3*a+0.4)+wobble*.45*Math.cos(5*a)
  return {x:Math.cos(a)*rx*r,y:Math.sin(a)*ry*r}
})
const technical = ():Vec[] => {
  const raw = [
    [0,-205],[95,-205],[165,-175],[205,-105],[185,-40],[125,0],[190,65],[185,145],[120,195],
    [35,180],[-10,120],[-80,155],[-165,150],[-210,90],[-180,20],[-110,-5],[-135,-95],[-90,-165]
  ]
  return raw.map(([x,y])=>({x,y}))
}
const monzaLike = ():Vec[] => {
  const raw = [
    [0,-220],[110,-220],[195,-205],[220,-150],[195,-95],[90,-75],[70,-25],[190,0],[215,65],
    [175,120],[75,115],[30,70],[-35,65],[-65,125],[-150,145],[-210,100],[-200,35],[-130,0],
    [-165,-70],[-145,-155],[-65,-205]
  ]
  return raw.map(([x,y])=>({x,y}))
}
export const TRACKS:Track[] = [
  {id:'club-oval',name:'Club Oval',width:78,points:ellipse(260,170,180,0.025),color:'#a8b3c4',description:'Wide, flowing corners · ideal for learning the controls'},
  {id:'technical',name:'Technical GP',width:68,points:technical(),color:'#a8b3c4',description:'Tight turns, direction changes and hairpins'},
  {id:'temple',name:'Temple GP',width:72,points:monzaLike(),color:'#a8b3c4',description:'Long straights linked by heavy braking zones'}
]

export function sampleTrack(track:Track, count=600):Vec[] {
  const p=track.points, n=p.length, out:Vec[]=[]
  for(let i=0;i<count;i++){
    const t=i/count*n, j=Math.floor(t), u=t-j
    const p0=p[(j-1+n)%n],p1=p[j%n],p2=p[(j+1)%n],p3=p[(j+2)%n]
    const cat=(a:number,b:number,c:number,d:number)=>0.5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u)
    out.push({x:cat(p0.x,p1.x,p2.x,p3.x),y:cat(p0.y,p1.y,p2.y,p3.y)})
  }
  return out
}
const norm=(v:Vec)=>{const l=Math.hypot(v.x,v.y)||1;return {x:v.x/l,y:v.y/l}}
const sub=(a:Vec,b:Vec)=>({x:a.x-b.x,y:a.y-b.y})
const dot=(a:Vec,b:Vec)=>a.x*b.x+a.y*b.y
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
export function nearest(trackPts:Vec[], p:Vec) {
  let best=Infinity, idx=0, offset=0, tangent={x:1,y:0}
  for(let i=0;i<trackPts.length;i++){
    const a=trackPts[i],b=trackPts[(i+1)%trackPts.length],ab=sub(b,a), ap=sub(p,a)
    const t=Math.max(0,Math.min(1,dot(ap,ab)/(dot(ab,ab)||1)))
    const q={x:a.x+ab.x*t,y:a.y+ab.y*t}, d=sub(p,q), dist=Math.hypot(d.x,d.y)
    if(dist<best){best=dist;idx=i;tangent=norm(ab);offset=tangent.x*d.y-tangent.y*d.x}
  }
  return {idx,offset,tangent,distance:best}
}
export function makeCar(trackPts:Vec[]):Car {
  const p=trackPts[0], q=trackPts[1]
  return {x:p.x,y:p.y,heading:Math.atan2(q.y-p.y,q.x-p.x),speed:0,yawRate:0,steer:0,throttle:0,brake:0,offTrack:false,progress:0,lap:0,lapTime:0,bestLap:0,lastLap:0,crashed:false}
}
export function observe(car:Car, track:Track, pts:Vec[]):Telemetry {
  const n=nearest(pts,car), idx=n.idx, ahead=[8,18,34,55,80].map(k=>pts[(idx+k)%pts.length])
  const a=pts[(idx+pts.length-3)%pts.length],b=pts[(idx+3)%pts.length],c=pts[(idx+9)%pts.length]
  const h1=Math.atan2(b.y-a.y,b.x-a.x),h2=Math.atan2(c.y-b.y,c.x-b.x)
  return {offset:n.offset,headingError:wrap(car.heading-Math.atan2(n.tangent.y,n.tangent.x)),curvature:wrap(h2-h1)/Math.max(1,Math.hypot(c.x-b.x,c.y-b.y)),lookahead:ahead,lateralAccel:Math.abs(car.yawRate*car.speed),grip:1.35}
}
export function step(car:Car, track:Track, pts:Vec[], input:{steer:number;throttle:number;brake:number}, dt:number):Car {
  const c={...car}, obs=observe(c,track,pts), width=track.width
  c.steer=Math.max(-1,Math.min(1,input.steer)); c.throttle=Math.max(0,Math.min(1,input.throttle)); c.brake=Math.max(0,Math.min(1,input.brake))
  const mass=820, wheelbase=2.75, maxSteer=0.48, mu=1.35, g=9.81
  const accel=c.throttle*8.2-c.brake*17.5-(0.012*c.speed*c.speed)-0.45
  c.speed=Math.max(0,Math.min(92,c.speed+accel*dt))
  const steerAngle=c.steer*maxSteer
  const desiredYaw=c.speed/wheelbase*Math.tan(steerAngle)
  const maxYaw= c.speed>1 ? mu*g/c.speed : 4
  c.yawRate=Math.max(-maxYaw,Math.min(maxYaw,desiredYaw))
  c.heading=wrap(c.heading+c.yawRate*dt)
  c.x+=Math.cos(c.heading)*c.speed*dt
  c.y+=Math.sin(c.heading)*c.speed*dt
  const after=nearest(pts,c)
  c.offTrack=after.distance>width/2-3
  if(c.offTrack) c.speed=Math.max(0,c.speed-10*dt)
  c.progress=after.idx/pts.length
  c.lapTime+=dt
  if(car.progress>0.94 && c.progress<0.06 && car.speed>5){
    c.lap+=1;c.lastLap=c.lapTime;c.bestLap=c.bestLap===0?c.lastLap:Math.min(c.bestLap,c.lastLap);c.lapTime=0
  }
  c.crashed=after.distance>width/2+25
  return c
}
