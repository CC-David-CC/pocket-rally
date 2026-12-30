import {imageURL} from '../../cabinet.mjs';
import {clamp,mix,sample} from '../model/stages.ts';
import {type Race,type Vehicle} from '../model/race.ts';
import {prop, ribbon, populate, themes, type Projected,type Spot} from './scenery.ts';
import {drawCar} from './car.ts';
type Ctx=CanvasRenderingContext2D;
function load(name:string){
  const img=new Image();img.src=imageURL(name);return img;
}
export class Landscape{
  roadside=load('roadside');
  sky={coast:load('coast'),ice:load('ice'),pines:load('pines')};
  race?:Race;
  scenery:Spot[]=[];
  render(g:Ctx,w:number,h:number,r:Race,still:boolean,contrast:boolean,opacity:number,high:boolean){
    const p=r.player,c=r.course,m=themes[c.sky],sun=c.sky==='coast',night=c.sky==='ice';
    if(this.race!==r){this.race=r;this.scenery=populate(c,r.mirror,r.entry.stage)}
    const shake=still?0:(r.offroad?.004:0)+r.shock*.012;
    const speed=p.speed/55, roadY=sample(c.height,p.d);
    const horizon=h*(w<h?.407:.395);
    const zoom=still?1:1-(speed*.034+(r.turbo?.045:0));
    const scale=Math.min(w*.106,h*(high?.103:.13))*zoom;
    const distance=high?13.3:10.6;
    const focal=scale*distance, ground=h*(high?.725:.735)+Math.sin(r.tick*4.6)*shake*h;
    const cam=(ground-horizon)/scale;
    const angle=sample(c.angle,p.d+9)*r.mirror;
    const slope=sample(c.grade,p.d)*.68+sample(c.grade,p.d+14)*.17;
    const height=(at:number)=>sample(c.height,at)-roadY-slope*(at-p.d);
    const follow=.83;
    const eye=p.x*follow;
    // The camera catches up to the steering instead of snapping to a new
    // segment. Work in local track coordinates, projecting at optical depth.
    const aim=still?0:r.lateral*.0028+r.steering*.014;
    const pan=angle+aim;
    g.fillStyle=m.sky;g.fillRect(0,0,w,h);
    const sky=this.sky[c.sky],skyW=Math.max(h*2.14,w*1.16),skyH=skyW/3;
    const top=horizon-skyH*m.skyline+slope*focal*.48;
    if(sky?.complete&&sky.naturalWidth){
      const phase=pan*.27+.5-w*.5/skyW;
      const s=Math.floor(phase);
      if(top>0)g.drawImage(sky,0,0,sky.naturalWidth,2,0,0,w,top+1);
      for(let j=s;j<=s+1;j++){
        const a=Math.floor((j-phase)*skyW);
        g.save();
        g.translate(j%2?a+skyW:a,top);
        if(j%2)g.scale(-1,1);
        g.drawImage(sky,-.5,0,skyW+1,skyH);
        g.restore();
      }
    }
    const step=4;
    const start=Math.floor((p.d-distance)/step+1)*step;
    const far=start+step*76;
    const points:Projected[]=[];
    let side=0;
    for(let d=start;d<=far;d+=step){
      if(d>p.d){
        const len=Math.min(step,d-p.d);
        const theta=sample(c.angle,d-len*.5)*r.mirror-angle;
        side+=Math.sin(theta)*len;
      }
      const z=Math.max(.27,d-p.d+distance);
      const s=focal/z, x=w*.5+(side-eye-aim*(d-p.d))*s;
      const y=horizon+(cam-height(d))*s;
      points.push({x,y,s,z,d});
    }
    const project=(at:number)=>{
      const i=clamp(Math.floor((at-start)/step),0,points.length-2);
      const a=points[i],b=points[i+1];
      const z=Math.max(.25,distance+at-p.d);
      const s=focal/z,f=(at-a.d)/step;
      const x=w*.5+mix((a.x-.5*w)/a.s,(b.x-.5*w)/b.s,f)*s;
      return {x,y:horizon+(cam-height(at))*s,s,z,d:at};
    };
    const ghost=r.ghost, cars:Vehicle[]=ghost?[ghost]:r.field.slice();
    // Draw all moving and fixed objects in true distance order, including
    // rivals approaching from behind. A nearer crest hides the far hillside.
    cars.push(p);
    cars.sort((a,b)=>b.d-a.d);
    const farthest=points.at(-1)!;
    const shade=g.createLinearGradient(0,horizon-.09*h,0,horizon+.09*h);
    shade.addColorStop(0,m.mist+'00');shade.addColorStop(.5,m.mist+'40');shade.addColorStop(1,m.mist+'00');
    g.fillStyle=shade;g.fillRect(0,horizon-.09*h,w,.18*h);
    if(farthest.y<h){
      g.fillStyle=sun?m.water[0]:m.turf[0];g.fillRect(0,farthest.y,w,h-farthest.y);
    }
    let next=0;
    while(next<this.scenery.length&&this.scenery[next].at>far)next++;
    let vehicle=0;
    const rear=()=>vehicle<cars.length?cars[vehicle].d-3.1:-Infinity;
    while(vehicle<cars.length&&cars[vehicle].d>far)vehicle++;
    for(let j=points.length-2;j>=0;j--){
      const a=points[j],b=points[j+1];
      if(a.y>=b.y&&b.y<h&&a.y>0){
        const water=sun?(Math.sin(a.d/192+r.entry.stage)>0?-1:1)*r.mirror:0;
        ribbon(g,a,b,w,c.sky,contrast,water,a.d/step);
        if(a.d-p.d>105){
          g.fillStyle=m.mist+'45';g.fillRect(0,b.y,w,Math.max(0,a.y-b.y));
        }
      }
      while((this.scenery[next]?.at??-Infinity)>=a.d||rear()>=a.d) {
        const current=this.scenery[next];
        if(current&&current.at>=rear()){
          next++;
          if(current.at<p.d-3.25)continue;
          const k=project(current.at);
          const sx=k.x+k.s*current.x;
          const room=(current.prop==='arch'||current.prop==='bridge'?19:current.size*.98)*k.s;
          if(sx+room<0||sx-room>w||k.y-k.s*current.size>h)continue;
          g.globalAlpha=clamp(1.45-(current.at-p.d)/207,0,1);
          prop(g,current,k,this.roadside,c.sky,still?0:r.tick);
          g.globalAlpha=1;
        }else{
          const car=cars[vehicle++];
          if(car.d<p.d-5.3)continue;
          const at=project(car.d);
          const x=at.x+car.x*at.s, y=at.y;
          if(x< -at.s*2||x>w+at.s*2||y<0||y>h+at.s*2.4)continue;
          const player=car===p;
          if(car===ghost){
            if(!opacity||Math.abs(car.d-p.d)<.3&&Math.abs(car.x-p.x)<.42)continue;
            g.globalAlpha=opacity;
          }
          const roll=still?0:player?r.lateral*.004:car.yaw*.14;
          const head=car.yaw+sample(c.angle,car.d)*r.mirror-angle-aim;
          const twist=(x-w*.5)/focal;
          const lift=player?r.airborne:0;
          if(car!==ghost&&car.speed>4&&!still&&(player?r.drifting||r.offroad||r.braking||!sun:!sun)){
            this.dust(g,x,y,at.s,m.dust,r.tick,player?r.drifting||r.offroad:Math.abs(car.yaw)>.12,car.driver);
          }
          if(player&&lift>.03){
            g.fillStyle='#151b3455';g.beginPath();g.ellipse(x,y,1.23*at.s,.56*at.s,0,0,Math.PI*2);g.fill();
          }
          drawCar(g,{body:car.car,paint:car.paint,scale:at.s,x,y:y-lift*at.s,
            pitch:clamp(Math.atan2(y-horizon,focal),.032,.72),yaw:head-Math.atan(twist),
            depth:at.z,lean:roll,braking:player&&(r.braking||r.drifting),boost:player&&r.turbo,shadow:lift<=.03,
            spin:car.d*3,number:car.driver<=0?7:10+car.driver});
          if(car===ghost)g.globalAlpha=1;
        }
      }
    }
    if(!still&&night){
      g.fillStyle='#f6fcffa6';
      for(let i=1;i<76;i++){
        const k=(i*3571%241)/241;
        const x=(i*17.99+.002*r.tick+.18*k*Math.sin(r.tick*.02+i))%1;
        const y=((i*.732+r.tick*.004+k*.028*p.d)%1+1)%1;
        g.fillRect(x*w,y*h,h*(.0021+k*.002),h*(.0023+k*.0018));
      }
    }
    if(r.turbo&&!still){
      g.strokeStyle='#f7ffff8c';g.lineWidth=h*.0025;
      for(let i=0;i<28;i++){
        const a=i*3.883;
        const t=(i*1.753+r.tick*.096)%1;
        const x=w*.72*Math.cos(a),y=h*.76*Math.sin(a);
        g.beginPath();g.moveTo(w*.5+x*(.55+.4*t),h*.5+y*(.55+.4*t));g.lineTo(w*.5+x*(.62+.51*t),h*.5+y*(.62+.51*t));g.stroke();
      }
    }
  }
  dust(g:Ctx,x:number,y:number,z:number,col:string,t:number,large:boolean,idx:number){
    if(z<3)return;
    const n=large?24:11;
    for(let i=0;i<n;i++){
      const side=i%2?1:-1;
      const age=((i*37+idx*13+t)%31)/31;
      const v=Math.sin(i*71.5+idx);
      const a=x+z*side*(.87+age*(large?2.2:1.2)+v*.23);
      const b=y+z*(.4+age*(.34-v*.58));
      const size=z*(.05+age*(large?.52:.3));
      g.globalAlpha=(1-age)*.62;g.fillStyle=i%4===0?'#fff5dc':col;
      g.beginPath();g.arc(a,b,size,0,Math.PI*2);g.fill();
    }
    g.globalAlpha=1;
  }
}
