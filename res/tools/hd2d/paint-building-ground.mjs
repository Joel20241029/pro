import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const magick = process.env.VILLAGE_MAGICK || '/opt/homebrew/bin/magick';
const source = 'source/rendered2d/production/terrain/spring-village/straight-road-shoulders-extended.png';
const destination = 'source/rendered2d/production/terrain/building-ground';
const crop = [420, 402, 230, 110];
const renderer = 'tools/hd2d/paint-building-ground.mjs';
const shapes = [
    { id: 'ground_tower_soil', w: 192, h: 112, edge: 2, offset: 0.4, usage: '空塔位的裸土' },
    { id: 'ground_house_soil', w: 256, h: 112, edge: 2.4, offset: 1.6, usage: '村内房屋门前与墙脚的裸土' }
];

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceHash = hash(fs.readFileSync(path.join(root, source)));
const recipeFile = path.join(root, 'source/asset_recipe.json');
const recipe = JSON.parse(fs.readFileSync(recipeFile, 'utf8'));
fs.mkdirSync(path.join(root, destination), { recursive: true });

for (const { id, w, h, edge, offset, usage } of shapes) {
    // 同一条土路取无物件的路面。略微降低明度和饱和度，像草地上反复踩过的土。
    const texture = execFileSync(magick, [path.join(root, source),
        '-crop', `${crop[2]}x${crop[3]}+${crop[0]}+${crop[1]}`, '+repage',
        '-resize', `${w}x${h}!`, '-alpha', 'off', '-depth', '8', 'rgb:-']);
    const pixels = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = (x - w * .5) / (w * .45);
        const dy = (y - h * .51) / (h * .42);
        const angle = Math.atan2(dy, dx);
        const distance = (Math.abs(dx) ** edge + Math.abs(dy) ** edge) ** (1 / edge);
        // 大起伏打散轮廓，小起伏让周围原有草色穿进土边。透明度顺势降到零。
        const border = 1 + .046 * Math.sin(angle * 5 + offset)
            + .038 * Math.sin(angle * 9 - offset) + .028 * Math.sin(angle * 21 + offset)
            + .019 * Math.sin(angle * 37 - offset);
        const cover = Math.max(0, Math.min(1, (border - distance) / .25));
        const opacity = cover * cover * (3 - 2 * cover);
        if (opacity === 0) continue;
        const rgb = (y * w + x) * 3, rgba = (y * w + x) * 4;
        const shade = 4 * Math.cos(dx * 6 - dy * 3 + offset);
        pixels[rgba] = Math.round(texture[rgb] * .8 + 26 + shade);
        pixels[rgba + 1] = Math.round(texture[rgb + 1] * .8 + 25 + shade);
        pixels[rgba + 2] = Math.round(texture[rgb + 2] * .8 + 23 + shade);
        pixels[rgba + 3] = Math.round(opacity * 247);
    }

    const sourceSheet = `${destination}/${id}.png`;
    const output = path.join(root, sourceSheet);
    execFileSync(magick, ['-size', `${w}x${h}`, '-depth', '8', 'rgba:-', '-strip', 'PNG32:' + output],
        { input: pixels });

    const canvas = { x: 0, y: 0, w, h };
    const asset = {
        id, label: id, category: 'decorations', categoryLabel: 'decorations', path: `runtime/decorations/${id}.png`,
        width: w, height: h, pivot: { x: w / 2, y: h / 2 },
        sourceSheet, sourceRect: canvas, sourceCropWithinCell: canvas,
        nineSlice: null, mapping: '', animation: null, fitPadding: 0, resizeMode: 'stretch', sampling: 'Lanczos',
        runtime: true, usage, bundle: 'buildings',
        provenance: { source, crop, sourceHash, outputHash: hash(fs.readFileSync(output)), renderer }
    };
    const index = recipe.assets.findIndex(entry => entry.id === id);
    if (index === -1) recipe.assets.push(asset);
    else recipe.assets[index] = asset;
}

// 石圈是随已建防塔出现的独立地面帧，保留空塔的原土面。母稿透明留白不计入投影宽度。
const paving = destination + '/tower-paving-master.png';
// 三层裁框来自 1254 方形母稿，排除层间透明余边与零星残像，按外沿投影统一前缘。
const pads = [
    {variant: '', crop: {x: 90, y: 139, w: 1064, h: 208}},
    {variant: '_sprig', crop: {x: 96, y: 525, w: 1064, h: 215}},
    {variant: '_bloom', crop: {x: 75, y: 899, w: 1100, h: 233}}
];
for (const { variant, crop } of pads) {
    const id = 'ground_tower_paving' + variant, sourceSheet = destination + '/' + id + '.png';
    const w = 172, h = 44, rect = { x: 0, y: 0, w, h };
    execFileSync(magick, [paving, '-crop', `${crop.w}x${crop.h}+${crop.x}+${crop.y}`, '+repage', '-resize', `${w}x${h}!`, '-strip', 'PNG32:' + sourceSheet], { cwd: root });
    const stones = { ...recipe.assets.find(a => a.id === 'ground_tower_soil'), id, label: id, path: 'runtime/decorations/' + id + '.png',
        sourceSheet, width: w, height: h, pivot: { x: w / 2, y: h / 2 }, sourceRect: rect, sourceCropWithinCell: rect,
        usage: '已建防塔脚下的单层砂岩铺石', provenance: { source: paving, crop, sourceHash: hash(fs.readFileSync(path.join(root, paving))),
            outputHash: hash(fs.readFileSync(path.join(root, sourceSheet))), renderer, tool: 'OpenAI ImageGen' } };
    const slot = recipe.assets.findIndex(a => a.id === id);
    if (slot === -1) recipe.assets.push(stones);
    else recipe.assets[slot] = stones;
}

fs.writeFileSync(recipeFile, JSON.stringify(recipe, null, 2) + '\n');
