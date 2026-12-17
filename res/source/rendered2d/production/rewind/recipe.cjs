/** 龙龙的旧磁带分层原稿。以 240 × 168 为设计坐标，执行 node recipe.cjs 生成高清分层、预览与图集裁切配方。依赖 @resvg/resvg-js 及 macOS 黑体。 */
const {Resvg}=require('@resvg/resvg-js');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const dir=__dirname, root=path.resolve(dir,'../../../..');
const defs=`<defs>
<linearGradient id="amber" x2="0%" y2="100%"><stop stop-color="#fff28d"/><stop offset=".15" stop-color="#ffc345"/><stop offset=".58" stop-color="#ff9634"/><stop offset="1" stop-color="#e94b16"/></linearGradient>
<linearGradient id="paper" x2="0%" y2="100%"><stop stop-color="#fffdeb"/><stop offset="1" stop-color="#ffdb8c"/></linearGradient>
<linearGradient id="wood" x2="100%" y2="0%"><stop stop-color="#b44c0c"/><stop offset=".37" stop-color="#ffe768"/><stop offset=".72" stop-color="#ffbc1b"/><stop offset="1" stop-color="#c56910"/></linearGradient>
<linearGradient id="trim" x2="0%" y2="100%"><stop stop-color="#b4ffff"/><stop offset=".4" stop-color="#40ddd3"/><stop offset="1" stop-color="#057982"/></linearGradient>
</defs>`;
const panel=`<g stroke-linejoin="round" stroke-linecap="round">
<rect x="5" y="13" width="230" height="151" rx="24" fill="#ae3617" stroke="#39151a" stroke-width="8"/>
<rect x="5" y="5" width="230" height="150" rx="24" fill="url(#amber)" stroke="#491b16" stroke-width="7"/>
<path d="M12 57V32Q12 12 32 12H206Q222 12 226 28" fill="none" stroke="#fff5af" stroke-width="5"/>
<rect x="20" y="21" width="200" height="99" rx="17" fill="#a33714"/>
<rect x="20" y="18" width="200" height="98" rx="16" fill="url(#paper)" stroke="#743018" stroke-width="5"/>
<path d="M23 69h194v33q0 11-13 11H36q-13 0-13-11z" fill="url(#trim)"/>
<path d="M23 59h194" stroke="#d2431d" stroke-width="6"/>
<path d="M23 66h194" stroke="#ff9b20" stroke-width="4"/>
<rect x="36" y="56" width="168" height="52" rx="26" fill="#491c1b" stroke="#ffc66c" stroke-width="3"/>
<rect x="90" y="70" width="60" height="23" rx="6" fill="#231219" stroke="#a45a32" stroke-width="3"/>
<path d="M100 75v11m10-11v6m10-6v11m10-11v6m10-6v11" stroke="#faca84" stroke-width="3"/>
<text x="94" y="49" text-anchor="middle" fill="#64261b" font-weight="900" font-size="29" font-family="PingFang SC" stroke="#64261b" stroke-width="1.2">龙龙精选</text>
<path d="M173 27l-18 12 18 11zM195 27l-18 12 18 11z" fill="#ffb012" stroke="#7a2613" stroke-width="3"/>
<path d="M47 154l12-29h122l12 29z" fill="#e75a1a" stroke="#852d18" stroke-width="4"/>
<path d="M60 142l5-11h110l4 11" fill="none" stroke="#ffb144" stroke-width="4"/>
<path d="M82 143h9m58 0h9" stroke="#541b16" stroke-width="9"/>
${[26,214].map(x=>`<circle cx="${x}" cy="135" r="7" fill="#692416"/><circle cx="${x}" cy="133" r="5" fill="#ffdda1"/><path d="M${x-2} 135l5-5" stroke="#a44c1b" stroke-width="2"/>`).join('')}</g>`;
const spool=`<circle r="21" fill="#bf773c"/><circle r="19" fill="#fff9cd"/><circle r="14" fill="#32151d"/>${Array.from({length:6},(_,i)=>`<rect x="-3" y="-16" width="6" height="7" rx="1" fill="#fff3c1" transform="rotate(${i*60})"/>`).join('')}`;
const pencil=`<g stroke="#391719" stroke-width="4.6" stroke-linejoin="round">
<path d="M16 125L3 101V12Q3 4 10 4H22Q29 4 29 12V101Z" fill="url(#wood)"/>
<path d="M5 101L16 122L27 101L21 96L15 102L10 97Z" fill="#ffe7b7" stroke="none"/>
<path d="M3 14Q3 4 11 4H21Q29 4 29 14V23H3Z" fill="#ff7064"/>
<rect x="2" y="19" width="28" height="15" rx="4" fill="url(#trim)"/>
<path d="M5 48l22-11v12L5 60zm0 23 22-11v12L5 83zm0 22 22-11v11L14 99z" fill="#452328" stroke="none"/>
<path d="M12 115h8l-4 9Z" fill="#281722"/>
<path d="M8 38v54" opacity=".33" stroke="white" stroke-width="3"/></g>`;
const shell=panel+[64,176].map(x=>`<g transform="translate(${x},82)">${spool}</g>`).join('');
const icon=`<g transform="translate(5,70) rotate(-7 120 82)">${shell}<g transform="translate(176 82) rotate(32) translate(-16 -124)">${pencil}</g></g>`;
const sheets=[['icon_rewind','龙龙的旧磁带',256,256,96,96,icon],['fx_rewind_deck','倒带机身',240,168,168,118,shell],['fx_rewind_pencil','倒带铅笔',32,128,24,96,pencil]];
const sourceDir='source/rendered2d/production/rewind/';
const rendered=sheets.map(([id,label,w,h,width,height,body],i)=>{
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w*3}" height="${h*3}" viewBox="0 0 ${w} ${h}">${defs}${body}</svg>`;
 const png=new Resvg(svg).render().asPng(),source=sourceDir+id+'.png',cell={x:0,y:0,w:w*3,h:h*3};
 fs.writeFileSync(path.join(dir,id+'.png'),png);
 const category=i?'effects':'ui/icons';
 return {id,label,category,categoryLabel:'龙龙的旧磁带',path:'runtime/'+category+'/'+id+'.png',width,height,pivot:{x:width/2,y:height},sourceSheet:source,sourceRect:cell,sourceCropWithinCell:cell,nineSlice:null,mapping:'rewind',animation:null,fitPadding:0,resizeMode:'contain',sampling:'Lanczos',runtime:true,usage:i?'守村倒带演出':'战斗道具商城、背包、备战和竹匾',bundle:i?'battle':'base',provenance:{source,sourceHash:crypto.createHash('sha256').update(png).digest('hex'),tool:'recipe.cjs · original SVG / resvg',masterRect:cell}};
});
if(!process.argv.includes('--preview'))for(const f of ['source/asset_recipe.json','source/rendered2d/production_recipe.json']){
 const target=path.join(root,f),recipe=JSON.parse(fs.readFileSync(target,'utf8'));
 for(const asset of rendered){const i=recipe.assets.findIndex(item=>item.id===asset.id);if(i<0)recipe.assets.push(asset);else recipe.assets[i]=asset;}
 fs.writeFileSync(target,JSON.stringify(recipe,null,2)+'\n');
}
