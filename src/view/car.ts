import {PAINT,clamp} from '../model/stages.ts';

type Vec=[number,number,number];
type Point=[number,number];
type Options={
  body:number;paint:number;scale:number;x:number;y:number;
  yaw:number;pitch:number;lean?:number;depth?:number;spin?:number;
  braking?:boolean;boost?:boolean;number?:number;shadow?:boolean;
};
const ink='#101724',trim='#344453',glass='#17273b',light='#92c5df',white='#fff5d5';
// The same hand-built meshes are used on the road and on the turntable.
// X runs across the axles, Y is height above the road, Z points forward.
// Paint the opaque shell back-to-front with view-dependent face culling.
export function drawCar(g:CanvasRenderingContext2D,o:Options) {
  if(o.scale<.45)return;
  const [,paint,shade,edge,stripe,accent]=PAINT[o.paint];
  const long=o.body===1,truck=o.body===2;
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw),sy=Math.sin(o.pitch),cy=Math.cos(o.pitch);
  const h=truck?1.72:long?1.25:1.49, roof=truck?.84:long?.69:.75;
  const w=truck?1:.94, base=truck?.32:.19,deck=truck?1.02:long?.76:.87;
  const tail=long?-2.18:truck?-2.07:-1.92,nose=long?2.2:truck?2.16:1.88;
  const rear=long?-1.43:tail+.15,back=long?-.75:truck?-1.63:-1.22;
  const front=long?.34:truck?.52:.3,hood=long?1.19:truck?1.05:1.02;
  const wheel=truck?.414:long?.334:.35,detail=o.scale>16;
  const roll=clamp(o.lean||0,-.09,.09);
  g.save();
  g.translate(o.x,o.y);g.scale(o.scale,o.scale);
  const project=(x:number,y:number,z:number):Point=>{
    const u=x*c+z*s,v=z*c-x*s;
    const vY=y-roll*x;
    const zoom=o.depth?o.depth/Math.max(1,o.depth+v*cy-vY*sy):1;
    return [u*zoom,(-vY*cy-v*sy)*zoom];
  };
  const path=(color:string,pts:Vec[],line=0)=>{
    g.beginPath();
    for(const [x,y,z] of pts)g.lineTo(...project(x,y,z));
    if(line){g.lineWidth=line;g.strokeStyle=color;g.stroke();return}
    g.closePath();g.fillStyle=color;g.fill();
    if(o.scale>5){g.lineWidth=.58/o.scale;g.strokeStyle=color;g.stroke()}
  };
  const band=(color:string,x:number,X:number,y:number,Y:number,z:number,Z:number)=>
    path(color,[[x,y,z],[X,y,z],[X,Y,Z],[x,Y,Z]]);
  const cap=(color:string,width:number,W:number,y:number,Y:number,z:number,Z:number)=>
    path(color,[[-width,y,z],[width,y,z],[W,Y,Z],[-W,Y,Z]]);
  const panel=(color:string,z:number,x:number,X:number,y:number,Y:number)=>band(color,x,X,y,Y,z,z);
  const tire=(x:number,y:number,z:number,r:number,tint:string,spin=0,count=14)=>{
    const points:Vec[]=[];
    for(let i=0;i<count;i++){
      const a=2*Math.PI*i/count+spin;
      points.push([x,y+Math.cos(a)*r,z+Math.sin(a)*r]);
    }
    path(tint,points);
  };
  if(o.shadow!==false) {
    g.save();
    g.scale(1,Math.max(.13,sy));
    g.rotate(o.yaw);
    g.fillStyle='#1115267a';g.beginPath();g.ellipse(.04,.03,w*1.22,2.38,0,0,Math.PI*2);g.fill();
    g.restore();
    band('#11131dc9',-w,w,.01,.01,tail+.05,nose-.05);
  }
  const side=s>=0?1:-1;
  const axles=[tail+.64,nose-.6];
  // Undercarriage, tyre width and mud flaps
  for(const z of axles)for(const a of [-1,1]){
    const outside=(w+.018)*a,inside=(w-.29)*a;
    const ring:Vec[]=[];
    const stop=detail?14:7;
    for(let i=0;i<stop;i++){
      const t=2*Math.PI*i/stop;
      ring.push([outside,wheel*(1+Math.sin(t)),z+Math.cos(t)*wheel]);
    }
    if(detail){
      for(let i=0;i<stop;i++){
        const A=ring[i],B=ring[(i+1)%stop];
        path(i%3===0?'#202533':ink,[A,B,[inside,B[1],B[2]],[inside,A[1],A[2]]]);
      }
    }else band(ink,inside,outside,.015,wheel,z-wheel,z-wheel);
    tire(outside,wheel,z,wheel,ink,0,stop);
  }
  if(c<0){
    // Rear deck
    cap(paint,w*.96,w,base,deck,tail+.02,tail);
  }
  const sideBand=(color:string,y:number,Y:number,z:number,Z:number,x=w)=>
    path(color,[[side*x,y,z],[side*x,y,Z],[side*x,Y,Z],[side*x,Y,z]]);
  const mid=base+(deck-base)*.43;
  sideBand(shade,base,deck,tail,nose);
  sideBand(paint,mid-.04,deck,tail,nose);
  sideBand(accent,base,base+.12,tail,nose);
  sideBand(stripe,mid-.04,mid+.035,tail,nose);
  if(detail&&Math.abs(s)>.04){
    sideBand(ink,base+.1,deck-.04,-.62,-.60);
    sideBand(ink,base+.1,deck-.04,.65,.67);
    sideBand(ink,deck-.1,deck-.04,-.5,-.2);
    sideBand(white,base+.07,deck-.03,-.37,.36);
    const digit:Vec[]=[[side*w,deck-.12,-.2*side],[side*w,deck-.12,.18*side],[side*w,base+.15,-.07*side]];
    path(ink,digit,.09);
    sideBand(edge,deck-.026,deck,tail,nose);
    for(const z of axles){
      tire((w+.035)*side,wheel,z,wheel*1.12,shade);
      tire((w+.04)*side,wheel,z,wheel,ink);
      tire((w+.045)*side,wheel,z,wheel*.77,trim);
      tire((w+.048)*side,wheel,z,wheel*.67,white);
      tire((w+.05)*side,wheel,z,wheel*.53,trim,o.spin,6);
      tire((w+.052)*side,wheel,z,wheel*.39,white,(o.spin||0)*1.37,5);
      tire((w+.053)*side,wheel,z,wheel*.18,ink);
    }
  }
  function ribbons(z:number,Z:number,y:number,Y:number){
    band(accent,-.277,.277,y,Y,z,Z);
    band(stripe,-.235,.235,y,Y,z,Z);
  }
  const rearDeck=()=>{
    cap(paint,w,w*.95,deck,deck+.05,tail,rear);
    ribbons(tail,rear,deck,deck+.05);
  };
  const bonnet=()=>{
    cap(paint,w*.94,w,deck+.03,deck,hood,nose);
    ribbons(hood,nose,deck+.03,deck);
    if(detail){
      band(trim,-.32,.32,deck+.068,deck+.036,hood+.07,hood+.28);
      band(ink,-.29,.29,deck+.037,deck+.055,hood+.28,hood+.28);
    }
  };
  if(c>=0)bonnet();else rearDeck();
  path(paint,[[side*w,deck,tail],[side*roof,h-.015,back],[side*roof,h-.015,front],[side*w,deck,hood]]);
  path(ink,[[side*w,deck,rear+.1],[side*roof,h-.06,back+.055],[side*roof,h-.06,front-.03],[side*w,deck,hood-.11]]);
  path(glass,[[side*w,deck+.06,rear+.24],[side*roof,h-.098,back+.15],[side*roof,h-.098,front-.08],[side*w,deck+.06,hood-.23]]);
  if(detail){
    path('#5583a2',[[side*roof,h-.1,back+.16],[side*roof,h-.1,front-.085],[side*w,deck+.06,hood-.23]]);
    path(ink,[[side*w,deck,-.59],[side*roof,h-.05,-.56],[side*roof,h-.05,-.43],[side*w,deck,-.47]]);
  }
  if(c>=0){
    cap(shade,roof,w*.96,h,deck+.025,back,rear);
    cap(ink,roof-.04,w-.085,h-.045,deck+.08,back-.05,rear+.05);
    cap(glass,roof-.085,w-.145,h-.09,deck+.13,back-.088,rear+.105);
    if(detail){
      cap('#426988',roof-.09,w*.69,h-.09,h-.19,back-.094,back-.16);
      path('#81aec88c',[[-roof+.1,h-.1,back-.1],[-.25,h-.1,back-.1],[.24,deck+.14,rear+.12],[-.17,deck+.14,rear+.12]]);
      for(const a of [-1,1])path('#0b1624',[[a*.66,deck+.13,rear+.09],[-a*.58,h-.1,back-.1]],.038);
      band(o.braking?'#ffef85':'#de3b3a',-.24,.24,h-.085,h-.04,back-.08,back-.04);
      path(ink,[[.38,deck+.18,rear+.11],[-.25,deck+.23,rear+.18]],.031);
    }
  } else {
    cap(ink,roof,w*.96,h,deck,front,hood);
    cap('#305571',roof-.042,w-.11,h-.04,deck+.065,front+.045,hood-.09);
    cap(light,roof-.042,w-.15,h-.04,h-.22,front+.045,front+.24);
    if(detail)path(white,[[-.62,h-.05,front+.05],[-.31,h-.05,front+.05],[.32,deck+.07,hood-.09],[.15,deck+.07,hood-.09]]);
  }
  cap(edge,roof,roof,h,h,back,front);
  cap(paint,roof-.033,roof-.033,h+.01,h+.01,back+.035,front-.035);
  ribbons(back,front,h+.02,h+.02);
  if(truck)for(const a of [-1,1]){
    band(ink,a*.71,a*.77,h+.06,h+.06,back+.03,front-.07);
  }else{
    band(ink,-.17,.17,h+.02,h+.08,front-.48,front-.25);
    band(shade,-.168,.168,h+.08,h+.02,front-.25,front-.25);
  }
  if(detail)for(const a of [-1,1]){
    if(a!==side&&Math.abs(s)>.28)continue;
    panel(ink,hood-.27,a*.83,a*(w+.225),deck+.05,deck+.193);
    panel(c>=0?light:paint,hood-.27,a*(w+.029),a*(w+.192),deck+.086,deck+.167);
  }
  if(c>=0){
    rearDeck();
    panel(shade,tail,-w,w,base,deck);
    panel(paint,tail,-w+.04,w-.04,mid,deck-.012);
    panel(stripe,tail,-.235,.235,mid,deck);
    panel(ink,tail,-w*.96,w*.96,deck-.286,deck-.047);
    for(const a of [-1,1]){
      panel(o.braking?'#fff87e':'#fc3c33',tail,a*.49,a*(w-.06),deck-.245,deck-.079);
      panel(o.braking?'#ff2c0b':'#ac1226',tail,a*.52,a*(w-.06),deck-.257,deck-.198);
      if(detail){
        panel('#ffcf57',tail,a*.76,a*(w-.06),deck-.168,deck-.08);
        panel('#ffe7d3',tail,a*.49,a*.58,deck-.169,deck-.08);
      }
    }
    panel(accent,tail,-w-.02,w+.02,base,base+.185);
    panel(ink,tail,-w*.86,w*.86,base-.026,base+.087);
    panel(white,tail,-.265,.265,mid-.08,mid+.085);
    if(detail){
      const a=project(0,mid-.045,tail);
      if(c>.54){
        g.save();g.translate(...a);g.scale(c,1);
        g.fillStyle=ink;g.font='bold 0.132px monospace';g.textAlign='center';
        g.fillText('PR '+String(o.number??7).padStart(2,'0'),0,0,.48);g.restore();
      }
      panel(edge,tail,-w,w,deck-.013,deck+.012);
      panel('#aeb8b8',tail,.42,.67,base-.034,base+.078);
      panel(ink,tail,.45,.64,base-.013,base+.059);
      if(o.boost){
        for(const [color,l] of [['#10cfff',.91],['#fffad3',.58]] as const)path(color,[[.4,base+.05,tail],[.55,base+.04,tail-l*(1+.21*Math.sin(o.spin||0))],[.7,base+.05,tail]]);
      }
    }
    if(!truck) {
      const height=long?deck+.21:h+.078,z=long?tail+.12:back-.27;
      for(const a of [-1,1])panel(ink,z,a*.56,a*.62,height-.17,height);
      cap(shade,w*.96,w*.96,height-.05,height,z,z);
      cap(paint,w*.96,w*.96,height,height+.025,z,z+.2);
      ribbons(z,z+.2,height,height+.025);
    }else panel(accent,tail,-.44,.44,deck-.157,deck-.1);
  }else{
    bonnet();
    panel(shade,nose,-w,w,base,deck);
    panel(paint,nose,-w,w,base+.065,deck-.016);
    panel(ink,nose,-w*.97,w*.97,deck-.27,deck-.056);
    panel(accent,nose,-w,w,base,base+.153);
    panel(ink,nose,-.56,.56,base+.035,mid);
    for(const a of [-1,1]){
      panel(white,nose,a*.46,a*(w-.075),deck-.22,deck-.09);
      panel('#f69b16',nose,a*.79,a*(w-.075),deck-.22,deck-.09);
      panel('#ffdf75',nose,a*.65,a*.76,base+.07,base+.16);
      if(!long){
        const [x,y]=project(a*.265,deck-.265,nose);
        g.beginPath();g.ellipse(x,y,.169*-c,.17,0,0,Math.PI*2);
        g.fillStyle='#ffdf79';g.fill();g.lineWidth=.029;g.strokeStyle=ink;g.stroke();
      }
    }
  }
  g.restore();
}
