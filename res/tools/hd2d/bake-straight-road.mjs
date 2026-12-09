import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const folder = 'source/rendered2d/production/terrain/spring-village/';
const source = name => folder + name + '.png';
const master = source('spring-terraces-master');
const base = source('straight-road-shoulders');
const surface = source('straight-road-shoulders-extended');
const yardCleanup = source('yard-grass-cleanup');
const magick = process.env.VILLAGE_MAGICK || '/opt/homebrew/bin/magick';
const run = (args, input) => execFileSync(magick, args, { cwd: root, input, maxBuffer: 24 * 1024 * 1024 });

// 城墙脚线与两段主图的长度来自已发布画布。延展区直接采原稿的上下草木与地表。
const width = 1072, height = 2001, north = 208, wall = 1157, south = 1675;
const inputWidth = 918, inputHeight = 1714;
if (run([master, '-format', '%wx%h', 'info:']).toString() !== `${inputWidth}x${inputHeight}`)
    throw new Error('春日地表原稿尺寸与配准不符');
const mappedRows = [[0, 0], [north, 137], [wall, 1006], [south, 1497], [height - 1, inputHeight - 1]];
// 原稿土路在上段有透视。先配准到逻辑路缘，由昼夜共用的运行投影再统一做近大远小。
const roadLeft = width * 247 / 720, roadRight = width * 473 / 720;
const controls = [
    [0, 378, 525], [90, 364, 516], [137, 365, 532], [170, 370, 547], [250, 338, 547],
    [335, 343, 554], [420, 345, 570], [500, 324, 579], [585, 303, 580], [665, 313, 595],
    [750, 288, 593], [830, 276, 615], [905, 279, 611], [950, 294, 600], [975, 310, 600],
    [1015, inputWidth * 247 / 720, inputWidth * 473 / 720],
];

const mix = (a, b, t) => a + (b - a) * t;
function sample(rows, value, column) {
    const next = rows.findIndex(([coordinate]) => coordinate > value);
    if (next < 0) return rows.at(-1)[column];
    const from = rows[next - 1], to = rows[next];
    return mix(from[column], to[column], (value - from[0]) / (to[0] - from[0]));
}
const input = run([master, '-alpha', 'off', '-depth', '8', 'rgb:-']);
const pixels = Buffer.alloc(width * height * 3);
for (let y = 0; y < height; y++) {
    const v = sample(mappedRows, y, 1), y0 = Math.floor(v), y1 = Math.min(inputHeight - 1, y0 + 1);
    const westernEdge = sample(controls, v, 1), easternEdge = sample(controls, v, 2);
    for (let x = 0; x < width; x++) {
        const u = x < roadLeft ? mix(0, westernEdge, x / roadLeft) :
            x < roadRight ? mix(westernEdge, easternEdge, (x - roadLeft) / (roadRight - roadLeft)) :
                mix(easternEdge, inputWidth - 1, (x - roadRight) / (width - 1 - roadRight));
        const x0 = Math.floor(u), x1 = Math.min(inputWidth - 1, x0 + 1), out = (y * width + x) * 3;
        for (let channel = 0; channel < 3; channel++) {
            const top = mix(input[(y0 * inputWidth + x0) * 3 + channel], input[(y0 * inputWidth + x1) * 3 + channel], u - x0);
            const bottom = mix(input[(y1 * inputWidth + x0) * 3 + channel], input[(y1 * inputWidth + x1) * 3 + channel], u - x0);
            pixels[out + channel] = Math.round(mix(top, bottom, v - y0));
        }
    }
}
const save = (name, rows, data) => run(['-size', `${width}x${rows}`, '-depth', '8', 'rgb:-', '-strip', 'PNG24:' + name], data);
// 按配准画布修补屋脚草地和厂房右侧的花枝原位。补片延伸到右侧枝叶末端，左侧边景、踏石和城墙以北仍取原稿。
const yardTop = 1260, yardHeight = 488;
const yard = run([yardCleanup, '-depth', '8', 'rgba:-']);
if (yard.length !== width * yardHeight * 4) throw new Error('屋脚草地修补层尺寸与底图不符');
for (let i = 0; i < yard.length; i += 4) {
    if (!yard[i + 3]) continue;
    const pixel = (yardTop * width + i / 4) * 3, opacity = yard[i + 3] / 255;
    for (let c = 0; c < 3; c++) pixels[pixel + c] = Math.round(mix(pixels[pixel + c], yard[i + c], opacity));
}
save(base, south - north, pixels.subarray(north * width * 3, south * width * 3));
save(surface, height, pixels);

const recipeFile = path.join(root, 'source/asset_recipe.json');
const recipe = JSON.parse(fs.readFileSync(recipeFile, 'utf8'));
const terrain = recipe.assets.find(asset => asset.id === 'map_scene_straight_road_v1');
const hash = name => createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex');
const sourceHash = hash(surface);
terrain.provenance = { source: surface, sourceHash, outputHash: sourceHash,
    renderer: 'tools/hd2d/bake-straight-road.mjs', base, master, masterHash: hash(master), tool: 'OpenAI ImageGen',
    yardCleanup, yardCleanupHash: hash(yardCleanup), yardTop,
    usage: '春日地表按路缘和墙脚配准，屋脚花草拆为独立散件并补回草地' };
fs.writeFileSync(recipeFile, JSON.stringify(recipe, null, 2) + '\n');
