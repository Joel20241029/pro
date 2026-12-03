import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const res = fileURLToPath(new URL('../../', import.meta.url));
const source = path.join(res, 'source/rendered2d/production/erbai');
const recipeFile = path.join(res, 'source/asset_recipe.json');
const recipe = JSON.parse(fs.readFileSync(recipeFile, 'utf8'));
const magick = process.env.VILLAGE_MAGICK ?? '/opt/homebrew/bin/magick';
const canvas = { w: 220, h: 160 }, pivot = { x: 110, y: 138 };
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
recipe.assets = recipe.assets.filter(asset => asset.mapping !== 'erbai');
recipe.animations.animations = recipe.animations.animations.filter(clip => clip.mapping !== 'erbai');

function register(id, file, size, anchor, category) {
    const { w, h } = size, rect = { x: 0, y: 0, w, h };
    const sourceSheet = path.relative(res, file), digest = hash(file);
    // 正面挥棒已按鞋底配准。圆头伸到鞋底下方时仍用鞋底为阴影接地点。
    const forwardAttack = id.startsWith('hero_erbai_down_attack_');
    recipe.assets.push({ id, label: id, category, categoryLabel: '妇女之友二百',
        path: `runtime/${category === 'ui' ? 'ui/icons' : 'characters'}/${id}.png`, width: w, height: h, pivot: anchor,
        sourceSheet, sourceRect: rect, sourceCropWithinCell: rect, nineSlice: null, mapping: 'erbai', animation: null,
        fitPadding: 0, resizeMode: 'stretch', sampling: 'Lanczos', runtime: true, usage: '二百四向完整动作与肖像', bundle: 'base',
        provenance: { source: sourceSheet, sourceHash: digest, outputHash: digest, fullCanvas: true },
        ...(forwardAttack ? { groundContact: anchor } : {}) });
}

for (const direction of ['down', 'left', 'right', 'up']) {
    const root = `hero_erbai_${direction}`, idle = root + '_idle';
    const walk = Array.from({ length: 4 }, (_, i) => root + '_walk_' + i);
    const attack = Array.from({ length: 4 }, (_, i) => root + '_attack_' + i);
    [idle, ...walk, ...attack].forEach((id, index) => {
        const file = path.join(source, 'cels', `${direction}_${String(index).padStart(2, '0')}.png`);
        const contents = fs.readFileSync(file);
        if (contents.readUInt32BE(16) !== canvas.w || contents.readUInt32BE(20) !== canvas.h)
            throw new Error('整帧画布不符：' + file);
        register(id, file, canvas, pivot, 'characters');
    });
    for (const [action, frameIds, fps, loop, restFrame] of [
        ['walk', walk, 4, true, idle], ['attack', attack, 5, false, attack[0]]
    ]) recipe.animations.animations.push({ id: root + '_' + action,
        frameIds, fps, frameCount: frameIds.length, loop, restFrame, category: 'characters', mapping: 'erbai', canvas, pivot,
        trimPolicy: 'atlas_trim_restore_source_canvas', clock: loop ? 'presentation' : 'battle',
        ...(loop ? { stridePixels: 42 } : { contactFrame: 1 }) });
}

const portrait = path.join(source, 'portrait.png');
execFileSync(magick, [path.join(source, 'cels/down_00.png'), '-trim', '+repage', '-resize', '144x180',
    '-background', 'none', '-gravity', 'center', '-extent', '144x180', '-strip', portrait]);
register('erbai_portrait', portrait, { w: 144, h: 180 }, { x: 0, y: 0 }, 'ui');
fs.writeFileSync(recipeFile, JSON.stringify(recipe, null, 2) + '\n');
