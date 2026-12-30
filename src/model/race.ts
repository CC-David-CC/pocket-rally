import {CARS, STAGES, WIDTH, clamp, mix, sample} from './stages.ts';
import {MAX_SAMPLES,SAMPLE_TICKS,nextRound,page,rankCup,type Book,type Entry,type RunRecord} from './driver.ts';
import {Rng} from './rng.ts';

export type Input={turn:number;gas:boolean;brake:boolean;drift:boolean;turbo:boolean};
export const neutral=():Input=>({turn:0,gas:false,brake:false,drift:false,turbo:false});
export interface Vehicle {
  driver:number;car:number;paint:number;d:number;x:number;speed:number;yaw:number;finish:number;
}
type Rival=Vehicle&{line:number;skill:number;phase:number;cool:number};
export type RacingCue='bump'|'wall'|'go'|'count'|'pass'|'miss'|'gate'|'turbo'|'split'|'finish'|'land';
export type Event={cue:RacingCue;text:string;pan:number};
export const roadLimit=WIDTH+1.25;
const fixed=1/60;
export const delay=180;
export const gear=(v:number)=>v<14?1:v<24?2:v<33?3:v<42?4:v<51?5:6;
export function revs(v:number) {
  const g=gear(v);
  return clamp(g===1?v/14:.6+(v-[0,0,14,24,33,42,51][g])/(g===6?18:10)*.4,.13,1.045);
}
export class Race {
  entry:Entry;
  course;
  car;
  player:Vehicle;
  field:Rival[]=[];
  tick=-delay;
  carry=0;
  splits:number[]=[];
  gates=0;
  gateIndex=0;
  combo=0;
  contacts=0;
  off=0;
  slide=0;
  totalSlide=0;
  charge=.52;
  heat=0;
  turbo=false;
  offroad=false;
  drifting=false;
  throttle=false;
  braking=false;
  steering=0;
  lateral=0;
  airborne=0;
  bounce=0;
  shock=0;
  hitLock=0;
  lastPass=0;
  events:Event[]=[];
  frames:number[]=[];
  previous:RunRecord|null;
  mirror:number;
  // Time trial practice can rewind a few seconds. Skip record submission
  // after any rewind. Snapshots never include the growing frame history.
  memory:ReturnType<Race['capture']>[]=[];
  practiced=false;
  committed=false;
  constructor(entry:Entry,previous:RunRecord|null=null) {
    this.entry={...entry};
    this.course=STAGES[entry.stage];
    this.car=CARS[entry.car];
    this.mirror=entry.mirror?-1:1;
    this.previous=previous;
    this.player={driver:0,car:entry.car,paint:entry.paint,x:entry.mode==='ghost'?0:-2,d:0,speed:0,yaw:0,finish:0};
    const rng=new Rng('grid-'+entry.stage);
    const paints=[1,4,5,2,3,0].filter(c=>c!==entry.paint);
    if(entry.mode!=='ghost')for(let i=1;i<=5;i++) {
      const driver=(i+entry.stage*2-1)%5+1;
      const tier=[.885,.995,1.096][entry.level];
      // A changing starting grid and pace keep the cup from being decided
      // by the same opponent in every round. No teleporting or rubber band.
      const skill=tier-.024*((driver+entry.stage*3-1)%5)+.033*(rng.next()-.5);
      const line=i%2?2:-2;
      this.field.push({driver,car:(driver+1)%3,paint:paints[driver-1],line,x:line,
        d:Math.floor(i/2)*8+1.25*(i%2),speed:0,yaw:0,skill,phase:rng.next()*6.28,cool:0,finish:0});
    }
    this.cue('count');
  }
  get done(){return this.player.finish>0}
  get bend(){return this.turnAt(this.player.d)}
  turnAt(d:number){return sample(this.course.bend,d)*this.mirror}
  get place(){return this.done?1+this.places.indexOf(0):1+this.field.filter(r=>r.finish||r.d>this.player.d).length}
  get places(){return [this.player,...this.field].sort((a,b)=>(a.finish||Infinity)-(b.finish||Infinity)||b.d-a.d).map(c=>c.driver)}
  get nextTurn(){
    return this.course.corners.find(t=>t.end>this.player.d+9);
  }
  cue(cue:RacingCue,text='',pan=0) {
    if(this.events.length>=18)this.events.shift();
    this.events.push({cue,text,pan});
  }
  get ghost():Vehicle|null{
    const record=this.previous;
    if(!record?.ghost.length||this.entry.mode!=='ghost'||this.tick>record.ticks)return null;
    const t=Math.max(0,this.tick)/SAMPLE_TICKS, i=Math.floor(t)*3, f=t%1, g=record.ghost;
    const at=(j:number,to:number)=>mix(g[i+j],g[i+j+3]??to,f);
    return {driver:-1,car:record.car,paint:record.paint,d:at(0,this.course.length*10)/10,
      x:at(1,g[i+1])/100,yaw:at(2,g[i+2])/100,speed:0,finish:0};
  }
  get difference(){
    const record=this.previous;
    if(!record?.ghost.length||this.tick<=0)return null;
    let l=0,r=record.ghost.length/3-1;
    const target=this.player.d*10;
    while(l<r){const m=(l+r)>>1;if(record.ghost[m*3]<target)l=m+1;else r=m}
    const a=record.ghost[Math.max(0,l-1)*3],b=record.ghost[l*3];
    return this.tick-SAMPLE_TICKS*(l-(b===a?0:clamp((b-target)/(b-a),0,1)));
  }
  capture(){
    return {player:{...this.player},tick:this.tick,splits:[...this.splits],gates:this.gates,gateIndex:this.gateIndex,
      combo:this.combo,contacts:this.contacts,off:this.off,slide:this.slide,totalSlide:this.totalSlide,
      charge:this.charge,heat:this.heat,turbo:this.turbo,offroad:this.offroad,drifting:this.drifting,
      throttle:this.throttle,braking:this.braking,steering:this.steering,lateral:this.lateral,
      airborne:this.airborne,bounce:this.bounce,shock:this.shock,hitLock:this.hitLock};
  }
  rewind(){
    if(this.entry.mode!=='ghost'||this.done||this.memory.length===0)return false;
    const snap=this.memory[0];
    Object.assign(this,snap);
    this.practiced=true;
    this.memory.length=0;
    this.frames.length=3*(Math.floor(this.tick/SAMPLE_TICKS)+1);
    this.carry=0;
    this.events.length=0;
    this.cue('split','Practice • clock rewound');
    return true;
  }
  advance(ms:number,input:Input){
    if(this.done||!Number.isFinite(ms))return;
    this.carry+=clamp(ms,0,250)*.06;
    while(this.carry+1e-9>=1&&!this.done) {
      this.carry--;
      this.step(input);
    }
  }
  step(input:Input){
    if(this.done)return;
    this.tick++;
    this.throttle=input.gas&&!input.brake;
    this.braking=input.brake;
    const p=this.player;
    if(this.tick<0){
      if(this.tick%60===0)this.cue('count');
      return;
    }
    if(this.tick===0) this.cue('go');
    else {
      const before=this.place;
      this.drive(input);
      for(const r of this.field)this.rival(r);
      this.collide();
      if(this.place<before&&this.tick>100&&this.tick-this.lastPass>80){
        this.lastPass=this.tick;
        this.charge=Math.min(1,this.charge+.09);
        this.cue('pass','Overtake +9%');
      }
    }
    if(this.tick%SAMPLE_TICKS===0&&this.frames.length<MAX_SAMPLES*3){
      this.frames.push(Math.round(p.d*10),Math.round(p.x*100)||0,Math.round(p.yaw*100)||0);
    }
    if(this.entry.mode==='ghost'&&this.tick%15===0){
      this.memory.push(this.capture());
      if(this.memory.length>17)this.memory.shift();
    }
    const g=this.course.gates[this.gateIndex];
    if(g&&p.d>=g.at) {
      this.gateIndex++;
      if(Math.abs(p.x-g.x*this.mirror)<=2.08){
        this.combo++;this.gates++;
        this.charge=clamp(this.charge+.24+Math.min(3,this.combo-1)*.04,0,1);
        this.cue('gate',this.combo>1?`Gate chain ×${this.combo}`:'Gate +24%',g.x*this.mirror/5);
      } else {
        this.combo=0;
        this.cue('miss');
      }
    }
    if(p.d>=this.course.sectors[this.splits.length]){
      this.splits.push(this.tick);
      if(this.splits.length===3){
        p.finish=this.tick;
        this.cue('finish');
      }else this.cue('split',`Sector ${this.splits.length}`);
    }
  }
  private drive(input:Input) {
    const p=this.player,c=this.car,sky=this.course.sky;
    const grip=c.grip*(sky==='ice'?.76:sky==='pines'?.88:1);
    const curve=this.bend;
    const rough=Math.abs(p.x)>WIDTH-.32;
    if(rough)this.off++;
    this.offroad=rough;
    this.shock=Math.max(0,this.shock-.037);
    this.hitLock=Math.max(0,this.hitLock-1);
    const was=this.turbo;
    this.heat=Math.max(0,this.heat-1);
    this.turbo=input.turbo&&!input.brake&&this.charge>0&&this.heat===0;
    if(this.turbo&&!was)this.cue('turbo');
    if(this.turbo){
      this.charge=Math.max(0,this.charge-.00555);
      if(!this.charge)this.heat=75;
    } else if(!rough&&p.speed>14) this.charge=Math.min(1,this.charge+.00045);
    const force=clamp(input.turn||0,-1,1);
    this.steering=mix(this.steering,force,(force?.19:.235)*grip);
    this.drifting=input.drift&&Math.abs(this.steering)>.24&&p.speed>14&&!rough;
    const slope=sample(this.course.grade,p.d);
    const top=c.top*(sky==='ice'?.965:sky==='pines'?.98:1);
    const velocity=p.speed/top;
    // The steering spring follows the road tangent. Centrifugal slip grows
    // quadratically with speed. The handbrake adds yaw and trades speed for charge.
    const hand=this.drifting?1.6:1;
    const slip=curve*.238*velocity*velocity/(.42+.58*grip);
    const steering=this.steering*c.turn*(.241+.045*(1-velocity))*hand;
    const traction=(rough?.75:1)*(this.airborne>0?.16:1);
    const response=grip*(this.drifting?3.8:6.55)*traction;
    this.lateral=mix(this.lateral,(steering-slip)*p.speed,response*fixed);
    p.yaw=mix(p.yaw,this.steering*(this.drifting?.49:.16)+curve*.04,.15);
    const throttle=this.throttle||this.turbo;
    let push=throttle?c.thrust*(1-.48*Math.min(1,velocity*velocity)):-3.65;
    if(this.braking)push=-22;
    if(this.turbo)push+=13;
    if(this.drifting){
      push-=10;
      this.slide+=p.speed*fixed;
      this.totalSlide+=p.speed*fixed;
      if(!this.turbo)this.charge=Math.min(1,this.charge+.0038);
    }else this.slide=0;
    if(rough){
      push-=5/c.loose+Math.max(0,p.speed-20*c.loose)*1.2;
    }
    push-=slope*11+Math.abs(this.steering)*velocity*1.65;
    if(p.speed>top&&!this.turbo)push=Math.min(push,-9);
    p.speed=clamp(p.speed+push*fixed,0,this.turbo?top+13:Math.max(top,p.speed));
    p.x+=this.lateral*fixed;
    if(Math.abs(p.x)>roadLimit){
      const side=Math.sign(p.x);
      p.x=side*roadLimit;
      this.lateral=-side*3.7;
      if(!this.hitLock){
        this.hitLock=56;this.contacts++;this.shock=.78;
        this.cue('wall','',side*.8);
        p.speed*=.78;
      }
    }
    p.d+=p.speed*fixed;
    // Suspension compresses on landing. On convex crests the ground can
    // fall away faster than gravity can bring the wheels back down.
    const slopeChange=(sample(this.course.grade,p.d+1)-slope)/(1+p.speed*fixed);
    this.bounce+=(-9.81-slopeChange*p.speed*p.speed)*fixed;
    this.airborne+=this.bounce*fixed;
    if(this.airborne<=0){
      if(this.bounce< -1.1){this.cue('land');this.shock=Math.max(.25,this.shock)}
      this.airborne=this.bounce=0;
    }
  }
  private rival(r:Rival){
    if(r.finish)return;
    const p=this.player;
    r.cool=Math.max(0,r.cool-1);
    const b=this.turnAt(r.d+18), ahead=this.turnAt(r.d+55);
    const bend=Math.max(Math.abs(b),Math.abs(ahead)*.87);
    const wave=Math.sin(r.d/96+r.phase);
    const speed=55*r.skill*(1-bend*bend*(this.course.sky==='ice'?.18:.138))+.95*wave;
    let line=r.line*.75+b*1.8+wave*1.6;
    let room=0;
    let target=speed;
    for(const o of [p,...this.field]){
      if(o===r||o.finish)continue;
      const gap=o.d-r.d;
      if(gap< -4||gap>17)continue;
      const side=r.x-o.x;
      if(Math.abs(side)<2.55){
        const away=Math.abs(o.x)>2.8?-Math.sign(o.x):Math.sign(side)||Math.sign(r.line);
        room+=away*clamp((17-gap)/6,.5,2.7);
        if(gap>0&&gap<6&&Math.abs(side)<1.8)target=Math.min(target,Math.max(14,o.speed-3));
      }
    }
    line=clamp(line+room,-4.9,4.9);
    const dx=clamp((line-r.x)*1.55,-3.3,3.3);
    r.x+=dx*fixed*Math.min(1,r.speed/10);
    r.yaw=mix(r.yaw,dx*.04+b*.055,.08);
    if(this.tick>r.driver)r.speed+=clamp(target-r.speed,-13*fixed,(10.5+2*r.skill-5*(r.speed/55)**2)*fixed);
    r.d+=r.speed*fixed;
    if(r.d>=this.course.length)r.finish=this.tick;
  }
  private collide(){
    const p=this.player;
    for(const r of this.field){
      if(r.finish||Math.abs(p.d-r.d)>3.75||this.airborne>1.1)continue;
      const gap=p.x-r.x;
      if(Math.abs(gap)>=1.87)continue;
      const side=Math.sign(gap)||Math.sign(r.x)||1;
      const space=1.9-Math.abs(gap);
      p.x=clamp(p.x+side*space*.45,-roadLimit,roadLimit);
      r.x=clamp(r.x-side*space*.55,-5.5,5.5);
      if(r.cool)continue;
      r.cool=81;
      this.contacts++;
      this.shock=.56;
      this.lateral+=side*2.2;
      this.cue('bump','',-side*.6);
      if(r.d>=p.d&&p.speed>r.speed)p.speed=Math.max(0,mix(p.speed,r.speed,.5)-1.8);
      else if(p.d>r.d)r.speed=Math.min(r.speed,p.speed*.87);
    }
    // Ease overlapping rivals apart without changing progress or rank.
    for(let i=0;i<this.field.length;i++)for(let j=0;j<i;j++){
      const a=this.field[i],b=this.field[j];
      if(Math.abs(a.d-b.d)>3.8||Math.abs(a.x-b.x)>=1.9)continue;
      const push=(1.91-Math.abs(a.x-b.x))*.5*(Math.sign(a.x-b.x)||1);
      a.x=clamp(a.x+push,-5.6,5.6);b.x=clamp(b.x-push,-5.6,5.6);
    }
  }
  commit(b:Book){
    if(!this.done||this.committed||this.practiced)return null;
    this.committed=true;
    b.events++;
    if(!this.contacts&&!this.off)b.clean++;
    b.flags+=this.gates;
    b.drift+=Math.round(this.totalSlide);
    const competing=this.entry.mode!=='ghost';
    if(competing&&this.place===1)b.wins++;
    const index=page(this.entry),record=b.records[index];
    const best=!record||record.ticks>this.tick;
    const medal=competing?Math.max(0,4-this.place):0;
    const earned=medal>(record?.medal||0)||medal>0&&record?.medal===medal&&record.level<this.entry.level;
    const stage=best?{ticks:this.tick,splits:[...this.splits],
      ghost:this.tick>=SAMPLE_TICKS*MAX_SAMPLES?[]:this.frames.slice(),
      car:this.entry.car,paint:this.entry.paint,level:0,medal:0,flags:0}: {...record};
    stage.medal=earned?medal:record?.medal||0;
    stage.level=earned?this.entry.level:record?.level||0;
    stage.flags=Math.max(this.gates,record?.flags||0);
    b.records[index]=stage;
    let cupPlace=0,table=null;
    if(this.entry.mode==='tour'&&b.cup&&b.cup.places.length===this.entry.stage){
      b.cup.places.push(this.places);
      table=rankCup(b.cup);
      if(b.cup.places.length===STAGES.length){
        cupPlace=table.findIndex(r=>r.driver===0)+1;
        const tier=this.entry.level;
        b.trophies[tier]=Math.max(b.trophies[tier],4-cupPlace);
        b.cup=null;
        b.next={...this.entry,mode:'sprint'};
      } else b.next=nextRound(b.cup);
    }
    return {best,earned,medal,table,cupPlace};
  }
}
