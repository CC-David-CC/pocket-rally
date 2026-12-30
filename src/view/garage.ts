import {el,button,tool,imageURL,pane,check} from '../../cabinet.mjs';
import {CARS,CLASSIC,STAGES,PAINT,DRIVERS,LEVELS,formatTime} from '../model/stages.ts';
import {type Book,type Cup,type Entry,type Mode,rankCup,nextRound,paintAvailable,mirrorsAvailable,achievements,page} from '../model/driver.ts';
import {drawCar} from './car.ts';

type Pane=ReturnType<typeof pane>;
export const stack=()=>el('div','cd-stack');
export const row=()=>el('div','cd-row');
export const para=(txt:string)=>el('p','',txt);
export const lead=(label:string,fn:()=>void)=>button(label,fn,'cd-primary');
export const help=(txt:string)=>el('p','cd-note',txt);
export const label=(txt:string)=>el('div','cd-sub',txt);
export const medal=['—','Bronze','Silver','Gold'];
export const nameOf=(e:Entry)=>(e.mirror?'Mirror · ':'')+(e.mode==='classic'?CLASSIC[e.stage]:STAGES[e.stage].name);
export const modeLabel={sprint:'Quick race',tour:'Championship',classic:'Classic circuits',ghost:'Time attack'};
export function standings(list:ReturnType<typeof rankCup>){
  const tab=el('div','pr-table');
  list.forEach((v,i)=>{
    const r=el('div',v.driver===0?'pr-leader':'');
    r.append(el('b','',String(i+1)),el('b','',DRIVERS[v.driver]),el('span','',v.wins+(v.wins===1?' win':' wins')),el('b','',String(v.points)+' pts'));
    tab.append(r);
  });
  return tab;
}
export function sizeFor(canvas:HTMLCanvasElement){
  const rect=canvas.getBoundingClientRect();
  const d=Math.min(window.devicePixelRatio||1,rect.width>=2560||window.devicePixelRatio>2?4:2);
  const w=Math.max(1,Math.round(rect.width*d)),h=Math.max(1,Math.round(rect.height*d));
  if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}
  const g=canvas.getContext('2d')!;
  g.setTransform(d,0,0,d,0,0);
  return {g,w:rect.width,h:rect.height};
}

function stageCard(id:number,mirror:boolean,book:Book,onPick:()=>void){
  const course=STAGES[id],r=book.records[id+(mirror?6:0)];
  const b=button('',onPick,'pr-stage');
  b.setAttribute('aria-label',course.name);
  b.style.setProperty('--sky',`url("${imageURL(course.sky)}")`);
  const title=el('b','',course.name);
  const type=label(`0${id+1}   /   ${course.surface}`);
  const info=el('span','',`${(course.length/1000).toFixed(2)} km   ·   ${r?formatTime(r.ticks):course.region}`);
  b.append(type,title,info);
  if(r?.medal)b.append(el('i','pr-rank pr-rank-'+r.medal,medal[r.medal]));
  return b;
}
export function selectStages(ui:Pane,b:Book,mode:Mode,pick:(id:number,mirror:boolean)=>void,mirror=false){
  const list=stack(),grid=el('div','pr-stage-grid');
  const hint=mode==='ghost'?'Chase your best ghost. Rewind in practice with Z.':'Beat five rivals to the line. Gold flags give you extra turbo.';
  list.append(para(hint));
  STAGES.forEach((_,id)=>grid.append(stageCard(id,mirror,b,()=>pick(id,mirror))));
  list.append(grid);
  if(mirrorsAvailable(b))list.append(check('Mirror all stages',mirror,(v:boolean)=>selectStages(ui,b,mode,pick,v)));
  else list.append(help(`Finish ${3-b.events} more ${b.events===2?'stage':'stages'} to unlock mirror routes.`));
  ui.show(modeLabel[mode],list,ui.hide,'pr-chooser');
}
export function circuits(ui:Pane,book:Book,bests:(string|null)[],onSelect:(id:number,handling:1|2)=>void,prior:1|2){
  let preset=prior;
  const c=stack();
  c.append(para('The original overhead game. Follow the gold arrow, clear each checkpoint and finish three laps. Your quickest lap sets your medal.'));
  c.append(check('Quick steering',preset===2,(v:boolean)=>preset=v?2:1));
  CLASSIC.forEach((name,i)=>{
    const b=button('',()=>onSelect(i,preset),'pr-classic');
    b.append(el('strong','',name),el('span','',bests[i]||'Set a time'),el('span','','›'));
    c.append(b);
  });
  c.append(help('Hold ↑ or W for gas, ↓ to brake. Tap ← and → to steer. Reset adds three seconds. Auto gas is off here.'));
  ui.show('Classic circuits',c);
}
export function resumeTour(ui:Pane,cup:Cup,run:(e:Entry)=>void,replace:()=>void){
  const shell=stack(),next=nextRound(cup);
  shell.append(label(LEVELS[cup.level]+'  /  '+CARS[cup.car].name),standings(rankCup(cup)),
    para(STAGES[next.stage].hint),lead(`Stage ${next.stage+1}  ·  ${nameOf(next)}`,()=>run(next)),button('Start a new cup',replace));
  ui.show('Championship',shell);
}
export function records(ui:Pane,b:Book,replay:(e:Entry)=>void,back=ui.hide){
  const shell=stack();
  const totals=row();
  for(const [name,n] of [['Stages',b.events],['Wins',b.wins],['Gates',b.flags],['Drift',b.drift+' m']]){
    const cell=el('div','pr-stat');cell.append(el('b','',String(n)),label(String(name)));totals.append(cell);
  }
  shell.append(totals);
  const tours=el('div','pr-medals');
  b.trophies.forEach((m,i)=>tours.append(el('div','pr-rank-'+m,LEVELS[i]+' · '+medal[m])));
  shell.append(tours);
  const runs=el('div','pr-times');
  b.records.forEach((r,i)=>{
    if(i>=STAGES.length&&!mirrorsAvailable(b))return;
    if(i===0||i===6)runs.append(label(i===0?'Personal bests':'Mirror records'));
    const stage=i%STAGES.length;
    const c=STAGES[stage];
    const act=button('',()=>replay({mode:'ghost',mirror:i>=6,stage,level:0,car:r?.car??b.next.car,paint:r?.paint??b.next.paint}),'pr-time');
    act.title='Race this stage in Time attack';
    act.append(el('span','',c.name),el('b','pr-rank-'+(r?.medal||0),r?.medal?medal[r.medal]:'—'),
      el('span','',r?formatTime(r.ticks):'—'),el('span','',`${r?.flags||0}/${c.gates.length} ⚑`));
    runs.append(act);
  });
  shell.append(help('Choose a stage to challenge your best time. Flags and podiums keep your best result across runs.'),runs);
  const feats=achievements(b),badges=el('div','pr-feats');
  for(const [earned,title,hint] of feats){
    const cell=el('div',earned?'pr-earned':'');
    cell.append(el('b','',(earned?'★ ':'☆ ')+title),el('div','cd-note',hint));
    badges.append(cell);
  }
  shell.append(label(`Badges    ${feats.filter(f=>f[0]).length} / ${feats.length}`),badges);
  ui.show('Driver log',shell,back,'pr-chooser');
}

export function showroom(ui:Pane,b:Book,initial:Entry,go:(e:Entry)=>void,back:()=>void,still:()=>boolean,auto:boolean,setGas:(on:boolean)=>void){
  const draft={...initial};
  const c=STAGES[draft.stage];
  const tour=draft.mode==='tour';
  const shell=stack(),grid=el('div','pr-bay');
  const left=stack(),right=stack(),title=el('h3'),description=help(''),type=label('');
  const display=el('div','pr-display');
  const canvas=el('canvas');
  canvas.setAttribute('aria-label','Drag to rotate the car');
  display.append(canvas);
  const swatches=el('div','pr-paints');
  const colorName=el('span','cd-note');
  const stats=el('div','pr-spec');
  const chooser=el('div','pr-car-choose');
  function change(by:number){
    draft.car=(draft.car+by+CARS.length)%CARS.length;
    draft.paint=CARS[draft.car].paint;
    refresh();
  }
  chooser.append(tool('back','Previous car',()=>change(-1)),title,tool('play','Next car',()=>change(1)));
  const controls=el('div','pr-difficulty');
  const buttons=LEVELS.map((name,i)=>{
    const btn=button(name,()=>{draft.level=i;refresh()});
    controls.append(btn);return btn;
  });
  const sw=PAINT.map(([name,color],i)=>{
    const p=button('',()=>{draft.paint=i;refresh()},'pr-paint');
    p.setAttribute('aria-label',name);p.title=name;
    p.style.setProperty('--car',color);
    p.disabled=!paintAvailable(b,i);
    if(p.disabled){p.textContent='×';p.title=i===6?'Win a race or collect 12 gates':'Finish a championship on the podium'}
    swatches.append(p);
    return p;
  });
  let angle=2.41,drag:number|null=null,previous=0;
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e.clientX};
  canvas.onpointermove=e=>{if(drag!==null){angle+=(e.clientX-drag)*.019;drag=e.clientX}};
  canvas.onlostpointercapture=()=>drag=null;
  function render(t:number){
    if(!canvas.isConnected||!canvas.clientWidth)return;
    if(previous&&drag===null&&!still())angle+=Math.min(70,t-previous)*.00037;
    previous=t;
    const {w,h,g}=sizeFor(canvas);
    g.clearRect(0,0,w,h);
    const scale=Math.min(w/5.81,h/3.07);
    drawCar(g,{x:w*.5,y:h*.714,scale,body:draft.car,paint:draft.paint,yaw:angle,pitch:.26,depth:13.3});
  }
  function refresh(){
    const car=CARS[draft.car];
    title.textContent=car.name;
    type.textContent=car.kind;
    description.textContent=car.note;
    colorName.textContent=PAINT[draft.paint][0]+'  ·  '+Math.round(car.top*3.6)+' km/h';
    stats.replaceChildren();
    const specs:[string,number][]=[['Speed',car.top/59],['Launch',car.thrust/14],['Grip',car.grip/1.12]];
    for(const [name,value] of specs){
      const bar=el('div'),line=el('i'),part=el('i');
      part.style.width=clampPct(value);
      line.append(part);bar.append(el('span','',name),line);stats.append(bar);
    }
    buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(draft.level===i)));
    sw.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(draft.paint===i)));
    render(performance.now());
  }
  left.append(chooser,display,stats,type,description);
  if(tour){
    right.append(label('Six stages   /   One car'),para('Coast, forest and snow. Take the most points over six races. A win earns 10, then 7, 5, 3, 2 and 1.'));
    right.append(help('Opening stage · '+c.name));
  }else{
    right.append(label(`${c.surface}   /   ${(c.length/1000).toFixed(2)} km`),para(c.hint));
    const best=b.records[page(initial)];
    if(best)right.append(help('Best   '+formatTime(best.ticks)+'   ·   '+CARS[best.car].name));
  }
  if(draft.mode!=='ghost')right.append(controls);
  right.append(swatches,colorName,check('Auto gas',auto,(v:boolean)=>setGas(v)));
  grid.append(left,right);shell.append(grid);
  const keys=help('Steer ← →    ·    Gas ↑    ·    Brake ↓    ·    Slide Space    ·    Turbo Shift');
  const actions=row();
  actions.append(button('Back',back),lead(tour?'Start championship':'Start race',()=>go(draft)));
  shell.append(keys,actions);
  refresh();
  ui.show(tour?'Championship':nameOf(draft),shell,back,'pr-chooser');
  return render;
}
function clampPct(v:number){return Math.min(100,Math.round((v-.63)*270))+'%'}
