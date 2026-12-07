import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const map = fileURLToPath(new URL('../../source/rendered2d/production/terrain/spring-village/', import.meta.url));
const source = name => path.join(map, name + '.png');
const magick = process.env.VILLAGE_MAGICK || '/opt/homebrew/bin/magick';
const width = 1072, height = 1467, north = 208, south = 326;
const run = (args, input) => execFileSync(magick, args, { input, maxBuffer: 24 * 1024 * 1024 });

// 城墙内四棵树的修图从母画布第 940 行起，只用蒙版覆盖贴近房屋的左右边缘。
const villageTop = 940, villageHeight = height - villageTop;
const base = source('straight-road-shoulders');
const villageGround = run([base, '(', base, '-crop', `${width}x${villageHeight}+0+${villageTop}`, '+repage',
    '(', source('village-edges-no-trees-master'), '-filter', 'Lanczos', '-resize', `${width}x${villageHeight}!`, ')',
    source('village-house-tree-mask'), '-compose', 'Over', '-composite', ')', '-geometry', `+0+${villageTop}`,
    '-compose', 'Over', '-composite', '-strip', 'PNG24:-']);

// 在共用母画布内给碎石安排由远到近的尺寸、间距与对比。只在墙外落笔，延展带和村内踏石沿用原画。
const pebbleCells = ['286x86+222+339', '320x120+917+309', '336x115+1625+323'];
// 每项为裁片、左上坐标、成图宽度及透明度。坐标相对 1072×1467 无延展母图。
const roadDetails = [
    [0, 457, 70, 17, .55], [0, 613, 112, 20, .59], [0, 403, 165, 22, .62],
    [0, 618, 318, 23, .65], [1, 402, 379, 28, .68], [1, 625, 447, 31, .71],
    [1, 479, 515, 28, .69], [1, 396, 589, 33, .74],
    [2, 628, 684, 41, .79], [2, 405, 784, 46, .85], [2, 570, 888, 55, .92],
];
const overlays = roadDetails.flatMap(([cel, x, y, size, opacity]) => [
    '(', source('road-depth-pebbles'), '-crop', pebbleCells[cel], '+repage', '-filter', 'Lanczos', '-resize', `${size}x`,
    '-channel', 'A', '-evaluate', 'multiply', String(opacity), '+channel', ')',
    '-geometry', `+${x}+${y}`, '-composite',
]);
// 友谊路牌作为正立装饰绘制，路面按同一张无文字、无路牌的底图延展。
const pixels = run(['png:-', ...overlays, '-alpha', 'off', '-depth', '8', 'rgb:-'], villageGround);
const rowBytes = width * 3;
if (pixels.length !== rowBytes * height) throw new Error('直道路肩母图尺寸不符');

// 延展带由地表边缘的颜色过渡生成。交界行保持逐像素一致，向屏幕边缘淡去草叶等轮廓。
function margin(row, rows, startsAtSeam) {
    const soft = run(['-size', `${width}x1`, '-depth', '8', 'rgb:-', '-blur', '0x24', '-depth', '8', 'rgb:-'], row);
    const cap = Buffer.alloc(rows * rowBytes);
    for (let y = 0; y < rows; y++) {
        const distance = startsAtSeam ? y : rows - y - 1;
        const detail = Math.max(0, 1 - distance / 24) ** 2;
        for (let i = 0; i < rowBytes; i++) cap[y * rowBytes + i] = Math.round(soft[i] + (row[i] - soft[i]) * detail);
    }
    return cap;
}
const surface = Buffer.concat([margin(pixels.subarray(0, rowBytes), north, false), pixels,
    margin(pixels.subarray(-rowBytes), south, true)]);
run(['-size', `${width}x${north + height + south}`, '-depth', '8', 'rgb:-', '-strip',
    'PNG24:' + source('straight-road-shoulders-extended')], surface);
