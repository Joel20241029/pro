import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { enemyMotionProfiles } from '../../enemy-layouts.mjs';

const file = name => fileURLToPath(new URL(name, import.meta.url));
const magick = (args) => execFileSync(process.env.VILLAGE_MAGICK || 'magick', args, { maxBuffer: 12 * 1024 * 1024 });
const signed = n => n < 0 ? String(n) : `+${n}`;
const numbered = (prefix, count) => Array.from({ length: count }, (_, i) => `${prefix}_${String(i).padStart(2, '0')}`);
const tracks = [
    // One scale per sequence and measured face centers. The lowest planted shoe sets the shared axis.
    { source: 'walk-strip.png', columns: 3, kind: 'enemy_chief', canvas: 192, height: 158,
        centers: [285, 264, 247, 285, 263, 247], frames: numbered('enemy_nanlou_walk', 6) },
    { source: 'boss-throw-sheet.png', columns: 3, kind: 'enemy_chief', canvas: 192, height: 158,
        centers: [257, 258, 257, 257, 258, 257], frames: ['idle', 'open', 'grab', 'windup', 'release', 'recover'].map(n => 'enemy_nanlou_' + n) },
    // The rabbit sheet has a translucent studio wash. Preserve its silhouette while removing the wash around the ears and feet.
    { source: 'rabbit-sheet.png', columns: 4, kind: 'enemy_button_rabbit', canvas: 128, height: 91, alphaFloor: 76,
        frames: ['hold', 'flight', 'land', 'bounce'].map(n => 'enemy_rabbit_' + n).concat(numbered('enemy_rabbit_run', 4)) }
];

for (const track of tracks) {
    const image = file(track.source);
    const [w, h] = magick(['identify', '-format', '%w %h', image]).toString().split(' ').map(Number);
    const alpha = magick([image, '-alpha', 'extract', '-depth', '8', 'gray:-']);
    const boxes = track.frames.map((frame, index) => {
        const col = index % track.columns, row = Math.floor(index / track.columns);
        const x = Math.round(col * w / track.columns), y = Math.round(row * h / 2);
        const width = Math.round((col + 1) * w / track.columns) - x, height = Math.round((row + 1) * h / 2) - y;
        let left = width, right = -1, top = height, bottom = -1;
        for (let py = 0; py < height; py++) for (let px = 0; px < width; px++) {
            if (alpha[(y + py) * w + x + px] <= 194) continue;
            left = Math.min(left, px); right = Math.max(right, px); top = Math.min(top, py); bottom = Math.max(bottom, py);
        }
        if (bottom < 0) throw new Error(`空帧：${frame}`);
        return { x, y, width, height, top, bottom, center: track.centers?.[index] ?? (left + right) / 2 };
    });
    const scale = track.height / (boxes[0].bottom - boxes[0].top + 1);
    const foot = track.canvas * enemyMotionProfiles[track.kind].foot / 96;
    for (const [i, box] of boxes.entries()) {
        const { x, y, width, height, center, bottom } = box;
        const dx = Math.round(track.canvas / 2 - center * scale), dy = Math.round(foot - bottom * scale);
        magick(['-size', `${track.canvas}x${track.canvas}`, 'xc:none', '(', image, '-crop', `${width}x${height}+${x}+${y}`, '+repage',
            '-channel', 'A', '-level', `${track.alphaFloor ?? 45}%,100%`, '+channel', '-filter', 'Lanczos', '-resize', `${scale * 100}%`, ')',
            '-geometry', signed(dx) + signed(dy), '-compose', 'Over', '-composite', '-depth', '8', '-strip', `PNG32:${file(track.frames[i] + '.png')}`]);
    }
}
