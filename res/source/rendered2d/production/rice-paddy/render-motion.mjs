import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { enemyMotionProfiles } from '../../enemy-layouts.mjs';

const magick = process.env.VILLAGE_MAGICK || 'magick';
const run = (args, input) => execFileSync(magick, args, { input, maxBuffer: 24 * 1024 * 1024 });
const file = name => fileURLToPath(new URL(name, import.meta.url));
const canvas = 100;
// 每种从获批的GIF中精简选帧。width是100画布内的主体参考宽度；全套固定缩放。
// 蛙的rise仅是抬高整帧画面，脚下地影、攻击判定和索敌路径继续沿用原足点。
const sets = {
    frog: { kind: 'enemy_runner', columns: 3, rows: 2, width: 77, indexes: [0, 1, 2, 3, 5], rise: [0, 0, 5, 11, 0] },
    snail: { kind: 'enemy_armored', columns: 2, rows: 2, width: 72, indexes: [0, 1, 2, 3], rise: [0, 0, 0, 0] },
    taro: { kind: 'enemy_boar', columns: 4, rows: 2, width: 80, indexes: [0, 1, 2, 3, 5], rise: [0, 0, 0, 0, 0], windup: 4 },
    // 蒲棒高度约占画布八成，叶尖以同一足点归一；两片叶交替落地，保持母稿的比例。
    cattail: { kind: 'enemy_disruptor', columns: 2, rows: 2, width: 69, indexes: [0, 1, 2, 3], rise: [0, 0, 0, 0] }
};
function getBox(alpha, width, height, set, index) {
    const col = index % set.columns, row = Math.floor(index / set.columns);
    const x0 = Math.round(col * width / set.columns), x1 = Math.round((col + 1) * width / set.columns);
    const y0 = Math.round(row * height / set.rows), y1 = Math.round((row + 1) * height / set.rows);
    let left = x1, right = -1, top = y1, bottom = -1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        if (alpha[y * width + x] < 48) continue;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    if (right < left || bottom < top) throw new Error(`空动作帧：${index}`);
    return { left, right, top, bottom };
}
const selected = process.argv.slice(2);
for (const name of selected.length ? selected : Object.keys(sets)) {
    const set = sets[name];
    if (!set) throw new Error(`未知稻田小怪：${name}`);
    const source = file(`${name}-strip.png`);
    const [width, height] = run(['identify', '-format', '%w %h', source]).toString().split(' ').map(Number);
    const alpha = run([source, '-alpha', 'extract', '-depth', '8', 'gray:-']);
    const boxes = set.indexes.map(index => getBox(alpha, width, height, set, index));
    const widths = boxes.map(box => box.right - box.left + 1).sort((a, b) => a - b);
    const scale = set.width / widths[Math.floor(widths.length / 2)];
    const foot = canvas * enemyMotionProfiles[set.kind].foot / 96;
    for (const [index, box] of boxes.entries()) {
        // 少量源边距保留抗锯齿，共用缩放后只按脚底和中心线配准。
        const padding = 3;
        const x = box.left - padding, y = box.top - padding;
        const w = box.right - x + padding + 1, h = box.bottom - y + padding + 1;
        const sprite = run([source, '-crop', `${w}x${h}+${x}+${y}`, '+repage', '-channel', 'A', '-level', '4%,100%', '+channel',
            '-filter', 'Lanczos', '-resize', `${scale * 100}%`, '-depth', '8', 'PNG32:-']);
        const atX = Math.round((canvas - w * scale) / 2);
        const atY = Math.round(foot - set.rise[index] - (box.bottom - y + 1) * scale);
        const phase = index === set.windup ? 'windup_00' : `walk_${String(index).padStart(2, '0')}`;
        run(['-size', `${canvas}x${canvas}`, 'xc:none', 'png:-', '-geometry', `+${atX}+${atY}`, '-compose', 'Over', '-composite',
            '-depth', '8', '-strip', `PNG32:${file(`enemy_${name}_${phase}.png`)}`], sprite);
    }
}
