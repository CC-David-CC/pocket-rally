// @ts-ignore Node built-in
import test from 'node:test';
// @ts-ignore Node built-in
import assert from 'node:assert/strict';
import {Race,neutral,delay,roadLimit} from '../src/model/race.ts';
import {CARS,STAGES,WIDTH} from '../src/model/stages.ts';
import {newBook,validBook,nextRound,rankCup,page,achievements,mirrorsAvailable,paintAvailable} from '../src/model/driver.ts';
import {RallySession,encodeSave,decodeSave,sessionFromSave,SaveError} from '../src/model/rally.ts';

// No direct changes to car position or speed. Make a steering decision at
// 100 ms intervals and anticipate upcoming bends using the course notes.
function run(r:Race,steer=true){
  const input=neutral();
  const p=r.player;
  input.gas=true;
  for(let i=0;i<17000&&!r.done;i++){
    if(steer&&i%6===0){
      const b=r.turnAt(p.d+10),gate=r.course.gates[r.gateIndex];
      const aim=gate&&gate.at-p.d<57?gate.x*r.mirror:b*2.9;
      const err=aim-p.x-r.lateral*.16+b*3.4*(p.speed/55)**2;
      input.turn=Math.abs(err)<.9?0:Math.sign(err);
      input.turbo=r.charge>.02&&Math.abs(b)<.37&&Math.abs(r.turnAt(p.d+43))<.69&&Math.abs(p.x)<4.2&&p.speed>30;
      input.drift=Math.abs(b)>.55&&Math.sign(b)===input.turn&&Math.abs(err)>3.7&&r.charge<.75;
      input.brake=Math.abs(b)>.87&&p.speed>51;
    }
    r.step(input);
    if(!Number.isFinite(p.x+p.d+p.speed)||p.speed<0||Math.abs(p.x)>roadLimit)assert.fail('out of bounds');
  }
  assert.ok(r.done);
  assert.ok(p.d>=r.course.length);
  assert.deepEqual(r.splits.length,3);
  assert.equal(r.splits[2],r.tick);
  assert.deepEqual(r.splits,[...r.splits].sort((a,b)=>a-b));
  assert.equal(new Set(r.places).size,r.field.length+1);
  assert.equal(r.places[r.place-1],0);
  return r;
}
for(const [stage,c] of STAGES.entries())test(c.name+' • every car finishes with gates in both directions',()=>{
  assert.ok(c.gates.length>=6);
  assert.ok(c.gates.every((g,i)=>g.at<c.length&&Math.abs(g.x)<WIDTH-2&&(!i||g.at>c.gates[i-1].at+200)));
  for(const [car,vehicle] of CARS.entries())for(const mirror of [true,false]){
    const b=newBook();
    const r=run(new Race({...b.next,car,paint:vehicle.paint,stage,mirror,level:1}));
    assert.equal(r.place,1);
    assert.equal(r.gateIndex,c.gates.length);
    assert.ok(r.gates>=c.gates.length-2);
    assert.ok(r.commit(b)?.best);
    assert.ok(validBook(b));
    const log=b.records[page(r.entry)]!;
    assert.equal(log.ticks,r.tick);assert.equal(log.medal,3);
    const saved=structuredClone(b);
    assert.equal(r.commit(b),null);assert.deepEqual(b,saved);
    const ticks=r.tick;r.advance(1000,neutral());assert.equal(ticks,r.tick);
  }
});
test('club opponents can beat a throttle-only driver, master pace rewards a clean line',()=>{
  for(let stage=0;stage<6;stage++){
    const e={...newBook().next,stage};
    const idle=run(new Race(e),false);
    assert.ok(idle.place>=4);
    assert.ok(idle.contacts>0&&idle.off>0);
    const expert=run(new Race({...e,level:2,car:1}));
    assert.ok(expert.place<=3);
    assert.ok(expert.tick<idle.tick);
  }
});
test('fixed simulation steps ignore frame boundaries and the start lights hold every car',()=>{
  const input={...neutral(),gas:true};
  const a=new Race(newBook().next),b=new Race(newBook().next);
  for(let i=0;i<delay;i++)a.step(input);
  assert.equal(a.player.speed,0);assert.equal(a.player.d,0);
  assert.equal(a.tick,0);
  for(let i=0;i<6*60;i++)a.step(input);
  for(let i=0;i<9*5;i++){b.advance(67,input);b.advance(109,input);b.advance(24,input)}
  assert.equal(a.tick,b.tick);assert.deepEqual(a.capture(),b.capture());
  assert.deepEqual(a.field,b.field);
  const before=b.player.speed;
  b.advance(250,{...input,brake:true});assert.ok(b.player.speed<before);
});
test('slide charges turbo, contact counts, time trial rewind prevents scoring',()=>{
  const b=newBook(),entry={...b.next,mode:'ghost' as const};
  const r=new Race(entry);
  const gas={...neutral(),gas:true};
  for(let i=0;i<6*60;i++)r.step(gas);
  const charge=r.charge;
  for(let i=0;i<19;i++)r.step({...gas,drift:true,turn:1});
  assert.ok(r.drifting&&r.charge>charge&&r.totalSlide>0);
  r.step({...gas,turbo:true});assert.ok(r.turbo);
  const t=r.tick;
  assert.ok(r.rewind());assert.ok(t>r.tick&&t-r.tick<=4*60+14);
  run(r);assert.equal(r.commit(b),null);assert.deepEqual(b,newBook());
  assert.equal(new Race(b.next).rewind(),false);
  const timed=run(new Race(entry));
  timed.commit(b);assert.equal(b.wins,0);
  const replay=new Race(entry,b.records[0]);
  assert.equal(replay.ghost?.d,0);
  for(let i=0;i<450;i++)replay.step(gas);
  assert.ok(replay.ghost!.d>0&&Number.isFinite(replay.difference));
});
test('cup checkpoints restore next grid, six results award once, ties resolve in sporting order',()=>{
  let b=newBook();b.cup={car:0,level:0,paint:0,places:[]};
  assert.ok(!paintAvailable(b,6)&&!mirrorsAvailable(b));
  for(let n=0;n<STAGES.length;n++){
    const e=nextRound(b.cup!);b.next=e;
    assert.equal(e.stage,n);
    const r=run(new Race(e));const result=r.commit(b)!;
    assert.equal(result.table![0].points,10*(n+1));assert.equal(result.cupPlace,n===5?1:0);
    const session=new RallySession();session.driver=b;
    const checkpoint=encodeSave(session);
    const round=sessionFromSave(decodeSave(checkpoint));
    assert.deepEqual(round.driver,b);
    b=round.driver!;
    assert.equal(mirrorsAvailable(b),n>=2);
  }
  assert.deepEqual(b.trophies,[3,0,0]);assert.equal(b.cup,null);
  assert.ok(paintAvailable(b,6)&&paintAvailable(b,7));
  assert.ok(achievements(b).some(([won,name])=>name==='Champion'&&won));
  assert.equal(rankCup({car:1,level:1,paint:1,places:[[0,1,2,3,4,5],[1,0,2,3,4,5]]})[0].driver,1);
});
test('all times plus long legacy ghosts fit the Files launcher and malformed records are refused',()=>{
  const s=new RallySession(),b=s.driver=newBook();
  for(const stage of STAGES.keys())for(const mirror of [true,false]){
    const e={...b.next,stage,mirror};
    run(new Race(e)).commit(b);
  }
  for(const id of [0,1,2]){
    const samples=Array.from({length:5400},(_,tick)=>({tick,x:Math.sin(tick),y:Math.cos(tick),heading:Math.sqrt(tick)}));
    s.bestLaps[id]={ms:90000,samples};
  }
  const data=encodeSave(s);
  assert.ok(new TextEncoder().encode(data).byteLength<1024*1024);
  assert.equal(s.bestLaps[0]!.samples.length,5400);
  const copy=sessionFromSave(decodeSave(data));assert.deepEqual(copy.driver,b);
  assert.equal(copy.bestLaps[1]!.samples.at(-1)!.tick,5399);
  const invalid=[
    (d:any)=>d.next.level=4,(d:any)=>d.records[0].ghost[0]=-1,
    (d:any)=>d.records[0].ghost[2]=NaN,(d:any)=>d.records[1].ghost='unusable',
    (d:any)=>d.records[2].splits[1]=d.records[2].splits[0],
    (d:any)=>d.records.push(null),(d:any)=>d.next.mode='tour',
    (d:any)=>d.cup={car:1,level:0,paint:0,places:[[0,1,2,3,3,5]]},
  ];
  for(const edit of invalid){
    const docs=JSON.parse(data);edit(docs.payload.driver);
    assert.throws(()=>decodeSave(JSON.stringify(docs)),SaveError);
  }
  assert.throws(()=>decodeSave('null'),SaveError);
})
