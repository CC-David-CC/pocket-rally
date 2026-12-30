import {CARS,STAGES,PAINT,POINTS,WIDTH} from './stages.ts';
export type Mode='tour'|'sprint'|'ghost'|'classic';
export type Entry={mode:Mode;stage:number;car:number;paint:number;level:number;mirror:boolean};
export type Cup={car:number;level:number;paint:number;places:number[][]};
export const SAMPLE_TICKS=12;
export const MAX_SAMPLES=1801;
export type RunRecord={
  ticks:number;splits:number[];car:number;paint:number;
  // Flattened triples every 200 ms. Decimetres, centimetres, centiradians.
  ghost:number[];medal:number;level:number;flags:number;
};
export type Book={
  version:1;events:number;wins:number;clean:number;drift:number;flags:number;
  next:Entry;cup:Cup|null;trophies:number[];
  records:(RunRecord|null)[];
};

export function newBook():Book {
  return {version:1,events:0,wins:0,clean:0,drift:0,flags:0,
    next:{mode:'sprint',stage:0,level:0,car:0,paint:0,mirror:false},cup:null,
    trophies:[0,0,0], records:Array(STAGES.length*2).fill(null)};
}
export function page(entry:Entry){return entry.stage+(entry.mirror?STAGES.length:0)}
export function rankCup(cup:Cup) {
  const table=POINTS.map((_,driver)=>({driver,points:0,wins:0,podiums:0,tiebreak:0}));
  for(const places of cup.places)places.forEach((driver,i)=>{
    const row=table[driver];
    row.points+=POINTS[i];
    if(i===0)row.wins++;
    if(i<3)row.podiums++;
    row.tiebreak=i;
  });
  return table.sort((a,b)=>b.points-a.points||b.wins-a.wins||b.podiums-a.podiums||a.tiebreak-b.tiebreak||a.driver-b.driver);
}
export function nextRound(cup:Cup):Entry{
  return {mode:'tour',mirror:false,level:cup.level,car:cup.car,paint:cup.paint,stage:cup.places.length};
}
export const paintAvailable=(book:Book,i:number)=>i<6||i===6&&(book.wins>0||book.flags>=12)||i===7&&book.trophies.some(t=>t>0);
export const mirrorsAvailable=(book:Book)=>book.events>=3;
export const achievements=(b:Book)=>[
  [b.events>=1,'Ignition','Finish a stage'],
  [b.clean>=1,'Mint condition','Finish without contact or going wide'],
  [b.wins>=1,'Chequered flag','Win against the field'],
  [b.drift>=500,'Sideways','Slide 500 metres in total'],
  [b.records.some((r,i)=>r && r.flags===STAGES[i%STAGES.length].gates.length),'Thread the needle','Collect every gate in a stage'],
  [b.records.slice(0,6).every(r=>r),'Grand tour','Finish every standard stage'],
  [b.records.slice(6).every(r=>r),'Through the glass','Finish every mirror stage'],
  [b.trophies.some(t=>t===3),'Champion','Win a championship'],
  [b.trophies[2]===3,'Summit','Win on Master'],
] as const;

export function validBook(b:Book):boolean {
  const int=(n:number,max=1e10,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  const car=(c:Pick<Entry,'car'|'paint'|'level'>)=>c&&int(c.level,2)&&int(c.car,CARS.length-1)&&int(c.paint,PAINT.length-1);
  if(!b||b.version!==1||![b.events,b.wins,b.clean,b.drift,b.flags].every(n=>int(n))||
    b.wins>b.events||b.clean>b.events||!car(b.next)||!['tour','sprint','ghost','classic'].includes(b.next.mode)||
    !int(b.next.stage,b.next.mode==='classic'?2:STAGES.length-1)||typeof b.next.mirror!=='boolean'||
    !Array.isArray(b.trophies)||b.trophies.length!==3||b.trophies.some(t=>!int(t,3))||
    !Array.isArray(b.records)||b.records.length!==STAGES.length*2)return false;
  if(b.cup!==null&&(!car(b.cup)||!Array.isArray(b.cup.places)||b.cup.places.length>=STAGES.length||
    !b.cup.places.every(row=>Array.isArray(row)&&row.length===6&&new Set(row).size===6&&row.every(n=>int(n,5)))))return false;
  if(b.next.mode==='tour'&&(!b.cup||b.next.mirror||b.next.stage!==b.cup.places.length||
    b.cup.car!==b.next.car||b.cup.paint!==b.next.paint||b.cup.level!==b.next.level))return false;
  return b.records.every((r,i)=>{
    const s=STAGES[i%STAGES.length];
    if(r===null)return true;
    if(!car(r)||!int(r.medal,3)||!int(r.flags,s.gates.length)||!int(r.ticks,1e9,1)||
       !Array.isArray(r.splits)||r.splits.length!==3||r.splits.some((t,j)=>!int(t,r.ticks,1)||(j>0&&r.splits[j-1]>=t))||
       r.splits[2]!==r.ticks||!Array.isArray(r.ghost)||r.ghost.length>3*MAX_SAMPLES||
       r.ghost.length%3||r.ghost.length&&r.ghost.length!==3*(Math.floor(r.ticks/SAMPLE_TICKS)+1))return false;
    for(let j=0;j<r.ghost.length;j+=3) {
      if(!int(r.ghost[j],s.length*10+15)||(j>0&&r.ghost[j]<r.ghost[j-3])||
        !int(r.ghost[j+1],(WIDTH+2)*100,-(WIDTH+2)*100)||!int(r.ghost[j+2],120,-120))return false;
    }
    return true;
  });
}
