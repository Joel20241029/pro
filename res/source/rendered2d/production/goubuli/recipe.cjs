// 狗不理包子定稿。复用预演的 UV 与 88 像素采样档，保留边缘透明像素给旋转抗锯齿。
// 只把七个原始图层送入现有怪物页。姿势、弹道和蒸汽在 GoubuliVisuals.ts 中共用。
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '../../../..');
const sourceSheet = 'source/rendered2d/production/goubuli/parts.png';
const sourceHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, sourceSheet))).digest('hex');
const parts = [
    ['body', '常态', 26,80,562,379,88,54],
    ['hold', '憋气', 606,79,562,380,88,54],
    ['sneeze', '喷出', 1186,79,563,380,88,54],
    ['lid', '开盖', 39,540,478,292,75,37],
    ['bun', '包子', 561,567,326,270,38,32],
    ['foot', '蒸汽脚', 937,586,281,235,31,26],
    ['closed', '合盖', 1278,546,454,297,75,39]
];
for (const name of ['source/asset_recipe.json', 'source/rendered2d/production_recipe.json']) {
    const file = path.join(root, name), data = JSON.parse(fs.readFileSync(file));
    data.assets = data.assets.filter(a => a.mapping !== 'enemy_goubuli');
    for (const [key,title,x,y,w,h,width,height] of parts) {
        const id = 'enemy_goubuli_' + key, sourceRect = { x,y,w,h };
        data.assets.push({
            id, label: '狗不理包子 · ' + title, category: 'enemies', categoryLabel: '狗不理包子',
            path: 'runtime/enemies/' + id + '.png', width, height, pivot: { x:width/2, y:height/2 },
            sourceSheet, sourceRect, sourceCropWithinCell: {x:0,y:0,w,h}, nineSlice:null,
            mapping:'enemy_goubuli', animation:null, fitPadding:0, resizeMode:'stretch', sampling:'Lanczos',
            runtime:true, usage:'守村与敌情共用分层动画', bundle:'battle',
            provenance:{source:sourceSheet,sourceHash,tool:'recipe.cjs · 定稿分层原画',masterRect:sourceRect}
        });
    }
    fs.writeFileSync(file, JSON.stringify(data,null,2)+'\n');
}
