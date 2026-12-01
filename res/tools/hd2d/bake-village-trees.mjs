import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const production = fileURLToPath(new URL('../../source/rendered2d/production/', import.meta.url));
const map = path.join(production, 'terrain/spring-village');
const layer = id => path.join(production, 'cartoon-v1/frames', id + '.png');
const [input = path.join(map, 'aligned.png'), output = path.join(map, 'aligned-with-village-trees.png')] = process.argv.slice(2);
const magick = process.env.VILLAGE_MAGICK || '/opt/homebrew/bin/magick';
const run = args => execFileSync(magick, args, { maxBuffer: 64 * 1024 * 1024 });

// 保留原五处树根。x、y 为地图参考格；装饰的比例为原散件画布内的相对坐标。
const trees = [
    [38, 836, 84, 'oak', [['deco_blossom_ivory', .55, .28, .12, .78]]],
    [697, 901, 88, 'pine', []],
    [30, 938, 88, 'pine', []],
    [684, 1023, 86, 'oak', [['deco_pear_pair', .25, .33, .12, .8]]],
    [79, 1026, 90, 'oak', [['deco_apple_pair', .22, .37, .14, .85], ['deco_apple_pair', .59, .24, .12, .8]]]
];
const [width, height] = run(['identify', '-format', '%w %h', input]).toString().split(' ').map(Number);
const wallRow = 914;
const designWidth = 720, villageFoot = 830, villageSpan = 208;
// 权衡原散件比例与地图在常规屏的真实投影。底图随屏幕纵向拉伸，脚点仍与地图共用定位。
const mapYScale = 1.42, treePivot = 240 / 256;
const floor = y => wallRow + (y - villageFoot) / villageSpan * (height - wallRow);
const horizontal = width / designWidth;
const geometry = (x, y) => [x, y].map(n => { const p = Math.round(n); return p >= 0 ? '+' + p : String(p); }).join('');
const args = [input];
function overlay(id, x, bitmapY, size, opacity = 1) {
    args.push('(', layer(id), '-filter', 'Lanczos', '-resize',
        `${Math.round(size * horizontal)}x${Math.round(size * mapYScale)}!`);
    if (opacity !== 1) args.push('-channel', 'A', '-evaluate', 'multiply', String(opacity), '+channel');
    args.push(')', '-geometry', geometry(x * horizontal, bitmapY), '-compose', 'over', '-composite');
}
for (const [x, y, size] of trees) {
    const shadow = size * .88;
    overlay('shadow_tree', x - shadow * .5 + 4, floor(y) + (3 - shadow * .74) * mapYScale, shadow, .36);
}
for (const [x, y, size, form, details] of trees) {
    const left = x - size * .5, top = floor(y) - size * treePivot * mapYScale;
    overlay('deco_tree_' + form, left, top, size);
    for (const [id, dx, dy, scale, opacity] of details)
        overlay(id, left + size * dx, top + size * dy * mapYScale, size * scale, opacity);
}
run([...args, '-alpha', 'off', 'PNG24:' + output]);
