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
// 第五版审定整帧，行走和下砸同向共用一张母图。格位、脚点与播放秒数随制作工程保存。
const { canvas, pivot, directions, attack, tool } = JSON.parse(fs.readFileSync(path.join(source, 'registration.json'), 'utf8'));
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const recipeFile = path.join(res, 'source/asset_recipe.json');
const recipe = JSON.parse(fs.readFileSync(recipeFile, 'utf8'));
const assets = [], animations = [];
const measurements = [];

function register(id, file, master, cel, w, h, foot, category = 'characters') {
    const rect = { x: 0, y: 0, w, h };
    assets.push({
        id, label: id, category, categoryLabel: '暴露者翟毅',
        path: `runtime/${category === 'ui' ? 'ui/icons' : 'characters'}/${id}.png`,
        width: w, height: h, pivot: foot, sourceSheet: path.relative(res, file),
        sourceRect: rect, sourceCropWithinCell: rect, nineSlice: null, mapping: 'zhaiyi', animation: null,
        fitPadding: 0, resizeMode: 'stretch', sampling: 'Lanczos', runtime: true, usage: '翟毅四向完整动作和肖像', bundle: 'base',
        provenance: { sourceHash: hash(file), outputHash: hash(file), fullCanvas: true,
            master: path.relative(res, master), masterHash: hash(master), tool, cell: cel.cell, masterRect: cel.masterRect,
            ...(category === 'characters' ? { registration: cel.registration } : {}) },
        ...(category === 'characters' ? { groundContact: pivot } : {})
    });
}

const geometry = ({ w, h, x, y }) => `${w}x${h}+${x}+${y}`;
for (const [direction, sheet] of Object.entries(directions)) {
    const master = path.join(source, sheet.master);
    const root = 'hero_zhaiyi_' + direction, idle = root + '_idle';
    const walk = sheet.frames.filter(cel => cel.id.startsWith(root + '_walk_')).map(cel => cel.id);
    const slam = sheet.frames.filter(cel => cel.id.startsWith(root + '_attack_')).map(cel => cel.id);
    if (walk.length !== 6 || slam.length !== attack.startSeconds.length || sheet.idleFrom !== slam.at(-1))
        throw new Error('翟毅取帧不完整：' + direction);
    for (const cel of sheet.frames) {
        const { id, masterRect, registration: p } = cel;
        const file = path.join(source, 'frames', id + '.png');
        // 复用预览整格的透明边清理与等比注册，不单独移动头、手或脚。
        run('-size', `${canvas.w}x${canvas.h}`, 'canvas:none', '(', master, '-crop', geometry(masterRect),
            '+repage', '-channel', 'A', '-level', '6%,99%', '+channel', '-filter', 'Lanczos',
            '-resize', `${p.width}x${p.height}`, ')', '-geometry', [p.x, p.y].map(v => v < 0 ? v : '+' + v).join(''),
            '-compose', 'over', '-composite', '-strip', file);
        register(id, file, master, cel, canvas.w, canvas.h, pivot);
        measurements.push({ ...cel, pivot });
        // 村庄与守夜分包分别校验本包帧。待机照用收招末格，避免切包换色或改变脸型。
        if (id === sheet.idleFrom) {
            const held = path.join(source, 'frames', idle + '.png');
            fs.copyFileSync(file, held);
            register(idle, held, master, cel, canvas.w, canvas.h, pivot);
        }
    }
    for (const [action, frameIds, fps, loop, restFrame] of [
        ['walk', walk, walk.length, true, idle], ['attack', slam, slam.length / attack.durationSeconds, false, slam[0]]
    ]) animations.push({
        id: root + '_' + action, frameIds, fps, frameCount: frameIds.length, loop, restFrame,
        category: 'characters', mapping: 'zhaiyi', canvas, pivot,
        trimPolicy: 'atlas_trim_restore_source_canvas', clock: loop ? 'presentation' : 'battle',
        ...(loop ? { stridePixels: 42 } : { contactFrame: attack.contactFrame, frameStartSeconds: attack.startSeconds })
    });
}
const portrait = path.join(source, 'frames/zhaiyi_portrait.png');
const front = path.join(work, 'zhaiyi-front-high.png'), frontMaster = path.join(source, directions.down.master);
const standing = directions.down.frames.find(cel => cel.id === directions.down.idleFrom);
run(frontMaster, '-crop', geometry(standing.masterRect), '+repage', '-channel', 'A', '-level', '6%,99%', '+channel', '-trim', '+repage', front);
run(front, '-resize', '142x180', '-background', 'none', '-gravity', 'center', '-extent', '142x180', '-strip', portrait);
register('zhaiyi_portrait', portrait, frontMaster, standing, 142, 180, { x: 0, y: 0 }, 'ui');

const full = recipe.assets.find(asset => asset.id === 'portrait_hero_zhaiyi_full');
if (!full) throw new Error('缺少翟毅高清立绘配方');
const fullSource = path.join(res, full.sourceSheet), fullRect = { x: 0, y: 0, w: full.width, h: full.height };
const fullSize = `${full.width}x${full.height}`;
run(front, '-resize', fullSize, '-background', 'none', '-gravity', 'south', '-extent', fullSize, '-strip', fullSource);
full.sourceRect = full.sourceCropWithinCell = fullRect;
Object.assign(full.provenance, { sourceHash: hash(fullSource), outputHash: hash(fullSource),
    master: path.relative(res, frontMaster), masterHash: hash(frontMaster),
    tool, cell: standing.cell, masterRect: standing.masterRect });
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
