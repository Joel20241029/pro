// 「那年夏天」分层素材和动作标定。只产出独立贴图，动态演出见 VillagePrologue.ts。
const {createCanvas,loadImage,Path2D,GlobalFonts}=require('@napi-rs/canvas'),fs=require('fs');
process.chdir(__dirname)
const fonts=require('child_process').execFileSync('find',['/System/Library/AssetsV2/com_apple_MobileAsset_Font7','-name','*.ttc'],{encoding:'utf8'}).trim().split('\n')
for(const font of ['Xingkai.ttc','Kaiti.ttc','Hanzipen.ttc']){
 const path=fonts.find(p=>p.endsWith('/'+font))
 if(!path||!GlobalFonts.registerFromPath(path))throw Error(font)
}
const {PI,min}=Math
const oval=(g,x,y,w,h,c,angle=0)=>{g.beginPath();g.ellipse(x,y,w,h,angle,0,2*PI);g.fillStyle=c;g.fill()}
const grad=(g,x,y,xx,yy,cols)=>{let q=g.createLinearGradient(x,y,xx,yy);cols.forEach((c,i)=>q.addColorStop(i/(cols.length-1),c));return q}
const glow=(g,x,y,r,c1,c2='#ffb95c00')=>{let q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,c1);q.addColorStop(1,c2);g.fillStyle=q;g.fillRect(x-r,y-r,r*2,r*2)}
const stroke=(g,path,c,w)=>{g.strokeStyle=c;g.lineWidth=w;g.stroke(typeof path==='string'?new Path2D(path):path)}
const fill=(g,path,c)=>{g.fillStyle=c;g.fill(typeof path==='string'?new Path2D(path):path)}
const seed=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
const surface=(w,h,f)=>{let c=createCanvas(w,h),g=c.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.lineCap='round';g.lineJoin='round';f(g);return c}
const save=(canvas,name)=>fs.writeFileSync(name+'.png',canvas.toBuffer('image/png'))
const ink=(g,txt,x,y,sz,font,color,align='center',weight=400)=>{g.fillStyle=color;g.font=weight+' '+sz+'px "'+font+'"';g.textAlign=align;g.textBaseline='middle';g.fillText(txt,x,y)}

const art={}
const w=1240,h=916;
const frame='M4 4 L220 4 L374 3 L642 3 L1030 6 L1235 5 L1237 263 L1235 271 L1237 282 L1236 586 L1234 613 L1237 621 L1236 851 L1172 910 L792 910 L781 906 L773 911 L11 912 Q5 911 5 905 L4 748 L9 725 L4 711 L5 381 L9 370 L5 368 Z'
const rnd=seed(576)
const scratch=Array.from({length:6400},()=>[rnd()*1240,rnd()*916,rnd(),rnd()])
async function load(){
 art.desk=await loadImage('desk.png')
 art.friends=await loadImage('friends.png')
 // 各自从合影中取 480 像素方形参考区，按原显影轮廓裁切并扣除前排遮挡，统一在相纸调色前绘入。
 const replacements=[['songlei',960,64],['caodazhuang',714,28],['maguocheng',400,250],['zhizhuo',488,544],['xuchao',240,544],['delivery',472,24],['handa',68,32]]
 art.portraits=[]
 for(const [name,x,y] of replacements){
  const master=await loadImage(name+'-master.png')
  const index=friends.findIndex(([id])=>id===name)
  art.portraits.push(surface(1536,1024,g=>{
   g.clip(new Path2D(friends[index][3]))
   g.drawImage(master,x,y,480,480)
   g.globalCompositeOperation='destination-out'
   for(const [,,,path] of friends.slice(index+1))g.fill(new Path2D(path))
  }))
 }
 // 二姐的透明边界同时作为显影遮片。
 const boxer=await loadImage('erjie-master.png')
 art.boxer=surface(1536,1024,g=>{
  g.drawImage(boxer,-90,61,397,397)
  g.globalCompositeOperation='destination-out'
  for(const [id,,,path] of friends)if(id==='handa'||id==='erbai')g.fill(new Path2D(path))
 })
 art.print=surface(1176,784,g=>{
  g.drawImage(art.friends,0,0,1176,784)
  for(const person of art.portraits)g.drawImage(person,0,0,1176,784)
  g.drawImage(art.boxer,0,0,1176,784)
  let data=g.getImageData(0,0,1176,784),d=data.data,noise=seed(9645)
  for(let i=0;i<d.length;i+=4){
    const r=d[i],k=d[i+1],b=d[i+2],v=.26*r+.62*k+.12*b, n=(noise()+noise()-1)*12
    d[i]=20+n+r*.56+.43*v; d[i+1]=12+n+k*.535+.383*v;d[i+2]=16+n+b*.462+.28*v
  }
  g.putImageData(data,0,0)
  const v=g.createRadialGradient(604,357,270,590,361,732);v.addColorStop(0,'#682a1700');v.addColorStop(.7,'#52210e29');v.addColorStop(1,'#340d0288');g.fillStyle=v;g.fillRect(0,0,1176,784)
 })
 art.paper=[9.6,14,0].map(blur=>surface(w,h,g=>{
  g.save();g.clip(new Path2D(frame))
  g.fillStyle=grad(g,10,0,369,930,['#eac38b','#fff3d6','#fff0c6','#ecc898']);g.fillRect(0,0,w,h)
  g.save();g.beginPath();g.rect(32,32,1176,784);g.clip()
  g.filter='blur('+blur+'px)';g.drawImage(art.print,32,32);g.restore()
  g.fillStyle='rgba(247,214,138,.05)';g.fillRect(32,32,1176,784)
  const v=g.createRadialGradient(630,461,382,620,425,786);v.addColorStop(0,'#8a381900');v.addColorStop(.7,'#c98b4812');v.addColorStop(1,'#752e0865');g.fillStyle=v;g.fillRect(0,0,w,h)
  stroke(g,'M31 31H1209V817H31Z','#482b1b55',2.1)
  for(const [x,y,alpha,size] of scratch){g.fillStyle=alpha>.5?'#fffbdc26':'#86491324';g.fillRect(x,y,size*3+.6,size*2.1+.6)}
  // 折痕、照片毛边和老相纸卷起的角。
  stroke(g,'M1 653 Q96 605 228 582 L276 560','#75391742',1.7)
  stroke(g,'M0 651 Q96 603 228 580 L276 558','#fff9e179',2.7)
  stroke(g,'M938 4 L1238 265','#fff8dc66',2.4)
  stroke(g,'M945 5 L1238 262','#773a1942',1.45)
  stroke(g,'M122 821 L18 767 M111 826 L55 793 M961 684 L1117 825','#fff7d934',2.6)
  g.save();g.translate(60,862);g.rotate(-.009);ink(g,'那年夏天，咱们都在。',0,0,56,'HanziPen SC','#4b3020','left');g.restore()
  g.save();g.translate(1072,865);g.rotate(-.062);g.strokeStyle='#a33723c8';g.lineWidth=4;g.strokeRect(-65,-33,130,65);g.lineWidth=1;g.strokeRect(-60,-28,120,55)
  ink(g,'留念',0,0,52,'Kaiti SC','#a33723');g.restore()
  stroke(g,frame,'#ffeac7b0',6)
  g.restore()
  g.save();g.shadowColor='#54220790';g.shadowBlur=5;g.shadowOffsetX=-5;g.shadowOffsetY=-3
  fill(g,'M1172 910 Q1183 884 1178 851 Q1212 856 1236 851Z',grad(g,1177,856,1208,890,['#a76b39','#fff1cb','#dcb882']));g.restore()
 }))
}

// ImageGen 原画完整三格。柱宽、虎口参照、掌宽标定倍率和前后遮挡边线；指腹、前臂、拇指始终共用整格的一个变换。
const cells=[
 [0,376,210,428,1,'M-8 180 H329 L329 317 L311 361 Q310 403 268 432 Q281 476 258 514 L232 542 L184 548 H-8 Z'],
 [376,788,616,429,.977,'M370 180 H737 L723 340 Q716 387 664 407 Q659 431 649 446 Q678 477 669 524 L621 560 H370 Z'],
 [788,1254,1027,430,.946,'M788 180 H1150 V335 Q1127 371 1068 378 Q1064 405 1049 425 Q1088 455 1080 520 L1027 567 H788 Z']
]

const lines=[
 [3.68,6.55,876,55,'那年照相，'],
 [4.34,6.55,964,59,'咱们还嫌挤。',1],
 [6.56,9.90,876,49,'这些年，咱们都长大了，'],
 [7.55,9.90,962,51,'各奔东西。'],
 [9.91,13.83,876,49,'我才明白，'],
 [10.67,13.83,962,48,'想再这么挤一回，有多难。',1],
 [13.84,16.97,919,47,'如今，战火烧到了文明里村。',2],
 [16.98,23.57,834,46,'老兄弟们，还能再聚一回吗？'],
 [18.48,23.57,930,47,'就像照片里那样，'],
 [19.55,23.57,1024,50,'肩挨着肩，守住咱们的家。',1]
]

// 水珠的挤压、落下和溅起小光点均由运行时处理。
function bead(g){
 oval(g,1.5,2,9.3,7.7,'#66370d47')
 oval(g,0,0,9.2,8.2,grad(g,0,-9,4,7,['#642b1569','#fceed97c','#ffcb7752','#fff5cdcc']))
 g.beginPath();g.ellipse(-.8,-.1,8.6,7.6,0,.3,5.1);g.lineWidth=1.2;g.strokeStyle='#7c46225a';g.stroke()
 oval(g,-3,-4,3.4,1.6,'#fff7d7ee',-.48)
 oval(g,5,4,1,1,'#fffbe7cc')
}

const assets=[]
function register(id,file,sw,sh,width=sw,height=sh,x=0,master=file){
 const sheet='source/prologue/'+file
 const digest=path=>require('node:crypto').createHash('sha256').update(fs.readFileSync(path)).digest('hex')
 const provenance={sourceHash:digest(file)}
 if(master!==file)Object.assign(provenance,{master:'source/prologue/'+master,masterHash:digest(master)})
 for(const name of ['songlei','erjie','caodazhuang','maguocheng','zhizhuo','xuchao','delivery','handa'])if(id.endsWith('_'+name)){
  const file=name+'-master.png'
  Object.assign(provenance,{master:'source/prologue/'+file,masterHash:digest(file)})
 }
 id='prologue_'+id
 assets.push({id,label:id,category:'prologue',categoryLabel:'开村 · 那年夏天',path:'runtime/prologue/'+id+'.png',
  width,height,pivot:{x:width/2,y:height/2},sourceSheet:sheet,sourceRect:{x,y:0,w:sw,h:sh},
  sourceCropWithinCell:{x:0,y:0,w:sw,h:sh},nineSlice:null,mapping:'',animation:null,fitPadding:0,
  resizeMode:'stretch',sampling:'Lanczos',runtime:true,usage:'开村演出「那年夏天」',bundle:'prologue',provenance})
}
function layer(name,c,w=c.width,h=c.height,master){
 save(c,name);register(name,name+'.png',c.width,c.height,w,h,0,master)
}
const friends=require('./friends.cjs')
// 共用相纸的色调、噪点、折痕和印刷区域。开场的风景失焦层不含相框和题字。
function portraits(){
 const masks=friends.map(([,,,path])=>path&&new Path2D(path))
 // 从整组轮廓一次挖空，避免相邻人物的抗锯齿边相减后在缝里漏出清晰线条。
 const silhouettes=surface(w,h,g=>{
  g.translate(32,32);g.scale(1176/1536,784/1024)
  // 边缘略向外扩，盖住发梢与衣角，仍在下方朦胧片的 12 像素出血内。
  g.lineWidth=12
  g.drawImage(art.boxer,0,0)
  for(const path of masks)if(path){g.fill(path);g.stroke(path)}
 })
 const mount=surface(w,h,g=>{
  g.drawImage(art.paper[2],0,0)
  g.beginPath();g.rect(32,32,1176,784);g.clip()
  g.globalCompositeOperation='destination-out'
  g.filter='blur(3px)'
  g.drawImage(silhouettes,0,0)
 })
 const fog=surface(w,h,g=>{
  g.beginPath();g.rect(32,32,1176,784);g.clip()
  g.drawImage(art.paper[0],0,0)
  g.globalCompositeOperation='destination-out'
  g.drawImage(silhouettes,0,0)
 })
 const labels=[]
 for(const [i,[id,x,y]] of friends.entries()){
  const cut=surface(w,h,g=>{
   g.save()
   g.beginPath();g.rect(32,32,1176,784);g.clip()
   g.translate(32,32);g.scale(1176/1536,784/1024)
   g.fillStyle='white'
   if(id==='erjie')g.drawImage(art.boxer,0,0)
   else g.fill(masks[i])
   g.globalCompositeOperation='destination-out'
   for(const path of masks.slice(i+1))g.fill(path)
   g.restore()
  })
  // 两档失焦都先全幅采样再切。遮片向邻格多取 12 个原稿像素，覆盖双线性采样和 ASTC 边缘。
  const soft=surface(w,h,g=>{
   g.beginPath();g.rect(32,32,1176,784);g.clip()
   g.drawImage(cut,0,0)
   for(let j=0;j<16;j++){
    const a=j*PI/8
    g.drawImage(cut,Math.round(12*Math.cos(a)),Math.round(12*Math.sin(a)))
   }
  })
  for(const [name,index,width,height] of [['soft_',0,620,458],['mist_',1,310,229]]){
   const patch=surface(w,h,g=>{
    g.drawImage(soft,0,0)
    g.globalCompositeOperation='source-in';g.drawImage(art.paper[index],0,0)
   })
   layer(name+id,patch,width,height,'friends.png')
  }
  const portrait=surface(w,h,g=>{
   g.save();g.filter='blur(1.6px)';g.drawImage(cut,0,0);g.restore()
   g.globalCompositeOperation='source-in';g.drawImage(art.paper[2],0,0)
  })
  layer('friend_'+id,portrait,868,641,'friends.png')
  assets.at(-1).usage='本村首次合成后合照显影'
  // 坐标以相纸中心为原点，和运行画布的 868 × 641 保持一致。
  const fx=Math.round((32+x*1176/1536-w/2)*868/w),fy=Math.round((32+y*784/1024-h/2)*641/h)
  labels.push('    "Hero:'+id+'": { key: "'+id+'", x: '+fx+', y: '+fy+' },')
 }
 layer('mount',mount,868,641,'friends.png')
 assets.at(-1).usage='合照共用清晰风景、相框、题字和印章'
 // 风景已失焦，采用与开场 mist 相同的精度，随开场图集打包。
 layer('scenery_fog',fog,310,229,'friends.png')
 assets.at(-1).usage='仅开村演出覆盖合照中的清晰风景'
 layer('edge',surface(248,184,g=>{g.scale(.2,.2);fill(g,frame,'#ac8055')}))
 return '\n// 首次合成的镜头焦点，和清晰遮片共用母图坐标。\nexport const SUMMER_FRIENDS = {\n'+labels.join('\n')+'\n} as const;\n'
}
async function compose(){
 await load()
 register('desk','desk.png',art.desk.width,art.desk.height,540,960)
 const sheet=await loadImage('zhizhuo-hand-master.png')
 save(surface(sheet.width,sheet.height,g=>{
  for(const [,,,,,mask] of cells){g.save();g.clip(new Path2D(mask));g.drawImage(sheet,0,0);g.restore()}
 }),'thumbs')
 for(const [i,[left,right]] of cells.entries()){
  const width=right-left
  register('arm_'+i,'zhizhuo-hand-master.png',width,1254,width/2,627,left)
  register('thumb_'+i,'thumbs.png',width,1254,width/2,627,left,'zhizhuo-hand-master.png')
 }
 layer('bead',surface(52,52,g=>{g.translate(26,26);g.scale(2,2);bead(g)}))
 layer('shade',surface(144,256,g=>{
  g.scale(.2,.2)
  g.fillStyle=grad(g,0,604,0,1290,['#23080000','#270a0242','#220905ad','#1a0603ba','#130603cb']);g.fillRect(0,604,720,680)
 const v=g.createRadialGradient(360,490,288,360,550,835)
 v.addColorStop(0,'#22050000');v.addColorStop(.5,'#1d080626');v.addColorStop(1,'#1304059b')
 g.fillStyle=v;g.fillRect(0,0,720,1280)

 }))
 layer('fire',surface(144,256,g=>{
  g.scale(.2,.2)
  g.fillStyle='#260c1542';g.fillRect(0,0,720,1280)
  glow(g,0,1260,612,'#fc5120ac','#bc1d0000')
  glow(g,725,1210,536,'#ce491188','#ff3f0700')
 }))
 layer('last',surface(144,256,g=>{
  g.scale(.2,.2);glow(g,0,130,565,'#ffde8a55');glow(g,354,1060,329,'#f1843228')
 }))
 layer('sun',surface(128,128,g=>glow(g,64,64,64,'#ffe79069')))
 layer('spark',surface(32,32,g=>{glow(g,16,16,15,'#ffbd5275');oval(g,16,16,3.6,3.6,'#ffedac')}))
 layer('shadow',surface(176,136,g=>{g.shadowColor='#170500de';g.shadowBlur=6;g.fillStyle='#43210f';g.fillRect(10,10,156,116)}))
 layer('shine',surface(80,160,g=>{g.fillStyle=grad(g,4,70,76,91,['#fce18a00','#ffe9b632','#fff8d56b','#fff3bb24','#fce18a00']);g.fillRect(0,0,80,160)}))
 for(const [i,[,,,sz,s,kind=0]] of [...lines,[0,0,0,45,'轻点开始']].entries()){
  layer(i===lines.length?'tap':'line_'+i,surface(720,96,g=>{
   g.translate(360,48)
   g.font='700 '+sz+'px "Xingkai SC"'
  const b=g.measureText(s)
  const scale=min(1,630/b.width)
  g.scale(scale,scale)
  const color=kind===1?'#ffdc93':kind===2?'#ffd7ac':'#fff0d0'
  g.shadowColor='#1b0701';g.shadowBlur=7;g.shadowOffsetY=4
  ink(g,s,sz*.23,0,sz,'Xingkai SC',color,'center',700)
  if(kind===1){
   g.shadowColor='#ffaf4d80';g.shadowOffsetY=0;g.shadowBlur=14
   ink(g,s,sz*.23,0,sz,'Xingkai SC',color,'center',700)
  }

  }))
 }
 const focus=portraits()
 const file='../asset_recipe.json',recipe=JSON.parse(fs.readFileSync(file))
 recipe.assets=recipe.assets.filter(a=>a.category!=='prologue').concat(assets)
 fs.writeFileSync(file,JSON.stringify(recipe,null,2)+'\n')
 const config='// 由 res/source/prologue/compose.cjs 生成。按定稿的秒数和 720 × 1280 构图同步字幕与双手。\n'
  +'export const SUMMER_LINES = [\n'+lines.map(([from,to,y,,text])=>'    ['+[from,to,y].join(', ')+'], // '+text).join('\n')+'\n] as const;\n'
  +'// 每格在母图中的宽度、虎口局部锚点和掌宽补偿，拇指层与手臂共用。\nexport const SUMMER_GRIPS = [\n'
  +cells.map(([left,right,x,y,k])=>'    ['+[right-left,x-left,y,k].join(', ')+'],').join('\n')+'\n] as const;\n'
 fs.writeFileSync('../../../project/LayaProject/src/view/config/SummerShotConfig.ts',config+focus)
}
compose()
