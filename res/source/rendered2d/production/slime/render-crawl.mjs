import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const magick = process.env.VILLAGE_MAGICK || '/opt/homebrew/bin/magick';
const directory = new URL('./', import.meta.url);
const file = name => fileURLToPath(new URL(name, directory));
const sourceWidth = 768;
const sourceHeight = 512;
const source = execFileSync(magick, [file('master.png'), '-resize', '768x512!', '-depth', '8', 'rgba:-'], {
    maxBuffer: sourceWidth * sourceHeight * 5,
});
let left = sourceWidth, right = 0, top = sourceHeight, bottom = 0;
for (let y = 0; y < sourceHeight; y++) {
    for (let x = 0; x < sourceWidth; x++) {
        if (source[(y * sourceWidth + x) * 4 + 3] < 128) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
    }
}
if (left >= right || top >= bottom) throw new Error('史莱姆母版缺少可见主体');

// 从已审核的 GIF 取六个动作节点。去掉预览的平移，普通与巨型共用 200 像素画布，脚点 (100, 175)，步幅比例沿用旧帧。
const poses = [
    [0.00, 1.00, 1.00, -3],
    [0.17, 1.14, 0.82, -15],
    [0.32, 1.08, 0.90, -9],
    [0.46, 0.94, 1.11, 9],
    [0.59, 1.11, 0.89, 12],
    [0.76, 0.99, 1.03, 2],
];
const canvas = 300;
const footX = canvas * .5;
const footY = canvas * .875;
const bodyFraction = .77;
const bodyWidth = canvas * .76;
const spriteWidth = right - left;
const spriteHeight = bottom - top;
const restHeight = bodyWidth * spriteHeight / spriteWidth;
const tau = Math.PI * 2;

for (const [frame, [phase, wide, tall, shear]] of poses.entries()) {
    const pixels = Buffer.alloc(canvas * canvas * 4);
    const bodyHeight = restHeight * bodyFraction * tall;
    const sprigHeight = restHeight * (1 - bodyFraction) * (1 + .1 * Math.sin(tau * (phase - .27)));
    for (let y = 0; y < canvas; y++) {
        const aboveGround = footY - y;
        const upper = aboveGround / bodyHeight;
        const sprig = Math.max(0, (aboveGround - bodyHeight) / sprigHeight);
        const sourceY = upper <= 1 ? bottom - upper * spriteHeight * bodyFraction
            : bottom - spriteHeight * (bodyFraction + sprig * (1 - bodyFraction));
        if (sourceY < 1 || sourceY >= sourceHeight - 1) continue;
        const heightRatio = Math.max(0, Math.min(1, upper));
        const crown = Math.sin(tau * (phase - .14)) * (bodyWidth * 10 / 344) * sprig * sprig;
        const shift = heightRatio * shear * bodyWidth / 344 + crown;
        const rowWidth = bodyWidth * (wide + Math.sin(Math.PI * heightRatio) * .065 * Math.sin(tau * (phase - .09)));
        const sy = Math.floor(sourceY), uy = sourceY - sy;
        for (let x = 0; x < canvas; x++) {
            const sourceX = left + ((x - footX - shift) / rowWidth + .5) * spriteWidth;
            if (sourceX < 1 || sourceX >= sourceWidth - 1) continue;
            const sx = Math.floor(sourceX), ux = sourceX - sx;
            const a = (sy * sourceWidth + sx) * 4, b = a + sourceWidth * 4;
            const aa = (1 - ux) * (1 - uy) * source[a + 3], ab = ux * (1 - uy) * source[a + 7];
            const ba = (1 - ux) * uy * source[b + 3], bb = ux * uy * source[b + 7];
            const alpha = aa + ab + ba + bb;
            if (alpha < 1) continue;
            const out = (y * canvas + x) * 4;
            for (let c = 0; c < 3; c++) {
                pixels[out + c] = Math.round((aa * source[a + c] + ab * source[a + 4 + c] + ba * source[b + c] + bb * source[b + 4 + c]) / alpha);
            }
            pixels[out + 3] = Math.round(alpha);
        }
    }
    const name = 'enemy_slime_walk_' + String(frame).padStart(2, '0') + '.png';
    execFileSync(magick, ['-size', `${canvas}x${canvas}`, '-depth', '8', 'rgba:-',
        '-filter', 'Mitchell', '-resize', '200x200!', '-strip', 'PNG32:' + file(name)], { input: pixels });
}
