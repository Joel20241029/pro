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
// 原画在 4 倍画布上完成脚底配准。九格依次为待机、四格步行、四格下砸。
const masterScale = 4;
const masterCell = { w: canvas.w * masterScale, h: canvas.h * masterScale };
// 正背水平方向用头部中线配准。起停帧保留同侧承重脚，待机以修正后的走路头身轮廓定稿。
const passingMaster = path.join(source, 'masters/vertical-passing.png');
const standingMaster = path.join(source, 'masters/vertical-standing.png');
const revisedCels = {
    hero_zhaiyi_down_walk_1: { master: passingMaster, crop: [205, 94, 234, 397], height: 98, offset: [69, 41] },
    hero_zhaiyi_down_walk_3: { master: passingMaster, crop: [811, 94, 236, 397], height: 98, offset: [69, 41] },
    hero_zhaiyi_up_walk_1: { master: passingMaster, crop: [214, 710, 243, 406], height: 99, offset: [73, 40] },
    hero_zhaiyi_up_walk_3: { master: passingMaster, crop: [821, 710, 242, 405], height: 99, offset: [73, 40] },
    hero_zhaiyi_down_idle: { master: standingMaster, crop: [397, 110, 289, 480], height: 102, offset: [69, 40] },
    hero_zhaiyi_up_idle: { master: standingMaster, crop: [1477, 109, 295, 480], height: 102, offset: [69, 40] },
};
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const recipeFile = path.join(res, 'source/asset_recipe.json');
const recipe = JSON.parse(fs.readFileSync(recipeFile, 'utf8'));
const assets = [], animations = [];
const measurements = [];

function register(id, file, master, w, h, foot, category = 'characters') {
    const rect = { x: 0, y: 0, w, h };
    assets.push({
        id, label: id, category, categoryLabel: '暴露者翟毅',
        path: `runtime/${category === 'ui' ? 'ui/icons' : 'characters'}/${id}.png`,
        width: w, height: h, pivot: foot, sourceSheet: path.relative(res, file),
        sourceRect: rect, sourceCropWithinCell: rect, nineSlice: null, mapping: 'zhaiyi', animation: null,
        fitPadding: 0, resizeMode: 'stretch', sampling: 'Lanczos', runtime: true, usage: '翟毅四向完整动作和肖像', bundle: 'base',
        provenance: { sourceHash: hash(file), outputHash: hash(file), fullCanvas: true,
            master: path.relative(res, master), masterHash: hash(master) },
        ...(id.endsWith('_attack_2') ? { groundContact: pivot } : {})
    });
}

function exportSheet(master, cells) {
    const [sheetWidth, sheetHeight] = run(master, '-format', '%w %h', 'info:').split(' ').map(Number);
    const { w, h } = masterCell;
    if (sheetWidth !== w * 3 || sheetHeight !== h * 3)
        throw new Error('翟毅原画九格画布不符：' + master);
    for (const [index, id] of cells) {
        const left = (index % 3) * w, top = Math.floor(index / 3) * h;
        const out = path.join(source, 'frames', id + '.png');
        const revised = revisedCels[id];
        if (revised) {
            const [x, y, cw, ch] = revised.crop, [dx, dy] = revised.offset;
            const masterRect = { x, y, w: cw, h: ch };
            run('-size', `${canvas.w}x${canvas.h}`, 'canvas:none',
                '(', revised.master, '-crop', `${cw}x${ch}+${x}+${y}`, '+repage', '-filter', 'Lanczos',
                '-resize', `x${revised.height}`, ')', '-geometry', `+${dx}+${dy}`, '-composite', '-strip', out);
            register(id, out, revised.master, canvas.w, canvas.h, pivot);
            Object.assign(assets.at(-1).provenance, { masterRect, registration: { x: dx, y: dy, height: revised.height },
                tool: 'OpenAI ImageGen' });
            measurements.push({ id, masterRect, pivot });
        } else {
            run(master, '-crop', `${w}x${h}+${left}+${top}`, '+repage', '-filter', 'Lanczos',
                '-resize', `${canvas.w}x${canvas.h}!`, '-strip', out);
            measurements.push({ id, cell: index + 1, masterRect: { x: left, y: top, w, h }, pivot });
            register(id, out, master, canvas.w, canvas.h, pivot);
        }
    }
}

const masterFor = direction => path.join(source, 'masters', direction + '-short-cloth.png');
for (const direction of ['down', 'right', 'up']) {
    const root = 'hero_zhaiyi_' + direction;
    const idle = root + '_idle';
    const walk = Array.from({ length: 4 }, (_, i) => root + '_walk_' + i);
    const attack = Array.from({ length: 4 }, (_, i) => root + '_attack_' + i);
    exportSheet(masterFor(direction), [idle, ...walk, ...attack].map((id, index) => [index, id]));
    for (const [action, frameIds, fps, loop, restFrame] of [
        ['walk', walk, 4, true, idle], ['attack', attack, 5, false, attack[0]]
    ]) animations.push({
        id: root + '_' + action, frameIds, fps, frameCount: frameIds.length, loop, restFrame,
        category: 'characters', mapping: 'zhaiyi', canvas, pivot,
        trimPolicy: 'atlas_trim_restore_source_canvas', clock: loop ? 'presentation' : 'battle',
        ...(loop ? { stridePixels: 42 } : { contactFrame: 2 })
    });
}
const portrait = path.join(source, 'frames/zhaiyi_portrait.png');
const front = path.join(work, 'zhaiyi-front-high.png'), frontMaster = masterFor('down');
run(frontMaster, '-crop', `${masterCell.w}x${masterCell.h}+0+0`, '+repage', '-trim', '+repage', front);
run(front, '-resize', '142x180', '-background', 'none', '-gravity', 'center', '-extent', '142x180', '-strip', portrait);
register('zhaiyi_portrait', portrait, frontMaster, 142, 180, { x: 0, y: 0 }, 'ui');

const full = recipe.assets.find(asset => asset.id === 'portrait_hero_zhaiyi_full');
if (!full) throw new Error('缺少翟毅高清立绘配方');
const fullSource = path.join(res, full.sourceSheet), fullRect = { x: 0, y: 0, w: full.width, h: full.height };
const fullSize = `${full.width}x${full.height}`;
run(front, '-resize', fullSize, '-background', 'none', '-gravity', 'south', '-extent', fullSize, '-strip', fullSource);
full.sourceRect = full.sourceCropWithinCell = fullRect;
Object.assign(full.provenance, { sourceHash: hash(fullSource), outputHash: hash(fullSource),
    master: path.relative(res, frontMaster), masterHash: hash(frontMaster),
    masterRect: { x: 0, y: 0, ...masterCell } });
// 原有的角色配方集中登记，原地更新以保持其他资源的顺序。
for (const [registry, replacement] of [[recipe.assets, assets], [recipe.animations.animations, animations]]) {
    const start = registry.findIndex(entry => entry.mapping === 'zhaiyi');
    const count = registry.filter(entry => entry.mapping === 'zhaiyi').length;
    if (start < 0 || !registry.slice(start, start + count).every(entry => entry.mapping === 'zhaiyi'))
        throw new Error('翟毅配方需要连续登记');
    registry.splice(start, count, ...replacement);
}
fs.writeFileSync(recipeFile, JSON.stringify(recipe, null, 2) + '\n');
fs.writeFileSync(path.join(work, 'frame-measurements.json'), JSON.stringify(measurements, null, 2) + '\n');
