import {WIDTH,type Course} from '../model/stages.ts';
import {Rng} from '../model/rng.ts';
type Ctx=CanvasRenderingContext2D;
type Sky=Course['sky'];
type Prop='sign'|'flag'|'tower'|'light'|'arch'|'fence'|'boat'|'placard'|'gate'|'bridge'|'balloon'|'post'|'lamp'|number;
export type Spot={at:number;x:number;size:number;prop:Prop;dir?:number;label?:string};
export type Projected={x:number;y:number;s:number;z:number;d:number};
// Source rectangles for the two rows of trees and buildings, fans and scree.
const sprite=[
  [138,5,140,415],[413,48,423,372],[905,4,294,425],
  [53,434,306,389],[404,441,413,390],[820,501,430,302],
  [9,865,400,367],[432,847,376,393],[825,903,428,322]
];
export const themes={
  coast:{sky:'#9de5ff',skyline:.823,turf:['#a7b846','#acbc4b'],edge:'#f3c572',water:['#149ad1','#23a9d8'],asphalt:['#585466','#565466'],track:'#48445458',line:'#fff7d6',kerb:'#e9432a',mist:'#ffeacb',dust:'#f7da8e'},
  pines:{sky:'#f5b966',skyline:.73,turf:['#77833d','#7d8743'],edge:'#d89651',water:['#406273','#44667b'],asphalt:['#ab653f','#af6842'],track:'#713d2b5e',line:'#ffdf9d',kerb:'#e74624',mist:'#ffb769',dust:'#db914d'},
  ice:{sky:'#344d85',skyline:.773,turf:['#8eabce','#97b2d2'],edge:'#cedeef',water:['#265890','#2c628d'],asphalt:['#a6c6e4','#abc9e5'],track:'#46648c58',line:'#476387',kerb:'#135594',mist:'#86a6ee',dust:'#f1f6ff'},
};
export function populate(c:Course,mirror:number,stage:number){
  const out:Spot[]=[],rng=new Rng(c.name),coast=c.sky==='coast',ice=c.sky==='ice';
  const add=(at:number,x:number,prop:Prop,size:number,dir=1,label='')=>out.push({at,x:x*mirror,prop,size,dir:dir*mirror,label});
  for(let at=0;at<c.length+200;at+=8){
    const home=at<110||Math.abs(at-c.length)<96;
    const n=Math.floor(at/8);
    if(home){
      if(n%2===0)for(const a of [-1,1])add(at,a*8.76,n%4?6:7,2.24);
      if(n%3===1)for(const a of [-1,1])add(at,a*8.8,'flag',4,n%2?1:-1);
    }else{
      if(n%6===1)for(const a of [-1,1])add(at,a*8,'post',1.23);
      const outside=Math.sin(at/192+stage)>0?-1:1;
      const village=Math.sin(at*.014+stage*2.28)>.63;
      for(const a of [-1,1]){
        let x=a*(10+rng.next()*6);
        if(coast&&a===outside){
          if(n%20===0)add(at,a*(26+rng.next()*14),'boat',7+rng.next()*4);
          if(n%10===0)add(at,a*8.1,8,1.4);
          continue;
        }
        if(village&&n%3===0) {
          add(at,a*(17+rng.next()*13),coast?4:5,coast?10:6.3);
          if(ice||!coast)add(at,a*9.2,'lamp',5);
        }else if(!village&&rng.next()>(ice?.37:coast?.5:.22)) {
          add(at,x,coast?n%3?0:1:ice?3:2,5+rng.next()*(coast?5:9));
          if(!coast)add(at-2,a*(22+rng.next()*17),ice?3:2,6+11*rng.next());
        }
        if(n%5===0&&rng.next()>.34)add(at+3,a*(9.6+rng.next()*2),8,.9+rng.next()*2.1);
      }
      if(n%21===7)add(at,-outside*8.9,'placard',1.85,n%3?1:-1,n%2?'JET  /  OIL':'KSU   07');
      if(n%18===11)for(const x of [9.3,12.8])add(at,outside*x,n%4===0?6:7,2.12);
    }
  }
  for(const turn of c.corners){
    const side=-Math.sign(turn.bend);
    for(let at=turn.start+14;at<turn.end;at+=33)add(at,side*8.3,'sign',2.5,-side);
  }
  for(const distance of c.sectors.slice(0,2))add(distance,0,'arch',6,1,'SPLIT  '+(c.sectors.indexOf(distance)+1));
  add(39,0,'arch',6,1,'POCKET  /  RALLY');
  add(c.length,0,'arch',6,1,'FINISH');
  for(const g of c.gates)add(g.at,g.x,'gate',2.65);
  if(coast){
    add(428,-22,'tower',23);
    add(c.length-288,23,'tower',28);
    if(stage>2)add(1348,0,'bridge',10);
  }else if(ice){
    for(let n=0;n<4;n++)add(342+n*585,0,'bridge',12);
  }else{
    add(413,0,'bridge',8);
    add(c.length-505,0,'bridge',8);
    if(stage>2)for(let d=0;d<7;d++)add(1264+11*d,0,'bridge',9);
  }
  return out.sort((a,b)=>b.at-a.at);
}

export function prop(g:Ctx,s:Spot,k:Projected,atlas:HTMLImageElement,sky:Sky,tick:number) {
  const size=s.size*k.s;
  if(size<1.5)return;
  const x=k.x+s.x*k.s,y=k.y;
  if(typeof s.prop==='number'){
    if(!atlas?.complete||!atlas.naturalWidth)return;
    const [u,v,w,h]=sprite[s.prop];
    const width=size*w/h;
    if(k.s>2){
      g.fillStyle=sky==='ice'?'#1c41655e':'#35233651';
      g.beginPath();g.ellipse(x+width*.05,y,width*.38,size*.045,0,0,Math.PI*2);g.fill();
    }
    g.drawImage(atlas,u,v,w,h,x-width/2,y-size+size*.014,width,size);
    if(sky==='ice'&&s.prop!==5&&k.s>3){
      // Only cast a cool ground shadow. The trees have baked snow lighting.
      g.fillStyle='#1f478437';g.fillRect(x-width*.34,y-size*.014,width*.68,size*.024);
    }
    return;
  }
  g.save();g.translate(x,y);g.scale(k.s,k.s);
  const rect=(col:string,x:number,y:number,w:number,h:number)=>{
    g.fillStyle=col;g.fillRect(x,-y-h,w,h);
  };
  const poly=(col:string,...coords:number[])=>{
    g.fillStyle=col;g.beginPath();
    for(let i=0;i<coords.length;i+=2)g.lineTo(coords[i],-coords[i+1]);g.closePath();g.fill();
  };
  const txt=(col:string,msg:string,y:number,h:number,w:number)=>{
    if(k.s<2.35)return;
    g.fillStyle=col;g.textAlign='center';g.font=`${h}px Russo,Arial,sans-serif`;g.fillText(msg,0,-y,w);
  };
  const dark='#14243b',white='#fff5d9',red='#f24522',yellow='#ffce21';
  switch(s.prop){
    case 'sign':
      rect(dark,-.09,0,.18,1.36);rect(white,-.93,.87,1.86,1.46);rect(dark,-.87,.93,1.74,1.34);
      g.scale(s.dir!,1);
      for(const a of [-.75,.01])poly(yellow,a,1.06,a+.43,1.6,a,2.14,a+.4,2.14,a+.8,1.6,a+.4,1.06);
      break;
    case 'gate':
      for(const a of [-1,1]){
        const u=a*2.12;
        rect('#74492b',u-.087,0,.175,2.52);rect(yellow,u-.059,0,.124,2.51);
        poly(yellow,u,2.58,u,1.62,u-a*.75,2.1);
        poly(red,u,2.31,u,1.89,u-a*.35,2.1);
      }
      rect('#ffcf2869',-2.08,0,4.16,.077);
      rect('#ffec98',-1.25,.012,2.5,.04);
      break;
    case 'post':
      rect(white,-.108,0,.216,s.size);rect(dark,-.112,.74,.224,.32);rect(red,-.09,.84,.18,.14);break;
    case 'flag': {
      rect('#55515a',-.052,0,.104,4.22);g.scale(s.dir!,1);
      const wind=.18*Math.sin(tick*.12+s.at);
      poly(red,0,4.2,1.58,4+wind,1.4,3+wind,0,3.2);poly(white,.31,4.15,.79,4.12,.56,3.11,.12,3.19);break;
    }
    case 'placard':
      rect(dark,-.86,0,.125,1);rect(dark,.735,0,.125,1);
      rect(white,-1.94,.59,3.88,1.27);rect(s.dir===1?dark:red,-1.84,.685,3.68,1.09);
      txt(white,s.label!,1,.565,3.3);break;
    case 'arch':
      for(const a of [-1,1]){
        rect(dark,7.48*a-.335,0,.67,5.9);
        for(let i=0;i<4;i++)rect(i%2?red:white,7.48*a-.258,i*1.17,.516,1.14);
      }
      rect(dark,-7.88,4.49,15.76,1.65);rect(red,-7.88,6.02,15.76,.12);
      for(let j=0;j<3;j++)for(let i=0;i<6;i++)if((i+j)%2===0)for(const a of [-1,1])rect(white,a*(5+i*.47)-.236,4.57+j*.47,.475,.475);
      txt(s.label==='FINISH'?yellow:white,s.label!,4.93,1.1,8.76);break;
    case 'tower':{
      const m=s.size/20;g.scale(m,m);
      poly(white,-2.4,0,2.4,0,1.47,17,-1.47,17);
      for(let i=1;i<5;i+=2)poly(red,-2.4+i*.17,i*3,2.4-i*.17,i*3,2.4-(i+1)*.17,(i+1)*3,-2.4+(i+1)*.17,(i+1)*3);
      poly('#36234255',.55,0,2.4,0,1.47,17,.45,17);rect(dark,-2.12,16,4.24,.59);rect(dark,-1.4,16.35,2.8,2.65);
      rect('#ffd75b',-1.1,16.95,2.2,1.53);poly(red,-2.04,18.75,0,20.51,2.04,18.75);break;
    }
    case 'boat':
      poly(dark,-s.size*.5,0,s.size*.5,0,s.size*.38,-.94,-s.size*.41,-.94);
      poly(white,-.157,.39,-.157,s.size,-s.size*.42,.39);
      poly(red,.156,.39,.156,s.size*.79,s.size*.32,.39);break;
    case 'lamp':
      rect(dark,-.085,0,.17,5);rect('#fff796',-.273,4.3,.546,.59);
      if(sky==='ice'){
        const glow=g.createRadialGradient(0,-4.61,0,0,-4.61,2.4);
        glow.addColorStop(0,'#ffec91cf');glow.addColorStop(1,'#ffaf5700');
        g.fillStyle=glow;g.fillRect(-2.4,-7,4.8,4.8);
      }
      break;
    case 'bridge':
      if(sky==='ice'){
        for(const a of [-1,1]){
          rect(dark,10*a-.27,0,.54,12.7);rect('#88a1bf',10*a-.27,0,.15,12.7);
          rect(dark,-10.2,11+a*.6,20.4,.09);
        }
        g.translate(7*Math.sin(s.at+tick*.004),0);
        rect(dark,-.065,9.18,.13,2.41);rect(red,-1.24,7.25,2.48,2.18);
        rect('#d9f6ff',-1.08,8.04,2.16,1.18);rect(dark,-.08,8,.16,1.22);
        break;
      }
      for(const a of [-1,1]){
        rect('#45303a',a*8.86-.57,0,1.14,s.size);
        rect('#975734',a*8.86-.52,0,.62,s.size);
        poly('#45303a',a*9.35,3.24,a*5,s.size-.77,a*6.25,s.size-.72,a*9.35,4.72);
      }
      rect('#422735',-19,s.size-1.14,38,1.36);rect('#955033',-19,s.size-.6,38,.63);
      rect('#412734',-19,s.size+1.05,38,.12);
      for(let i=-18;i<=18;i+=3)rect('#412734',i,s.size,.13,1.17);
      break;
  }
  g.restore();
}
export function ribbon(g:Ctx,a:Projected,b:Projected,width:number,sky:Sky,contrast:boolean,water:number,index:number){
  const t=themes[sky],odd=index&1;
  const y0=Math.floor(b.y),y1=Math.ceil(a.y);
  if(y1<=y0)return;
  const fill=(col:string,xx:number,X:number)=>{
    g.fillStyle=col;g.beginPath();
    g.moveTo(a.x+a.s*xx,y1);g.lineTo(a.x+a.s*X,y1);
    g.lineTo(b.x+b.s*X,y0);g.lineTo(b.x+b.s*xx,y0);
    g.closePath();g.fill();
  };
  g.fillStyle=t.turf[odd];g.fillRect(0,y0,width,y1-y0);
  if(water)fill(t.water[odd],water*9.3,water*2000);
  fill(t.edge,-WIDTH-.98,WIDTH+.98);
  fill(contrast?'#333749':t.asphalt[odd],-WIDTH,WIDTH);
  for(const f of [-1,1]){
    const w=WIDTH*f;
    fill(odd?t.kerb:'#fff2d5',w,w+f*.54);
    fill(contrast?'#ffffff':t.line,w-.19*f,w-.32*f);
    if(a.s>2.1){
      fill(t.track,1.75*f,2.16*f);fill(t.track,3.45*f,3.83*f);
      fill('#1f213520',5.43*f,6.05*f);
      if(water===f||sky==='ice')fill('#34314442',w+1.2*f,w+1.52*f);
    }
  }
  if(sky==='coast'&&(index%4+4)%4<=1)fill('#fff1c3',-.079,.079);
  if(sky!=='coast'&&a.s>4)for(let i=0;i<15;i++){
    const n=Math.abs(Math.imul((index*56431+i*70219)^897,0x9e3779b1));
    const x=((n%1277)/100-6.38),f=(n%257)/257;
    g.fillStyle=i%2?'#fff3c524':'#4439482e';
    g.fillRect(a.x+a.s*x+(b.x+b.s*x-a.x-a.s*x)*f,a.y+(b.y-a.y)*f,.06*a.s,.013*a.s+1);
  }
  if((index%23===0||index%23===1)&&sky!=='ice'){
    g.fillStyle='#11152a1c';
    g.beginPath();g.moveTo(a.x-13*a.s,a.y);g.lineTo(a.x+6*a.s,a.y);
    g.lineTo(b.x+5*b.s,b.y);g.lineTo(b.x-13*b.s,b.y);g.fill();
  }
  if(water||sky==='ice') {
    for(const side of water?[water]:[-1,1]){
      const x=a.x+a.s*side*7.87,u=b.x+b.s*side*7.87;
      g.fillStyle=odd?'#d2dfdf':'#dfeaed';
      g.beginPath();g.moveTo(x,a.y-a.s*.54);g.lineTo(x,a.y-a.s*.83);
      g.lineTo(u,b.y-b.s*.83);g.lineTo(u,b.y-b.s*.54);g.fill();
      g.fillStyle='#435777';g.fillRect(x-a.s*.065,a.y-a.s*.83,a.s*.13,a.s*.83);
    }
  }
}
