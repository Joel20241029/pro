const {createCanvas,loadImage,Path2D}=require('@napi-rs/canvas');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const W=1473,H=1068,svg=s=>new Path2D(s);
const can=createCanvas(W,H), ctx=can.getContext('2d');
function paintPath(line,fill,edge,width=1){
 const p=typeof line==='string'?svg(line):line;
 if(fill){ctx.fillStyle=fill;ctx.fill(p)}
 if(edge){ctx.lineWidth=width;ctx.strokeStyle=edge;ctx.stroke(p)}
}
function local(x,y,angle,fn,alpha=1){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha*=alpha;fn();ctx.restore()
}
function grad(x,y,x2,y2,...c){let g=ctx.createLinearGradient(x,y,x2,y2);c.forEach((v,i)=>g.addColorStop(i/(c.length-1),v));return g}
function star(x,y,r,rot=0,alpha=1){local(x,y,rot,()=>{
 ctx.scale(r,r);paintPath('M0 -1 Q.06 -.08 .8 0 Q.06 .08 0 1 Q-.06 .08 -.8 0 Q-.06 -.08 0 -1Z','#ffffec')},alpha)}
function petal(x,y,s,angle,a=1){local(x,y,angle,()=>{
 ctx.scale(s,s);paintPath('M -9 -1 Q-3 -8 3 -5 Q12 -4 8 1 Q7 4 3 2 Q2 6 -2 4Z',grad(0,-5,2,5,'#fffbda','#ffb6c2','#fc5a83'),'#e05d638a',.7)
},a)}
const source=path.resolve(__dirname,'../../source');
const folder='rendered2d/production/spring-yard';
const file=name=>path.join(source,folder,name+'.png');
const digest=name=>crypto.createHash('sha256').update(fs.readFileSync(file(name))).digest('hex');
const recipeFile=path.join(source,'asset_recipe.json');
const recipe=JSON.parse(fs.readFileSync(recipeFile));
const start=recipe.assets.findIndex(a=>a.id==='yard_peach');
const body=recipe.assets[start];
if(!body||body.mapping!=='spring-yard')throw Error('未找到庭院图层配方');
const masterHash=digest('master');
const frames=[];
// 面板和开场特效只重建静态裁片。
function sheet(id,usage,rect,scale,draw){
 const [x,y,w,h]=rect, page=createCanvas(w,h);
 ctx.clearRect(0,0,W,H);
 ctx.save();
 draw();
 ctx.restore();
 page.getContext('2d').drawImage(can,x,y,w,h,0,0,w,h);
 fs.writeFileSync(file(id),page.toBuffer('image/png'));
 const outputHash=digest(id);
 const width=Math.round(w*scale),height=Math.round(h*scale);
 frames.push({...body,id,label:id,path:'runtime/decorations/'+id+'.png',width,height,
  pivot:{x:width/2,y:height},sourceSheet:'source/'+folder+'/'+id+'.png',
  sourceRect:{x:0,y:0,w,h},sourceCropWithinCell:{x:0,y:0,w,h},
  mapping:'spring-yard',usage,provenance:{source:'source/'+folder+'/master.png',sourceHash:masterHash,
   outputHash,tool:'OpenAI ImageGen + VillageGarden/bake.cjs',note:usage}});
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
 sheet('yard_peach','桃树和溪池岸线',[0,346,340,686],.59,()=>{
  trim('M-20 343L34 354L48 381L92 390L136 384L173 394L199 423L239 414L261 451L300 453L313 477L283 494L274 519L238 506L190 533L128 532L72 578L117 613L140 665L172 714L189 739L203 763L231 740L256 760L248 807L300 834L327 868L332 933L287 967L218 1006L152 1014L55 1022L-20 1020Z',4);
 });
 sheet('yard_patch','向日葵菜圃',[1196,334,276,162],.59,()=>{
  trim('M1202 459L1238 414L1268 410L1270 395L1305 401L1336 394L1351 401L1369 358L1404 339L1433 340L1442 359L1463 369L1452 399L1465 411L1465 472L1454 488L1398 491L1251 477Z',3);
 });
 sheet('yard_petal','桃花花瓣',[0,0,28,22],.80,()=>petal(14,11,1.4,0));
 sheet('yard_glint','水面闪光',[0,0,32,32],.75,()=>star(16,16,15,0));
 // 村民面板和特殊守村沿用上面四张原片。晴天院落只拆摆件，不导出示意图里的地面、城门或人物。
 const garden='rendered2d/production/sunny-yard';
 const original=path.join(source,garden,'master.png');
 const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
 const sourceHash=hash(fs.readFileSync(original));
 const image=await loadImage(original);
 if(image.width!==1536||image.height!==1024)throw Error('晴天庭院原稿尺寸与裁区不一致');
 // 裁区和遮罩统一用定稿坐标。图集沿用庭院半尺寸，运行时挂点在 VillageSceneConfig 和 BuildingAmbient。
 function cut(name,usage,x,y,w,h,outline,soft=1) {
  const id='yard_'+name, page=createCanvas(w,h), c=page.getContext('2d');
  c.drawImage(image,-x,-y);
  c.globalCompositeOperation='destination-in';
  c.translate(-x,-y);
  c.filter='blur('+soft+'px)';
  c.fill(new Path2D(outline));
  const bytes=page.toBuffer('image/png');
  fs.writeFileSync(path.join(source,garden,id+'.png'),bytes);
  const rect={x:0,y:0,w,h};
  frames.push({...body,id,label:id,path:'runtime/decorations/'+id+'.png',
   width:w/2,height:h/2,pivot:{x:w/4,y:h/2},mapping:'sunny-yard',
   sourceSheet:'source/'+garden+'/'+id+'.png',sourceRect:rect,sourceCropWithinCell:rect,usage,
   provenance:{source:'source/'+garden+'/master.png',sourceHash,outputHash:hash(bytes),
    crop:{x,y,w,h},renderer:'editor/VillageGarden/bake.cjs',tool:'OpenAI ImageGen',note:usage}});
 }
 // 西侧。花头和麻雀与竹栏分开，脚爪落在最后一根木桩上。
 cut('rail','向日葵下的竹篱和石沿',0,294,344,416,
  'M-10 430L24 392L46 401L53 377L72 364L78 397L119 414L162 429L182 447L194 452L200 411L237 410L248 445Q320 465 326 523L294 549L232 564L111 624L109 668L58 698L-10 708Z',3);
 cut('sunflowers','向日葵和花茎',0,294,192,168,
  'M-5 425L31 395L47 405L57 385L40 366L28 336L49 307L91 301L113 320L123 356L155 366L180 390L173 421L153 441L115 429L103 404L83 391L73 417L62 434L-5 449Z',2);
 cut('sparrow','竹栏麻雀',176,364,72,52,
  'M179 399L200 394L214 378Q227 360 237 378L242 381L236 384Q236 404 220 408L227 413L220 414L214 408L206 410L211 405L204 402L180 409L192 402Z',.65);
 cut('wing','麻雀展翅',190,374,40,28,'M193 399Q204 395 215 381Q230 373 220 392Q211 400 193 399Z',.6);
 cut('cards','方木凳和扑克牌',108,570,232,194,
  'M134 613L215 583L269 588L309 614L311 674L332 708L292 737L202 753L120 724L128 678Z',6);
 cut('card','风吹起的红桃牌',190,604,42,42,'M192 615L213 608L227 637L202 643Z',.5);
 cut('harvest','麦捆、晒粮竹筛和野花',0,696,380,328,
  'M-5 818L37 800L77 808L117 808L143 838L214 830L321 808L354 837L360 900L285 970L221 966L167 991L77 1002L-8 998Z',6);
 cut('wheat','麦穗上半部，扎绳处为转轴',0,706,202,160,
  'M-5 822L31 760L55 733L109 716L141 739L166 776L197 792L172 814L110 847L64 848L25 829Z',3);
 // 东侧。枝杈在树干分叉处旋转。果篮与树根保持固定。
 cut('persimmon','柿子树干、果篮和树根',1064,240,472,472,
  'M1539 366L1504 391L1473 424L1450 409L1434 413L1460 459L1434 510L1401 539L1333 534L1283 549L1259 591L1298 623L1380 646L1479 686L1545 683Z',3);
 cut('branch','结果的柿树枝叶',1080,244,456,286,
  'M1085 410Q1108 366 1149 387L1163 382Q1173 322 1238 349Q1260 302 1300 308L1332 301L1350 329L1386 325L1394 297L1433 283L1459 310L1482 290L1497 264L1539 252L1538 377L1504 409L1474 457L1430 424L1384 398L1350 420L1354 436L1371 467Q1370 506 1307 491L1296 453L1272 457L1248 508L1205 519L1214 478L1260 446L1306 435L1328 453L1334 421L1292 433L1277 394L1249 415Q1243 453 1201 443L1187 412L1200 388L1167 401L1146 437L1141 402L1115 418L1123 395Z',2);
 cut('autumn_leaf','柿树落叶',1120,524,56,28,'M1125 540L1146 531L1171 534L1155 545L1143 545Z',.8);
 cut('grill','无棚矮烤炉、烤串和料罐',1200,682,274,180,
  'M1220 752L1237 722L1280 696L1373 688L1414 704L1450 739L1444 796L1411 816L1409 837L1364 843L1279 834L1218 821Z',4);
 recipe.assets=recipe.assets.filter(a=>!['spring-yard','sunny-yard'].includes(a.mapping));
 recipe.assets.splice(start,0,...frames);
 fs.writeFileSync(recipeFile,JSON.stringify(recipe,null,2)+'\n');
}
bake();
