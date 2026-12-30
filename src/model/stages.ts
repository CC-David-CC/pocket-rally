// Metres, seconds and radians. Curvature is signed and eased between the
// authored notes. Grade changes are half-cosines with level ends.
export type Section = [length:number, bend:number, climb?:number];
export interface Course {
  name:string;
  region:string;
  sky:'coast'|'pines'|'ice';
  surface:string;
  hint:string;
  length:number;
  bend:Float32Array;
  angle:Float32Array;
  height:Float32Array;
  grade:Float32Array;
  corners:{start:number;end:number;bend:number}[];
  gates:{at:number;x:number}[];
  sectors:number[];
  path:number[][];
}
export const WIDTH = 6.4; // half-width
export const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export const mix=(a:number,b:number,f:number)=>a+(b-a)*f;
export function sample(values:Float32Array,d:number) {
  d=clamp(d,0,values.length-1);
  const i=Math.floor(d);
  return mix(values[i],values[i+1]??values[i],d-i);
}
function course(name:string,sky:Course['sky'],hint:string,route:Section[]):Course {
  const [region,surface]={
    coast:['Amber Bay','Tarmac'], pines:['Redwood Valley','Gravel'], ice:['High Alps','Snow']
  }[sky];
  const length=route.reduce((a,b)=>a+b[0],0);
  const [bend,angle,height,grade]=Array.from({length:4},()=>new Float32Array(length+1));
  const corners:Course['corners']=[],gates:Course['gates']=[],path:number[][]=[];
  let start=0,top=0,last=-70;
  for (const [size,turn,climb=0] of route) {
    const end=start+size;
    for(let x=0;x<size;x++) {
      const d=start+x, f=x/size;
      bend[d]=turn;
      height[d]=top+climb*(1-Math.cos(f*Math.PI))*.5;
      grade[d]=climb*Math.PI*Math.sin(f*Math.PI)/(2*size);
    }
    if(turn) corners.push({start,end,bend:turn});
    const at=start+Math.round(size*(turn?.59:.46));
    if(at-last>212 && at<length-80 && at>180){
      gates.push({at,x:turn?Math.sign(turn)*2.15:(gates.length%2?2.8:-2.8)});
      last=at;
    }
    start=end;top+=climb;
  }
  height[length]=top;
  const raw=bend.slice();
  let x=0,y=0;
  // A symmetric triangular transition spreads steering load over 64 metres.
  for(let d=0;d<=length;d++) {
    let sum=0;
    for(let j=-32;j<=32;j++)sum+=(raw[d+j]||0)*(33-Math.abs(j));
    bend[d]=sum/(33*33);
    if(d>0) angle[d]=angle[d-1]+bend[d]*.0067;
    x+=Math.sin(angle[d]);y-=Math.cos(angle[d]);
    if(d%10===0||d===length)path.push([x,y]);
  }
  return {name,sky,region,surface,hint,length,bend,angle,grade,height,corners,gates,path,
    sectors:[Math.round(length*.33),Math.round(length*.67),length]};
}

export const STAGES:Course[]=[
  course('Sunfish Quay','coast','Wide coastal sweepers. Aim between the gold flags to fill your turbo.',[
    [230,0,4],[170,.46,5],[155,0,-3],[180,-.62,-5],[120,0],
    [215,.67,13],[135,0,-5],[155,-.49,-8],[140,0],
    [110,-.74,5],[130,.65,3],[180,0,-7],[140,.45],[180,0],
  ]),
  course('Juniper Creek','pines','Loose gravel carries you wide. Let go of the wheel a little earlier.',[
    [180,0,6],[190,-.53,-10],[100,0],[150,.76,4],[110,-.48,2],
    [220,0,15],[180,.84,-10],[110,0,-6],[185,-.71,5],[160,0,-9],
    [120,.47,6],[95,-.68,-4],[180,-.39,11],[110,0,3],[140,.7,-6],[155,0,-6],
  ]),
  course('Frostline Pass','ice','Short steering taps on the snow. Save turbo for the descent.',[
    [190,0,12],[145,.58,8],[210,0,11],[130,-.67,-6],[200,-.36,14],
    [120,0,5],[180,.8,-10],[125,0,-6],[195,-.45,-13],
    [165,.65,-9],[185,0,8],[150,-.5,6],[105,.49,-4],[120,0,-8],[115,.62,-6],[220,0,-2],
  ]),
  course('Lighthouse Bend','coast','Two tight hooks by the villas. Tap the handbrake to turn in.',[
    [180,0,8],[155,-.89,4],[90,0],[115,.8,-5],[120,-.52,5],
    [180,0,15],[225,1,-9],[140,0,-10],[145,-.77,-7],[125,0,2],
    [190,-.96,11],[135,0,-9],[105,.7,-5],[130,-.77,6],[190,.9,-10],
    [120,0,2],[165,.62,6],[220,0,-8],
  ]),
  course('Falling Timber','pines','Watch the pace notes over blind crests. Keep some room for the last S-bend.',[
    [185,0,13],[145,.74,-10],[140,0,10],[130,.84,8],[125,-.92,-12],
    [165,0,-14],[170,-.72,12],[200,0,14],[190,.99,-14],[125,0,5],
    [130,-.77,6],[140,.45,10],[145,-.8,-12],[155,0,-10],[160,.93,11],
    [175,0,-11],[145,-.89,8],[100,.74,-6],[205,0,-8],
  ]),
  course('Cloudbreak','ice','The final climb. Brake before the red arrows and boost out of the hairpins.',[
    [200,0,15],[160,-.59,14],[115,.76,7],[155,0,8],[175,.93,-14],
    [100,0,-7],[180,-.81,12],[130,0,5],[115,.72,9],[185,-.94,-13],
    [175,0,-9],[155,.66,14],[125,-.4,10],[145,.9,-10],[130,0,-12],
    [190,-1,7],[170,0,-12],[135,.76,-9],[130,-.56,8],[185,.64,-11],[210,0,-8],
  ]),
];

export const CARS=[
  {name:'Kestrel 7',kind:'Turbo hatch',top:55,thrust:12.4,grip:1,loose:1,turn:1,body:0,paint:0,
    note:'Light, quick to turn and easy to catch.'},
  {name:'Manta GT',kind:'Sport coupé',top:59,thrust:11,grip:.94,loose:.9,turn:.97,body:1,paint:1,
    note:'A little wild in corners. Fastest on clean straights.'},
  {name:'Bison 4X',kind:'All-wheel drive',top:52.5,thrust:14,grip:1.12,loose:1.3,turn:1.02,body:2,paint:2,
    note:'Strong launch and four-wheel grip on loose surfaces.'},
];
export const PAINT=[
  ['Tangerine','#ff661b','#8f2414','#ffc066','#fff5d7','#164a59'],
  ['Lagoon','#20b3d7','#114579','#95f7ff','#fff3d2','#ed4241'],
  ['Lemon','#f4c718','#9f5215','#fcf4a3','#162c44','#e64724'],
  ['Wild plum','#a153c7','#522464','#ecaffc','#ffda68','#35214c'],
  ['Redline','#ec313c','#831c31','#ff9787','#fff1ce','#1b243b'],
  ['Ivy','#33ad78','#164b4c','#99ffb0','#fff0a0','#1e465e'],
  ['Polar','#e5ebf7','#869bb7','#fff','#1971ca','#ee502d'],
  ['Midnight','#2c3450','#0f1530','#728aa1','#ffab1b','#1790a4'],
];
export const DRIVERS=['You','Mika','Jo','Nico','Bea','Kit'];
export const LEVELS=['Club','Pro','Master'];
export const POINTS=[10,7,5,3,2,1];
export const CLASSIC=['Foundry Ring','Orchard Park','Quarry Loop'];
export const formatTime=(ticks:number)=>{
  const ms=Math.round(ticks*100/60), seconds=Math.floor(ms/100);
  return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}.${String(ms%100).padStart(2,'0')}`;
};
