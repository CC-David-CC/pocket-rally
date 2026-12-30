import {type Race,gear,revs} from '../model/race.ts';
import {clamp,formatTime,PAINT,CLASSIC} from '../model/stages.ts';
import {circuits,ROAD_RADIUS,type RallySession} from '../model/rally.ts';
type Ctx=CanvasRenderingContext2D;
const panel='#0e182bee',yellow='#ffcf28',cream='#fffae8',mint='#65ecdb',orange='#ff5726';
const text=(g:Ctx,msg:string,x:number,y:number,size:number,col=cream,align:CanvasTextAlign='left',limit?:number)=>{
  g.fillStyle=col;g.font=`${size}px Russo,Arial,sans-serif`;g.textAlign=align;
  g.textBaseline='middle';
  g.fillText(msg,x,y,limit??10000);
};
function plate(g:Ctx,x:number,y:number,w:number,h:number,col=panel){
  g.fillStyle=col;g.beginPath();g.moveTo(x+h*.145,y);g.lineTo(x+w,y);g.lineTo(x+w-h*.145,y+h);g.lineTo(x,y+h);g.fill();
}
export function delta(t:number){return (t<0?'−':'+')+(Math.abs(t)/60).toFixed(2)}
export function instruments(g:Ctx,w:number,h:number,r:Race,note:string,telemetry:boolean,hi:boolean) {
  const p=r.player,t=r.tick,ghost=r.entry.mode==='ghost';
  const big=w>880&&h>490;
  const u=clamp(Math.min(w/60,h/33),9.3,76),narrow=w<635;
  const pad=u*.7;
  g.save();
  g.scale(u,u);
  const W=w/u,H=h/u;
  const margin=pad/u,top=margin+.1;
  const hud=hi?'#050c16':panel;
  // Position, clock and split comparison
  plate(g,margin,top,ghost?10.65:13.6,3.42,hud);
  if(!ghost){
    plate(g,margin,top,4.14,3.42,yellow);
    text(g,String(r.place),margin+.73,top+1.86,2.74,panel);
    text(g,'/6',margin+2.49,top+2.04,1.09,panel);
  }
  const left=ghost?margin+.89:margin+4.61;
  text(g,ghost?r.practiced?'PRACTICE':'TIME ATTACK':'STAGE TIME',left,top+.87,.83,mint);
  text(g,formatTime(Math.max(0,t)),left,top+2.29,1.53,cream,'left',8.2);
  const diff=r.difference;
  if(ghost&&diff!==null){
    plate(g,margin,top+3.6,7.36,1.72,hud);
    text(g,delta(diff)+' s',margin+.68,top+4.54,1.16,diff<0?mint:'#ff9769');
  }
  if(big){
    if(telemetry){
      plate(g,margin,top+6.22,10.96,6.33,hud);
      text(g,'TELEMETRY',margin+1.3,top+7.28,.97,mint);
      const data=[['Slip',Math.round(p.yaw*180/Math.PI)+'°'],['RPM',String(Math.round(revs(p.speed)*7360))],['Slide',Math.floor(r.totalSlide)+' m']];
      data.forEach(([k,v],i)=>{
        text(g,k,margin+1.2,top+8.81+i*1.35,.89);
        text(g,v,margin+9.7,top+8.81+i*1.35,.93,yellow,'right');
      });
    }else if(!ghost){
      plate(g,margin,top+3.57,13.1,1.78,hud);
      text(g,r.course.name.toUpperCase(),margin+.74,top+4.53,1.05,cream,'left',11.75);
    }
  }
  // Progress has fixed sector markers and moving vehicle dots.
  const a=narrow?1.4:16.5, b=narrow?W-1.4:W-Math.max(12,125/u),y=narrow?top+5.89:top+1.32;
  if(b-a>9){
    g.fillStyle=hud;g.fillRect(a-.27,y-.28,b-a+.54,.56);
    const along=(d:number)=>a+(b-a)*clamp(d/r.course.length,0,1);
    g.fillStyle=mint;g.fillRect(a,y-.12,along(p.d)-a,.24);
    for(const d of r.course.sectors){g.fillStyle=cream;g.fillRect(along(d)-.075,y-.41,.15,.82)}
    for(const c of r.field){
      g.fillStyle=PAINT[c.paint][1];g.fillRect(along(c.d)-.16,y-.24,.32,.48);
    }
    g.fillStyle=yellow;g.beginPath();g.arc(along(p.d),y,.46,0,Math.PI*2);g.fill();
    if(!narrow){
      plate(g,(a+b)/2-3.94,y+.49,7.88,1.44,hud);
      text(g,((r.course.length-p.d)/1000).toFixed(2)+' KM',(a+b)/2,y+1.28,.96,cream,'center');
    }
  }
  // Co-driver notes. Yellow is a sweeping corner, red needs a speed check.
  const turn=r.nextTurn;
  const paceY=narrow?top+7.1:H<29?4.31:4.94;
  if(turn&&turn.start-p.d<156&&t>55){
    g.save();g.translate(W*.5,paceY);
    const v=Math.abs(turn.bend),sign=Math.sign(turn.bend)*r.mirror;
    const arrow=v>.82?'#ff7145':v>.58?yellow:mint;
    const ahead=Math.max(0,Math.round((turn.start-p.d)/5)*5);
    const len=ahead?5.88:3.53;
    plate(g,-len*.5,0,len,2.73,hud);
    g.save();g.translate(ahead?-len*.5+1.72:0,1.37);g.scale(sign,1);
    g.lineWidth=.39;g.strokeStyle=arrow;g.lineJoin='round';
    g.beginPath();g.moveTo(-.7,.91);g.lineTo(-.7,.17);g.quadraticCurveTo(-.7,-.34,-.24,-.34);g.lineTo(.69,-.34);g.stroke();
    g.beginPath();g.moveTo(.26,-1.04);g.lineTo(.99,-.34);g.lineTo(.26,.36);g.stroke();g.restore();
    if(ahead)text(g,String(ahead),.98,1.49,1.14,cream,'center');
    g.restore();
  }
  if(big&&telemetry&&r.splits.length){
    r.splits.slice(0,2).forEach((v,i)=>{
      const x=W-11.76,y=top+4.53+i*1.98;
      plate(g,x,y,10.8,1.89,hud);
      text(g,'S'+(i+1),x+1,y+1,1.06,mint);text(g,formatTime(v),x+9.75,y+1,1.1,cream,'right');
    });
  }
  // Analogue tachometer, gear and digital speed
  g.save();g.translate(W-5.24,H-4.92);
  if(H<29)g.scale(.84,.84);
  g.beginPath();g.arc(0,0,4.69,0,Math.PI*2);g.fillStyle=hud;g.fill();
  const rev=revs(p.speed);
  for(let i=0;i<28;i++){
    const angle=2.51+i*.153;
    g.strokeStyle=i/28<=rev?(i>22?'#ff6630':mint):'#f5f8ff50';
    g.lineWidth=.457;g.beginPath();g.arc(0,0,4.062,angle,angle+.121);g.stroke();
  }
  text(g,String(Math.round(p.speed*3.6)),0,-.19,2.76,cream,'center');
  text(g,'KM/H',0,1.51,.91,cream,'center');
  plate(g,-1.21,2.24,2.42,1.88,yellow);
  text(g,String(gear(p.speed)),0,3.28,1.47,panel,'center');g.restore();
  const bottom=H-.91;
  // Fuel-like turbo meter and optional flags
  plate(g,margin,bottom-3.22,13.9,3.22,hud);
  text(g,r.turbo?'BOOST':r.heat?'COOLING':'TURBO',margin+1.04,bottom-2.06,1.14,r.turbo?mint:cream);
  text(g,Math.round(100*r.charge)+'%',margin+12.8,bottom-2.06,1.14,yellow,'right');
  for(let i=0;i<18;i++)plate(g,margin+.86+i*.67,bottom-1.36,.639,.84,i+.4<=18*r.charge?i<12?mint:yellow:'#ffffff32');
  plate(g,margin+.55,bottom-5.44,8.14,2.07,hud);
  text(g,'GATES',margin+1.35,bottom-4.33,.89,cream);
  text(g,r.gates+'/'+r.course.gates.length,margin+7.91,bottom-4.32,1.18,yellow,'right');
  if(t<56&&t>=-180){
    const label=t<0?String(Math.ceil(-t/60)):'GO!';
    const y=H*(narrow?.285:.26);
    plate(g,W*.5-4.24,y-3.07,8.48,6.17,t<0?panel:yellow);
    text(g,label,W*.5,y+.24,5.26,t<0?yellow:panel,'center');
  }else{
    const action=r.offroad?'Off road':r.drifting?`Drift  ${Math.floor(r.slide)} m`:note;
    if(action){
      const y=H-.86;
      const width=Math.min(19,action.length*.81+2);
      const x=narrow?W*.52:W*.5;
      const cy=narrow||W<49?H*.283:y-1.16;
      plate(g,x-width*.5,cy-1.13,width,2.26,r.offroad?orange:hud);
      text(g,action,x,cy+.048,1.2,r.offroad?'#fff':yellow,'center',width-1.34);
    }
  }
  g.restore();
}

export function classic(g:Ctx,w:number,h:number,s:RallySession,opacity:number,contrast:boolean) {
  const area=circuits[s.trackId];
  const u=clamp(Math.min(w/60,h/36),9.2,67),top=Math.max(53,u*4.2),foot=Math.min(h*.074,u*2.8);
  const f=Math.min(w/(area.right-area.left),(h-top-foot)/(area.bottom-area.top));
  const track=s.track.checkpoints;
  g.fillStyle='#346446';g.fillRect(0,0,w,h);
  g.save();
  g.translate((w-(area.left+area.right)*f)/2,(h+top-foot-(area.top+area.bottom)*f)/2);
  g.scale(f,f);
  for(let i=-11;i<31;i+=2){
    g.fillStyle='#49784a';g.fillRect(i,-22,1,50);
  }
  const line=new Path2D();
  for(const p of track)line.lineTo(p.x,p.y);
  line.closePath();
  g.lineJoin='round';g.lineCap='butt';
  for(const [size,col,dash] of [[ROAD_RADIUS*2+.51,'#23422a',0],[ROAD_RADIUS*2+.28,'#ff644c',0],
    [ROAD_RADIUS*2+.28,cream,.31],[ROAD_RADIUS*2,contrast?'#222738':'#535365',0],
    [.048,'#ffe9baab',.34]] as const){
    g.lineWidth=size;g.strokeStyle=col;g.setLineDash(dash?[dash,dash]:[]);g.stroke(line);
  }
  g.setLineDash([]);
  for(let j=0;j<4;j++)for(let k=-6;k<6;k++){
    g.fillStyle=(k+j)%2?cream:panel;
    g.fillRect(j*.165-.32,k*.22,.167,.221);
  }
  g.fillStyle='#19374b';g.fillRect(2.65,2.62,6.3,1.96);
  text(g,'POCKET  /  RALLY',5.8,3.67,.69,cream,'center',5.48);
  track.forEach((p,i)=>{
    g.fillStyle=i===s.nextCheckpoint?yellow:panel;
    g.beginPath();g.arc(p.x,p.y,i===s.nextCheckpoint?.657:.41,0,Math.PI*2);g.fill();
    text(g,i===0?'F':String(i),p.x,p.y+.02,i===s.nextCheckpoint?.83:.5,i===s.nextCheckpoint?panel:cream,'center');
  });
  const car=(x:number,y:number,a:number,color:string)=>{
    g.save();g.translate(x,y);g.rotate(a);
    g.fillStyle=panel;g.fillRect(-.585,-.386,1.172,.772);
    g.fillStyle=color;g.fillRect(-.526,-.317,1.05,.634);
    g.fillStyle=cream;g.fillRect(-.51,-.077,1.02,.154);
    g.fillStyle='#163953';g.fillRect(-.34,-.254,.132,.508);g.fillRect(.023,-.254,.19,.508);
    g.fillStyle='#fff0b4';g.fillRect(.43,-.302,.116,.162);g.fillRect(.43,.14,.116,.162);
    g.fillStyle='#c11b15';g.fillRect(-.539,-.312,.117,.164);g.fillRect(-.539,.14,.117,.164);
    g.restore();
  };
  const samples=s.bestLaps[s.trackId]?.samples;
  if(samples?.length&&opacity){
    const t=s.currentLapTick();
    let l=0,r=samples.length-1;
    while(l<r){const m=(l+r)>>1;if(samples[m].tick<t)l=m+1;else r=m}
    const sample=samples[l];
    if(sample.tick>=t){g.globalAlpha=opacity;car(sample.x,sample.y,sample.heading,mint);g.globalAlpha=1}
  }
  const a=s.position;
  car(a.x,a.y,s.heading,orange);
  const goal=track[s.nextCheckpoint],angle=Math.atan2(goal.y-a.y,goal.x-a.x);
  g.translate(a.x,a.y);g.rotate(angle);
  g.fillStyle=yellow;g.beginPath();g.moveTo(.94,0);g.lineTo(.659,-.182);g.lineTo(.659,.182);g.fill();g.restore();
  g.save();g.scale(u,u);
  const W=w/u,H=h/u;
  plate(g,.74,.68,Math.min(W-12.6,22.74),3.42);
  text(g,'LAP '+Math.min(3,s.lap)+'/3',1.54,2.48,1.43,yellow);
  text(g,formatTime(s.currentLapTick()+60*s.penaltySeconds),9,2.48,1.45);
  const last=s.bestLaps[s.trackId];
  g.fillStyle=panel;g.fillRect(0,H-2.22,W,2.22);
  text(g,s.offroad?'OFF ROAD':CLASSIC[s.trackId],1,H-1.03,1.17,s.offroad?yellow:cream);
  if(W>54)text(g,`GATE ${s.nextCheckpoint||'F'}    +${s.penaltySeconds}s`,W*.5,H-1.03,1.07,yellow,'center');
  text(g,last?'BEST '+formatTime(last.ms*.06):'SET A TIME',W-1,H-1.03,1.13,mint,'right');
  g.restore();
}
