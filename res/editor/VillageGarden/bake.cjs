const {createCanvas,loadImage,Path2D}=require('@napi-rs/canvas');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const W=1473,H=1068,svg=s=>new Path2D(s);
const can=createCanvas(W,H), ctx=can.getContext('2d');
const TAU=2*Math.PI, {sin,cos,PI,atan2,hypot,abs,min,max,exp,sqrt}=Math;
const mix=(a,b,u)=>a+(b-a)*u, sat=u=>Math.max(0,Math.min(1,u)), fract=x=>x-Math.floor(x), smooth=x=>sat(x)**2*(3-2*sat(x));
function pulse(t,a,b,c,d){return smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)))}
function paintPath(line,fill,edge,width=1){
 const p=typeof line==='string'?svg(line):line;
 if(fill){ctx.fillStyle=fill;ctx.fill(p)}
 if(edge){ctx.lineWidth=width;ctx.strokeStyle=edge;ctx.stroke(p)}
}
function ellipse(x,y,w,h,color,stroke,lw=1,a=0){
 const p=new Path2D();p.ellipse(x,y,w,h,a,0,TAU);paintPath(p,color,stroke,lw)
}
function poly(points,color,edge,width=1){
 const p=new Path2D();p.moveTo(...points[0]);for(const pair of points.slice(1))p.lineTo(...pair);p.closePath();paintPath(p,color,edge,width)
}
function stroke(pts,col,w){const p=new Path2D();p.moveTo(...pts[0]);for(const pair of pts.slice(1))p.lineTo(...pair);paintPath(p,null,col,w)}
function local(x,y,angle,fn,alpha=1){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha*=sat(alpha);fn();ctx.restore()
}
function grad(x,y,x2,y2,...c){let g=ctx.createLinearGradient(x,y,x2,y2);c.forEach((v,i)=>g.addColorStop(i/(c.length-1),v));return g}
function glow(x,y,w,h,col,a,mode='source-over'){
 if(a<.001)return;
 local(x,y,0,()=>{ctx.globalCompositeOperation=mode;ctx.scale(w,h);
 const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,col);g.addColorStop(.44,col+'88');g.addColorStop(1,col+'00');
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2)},a)
}
function star(x,y,r,rot=0,alpha=1){local(x,y,rot,()=>{
 ctx.scale(r,r);paintPath('M0 -1 Q.06 -.08 .8 0 Q.06 .08 0 1 Q-.06 .08 -.8 0 Q-.06 -.08 0 -1Z','#ffffec')},alpha)}
function bead(x,y,r){
 const g=ctx.createRadialGradient(x-r*.32,y-r*.5,0,x,y,r);
 for(const [u,c] of [[0,'#ffffc7'],[.27,'#ffe861'],[.6,'#ffab14'],[1,'#af4909']])g.addColorStop(u,c);
 ellipse(x,y,r,r,g,'#7b390b',.8);ellipse(x-r*.28,y-r*.4,r*.28,r*.18,'#fffbd6')
}
function rope(x,y,xx,yy,w=5){
 const L=hypot(xx-x,yy-y);
 local(x,y,atan2(x-xx,yy-y),()=>{
 stroke([[.5,0],[.5,L]],'#723105',w+1.7);
 stroke([[0,0],[0,L]],grad(-w*.5,0,w*.5,0,'#ffbb38','#fff698','#ce6610','#984311'),w);
 for(let i=0;i<L-1;i+=w*.82){
  stroke([[-w*.39,i+1],[w*.29,i+3.8]],'#853304ac',1.25);stroke([[-w*.36,i+.3],[-w*.12,i+1.35]],'#ffeda6',1.15)
 }
 })
}
function swing(t){
 const phase=t/8*3*TAU+.12;
 // The two ropes form a parallelogram. Project its center and the slab onto the same oblique ground.
 const ang=.39*cos(phase)+.002*cos(phase*3), c=cos(ang),s=sin(ang);
 const dx=s*98, dy=140*c+47*s, Y=519+dy;
 const scale=1+.1*s, span=66*scale;
 const x=179+dx;
 glow(192+dx,Y+58+(1-c)*177,68*scale,13*scale,'#334000',.68,'multiply');
 glow(185+dx,Y+56+(1-c)*177,44*scale,8*scale,'#576600',.63,'multiply');
 const ax=[147,212], ay=[515,510];
 for(let i=0;i<2;i++){
  const j=i*2-1, px=ax[i],py=ay[i], bx=x+j*span*.5, by=Y-j*2;
  local(px,py,-.20*j,()=>{
    for(let d=-4;d<=4;d+=4){
     paintPath('M'+(d-1)+' -8 q-3 6 0 17',null,'#693204',5.3);
     paintPath('M'+(d-1)+' -8 q-3 6 0 17',null,'#e8992a',3.9);
     paintPath('M'+(d-1)+' -8 q-2 3 -1 8',null,'#ffe88a',2.2)
    }
  });
  rope(px,py+12,bx,by-6,5.6);rope(px-4,py+8,px+4,py+13,6);
  rope(px-4,py+13,px+4,py+16,5.3)
 }
 local(x,Y,-.064,()=>{
  ctx.scale(scale,scale);
  const depth=12+8*s;
  const side=[[-44,-depth*.5],[38,-depth*.5],[47,depth*.5],[47,depth*.5+10],[-37,depth*.5+10],[-44,-depth*.5+10]];
  poly(side,grad(-42,0,42,0,'#b45b0c','#703009','#ad4e07','#ce6811','#97440a'),'#703609',2);
  poly([[-36,depth*.5],[47,depth*.5],[46,depth*.5+8],[-36,depth*.5+9]],grad(0,depth*.5,0,depth*.5+10,'#ffbb44','#cd6513','#853500'),'#853504',1.3);
  poly([[-45,-depth*.5],[39,-depth*.5],[47,depth*.5],[-37,depth*.5]],grad(0,-depth*.5,0,depth*.5,'#ffcf65','#eb8830','#ffb039','#f7a231'),'#a65310',1.6);
  stroke([[-44,-depth*.5+1],[-37,depth*.5],[46,depth*.5]],'#fff49e',1.6);
  stroke([[-21,-.15*depth],[6,-.15*depth],[26,0]],'#bf550573',1.2);
  for(const bx of [-33,33]){ellipse(bx,0,5,2.5,'#994500');rope(bx-.5,-10,bx,0,5.5);rope(bx-3,-6,bx+3,-4,4);bead(bx+4,depth*.5+4.7,2.5)}
 });
}


function fan(t){
 const x=1330,y=569;
 const a=TAU*(t*.75-.118*sin(t*TAU/4));
 local(x,y,0,()=>{
 ellipse(1,2,41,41,'#70300667');
 ellipse(0,0,40,40,grad(-24,-37,23,33,'#fffbb3','#ffa600','#ba5507','#ffb227','#e1850c'),'#b54e00',1.5);
 ellipse(0,0,36.2,36.2,'#56280a','#ffe78d',1.6);
 ellipse(0,0,35.5,35.5,grad(0,-29,0,34,'#311f10','#3b2e17','#75421f'));
 for(let i=0;i<4;i++){
   const r=i*TAU/4+a;
   local(0,0,r,()=>{
    const lit=.5+.5*cos(r+.8);
    const g=grad(-14,-28,10,-6,'#e5ff75',lit>.5?'#6ee54b':'#43d18a','#0db57d','#057c4f');
    const shape='M -5 -3 C -10 -11 -17 -28 -5 -32 Q 7 -36 12 -26 C 17 -16 5 -8 5 -3 Z';
    paintPath(shape,g,'#214621',1.8);
    paintPath('M-11 -21 Q-11 -30 -3 -31 Q6 -33 10 -26',null,'#ddff9099',2);
    paintPath('M-2 -8 Q5 -18 9 -26 Q12 -21 9 -16 L3 -7 Z','#00855977');
    paintPath('M-9 -18 Q-9 -25 -5 -28',null,'#f5ffc9',1.4)
   });
 }
 ellipse(0,0,11,11,grad(-6,-9,5,10,'#ecff87','#57ce39','#086942'),'#2b451b',1.5);bead(0,0,6);
 paintPath('M-35 -13 Q-26 -38 0 -38',null,'#fff7bf',2.2)
 })
}

// The glazing rises on four parallel hinges. The curved profiles continue the arches of the red roof.
function roof(t){
 const sec=t%4;
 const ends=[[1081,555,1137,581],[1105,546,1161,574],[1129,539,1185,567],[1151,534,1207,562],[1171,533,1227,555]];
 for(let i=3;i>=0;i--){
  const [a,b,ax,ay]=ends[i],[c,d,bx,by]=ends[i+1];
  const k=pulse(sec,.06+i*.20,.8+i*.20,1.76+i*.20,2.58+i*.20);
  if(k<.001)continue;
  const lift=k*(36+i*1.6)+k*.9*cos(sec*TAU-i*.5);
  const left=[a+10*k,b-lift],right=[c+10*k,d-lift],front=[ax,ay],edge=[bx,by];
  const corn=(q,v)=>[mix(mix(left[0],right[0],q),mix(ax,bx,q),v)+5.4*sin(PI*v),mix(mix(left[1],right[1],q),mix(ay,by,q),v)-6.5*sin(PI*v)-1.8*sin(PI*q)];
  const line=(dir,p,f=0,l=1)=>Array.from({length:13},(_,j)=>dir===0?corn(p,mix(f,l,j/12)):corn(mix(f,l,j/12),p));
  const panel=(v,w)=>[...line(1,v),...line(0,1,v,w),...line(1,w,1,0),...line(0,0,w,v)];
  local(0,0,0,()=>{
   poly([[a,b],[c,d],right,left],grad(a,b-lift,a,b,'#98400d','#fd8213','#fff37c'),'#813609',1.8);
   poly([[c,d],...line(0,1),edge],grad(c,d-lift,bx,by,'#743917','#ffaf13','#ffec61','#bd4b13'),'#8a400a',2.5);
   poly([[a,b],...line(0,0),front],grad(a,b-lift,ax,ay,'#994110','#ffbc23','#ffe458','#ff9617'),'#8e3e00',2.6);
   stroke([[a+7,b-2],[a+12,b-lift*.57]],'#fff87fdf',3.2);
   glow(a+8,b-7,30,31,'#ffb91d',k*.62,'screen');
   const all=panel(0,1);
   poly(all.map(([x,y])=>[x,y+4]),'#83531f','#7e380c',2.2);
   poly(all,grad(...left,...front,'#076563','#37bdac','#92fff0','#28bdb4','#038781','#0da799','#004f51'),'#763913',2.4);
   poly(panel(.32,.48),'#f2fff95d');poly(panel(.506,.53),'#e7ffe6cb');
   stroke(line(0,1),'#723b04',5.5);stroke(line(0,1),'#ed8b11',3.4);stroke(line(0,1).map(([x,y])=>[x-.5,y-.8]),'#ffe489',1.6);
   if(!i){stroke(line(0,0),'#97530b',5);stroke(line(0,0),'#efb034',3)}
   stroke(line(1,0),'#883d0b',5);stroke(line(1,0),'#f59525',3.6);stroke(line(1,0).map(([x,y])=>[x-.5,y-1]),'#fff4ad',1.45);
   stroke(line(1,1),'#803e06',5);stroke(line(1,1),'#ec9128',3.2);
   bead(ax,ay,3.3);if(i===3)bead(bx,by,3.3);
   star(...corn(.40,.26),5*k*max(0,sin(sec*2.9-.65*i)),.27)
  },smooth(k*4))
 }
}
function lamp(task){
 const bright=.04+.94*task;
 const phase=task*1.84;
 const lampBase=[1294,838], joint=[1281,795+12*task], head=[1306+31*task,760+24*task];
 local(0,0,0,()=>{
   ctx.clip(svg('M1271 751Q1271 730 1291 730L1377 728L1419 708L1419 823L1366 852Q1360 858 1348 858L1285 858Q1270 858 1271 845Z'));
   ctx.fillStyle='#183652';ctx.globalAlpha=.27*(1-bright);ctx.fillRect(1260,716,170,155);ctx.globalAlpha=1;
   glow(1353,798,115,92,'#feae23',bright*.75,'screen');
   const a=-.74+.6*task;
   local(head[0],head[1],a,()=>{
    poly([[-10,4],[9,4],[41,104],[-40,104]],grad(0,6,0,95,'#fffab4ed','#ffe94288','#ffe4340c'));
   },.48+.52*task);
   const hinge=[joint, [head[0]-6,head[1]-10]];
   for(const seg of [[lampBase,joint],hinge]){
    stroke(seg,'#5d2a11',6.9);stroke(seg,'#f7981c',4.6);
    stroke(seg.map(([px,py])=>[px-1,py-.9]),'#fff8a9',1.3)
   }
   bead(...joint,5);
   ellipse(...lampBase,13,5,grad(0,833,0,843,'#ffeda0','#ce690b','#71310e'),'#763508',1);
   local(...head,a,()=>{
    paintPath('M-16 4 Q-12 -14 -5 -13 L6 -13 Q13 -11 16 4 Z',grad(-12,-6,16,3,'#ffe080','#ffab20','#cf580b'),'#873b09',1.6);
    bead(-1,-14,4);ellipse(0,5,16,4,'#fff9c3','#ffbd23',2.3);
    ellipse(0,6,6,4,'#fffef3')
   });
   glow(head[0]+7,head[1]+5,29,28,'#fff18b',.40+.6*task,'screen');
   glow(1344,825,50,31,'#ffec41',bright*.53,'screen');
   for(let i=0;i<3;i++){
    let p=pulse(phase,1.05+.26*i,1.27+.26*i,2.60,2.94);
    if(p>0){let xx=1328+11*i;ellipse(xx,834+i,2.3,2,'#afff68');glow(xx,834+i,9,9,'#4eff64',p,'screen')}
   }
   star(1345,822,14*pulse(phase,1.43,1.82,1.9,2.31),.35);
   stroke([[1373,728],[1374,852]],'#165f4b',5);stroke([[1371,729],[1372,850]],'#7de0ab',1.2);
 });

}


function petal(x,y,s,angle,a=1){local(x,y,angle,()=>{
 ctx.scale(s,s);paintPath('M -9 -1 Q-3 -8 3 -5 Q12 -4 8 1 Q7 4 3 2 Q2 6 -2 4Z',grad(0,-5,2,5,'#fffbda','#ffb6c2','#fc5a83'),'#e05d638a',.7)
},a)}
function ring(x,y,rx,ry,alpha,angle){
 local(x,y,0,()=>{const p=new Path2D();
  p.ellipse(0,0,rx,ry,0,angle,angle+3.8);paintPath(p,null,'#dffff3',1.6);
  const q=new Path2D();q.ellipse(1,.8,rx*.95,ry*.86,0,angle+4.2,angle+5.75);paintPath(q,null,'#c5f8ec',1.2)
 },alpha)
}
function water(t){
 // Streamlines follow an accelerating arc. Droplets are thrown from the foot of the cascade.
 for(let j=0;j<15;j++){
  const u=j/14;
  function point(v){
   const x=55+33*u+46*v-23*v*v+5*u*v+sin(4*v+u*9+t*TAU*1.25)*v*1.1;
   const y=748+u*9+20*v+53*v*v;
   return [x,y]
  }
  const q=fract(t*2.75+j*.316),line=[];
  for(let i=0;i<=23;i++)line.push(point(i/23));
  stroke(line,j%3===1?'#efffff67':j%3===2?'#00b9c924':'#8af5ff58',1.78);
  local(0,0,0,()=>stroke([point(max(q-.28,0)),point(max(q-.1,0)),point(q)],'#fbffff',1.3+u*1.3),.82*sin(q*PI))
 }
 for(let j=0;j<4;j++){
  const p=fract(t*.75+j*.25);
  ring(97,831+p*6,8+58*p,3+p*14,.94*(1-p),j*.9+p*.7)
 }
 for(let j=0;j<28;j++){
  const u=fract(t*(j%2?1.875:2.125)+j*.61803398),
   xv=sin(j*4.3)*41,yv=-(44+sin(33*j)*24);
  const x=95+21*sin(j*1.1)+u*xv,y=829+cos(4*j)*3+yv*u*(1-u)-sin(2*j)*u*4;
  ellipse(x,y,1.6+1.7*sin(PI*u),1.8+1.6*sin(PI*u),'#ecffffcd')
 }
 for(let i=0;i<9;i++){
  const k=TAU*(t*1.25+i/6);
  ellipse(69+7*i+sin(k)*2,831+cos(k)*3,6+sin(k)*1.5,2.6+cos(k)*.8,'#e5fffe')
 }
}
// The runtime steers both fish along the pond curve and plays the tail loop independently.
function koi(t){
 const w=TAU*t;
 local(64,32,0,()=>{
  ctx.scale(.97,.85);
  const bend=sin(w)*6+6.7;
  glow(-4,5,31,12,'#00484b',.52,'multiply');
  const tail=-20,b=sin(w-.9)*8+9.8;
  paintPath('M-14 0 Q-24 '+(bend-5)+' -35 '+(b-9)+' Q-36 '+(b-2)+' -30 '+b+' Q-34 '+(b+3)+' -34 '+(b+8)+' Q-26 '+(bend+3)+' -14 2Z','#fff8dedb','#ffecd197',.8);
  stroke([[-19,0],[-27,b*.58],[-33,b+3]],'#ff8a3092',2);
  for(const v of [-1,1]){
    local(8,v*5,v*sin(w+.8)*.28,()=>{ellipse(-4,4*v,7,3.4,'#fff1d2c2',null,0,-.8*v)})
  }
  const body=svg('M23 0 C 22 -10 8 -12 -6 -7 C -12 -5 -16 '+(bend*.5-2)+' -24 '+(bend*.72)+' Q-18 '+(bend*.42+3)+' -8 6 C 4 13 22 11 23 0Z');
  paintPath(body,grad(0,-10,0,11,'#cfdfc8','#fffced','#fff9d7','#7ecbc6'),'#e8ffdc',.67);
  local(0,0,0,()=>{
   ctx.clip(body);
   const tint='#f95113';
   ellipse(16,-1,5.7,6,tint);
   ellipse(4,4,5,6,tint);
   ellipse(-2,-5,6,6,tint);
   ellipse(-14,bend*.28,4,5,'#fa5c0d');
   ellipse(10,-3,8,1.7,'#ffffff84');
   stroke([[-16,bend*.42],[-6,0],[9,0]],'#fff9e27d',.9)
  });
  for(const s of [-1,1]){ellipse(17,5.2*s,1.5,1.3,'#4a442c');ellipse(17.4,5.2*s-.5,.6,.5,'white')}
 },.88)
}

// Coordinates stay in the 1473 × 1068 approved illustration. No terrain, gate or actors are baked in.
const source=path.resolve(__dirname,'../../source');
const folder='rendered2d/production/spring-yard';
const file=name=>path.join(source,folder,name+'.png');
const digest=name=>crypto.createHash('sha256').update(fs.readFileSync(file(name))).digest('hex');
const recipeFile=path.join(source,'asset_recipe.json');
const recipe=JSON.parse(fs.readFileSync(recipeFile));
const body=recipe.assets.find(a=>a.id==='motion_factory_body');
const masterHash=digest('master');
const frames=[];
function sheet(id,usage,rect,scale,draw,count=1,cols=1){
 const [x,y,w,h]=rect, page=createCanvas(cols*w,Math.ceil(count/cols)*h), dest=page.getContext('2d');
 for(let i=0;i<count;i++){
  ctx.clearRect(0,0,W,H);
  ctx.save();
  draw(i);
  ctx.restore();
  dest.drawImage(can,x,y,w,h,i%cols*w,Math.floor(i/cols)*h,w,h);
 }
 fs.writeFileSync(file(id),page.toBuffer('image/png'));
 const outputHash=digest(id);
 for(let i=0;i<count;i++){
  const frame=count===1?id:id+'_'+i;
  const width=Math.round(w*scale),height=Math.round(h*scale);
  frames.push({...body,id:frame,label:frame,path:'runtime/decorations/'+frame+'.png',width,height,
   pivot:{x:width/2,y:height},sourceSheet:'source/'+folder+'/'+id+'.png',
   sourceRect:{x:i%cols*w,y:Math.floor(i/cols)*h,w,h},sourceCropWithinCell:{x:0,y:0,w,h},
   mapping:'spring-yard',usage,provenance:{source:'source/'+folder+'/master.png',sourceHash:masterHash,
    outputHash,tool:'OpenAI ImageGen + VillageGarden/bake.cjs',note:usage}});
 }
}
async function bake(){
 const master=await loadImage(file('master'));
 if(master.width!==W||master.height!==H)throw Error('春日庭院原画尺寸与定位不一致');
 const trim=(p,soft=0)=>{
  ctx.drawImage(master,0,0);
  ctx.globalCompositeOperation='destination-in';
  if(soft)ctx.filter='blur('+soft+'px)';
  paintPath(p,'#fff');
  ctx.filter='none';ctx.globalCompositeOperation='source-over';
 };
 const factory=()=>trim('M923 648Q920 630 930 629L948 621C980 579 1002 557 1063 554L1123 533C1176 502 1228 509 1267 551L1282 557L1281 535C1286 505 1365 494 1403 520L1409 534L1406 595L1423 615Q1450 621 1443 643L1431 647L1432 833L1438 841L1439 891L1402 915L1403 930L1375 944L1315 949L1299 938L1246 935L1235 944L1010 940L1009 921L992 930L969 928L964 921L927 914L928 864L937 855L937 651Z');
 sheet('motion_factory_body','曙光里电子厂主体与面板缩略',[916,500,540,452],.60,()=>{factory();fan(0)});
 // Short viewports only compress the roof. The walk-in threshold and window stay at full scale.
 sheet('yard_factory_low','短屏电子厂主体',[916,500,540,416],.50,()=>{
  factory();
  const c=createCanvas(540,452);
  c.getContext('2d').drawImage(can,916,500,540,452,0,0,540,452);
  ctx.clearRect(0,0,W,H);
  ctx.drawImage(c,0,0,540,200,916,500,540,164);
  ctx.drawImage(c,0,200,540,252,916,664,540,252);
 });
 sheet('yard_peach','桃树和溪池岸线',[0,346,340,686],.59,()=>{
  trim('M-20 343L34 354L48 381L92 390L136 384L173 394L199 423L239 414L261 451L300 453L313 477L283 494L274 519L238 506L190 533L128 532L72 578L117 613L140 665L172 714L189 739L203 763L231 740L256 760L248 807L300 834L327 868L332 933L287 967L218 1006L152 1014L55 1022L-20 1020Z',4);
 });
 sheet('yard_patch','向日葵菜圃',[1196,334,276,162],.59,()=>{
  trim('M1202 459L1238 414L1268 410L1270 395L1305 401L1336 394L1351 401L1369 358L1404 339L1433 340L1442 359L1463 369L1452 399L1465 411L1465 472L1454 488L1398 491L1251 477Z',3);
 });
 sheet('yard_fan','屋顶排风扇',[1286,525,88,88],.62,()=>fan(0));
 sheet('yard_vent','四扇弧顶天窗依次抬起',[1048,480,192,116],.49,i=>roof(.23+i*.08),16,4);
 sheet('yard_lamp','转角工作窗机械台灯',[1264,702,160,160],.46,i=>lamp(i/12),13,5);
 sheet('yard_swing','桃枝双索秋千半个摆程',[76,496,224,260],.40,i=>swing((PI*i/20-.12)*8/(3*TAU)),21,5);
 sheet('yard_brook','瀑流和落水飞沫',[28,740,140,120],.43,i=>water(i/16),16,4);
 sheet('yard_koi','锦鲤摆尾',[16,0,80,64],.55,i=>koi(i/6),6,3);
 sheet('yard_petal','桃花花瓣',[0,0,28,22],.80,()=>petal(14,11,1.4,0));
 sheet('yard_light','暖光与地面光斑',[0,0,100,100],.56,()=>glow(50,50,50,50,'#ffc341',1));
 sheet('yard_glint','电路板和水面闪光',[0,0,32,32],.75,()=>star(16,16,15,0));
 recipe.assets=recipe.assets.filter(a=>a.mapping!=='spring-yard'&&a.id!==body.id);
 recipe.assets.push(...frames);
 fs.writeFileSync(recipeFile,JSON.stringify(recipe,null,2)+'\n');
}
bake();
