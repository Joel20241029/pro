/** 徐超的召唤。ImageGen 透明道具原稿取自双格源图下格 (334,549,568,700)。
 * 保留实际使用的原画，飞行与落伞使用原有老六帧，时间和轨迹由 AirdropVisuals 驱动。 */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '../../../..'), id = 'icon_xuchao_call';
const source = 'source/rendered2d/production/xuchao-call/' + id + '.png';
const png = fs.readFileSync(path.join(root, source));
const cell = {x:0, y:0, w:568, h:700};
const asset = { id, label:'徐超的召唤', category:'ui/icons', categoryLabel:'徐超的召唤',
    path:'runtime/ui/icons/'+id+'.png', width:96, height:96, pivot:{x:48,y:96}, sourceSheet:source,
    sourceRect:cell, sourceCropWithinCell:cell, nineSlice:null, mapping:'xuchao-call', animation:null,
    fitPadding:0, resizeMode:'contain', sampling:'Lanczos', runtime:true, usage:'召唤援军 · 商城、背包、备战和竹匾', bundle:'base',
    provenance:{source, sourceHash:crypto.createHash('sha256').update(png).digest('hex'), tool:'ImageGen · radio / recipe.cjs', masterRect:cell} };
for (const f of ['source/asset_recipe.json','source/rendered2d/production_recipe.json']) {
    const file = path.join(root,f), recipe = JSON.parse(fs.readFileSync(file,'utf8'));
    const i = recipe.assets.findIndex(a => a.id === id);
    if (i < 0) recipe.assets.push(asset);
    else recipe.assets[i] = asset;
    fs.writeFileSync(file, JSON.stringify(recipe,null,2)+'\n');
}
