import {bindGameWorkspace,type GameLaunch} from './game-workspace.ts';
import {el,button,tool,check,pane,journal,bindWindow,soundPanel,syncSound,slider,setText} from '../../cabinet.mjs';
import {RallyAudio} from '../audio/synth.ts';
import {RallySession,decodeSave,encodeSave,sessionFromSave} from '../model/rally.ts';
import {STAGES,LEVELS,DRIVERS,CARS,formatTime} from '../model/stages.ts';
import {newBook,page,achievements,type Entry,type Mode,nextRound} from '../model/driver.ts';
import {Race,neutral} from '../model/race.ts';
import {Landscape} from './road.ts';
import {classic,instruments,delta} from './instruments.ts';
import {sizeFor,showroom,selectStages,circuits,records,resumeTour,stack,row,help,para,lead,label,medal,nameOf,modeLabel,standings} from './garage.ts';
import type {Host} from '../mount.ts';

export interface ViewHandle{element:HTMLElement;dispose():void}
type Context=Awaited<ReturnType<Host['storage']['mirrorFileContext']>>;
type Control='left'|'right'|'gas'|'brake'|'drift'|'turbo';
const commands:Record<string,Control>={
  ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',
  ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',
  Space:'drift',ShiftLeft:'turbo',ShiftRight:'turbo',KeyX:'turbo'
};
const ordinal=(i:number)=>i+(['th','st','nd','rd','th','th','th'][i]||'th');

export async function startView(host:Host,signal:AbortSignal):Promise<ViewHandle>{
  const gameFiles=bindGameWorkspace(host,signal);
  if(!gameFiles.valid())throw Error('The workspace changed. Reopen this game.');
  const windowState=host.w?.pocketRally??{dirty:false};
  if(host.w){host.w.pocketRally=windowState;host.w.ownerSub=gameFiles.owner}
  const store=journal(host,'pocket-rally'),audio=new RallyAudio(store);
  const opts=store.read('driving')||{};
  const prefs={
    auto:opts.auto!==false,high:opts.high===true,telemetry:opts.telemetry===true,
    ghost:Number.isFinite(opts.ghost)?Math.max(0,Math.min(1,opts.ghost)):.43,
  };
  const persistOptions=()=>store.write('driving',prefs);
  let session=new RallySession();
  const recovered=store.read('driver');
  if(recovered&&!gameFiles.launch)try{session=sessionFromSave(decodeSave(recovered))}catch{/* A damaged local copy cannot block the title screen. */}
  session.driver??=newBook();
  const book=()=>session.driver!;
  let known=session,paused=true,active=false,disposed=false,busy=false,revision=0,frame=0;
  let savedPath:string|null=null,savedVersion:string|null=null,unwatch=()=>{},watchSerial=0,watchCheck=0;
  let race:Race|null=null,entry={...book().next},last=0,garageFrame=0;
  let garage:((t:number)=>void)|null=null,redraw=true,note='',until=0,noticeTimer=0;
  let finished:(()=>void)|null=null;
  const valid=()=>!disposed&&!signal.aborted&&element.isConnected&&gameFiles.valid();
  const element=el('section','ks-cd pr-shell'),home=el('div','cd-home pr-home'),view=el('div','pr-view');
  const stage=el('canvas','pr-road');
  stage.tabIndex=0;
  stage.setAttribute('role','application');
  stage.setAttribute('aria-label','Pocket Rally. Steer with the arrows. Brake with Down, slide with Space, turbo with Shift. Escape pauses.');
  const scenery=new Landscape();
  const readout=el('div','pr-reader'),notice=el('div','cd-toast');
  readout.setAttribute('aria-live','polite');notice.hidden=true;notice.setAttribute('role','status');
  const tools=el('div','pr-tools'),sound=tool('sound','Mute',()=>audio.toggle());
  const homeSound=tool('sound','Mute',()=>audio.toggle());
  const pauseButton=tool('pause','Pause',()=>pause());
  tools.append(sound,pauseButton);
  const keys=new Set<string>(),touches=new Map<number,Control>(),pulses=new Map<Control,number>();
  const panel=el('div','pr-pedals');
  const buttons=new Map<Control,HTMLButtonElement>();
  const input=neutral();
  const activeControl=(v:Control)=>[...touches.values()].includes(v)||pulses.has(v)||[...keys].some(k=>commands[k]===v);
  function syncInputs(){
    input.turn=Number(activeControl('right'))-Number(activeControl('left'));
    input.gas=activeControl('gas')||(race?prefs.auto:activeControl('drift'));
    input.brake=activeControl('brake')||(!race&&activeControl('turbo'));
    input.drift=activeControl('drift');input.turbo=activeControl('turbo');
    session.setThrottle(!paused&&input.gas&&!input.brake);
    session.setSteer(paused?0:input.turn);
    session.setBrake(!paused&&input.brake);
    for(const [kind,b] of buttons)b.classList.toggle('pr-held',!paused&&activeControl(kind));
  }
  function clearInputs(){
    keys.clear();touches.clear();
    pulses.forEach(t=>clearTimeout(t));pulses.clear();syncInputs();
  }
  function hold(title:string,caption:string,key:string,kind:Control){
    const b=button('',()=>{},'pr-pedal cd-quiet pr-'+kind);
    b.setAttribute('aria-label',title);
    b.append(el('span','',caption),el('kbd','',key));buttons.set(kind,b);
    b.onpointerdown=e=>{
      if(e.button!==0||busy||paused||!valid())return;
      e.preventDefault();stage.focus({preventScroll:true});
      b.setPointerCapture(e.pointerId);touches.set(e.pointerId,kind);syncInputs();
    };
    const release=(e:PointerEvent)=>{touches.delete(e.pointerId);syncInputs()};
    b.onpointerup=release;b.onpointercancel=release;b.onlostpointercapture=release;
    b.onclick=e=>{
      if(e.detail||paused||busy||!valid())return;
      clearTimeout(pulses.get(kind));
      pulses.set(kind,window.setTimeout(()=>{pulses.delete(kind);syncInputs()},180));syncInputs();
    };
    panel.append(b);
  }
  hold('Steer left','◀','A','left');hold('Steer right','▶','D','right');
  hold('Brake','Brake','S','brake');hold('Handbrake','Slide','Space','drift');
  hold('Turbo','Turbo','Shift','turbo');hold('Gas','Gas','W','gas');
  const title=el('h1','pr-logo');title.append(el('span','','Pocket'),el('strong','','Rally'));
  const menu=el('div','cd-home-menu'),homeTools=el('div','cd-home-tools');
  const cup=lead('Championship',()=>openCup());
  menu.append(cup,button('Quick race',()=>choose('sprint')),button('Time attack',()=>choose('ghost')),
    button('Classic circuits',()=>void chooseTrack()),button('Driver log',()=>driverLog()));
  homeTools.append(homeSound,tool('files','Save and open',()=>files(ui.hide)),tool('settings','Settings',()=>settings(ui.hide)),tool('help','Driving guide',()=>guide(ui.hide)));
  home.append(title,menu,homeTools);
  const screen=el('div','pr-screen');
  screen.append(stage,tools);view.append(screen,panel,readout);view.hidden=true;
  element.append(home,view,notice);
  const ui=pane(element);
  audio.onchange=()=>{
    syncSound(element,audio,sound);syncSound(element,audio,homeSound);redraw=true;
  };
  audio.onchange();
  const warning=el('p','pr-warning'),status=el('div','pr-status');warning.hidden=true;
  status.setAttribute('role','status');
  const path=host.ui.appInput('Rally save path',host.w?.launchContext?.path||'/Pocket Rally.game.json');
  const openButton=button(gameFiles.openLabel,()=>void open()),saveButton=lead(gameFiles.saveLabel,()=>void save());
  function announce(message:string){
    if(!valid())return;
    status.textContent=message;
    if(status.isConnected)return;
    notice.textContent=message;notice.hidden=false;
    clearTimeout(noticeTimer);
    noticeTimer=window.setTimeout(()=>notice.hidden=true,3200);
  }
  const mark=()=>{windowState.dirty=true;revision++};
  const clearDirty=()=>{windowState.dirty=false};
  const remember=()=>{if(gameFiles.valid())store.write('driver',encodeSave(session))};
  function files(back:()=>void){
    if(busy)return;
    const c=stack(),actions=row();
    status.textContent='';
    c.append(para('Keep your championship, medals, car and ghosts. Opening a save puts you back on the starting grid.'));
    if(gameFiles.temporary)c.append(help(gameFiles.guestHint));
    c.append(help('Automatic driver log · '+store.location),path,button('Choose folder',()=>void chooseFolder()));
    actions.append(openButton,saveButton);
    c.append(actions,warning,status);
    ui.show('Save and open',c,()=>{if(!busy)back()});
  }
  function guide(back:()=>void){
    const c=stack();
    for(const [header,txt] of [
      ['On the grid','Use ← → or A D to steer. Auto gas starts you at the green light. Hold ↓ or S to brake. With auto gas off, hold ↑ or W to accelerate.'],
      ['Corner calls','The arrow shows the next bend and metres to turn-in. Green is gentle. Lift for yellow and brake early for red. Grass slows you down.'],
      ['Slide and boost','Hold Space or Slide while turning to kick the tail out. Steer through pairs of gold flags to chain gates. Both fill turbo. Hold Shift, X or Turbo on straights.'],
      ['Take the cup','Six stages. Most points wins, then wins, podiums and final-stage finish break ties. Your next grid saves automatically between stages.'],
      ['Time attack','Follow the translucent car from your fastest run. Negative splits mean you’re ahead. Press Z to rewind up to four seconds for practice. Restart for a scored run.'],
      ['Classic circuits','Collect the gold checkpoints in order. Gas is manual. Space also gives gas here. Shift also brakes. Reset costs three seconds.'],
      ['Controls','Escape or P pauses. M toggles all sound. C changes chase cameras. Steering, brake and turbo also work together on touchscreens.']
    ])c.append(el('h3','',header),para(txt));
    ui.show('Driving guide',c,back);
  }
  function settings(back:()=>void){
    const c=stack(),opts=soundPanel(audio);
    function toggle(k:'auto'|'high'|'telemetry'){
      return (v:boolean)=>{prefs[k]=v;persistOptions();redraw=true;refresh()};
    }
    opts.append(check('Auto gas on stages',prefs.auto,toggle('auto')),check('High chase camera',prefs.high,toggle('high')),
      check('Desktop telemetry',prefs.telemetry,toggle('telemetry')),slider('Ghost opacity',prefs.ghost,(v:number)=>{prefs.ghost=v;persistOptions();redraw=true}));
    c.append(opts,help('M toggles sound. C changes camera. Settings stay in '+store.location.toLowerCase()+'.'));
    ui.show('Settings',c,back);
  }
  function driverLog(){
    records(ui,book(),e=>garageFor(e,driverLog));
  }
  function showHome(){
    if(busy)return;
    paused=true;active=false;clearInputs();audio.silence();race=null;finished=null;garage=null;
    ui.hide();home.hidden=false;view.hidden=true;audio.play('pitlane');
    setText(cup,book().cup?'Continue cup':'Championship');
  }
  function choose(mode:Mode,mirror=false){
    garage=null;
    const b=book();
    selectStages(ui,b,mode,(stage,m)=>garageFor({...b.next,stage,mirror:m,mode},()=>choose(mode,m)),mirror);
  }
  function openCup(){
    const pending=book().cup;
    if(pending){
      resumeTour(ui,pending,e=>begin(e),()=>{
        const c=stack();c.append(para('Starting a new championship replaces this cup’s standings. Your times and medals stay in the driver log.'),
          button('Keep racing',openCup),lead('Choose a new car',()=>freshCup(openCup)));
        ui.show('New championship',c,openCup);
      });
    }else freshCup(ui.hide);
  }
  function freshCup(back:()=>void){
    garageFor({...book().next,mode:'tour',stage:0,mirror:false},back,true);
  }
  function garageFor(e:Entry,back:()=>void,newCup=false){
    garage=showroom(ui,book(),e,draft=>{
      if(newCup)book().cup={places:[],car:draft.car,level:draft.level,paint:draft.paint};
      begin(draft);
    },()=>{garage=null;back()},()=>audio.options.reduced,prefs.auto,on=>{prefs.auto=on;persistOptions()});
  }
  function startLine(){
    const b=book();
    race=entry.mode==='classic'?null:new Race(entry,b.records[page(entry)]);
    paused=true;active=true;finished=null;note='';until=0;garage=null;
    home.hidden=true;view.hidden=false;
    readout.textContent=modeLabel[entry.mode]+', '+nameOf(entry);
    clearInputs();redraw=true;refresh();
  }
  function begin(e:Entry,handling:1|2=session.handlingPreset){
    if(!valid()||busy)return;
    entry={...e};
    const b=book();
    b.next={...entry};
    if(entry.mode==='classic'){
      const prior=session;
      session=new RallySession('classic',entry.stage);
      session.bestLaps=prior.bestLaps;session.medals=prior.medals;session.handlingPreset=handling;
      session.driver=b;known=session;
    }
    startLine();mark();remember();resume();
  }
  function resume(){
    if(!valid()||busy||!active||finished)return;
    ui.hide();paused=false;clearInputs();audio.unlock();
    audio.play(race?.course.sky==='ice'||(race&&entry.stage>=3)?'afterburn':'switchbacks');
    last=performance.now();
    stage.focus({preventScroll:true});
  }
  function pause(){
    if(!active||busy)return;
    if(finished){finished();return}
    paused=true;clearInputs();audio.silence();
    const c=stack(),links=row();
    c.append(label(modeLabel[entry.mode]+'   /   '+nameOf(entry)),lead('Resume',resume));
    if(race?.entry.mode==='ghost'&&race.memory.length)c.append(button('Rewind 4s · practice',()=>{race?.rewind();resume()}));
    if(!race)c.append(button('Reset car  +3 s',()=>void resetCar().then(()=>{if(valid())pause()})));
    c.append(button('Restart stage',()=>begin(entry)));
    links.append(button('Settings',()=>settings(pause)),button('Driving guide',()=>guide(pause)));
    c.append(links,button('Save and open',()=>files(pause)),button('Title screen',showHome));
    if(status.textContent&&status.textContent.includes('loaded')){c.append(help(status.textContent));status.textContent=''}
    ui.show('Paused',c,resume);
  }
  function refresh(){
    if(known!==session){
      known=session;
      if(!session.driver){
        session.driver=newBook();
        session.driver.next={...session.driver.next,mode:'classic',stage:session.trackId};
      }
      entry={...book().next};
      startLine();remember();
      queueMicrotask(()=>{if(valid())pause()});
    }
    buttons.get('turbo')!.hidden=buttons.get('drift')!.hidden=!race;
    buttons.get('gas')!.hidden=!!race&&prefs.auto;
    redraw=true;
  }
  async function confirmRace(message:string,title:string,label:string):Promise<boolean>{
    paused=true;clearInputs();audio.suspend();refresh();
    if(!windowState.dirty)return true;
    busy=true;
    try{
      const accepted=await host.ui.confirm(message,{title,confirmLabel:label,cancelLabel:'Cancel',danger:true,signal});
      if(!accepted)announce('Race remains paused.');
      return accepted;
    }finally{busy=false}
  }
  async function resetCar():Promise<void>{
    if(busy||!valid()||session.finished)return;
    const before=revision,beforeSave=encodeSave(session);
    if(!await confirmRace('Return to the start line and add three seconds?', 'Reset car', 'Reset'))return;
    if(!valid())return;
    if(revision!==before||encodeSave(session)!==beforeSave){announce('The race changed while confirming; try again.');return}
    clearInputs();session.resetCar();paused=true;audio.suspend();mark();announce('Car reset. A three-second penalty was added.');refresh();
  }
  async function chooseTrack():Promise<void>{
    circuits(ui,book(),[0,1,2].map(i=>session.bestLaps[i]?formatTime(session.bestLaps[i]!.ms*.06):null),
      (i,h)=>begin({...book().next,stage:i,mirror:false,mode:'classic'},h),session.handlingPreset);
  }
  function clearWatch():void{watchSerial++;watchCheck++;unwatch();unwatch=()=>{};warning.hidden=true;warning.textContent='';}
  function watch(context:Context,filePath:string,version:string):void{
    clearWatch();const serial=watchSerial;
    const check=async()=>{
      const checkId=++watchCheck;
      if(!valid()||!gameFiles.current(context)||savedPath!==filePath||savedVersion!==version)return;
      let text='';
      try{const current=context.files.stat?await context.files.stat(filePath):await context.files.read(filePath);text=current.status==='conflict'?'This save has conflicting copies. Resolve them in Files.':current.version!==version?'The saved rally changed. Your current race is unchanged.':''}catch{text='The saved rally is unavailable. Your current race is unchanged.'}
      if(valid()&&gameFiles.current(context)&&serial===watchSerial&&checkId===watchCheck){warning.textContent=text;warning.hidden=!text}
    };
    unwatch=context.files.subscribe?.(check)||(()=>{});queueMicrotask(check);
  }
  async function save():Promise<void>{
    if(busy||!valid())return;
    busy=true;saveButton.disabled=true;paused=true;clearInputs();audio.suspend();refresh();
    const wasDirty=windowState.dirty,capturedRevision=revision,text=encodeSave(session),requested=path.value;
    let committed=false;
    windowState.dirty=true;
    try{
      const context=await gameFiles.fileContext(),target=context.path(requested);
      if(!target.toLowerCase().endsWith('.game.json'))throw Error('Use a .game.json file name.');
      let expected:string|null=null;
      try{
        const current=context.files.stat?await context.files.stat(target):await context.files.read(target);
        if(current.status==='conflict')throw Error('Resolve the conflict in Files first.');
        if(target===savedPath&&savedVersion){if(current.version!==savedVersion)throw Error('The saved rally changed. Save a copy or reopen it.')}
        else if(!await host.ui.confirm('Replace '+target+'?',{title:'Replace saved rally',confirmLabel:'Replace',cancelLabel:'Cancel',danger:true,signal})){announce('Save cancelled.');return}
        expected=current.version;
      }catch(error){if(!(error instanceof Error)||error.message!=='File not found.')throw error;if(target===savedPath&&savedVersion)throw Error('The saved rally was removed. Save a copy or reopen it.')}
      if(!valid()||!gameFiles.current(context))return;
      const {result,binding}=await gameFiles.writeCheckpoint(context,target,text,expected);
      if(!valid()||!gameFiles.current(context))return;
      savedPath=target;savedVersion=result.version;path.value=target;
      if(host.w){host.w.launchContext=binding;host.w.title=target.split('/').pop()+' — Pocket Rally'}
      const newer=revision!==capturedRevision||encodeSave(session)!==text;
      windowState.dirty=newer;committed=true;watch(context,target,result.version);
      announce(result.status==='conflict'?'Rally saved on this device with a conflict. Resolve it in Files.':newer?'Saved an earlier rally; newer race changes are unsaved.':gameFiles.temporary?gameFiles.guestSaved:'Rally saved to My files; syncing with the server.');
    }catch(error){announce('Could not save rally: '+(error instanceof Error?error.message:'unknown error'))}
    finally{if(!committed&&valid()&&revision===capturedRevision)windowState.dirty=wasDirty;busy=false;saveButton.disabled=false;refresh()}
  }
  async function open(selected?:GameLaunch):Promise<void>{
    if(busy||!valid())return;
    busy=true;openButton.disabled=true;paused=true;clearInputs();audio.suspend();refresh();
    const before=revision,beforeSave=encodeSave(session),unchanged=()=>revision===before&&encodeSave(session)===beforeSave;
    try{
      if(windowState.dirty&&!await host.ui.confirm('Open a saved rally and discard current progress?',{title:'Unsaved race',confirmLabel:'Discard progress',cancelLabel:'Keep race',danger:true,signal})){announce('Race remains paused.');return}
      if(!valid())return;
      if(!unchanged())throw Error('The race changed while confirming; try again.');
      const choice=selected?.path||await host.storage.pickFile({extensions:['.json'],signal});
      if(!choice||!valid())return;
      const context=await gameFiles.fileContext(),target=context.path(choice),file=await gameFiles.readCheckpoint(context,target,selected);
      if(!valid()||!gameFiles.current(context))return;
      const restored=sessionFromSave(decodeSave(new TextDecoder('utf-8',{fatal:true}).decode(file.data)));
      await file.verify();
      if(!valid()||!gameFiles.current(context))return;
      if(!unchanged())throw Error('The race changed while opening; try again.');
      session=restored;paused=true;savedPath=target;savedVersion=file.version;path.value=target;
      clearDirty();revision++;
      if(host.w){host.w.launchContext=file.binding;host.w.title=target.split('/').pop()+' — Pocket Rally'}
      watch(context,target,file.version);announce('Rally loaded at the start line and paused.');refresh();stage.focus({preventScroll:true});
    }catch(error){announce('Could not open rally: '+(error instanceof Error?error.message:'unknown error'))}
    finally{busy=false;openButton.disabled=false}
  }
  async function chooseFolder():Promise<void>{
    if(!valid()||busy)return;
    busy=true;
    try{const directory=await host.storage.pickFolder({signal});if(directory===null||!valid())return;const context=await gameFiles.fileContext();if(!valid()||!gameFiles.current(context))return;path.value=context.path((directory==='/'?'':directory)+'/'+context.name(path.value.split('/').pop()||'Pocket Rally.game.json'))}catch(error){announce('Could not choose folder: '+(error instanceof Error?error.message:'unknown error'))}
    finally{busy=false}
  }

  const draw=():void=>{
    if(!active||!stage.clientWidth||!stage.clientHeight)return;
    const {g,w,h}=sizeFor(stage);
    const {contrast,reduced}=audio.options;
    if(race){
      scenery.render(g,w,h,race,reduced,contrast,prefs.ghost,prefs.high);
      instruments(g,w,h,race,race.tick<until?note:'',prefs.telemetry,contrast);
    }else classic(g,w,h,session,prefs.ghost,contrast);
    redraw=false;
  };
  function finish(){
    paused=true;clearInputs();audio.silence();
    const c=stack(),art=row(),links=row(),b=book();
    let title='Circuit complete';
    if(race){
      const r=race,solo=entry.mode==='ghost';
      const old=achievements(b);
      const result=r.commit(b);
      const badges=achievements(b).filter((a,i)=>a[0]&&!old[i][0]);
      title=solo?r.practiced?'Practice complete':result?.best?'Personal best!':'Time recorded':ordinal(r.place)+' place';
      if(result?.cupPlace)title=ordinal(result.cupPlace)+' in the cup';
      const caption=label((entry.mirror?'Mirror  /  ':'')+r.course.name+(solo?'':'   /   '+LEVELS[entry.level]));
      c.append(caption);
      const metrics=[['Time',formatTime(r.tick)],['Gates',r.gates+'/'+r.course.gates.length],['Slide',Math.round(r.totalSlide)+' m']];
      if(result?.cupPlace)metrics.unshift(['Final stage',ordinal(r.place)]);
      for(const [name,value] of metrics){
        const cell=el('div','pr-stat');
        cell.append(el('b','',value),label(name));art.append(cell);
      }
      c.append(art);
      if(result?.best&&!solo)c.append(el('h3','','Personal best!'));
      if(r.practiced)c.append(para('Rewind used. Your saved time and ghost are unchanged.'));
      else if(!r.previous)c.append(help('Your ghost is waiting in Time attack.'));
      else c.append(help(`${delta(r.tick-r.previous.ticks)} s against your previous best of ${formatTime(r.previous.ticks)}`));
      if(result?.table){
        c.append(label(`Championship   ${entry.stage+1} / ${STAGES.length}`),standings(result.table));
        if(result.cupPlace)c.append(el('h3','',result.cupPlace<=3?medal[4-result.cupPlace]+' cup  ·  '+CARS[entry.car].name:'Championship complete'));
      }else if(!solo)c.append(help('Finish order   ·   '+r.places.map(i=>DRIVERS[i]).join('   /   ')));
      if(badges.length)c.append(el('div','pr-award','★  '+badges.map(a=>a[1]).join('   ·   ')));
      if(b.events===3&&result)c.append(para('Mirror routes unlocked in Quick race and Time attack.'));
      if(b.cup&&entry.mode==='tour'){
        const next=nextRound(b.cup);
        c.append(lead('Next  ·  '+nameOf(next),()=>begin(next)),help(STAGES[next.stage].hint));
      }else{
        c.append(lead(entry.mode==='tour'?'New championship':'Race again',()=>entry.mode==='tour'?freshCup(()=>finished?.()):begin(entry)));
        if(entry.mode!=='tour'){
          const next={...entry,stage:(entry.stage+1)%STAGES.length};
          c.append(button('Next  ·  '+nameOf(next),()=>begin(next)));
        }
      }
      const details=el('details','pr-sectors');
      details.append(el('summary','','Sector times'));
      r.splits.forEach((t,i)=>{
        const part=t-(r.splits[i-1]||0),time=r.previous?.splits[i];
        details.append(para(`S${i+1}    ${formatTime(part)}    /    ${formatTime(t)}  ${time?'('+delta(t-time)+' s)':''}`));
      });
      c.append(details);
    }else{
      const top=session.bestLaps[session.trackId];
      c.append(el('h3','',nameOf(entry)),para('Three laps complete. Best lap  '+formatTime((top?.ms||0)*.06)),
        help('Medals   ·   '+(session.medals.join(' / ')||'Keep practising')),
        lead('Race again',()=>begin(entry)),button('Choose circuit',()=>void chooseTrack()));
    }
    links.append(button('Save and open',()=>files(()=>finished?.())),button('Title screen',showHome));
    c.append(links);
    finished=()=>ui.show(title,c,showHome,'pr-result');
    audio.play('pitlane');mark();remember();finished();
  }
  function keydown(e:KeyboardEvent){
    if(!active||busy||!valid()||e.altKey||e.metaKey||e.target instanceof HTMLInputElement)return;
    if(ui.visible)return;
    if(e.ctrlKey&&e.code!=='KeyZ')return;
    if(e.code==='Escape'||e.code==='KeyP'){
      e.preventDefault();e.stopPropagation();if(!e.repeat)pause();return;
    }
    if(paused)return;
    if(e.code==='KeyM'||e.code==='KeyC'||e.code==='KeyZ'){
      if(e.repeat)return;
      e.preventDefault();
      if(e.code==='KeyM')audio.toggle();
      if(e.code==='KeyC'){prefs.high=!prefs.high;persistOptions()}
      if(e.code==='KeyZ'&&race?.entry.mode==='ghost')race.rewind();
      return;
    }
    if(!commands[e.code])return;
    e.preventDefault();e.stopPropagation();
    if(!e.repeat){keys.add(e.code);syncInputs()}
  }
  function keyup(e:KeyboardEvent){
    if(keys.delete(e.code)){e.preventDefault();syncInputs()}
  }
  function drive(ms:number){
    if(race){
      const r=race;
      const before=r.place;
      r.advance(ms,input);
      for(const event of r.events){
        audio.effect(event.cue,event.pan);
        if(event.text){
          note=event.text;
          if(event.cue==='split'){
            const i=r.splits.length-1;
            if(r.previous)note+='  '+delta(r.splits[i]-r.previous.splits[i]);
          }
          until=r.tick+(event.cue==='split'?114:64);
        }
      }
      r.events.length=0;
      audio.motor(r.player.speed,r.throttle,r.braking,r.offroad,r);
      if(r.tick%60<Math.max(1,ms*.06)||before!==r.place){
        const turn=r.nextTurn;
        const next=turn&&turn.start-r.player.d<140?(turn.bend*r.mirror<0?'Left':'Right'):'';
        setText(readout,`${entry.mode==='ghost'?'Time attack':ordinal(r.place)}   ${Math.round(r.player.speed*3.6)} km/h   ${next}`);
      }
      if(r.done)finish();
    }else{
      const before=session.nextCheckpoint,lap=session.lap;
      session.advance(ms);
      audio.motor(session.speed*3.9,input.gas,input.brake,session.offroad);
      if(before!==session.nextCheckpoint){
        audio.effect('gate');mark();
        if(lap!==session.lap)remember();
      }
      if(session.finished){audio.effect('finish');finish()}
    }
    redraw=true;
  }
  function loop(t:number){
    if(disposed||signal.aborted)return;
    frame=requestAnimationFrame(loop);
    if(!valid()){
      if(element.isConnected&&!gameFiles.valid()){clearInputs();paused=true;audio.suspend()}
      last=t;return;
    }
    if(garage&&ui.visible&&t-garageFrame>=(audio.options.reduced?100:32)){
      garage(t);garageFrame=t;
    }
    const elapsed=Math.max(0,t-(last||t));
    last=t;
    if(active&&!paused&&!busy&&!document.hidden)drive(elapsed);
    if(active&&redraw)draw();
  }
  const onSuspend=()=>{if(valid()&&active&&!paused&&!busy)pause()};
  const cleanup=bindWindow(element,signal,audio,onSuspend);
  const resize=new ResizeObserver(()=>{redraw=true});
  resize.observe(stage);
  element.addEventListener('keydown',keydown);element.addEventListener('keyup',keyup);
  showHome();
  function start(){
    if(disposed||signal.aborted)return;
    if(!element.isConnected){frame=requestAnimationFrame(start);return}
    if(gameFiles.launch){
      const launch=gameFiles.launch;
      files(ui.hide);void open(launch);
    }
    frame=requestAnimationFrame(loop);
  }
  frame=requestAnimationFrame(start);
  function dispose(){
    if(disposed)return;
    disposed=true;
    cancelAnimationFrame(frame);clearTimeout(noticeTimer);resize.disconnect();clearWatch();clearInputs();
    signal.removeEventListener('abort',dispose);
    element.removeEventListener('keydown',keydown);element.removeEventListener('keyup',keyup);
    cleanup();
  }
  signal.addEventListener('abort',dispose,{once:true});
  return {element,dispose};

}
