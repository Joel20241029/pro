import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const res = fileURLToPath(new URL('../../', import.meta.url));
const source = path.join(res, 'source/rendered2d/production/zhaiyi');
const work = process.argv[2];
if (!work?.startsWith('/Users/happyelements/Downloads/')) throw new Error('请指定 Downloads 下的素材检查目录');
fs.mkdirSync(work, { recursive: true });
fs.mkdirSync(path.join(source, 'frames'), { recursive: true });
const run = (...args) => execFileSync(process.env.VILLAGE_MAGICK ?? '/opt/homebrew/bin/magick', args.map(String)).toString().trim();
const canvas = { w: 200, h: 160 }, pivot = { x: 100, y: 138 };
const standingHeight = 96;
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const recipeFile = path.join(res, 'source/asset_recipe.json');
const recipe = JSON.parse(fs.readFileSync(recipeFile, 'utf8'));
recipe.assets = recipe.assets.filter(a => a.mapping !== 'zhaiyi');
recipe.animations.animations = recipe.animations.animations.filter(a => a.mapping !== 'zhaiyi');
const measurements = [];

function register(id, file, master, w, h, foot, category = 'characters') {
    const rect = { x: 0, y: 0, w, h };
    recipe.assets.push({
        id, label: id, category, categoryLabel: '暴露者翟毅',
        path: `runtime/${category === 'ui' ? 'ui/icons' : 'characters'}/${id}.png`,
        width: w, height: h, pivot: foot, sourceSheet: path.relative(res, file),
        sourceRect: rect, sourceCropWithinCell: rect, nineSlice: null, mapping: 'zhaiyi', animation: null,
        fitPadding: 0, resizeMode: 'stretch', sampling: 'Lanczos', runtime: true, usage: '翟毅四向完整动作和肖像', bundle: 'base',
        provenance: { sourceHash: hash(file), outputHash: hash(file), fullCanvas: true,
            master: path.relative(res, master), masterHash: hash(master) }
    });
}

function exportSheet(name, columns, rows, cells, referenceHeight, widthRatio = 1) {
    const master = path.join(source, 'masters', name + '.png');
    const [sheetWidth, sheetHeight] = run(master, '-format', '%w %h', 'info:').split(' ').map(Number);
    for (const [index, id] of cells) {
        const col = index % columns, row = Math.floor(index / columns);
        const left = Math.floor(col * sheetWidth / columns), top = Math.floor(row * sheetHeight / rows);
        const w = Math.floor((col + 1) * sheetWidth / columns) - left;
        const h = Math.floor((row + 1) * sheetHeight / rows) - top;
        const cel = path.join(work, id + '-cel.png');
        run(master, '-crop', `${w}x${h}+${left}+${top}`, '+repage',
            '-alpha', 'set', '-fuzz', '8%', '-fill', 'none', '-draw', 'alpha 0,0 floodfill', '-fuzz', '0%', '-trim', '+repage', cel);
        const [width, height] = run(cel, '-format', '%w %h', 'info:').split(' ').map(Number);
        referenceHeight ??= height;
        const scale = standingHeight / referenceHeight;
        // 统一缩放整张 cel，只对齐实际脚底与头冠横向中心，保留屈膝等原画位移。
        const [headWidth, headLeft] = run(cel, '-crop', `${width}x${Math.round(height * .23)}+0+0`,
            '+repage', '-trim', '-format', '%w %X', 'info:').split(' ').map(Number);
        const scaleX = scale * widthRatio;
        const targetWidth = Math.round(width * scaleX), targetHeight = Math.round(height * scale);
        const x = pivot.x - Math.round((headLeft + headWidth / 2) * scaleX), y = pivot.y - targetHeight;
        if (x < 0 || y < 0 || x + targetWidth > canvas.w) throw new Error('完整帧超出共用画布：' + id);
        const out = path.join(source, 'frames', id + '.png');
        run('-size', `${canvas.w}x${canvas.h}`, 'canvas:none', '(', cel, '-resize', `${targetWidth}x${targetHeight}!`, ')',
            '-geometry', `+${x}+${y}`, '-compose', 'over', '-composite', '-strip', out);
        measurements.push({ id, cell: index + 1, visibleHeight: targetHeight, crownWidth: Math.round(headWidth * scaleX), bottom: y + targetHeight });
        register(id, out, master, canvas.w, canvas.h, pivot);
    }
}

for (const direction of ['down', 'left', 'right', 'up']) {
    const root = 'hero_zhaiyi_' + direction;
    const idle = root + '_idle';
    const walk = Array.from({ length: 4 }, (_, i) => root + '_walk_' + i);
    const attack = Array.from({ length: 4 }, (_, i) => root + '_attack_' + i);
    const all = [[0, idle], ...walk.map((id, i) => [1 + i, id])];
    const separateAttack = direction === 'down' || direction === 'up';
    if (!separateAttack) all.push(...attack.map((id, i) => [5 + i, id]));
    // 同一原稿只用一组倍率：左侧与右侧发冠对齐，背面下砸与同向待机对齐。
    exportSheet(direction, 3, 3, all, undefined, direction === 'left' ? .97 : 1);
    if (separateAttack)
        exportSheet(direction + '-attack', 2, 2, attack.map((id, i) => [i, id]),
            direction === 'down' ? 518 : 550, direction === 'up' ? 1.045 : 1);
    for (const [action, frameIds, fps, loop, restFrame] of [
        ['walk', walk, 4, true, idle], ['attack', attack, 5, false, attack[0]]
    ]) recipe.animations.animations.push({
        id: root + '_' + action, frameIds, fps, frameCount: frameIds.length, loop, restFrame,
        category: 'characters', mapping: 'zhaiyi', canvas, pivot,
        trimPolicy: 'atlas_trim_restore_source_canvas', clock: loop ? 'presentation' : 'battle',
        ...(loop ? { stridePixels: 42 } : { contactFrame: 2 })
    });
}
const portrait = path.join(source, 'frames/zhaiyi_portrait.png');
run(path.join(source, 'frames/hero_zhaiyi_down_idle.png'), '-trim', '+repage',
    '-resize', '142x180', '-background', 'none', '-gravity', 'center', '-extent', '142x180', '-strip', portrait);
register('zhaiyi_portrait', portrait, path.join(source, 'masters/down.png'), 142, 180, { x: 0, y: 0 }, 'ui');
fs.writeFileSync(recipeFile, JSON.stringify(recipe, null, 2) + '\n');
fs.writeFileSync(path.join(work, 'frame-measurements.json'), JSON.stringify(measurements, null, 2) + '\n');
