import {Mixer} from '../../cabinet.mjs';
import {clamp} from '../model/stages.ts';
import {revs,gear,type RacingCue,type Race} from '../model/race.ts';

// Continuously retuned motor and tyre voices. Let the Web Audio thread smooth
// telemetry updates, even when the host drops a video frame.
function engine(c:AudioContext,output:AudioNode,noise:AudioBuffer) {
  const tone=c.createPeriodicWave(new Float32Array(13),
    new Float32Array([0,.33,.91,.32,.58,.14,.25,.084,.12,.07,.073,.034,.06]));
  const motor=(pan:boolean)=>{
    const src=c.createOscillator(),filter=c.createBiquadFilter(),gain=c.createGain();
    src.setPeriodicWave(tone);
    gain.gain.value=0;
    filter.type='lowpass'; filter.frequency.value=750;
    src.connect(filter).connect(gain);
    const stereo=pan?c.createStereoPanner():null;
    if(stereo)gain.connect(stereo).connect(output);
    else gain.connect(output);
    src.start();
    return {src,gain:gain.gain,cutoff:filter.frequency,frequency:src.frequency,pan:stereo?.pan};
  };
  const air=(frequency:number,Q:number)=>{
    const src=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
    src.buffer=noise;src.loop=true;
    filter.type='bandpass';filter.Q.value=Q;filter.frequency.value=frequency;
    gain.gain.value=0;src.connect(filter).connect(gain).connect(output);src.start();
    return {src,gain:gain.gain,frequency:filter.frequency,rate:src.playbackRate};
  };
  return {mine:motor(false),other:motor(true),hiss:air(760,.73),tyres:air(900,6.5),road:air(157,.7)};
}
export class RallyAudio extends Mixer {
  private rack:ReturnType<typeof engine>|null=null;
  private selected=1;
  private rpm=0;
  private pebble=0;
  silence(){
    if(this.rack&&this.ctx)for(const v of Object.values(this.rack))v.gain.setTargetAtTime(0,(this.ctx as AudioContext).currentTime,.022);
    this.selected=1;this.rpm=0;
  }
  motor(speed:number,gas:boolean,brake:boolean,loose:boolean,r?:Race){
    const c=this.ctx as AudioContext|null;
    if(!c||this.paused)return;
    this.rack??=engine(c,this.fx!,this.noise!);
    const {mine,other,road,tyres,hiss}=this.rack;
    const t=c.currentTime;
    const g=gear(speed),v=clamp(speed/55,0,1.25),slide=r?.drifting||brake&&speed>13;
    const rate=r&&r.tick<0&&gas?.39+.21*Math.sin(t*11):revs(speed);
    if(this.selected!==g){
      if(this.selected<g)this.voice(155,53,.12,.11,'triangle');
      this.voice(750,170,.08,.17,'noise');
      this.selected=g;
    }
    this.rpm+=(rate-this.rpm)*.38;
    const pitch=(19+this.rpm*92)*(r?.entry.car===2?.8:r?.entry.car===1?1.15:1);
    mine.frequency.setTargetAtTime(pitch+Math.sin(t*39)*.74+Math.sin(t*13)*1.4,t,.039);
    mine.cutoff.setTargetAtTime(245+rate*670+(gas?300:0),t,.055);
    mine.gain.setTargetAtTime(.056+v*.021+(gas?.034:0),t,.028);
    const coarse=loose||r?.course.sky==='pines';
    road.rate.setTargetAtTime(.59+v*.57,t,.04);
    road.frequency.setTargetAtTime((coarse?210:144)+v*62,t,.05);
    road.gain.setTargetAtTime((coarse?.24:.088)*v,t,.038);
    if(coarse&&speed>13&&t>this.pebble){
      this.voice(425+Math.random()*1150,150,.066,.075,'noise',0,Math.random()*1.6-.8);
      this.pebble=t+.05+Math.random()*.11;
    }
    hiss.frequency.setTargetAtTime((r?.turbo?1600:780)*(.8+v*.3),t,.064);
    hiss.gain.setTargetAtTime(v*v*.037+(r?.turbo?.066:0),t,.04);
    tyres.frequency.setTargetAtTime((coarse?445:913)+speed*2.31+Math.sin(t*39)*88,t,.03);
    tyres.gain.setTargetAtTime(slide?.36:(r&&Math.abs(r.lateral)>9?.094:0),t,.037);
    let gain=0;
    if(r){
      const p=r.player;
      let nearest=33;
      for(const a of r.field){
        const dist=Math.hypot(p.x-a.x,p.d-a.d);
        if(dist>=nearest||a.finish)continue;
        nearest=dist;
        gain=(1-dist/33)*.063;
        other.pan?.setTargetAtTime(clamp((a.x-p.x)/5,-1,1),t,.048);
        other.frequency.setTargetAtTime(18+revs(a.speed)*87+(p.speed-a.speed)*Math.sign(a.d-p.d)*.26,t,.05);
      }
    }
    other.gain.setTargetAtTime(gain,t,.053);
  }
  effect(name:RacingCue,pan=0){
    switch(name){
      case 'count':this.voice(560,555,.26,.15,'square');break;
      case 'go':this.voice(1160,1160,.52,.17,'square');this.voice(350,970,.8,.25,'noise');break;
      case 'bump':case 'wall':case 'land':
        this.voice(127,42,.22,.28,'triangle',0,pan);
        this.voice(1140,96,.29,.36,'noise',0,pan);this.voice(267,83,.14,.17,'noise',.1,pan);break;
      case 'turbo':this.voice(207,1470,.65,.4,'noise');this.voice(65,90,.28,.24,'sine');break;
      case 'split':this.voice(750,625,.12,.077,'triangle');break;
      case 'miss':this.voice(200,115,.09,.065,'triangle');break;
      case 'gate':
        this.voice(900,973,.16,.16,'sine',0,pan);
        this.voice(1450,1490,.26,.13,'sine',.058,pan);break;
      case 'pass':this.voice(1190,185,.43,.27,'noise',0,pan);break;
      case 'finish':
        this.voice(247,1780,.52,.22,'triangle');
        for(let j=0;j<16;j++)this.voice(750+Math.random()*470,400,.8,.115,'noise',j*.091,(j%2?1:-1)*.54);
        break;
    }
  }
}
