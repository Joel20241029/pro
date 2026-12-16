import fs from 'node:fs';
import path from 'node:path';
import { enemyContactShadow } from '../../source/rendered2d/enemy-layouts.mjs';

// 图集构建和原生预制体准备都在裁片与透明像素处理结束后写入贴图。保留美术工程的 UUID。
// 建筑预留拆件仍供原生布局编辑使用。特效共用 effects 类别，仅同步已在怪物工程登记的那部分。
export function syncWorkshopTexture(root, asset, file, enemiesOnly = false) {
    const building = asset.category === 'building-parts';
    if (building && enemiesOnly) return;
    const dir = path.join(root, 'editor/BuildingWorkshop/assets', building ? 'buildingAuthoring' : 'enemyAuthoring', 'textures');
    const target = path.join(dir, asset.id + '.png');
    const effect = asset.category === 'effects' && fs.existsSync(target + '.meta');
    if (!building && !(asset.runtime && (asset.category === 'enemies' || asset.category === 'enemy-parts' ||
        asset.id === enemyContactShadow.frame || effect))) return;
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(file, target);
}
