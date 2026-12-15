// @ts-ignore Node built-in
import {test} from 'node:test';
// @ts-ignore Node built-in
import assert from 'node:assert/strict';
import {MAX_SPEED,ROAD_RADIUS,RallySession,TICK_MS,TRACKS,onRoad,sessionFromSave,decodeSave,encodeSave} from '../src/model/rally.ts';
import {trackFrame,VIEW_HEIGHT,VIEW_WIDTH} from '../src/view/track.ts';

for(const track of TRACKS) {
  test('circuit '+track.id+' fits the entire road including the closing section',()=>{
    const frame=trackFrame(track);
    const radius=frame.scale*ROAD_RADIUS;
    track.checkpoints.forEach((a,i,points)=>{
      const b=points[(i+1)%points.length];
      for(let t=0;t<=1;t+=.125){
        const p={x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)};
        assert.ok(onRoad(track,p));
        const x=frame.x+frame.scale*p.x,y=frame.y+frame.scale*p.y;
        assert.ok(x>=radius && x+radius<=VIEW_WIDTH);
        assert.ok(y>=radius && y+radius<=VIEW_HEIGHT);
      }
    });
    assert.equal(onRoad(track,{x:6,y:4}),false);
  });
  test('circuit '+track.id+' starts, resets and reloads aligned to the first straight',()=>{
    const game=new RallySession('race',track.id);
    const heading=game.heading;
    game.setThrottle(true);
    for(let i=0;i<120 && game.nextCheckpoint===1;i++){
      game.advance(TICK_MS);
      assert.equal(game.offroad,false);
    }
    assert.equal(game.nextCheckpoint,2);
    game.advance(250);
    game.advance(250);
    assert.equal(game.offroad,true);
    game.advance(250);
    assert.ok(game.speed>MAX_SPEED/2 && game.speed<MAX_SPEED);
    const frame=trackFrame(track);
    const x=frame.x+frame.scale*game.position.x,y=frame.y+frame.scale*game.position.y;
    assert.ok(x>=12 && x+12<=VIEW_WIDTH);
    assert.ok(y>=12 && y+12<=VIEW_HEIGHT);
    game.setBrake(true);game.setSteer(1);
    const restored=sessionFromSave(decodeSave(encodeSave(game)));
    game.resetCar();
    for(const fresh of [game,restored]){
      assert.equal(fresh.offroad,false);
      assert.equal(fresh.heading,heading);
      assert.equal(fresh.nextCheckpoint,1);
      assert.equal(fresh.throttleHeld,false);
      assert.equal(fresh.brakeHeld,false);
      assert.equal(fresh.steerIntent,0);
      fresh.advance(100);
      assert.deepEqual(fresh.position,track.checkpoints[0]);
    }
    assert.equal(game.penaltySeconds,3);
    assert.equal(restored.penaltySeconds,0);
  });
  test('circuit '+track.id+' counts a lap only back across the finish and stops timing on victory',()=>{
    const game=new RallySession('race',track.id);
    for(let lap=1;lap<=3;lap++){
      for(const p of track.checkpoints.slice(1)){
        game.position={...p};game.advance(TICK_MS);
        assert.equal(game.lap,lap);
        assert.equal(game.finished,false);
      }
      assert.equal(game.nextCheckpoint,0);
      game.position={...track.checkpoints[0]};
      const before=game.ticks;
      game.advance(lap===3?250:TICK_MS);
      assert.equal(game.ticks,before+1);
      assert.equal(game.lap,lap+1);
    }
    assert.equal(game.finished,true);
    assert.ok(game.bestLaps[track.id]?.samples.length);
  });
}

for (const track of TRACKS) for (const handlingPreset of [1,2] as const) {
  test('three clean laps on circuit '+track.id+' with handling '+handlingPreset+' preserve medals and ghosts', () => {
    // Follow the next marker using only player controls, including braking for turns.
    const car=new RallySession('lap',track.id);
    car.handlingPreset=handlingPreset;
    let offTicks=0;
    const crossings:number[]=[];
    for(let i=0;i<60*180&&!car.finished;i++){
      const cp=car.nextCheckpoint;
      const {x,y}=track.checkpoints[cp];
      const dx=x-car.position.x,dy=y-car.position.y;
      const a=Math.atan2(dy,dx)-car.heading;
      const angle=Math.atan2(Math.sin(a),Math.cos(a));
      const distance=Math.hypot(dx,dy);
      const stop=car.speed*car.speed/40;
      const steer=Math.abs(angle)>.012?Math.sign(angle):0;
      car.setSteer(steer);
      car.setThrottle(Math.abs(angle)<.25&&stop<distance-.75);
      car.setBrake(Math.abs(angle)>.4||stop>=distance-.75);
      car.advance(TICK_MS);
      if(cp!==car.nextCheckpoint)crossings.push(cp);
      if(car.offroad)offTicks++;
    }
    assert.ok(car.finished);
    assert.equal(offTicks,0);
    assert.equal(crossings.length,3*track.checkpoints.length);
    const restored=sessionFromSave(decodeSave(encodeSave(car)));
    assert.equal(restored.lap,1);
    assert.deepEqual(restored.bestLaps,car.bestLaps);
    assert.deepEqual(restored.medals,car.medals);
  });
}
