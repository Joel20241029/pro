/** 四辈儿的特批条。按 256 方画布分层绘制，运行 node recipe.cjs 输出三倍原稿与图集配方。
 * 使用与旧磁带相同的 @resvg/resvg-js 和 macOS 苹方。--preview 只更新原稿与预览。 */
const { Resvg } = require('@resvg/resvg-js');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '../../../..'), id = 'icon_father_permit';
const source = 'source/rendered2d/production/father-permit/' + id + '.png';
const defs = `<defs>
<linearGradient id="paper" x1="25%" y1="0%" x2="65%" y2="100%">
<stop stop-color="#fffde1"/><stop offset=".53" stop-color="#ffe8a0"/><stop offset=".9" stop-color="#ffca60"/><stop offset="1" stop-color="#ee8f33"/>
</linearGradient>
<linearGradient id="glass" x2="20%" y2="100%"><stop stop-color="#62779d"/><stop offset=".5" stop-color="#b7eafa"/><stop offset="1" stop-color="#fffde5"/></linearGradient>
<radialGradient id="halo"><stop offset=".6" stop-color="#fff672" stop-opacity=".96"/><stop offset="1" stop-color="#ffc522" stop-opacity="0"/></radialGradient>
</defs>`;
const burst = (x,y,r) => `<path transform="translate(${x} ${y}) scale(${r/16})"
 d="M0-16 Q2-3 13 0 Q2 3 0 16 Q-2 3-13 0 Q-2-3 0-16Z" fill="#ffffab" stroke="#fd9c12" stroke-width="3"/>`;
const paper = `<path fill="#b95a1e" stroke="#441819" stroke-width="8" d="M4 7H144V177Q144 187 134 187H11Q0 187 0 178V13Z"/>
<rect width="144" height="178" rx="10" fill="url(#paper)" stroke="#492018" stroke-width="7"/>
<path d="M8 116V12Q8 8 12 8H132" stroke="#fffce0" fill="none" stroke-width="7"/>
<rect x="13" y="13" width="118" height="152" rx="5" fill="none" stroke="#c46e31" stroke-width="3"/>
<path d="M20 66H124M25 84H96M25 100H119M25 116H80M25 132H91" stroke="#bb692c" stroke-width="5" opacity=".61"/>`;
const stamp = `<g fill="#db2913">
<circle r="32" fill="#ffdb80" fill-opacity=".83" stroke="#d52313" stroke-width="7"/>
<circle r="24" stroke="#ed421d" stroke-width="2.5" fill="none"/>
<path d="M0-22 6-7 22-6 10 5 14 20 0 11-14 20-10 5-22-6-6-7Z"/></g>`;
const glasses = `<g transform="translate(39 162) rotate(-8)" stroke-linejoin="round">
<path d="M5 9L7-3Q9-16 21-16 M104 5L105-3Q106-16 116-16" stroke="#29151c" fill="none" stroke-linecap="round" stroke-width="8"/>
<path d="M-5 5H113L108 15H-5Z" stroke="#291318" stroke-width="6" fill="#221421"/>
${[0,59].map(x => `<g transform="translate(${x} 0)">
<rect x="0" y="4" width="47" height="38" rx="11" fill="#6c2618" opacity=".52"/>
<rect width="47" height="36" rx="9" fill="url(#glass)" stroke="#1b111c" stroke-width="9"/>
<path d="M8 8H23L8 23Z M13 29L34 7" stroke="white" stroke-width="4.5" fill="white" opacity=".87"/>
<path d="M3-1H40" stroke="#5b4c55" stroke-width="3"/></g>`).join('')}</g>`;
const layers = `<g id="glow"><circle cx="128" cy="128" r="128" fill="url(#halo)"/></g>
<g id="copy" transform="translate(25 27) rotate(-12 72 90)">${paper}
<g transform="translate(43 60) rotate(-16) scale(.91)">${stamp}</g></g>
<g id="original" transform="translate(83 41) rotate(10 72 90)">${paper}
<text x="72" y="57" text-anchor="middle" font-family="PingFang SC" font-size="43" font-weight="900" fill="#772811" stroke="#772811" stroke-width="2.3">特批</text>
<g transform="translate(101 126) rotate(-23) scale(1.11)">${stamp}</g></g>
<g id="frames">${glasses}</g><g id="light">${burst(81,21,15)}${burst(223,40,21)}${burst(234,74,8)}${burst(30,221,17)}</g>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 256 256" stroke-linejoin="round">${defs}${layers}</svg>`;
const png = new Resvg(svg).render().asPng();
fs.writeFileSync(path.join(root, source), png);
fs.writeFileSync(path.join(__dirname, 'preview.html'), `<!doctype html><meta charset="utf-8"><title>四辈儿的特批条</title>
<style>body{background:#39241e;color:#fff6dc;font:18px sans-serif;text-align:center}img{margin:16px;vertical-align:middle}</style>
<h1>四辈儿的特批条</h1><p>双份批条 · 复制章与黑框眼镜</p>
${[320,96,78,56].map(w=>'<img width="'+w+'" src="'+id+'.png" alt="特批条 '+w+'">').join('')}
<p>原稿来自 recipe.cjs 分层矢量绘制。战斗双章由 GameHud 绘制，时序见 ShopConfig.PERMIT。</p>`);
if (!process.argv.includes('--preview')) {
    const cell = { x:0, y:0, w:768, h:768 };
    const asset = { id, label:'四辈儿的特批条', category:'ui/icons', categoryLabel:'四辈儿的特批条',
        path:'runtime/ui/icons/'+id+'.png', width:96, height:96, pivot:{x:48,y:96}, sourceSheet:source,
        sourceRect:cell, sourceCropWithinCell:cell, nineSlice:null, mapping:'father-permit', animation:null,
        fitPadding:0, resizeMode:'contain', sampling:'Lanczos', runtime:true, usage:'战斗道具商城、背包、备战和竹匾', bundle:'base',
        provenance:{source, sourceHash:crypto.createHash('sha256').update(png).digest('hex'), tool:'recipe.cjs · original SVG / resvg', masterRect:cell} };
    for (const f of ['source/asset_recipe.json','source/rendered2d/production_recipe.json']) {
        const file = path.join(root, f), recipe = JSON.parse(fs.readFileSync(file, 'utf8'));
        const i = recipe.assets.findIndex(a => a.id === id);
        if (i < 0) recipe.assets.push(asset);
        else recipe.assets[i] = asset;
        fs.writeFileSync(file, JSON.stringify(recipe,null,2)+'\n');
    }
}
