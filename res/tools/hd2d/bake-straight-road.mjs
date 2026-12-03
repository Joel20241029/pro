import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const map = fileURLToPath(new URL('../../source/rendered2d/production/terrain/spring-village/', import.meta.url));
const source = name => path.join(map, name + '.png');
const magick = process.env.VILLAGE_MAGICK || '/opt/homebrew/bin/magick';
const width = 1072, height = 1467, north = 208, south = 326;
const run = (args, input) => execFileSync(magick, args, { input, maxBuffer: 24 * 1024 * 1024 });

// 木牌和落影置于同一图层组，给四号塔的旗布和两行标签留空。
const pixels = run([source('straight-road-shoulders'),
    '(', '-size', '124x26', 'canvas:none', '-fill', 'rgba(70,91,24,0.40)',
    '-draw', 'ellipse 63,13 38,7 0,360', '-channel', 'A', '-blur', '0x2', '+channel', ')',
    '-geometry', '+918+478', '-compose', 'over', '-composite',
    '(', source('friendship-road-sign-master'), '-filter', 'Lanczos', '-resize', '112x98', ')',
    '-geometry', '+921+402', '-compose', 'over', '-composite', '-alpha', 'off', '-depth', '8', 'rgb:-']);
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
    'PNG24:' + source('straight-road-shoulders-with-sign')], surface);
