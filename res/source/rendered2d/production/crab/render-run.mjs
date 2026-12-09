import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const magick = process.env.VILLAGE_MAGICK || '/opt/homebrew/bin/magick';
const file = name => fileURLToPath(new URL(name, import.meta.url));
const artworkWidth = 1774, artworkHeight = 887;
const sourceWidth = 887, sourceHeight = 444;
const source = execFileSync(magick, [file('master.png'), '-resize', sourceWidth + 'x' + sourceHeight + '!', '-depth', '8', 'rgba:-'],
    {maxBuffer: sourceWidth * sourceHeight * 5});

// The six approved preview poses, sampled on a 3× canvas before export.
// The old runner anchor is (48, 82) in 96 layout units. Preserve it for every frame.
const canvas = 300, frameCount = 6;
const footX = canvas / 2, footY = canvas * 82 / 96;
const scale = .058 * 3, anchorX = 887, anchorY = 812;
const tau = 2 * Math.PI;
const footPoints = [
    {x: 230, y: 461, radiusX: 95, radiusY: 73, order: 0, side: -1, reach: .73},
    {x: 214, y: 666, radiusX: 109, radiusY: 105, order: 1, side: -1, reach: 1},
    {x: 394, y: 778, radiusX: 109, radiusY: 116, order: 0, side: -1, reach: 1},
    {x: 1543, y: 461, radiusX: 95, radiusY: 73, order: 1, side: 1, reach: .73},
    {x: 1555, y: 666, radiusX: 109, radiusY: 105, order: 0, side: 1, reach: 1},
    {x: 1376, y: 778, radiusX: 109, radiusY: 116, order: 1, side: 1, reach: 1},
];
const pincers = [
    {x: 674, y: 697, radiusX: 123, radiusY: 82, side: -1},
    {x: 1100, y: 697, radiusX: 123, radiusY: 82, side: 1},
];
const joints = [...footPoints, ...pincers];

for (let frame = 0; frame < frameCount; frame++) {
    const phase = frame * tau / frameCount;
    const bounce = 6 * Math.cos(2 * phase - .35);
    const shifts = joints.map((joint, i) => {
        const isFoot = i < footPoints.length;
        const swing = phase + Math.PI * (isFoot ? joint.order : Number(joint.side > 0));
        if (!isFoot) return {dx: joint.side * 4 * Math.sin(swing), dy: 13 * Math.sin(swing)};
        const up = Math.max(0, Math.sin(swing)), frontBack = Math.cos(swing);
        return {dx: joint.side * joint.reach * (8 * frontBack - 11 * up),
            dy: joint.reach * (20 * frontBack - 51 * up * up)};
    });
    const pixels = Buffer.alloc(canvas * canvas * 4);
    for (let y = 0; y < canvas; y++) {
        for (let x = 0; x < canvas; x++) {
            const px = (x - footX) / scale + anchorX, py = (y - footY) / scale + anchorY;
            let sx = px, sy = py - bounce;
            for (const [i, joint] of joints.entries()) {
                const dx = (px - joint.x) / joint.radiusX, dy = (py - joint.y) / joint.radiusY;
                const influence = Math.exp(-1.24 * (dx * dx + dy * dy));
                sx -= shifts[i].dx * influence;
                sy -= shifts[i].dy * influence;
            }
            sx *= sourceWidth / artworkWidth; sy *= sourceHeight / artworkHeight;
            if (sx < 0 || sy < 0 || sx >= sourceWidth - 1 || sy >= sourceHeight - 1) continue;
            const ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
            const a = 4 * (iy * sourceWidth + ix), b = a + 4 * sourceWidth;
            const aa = (1 - fx) * (1 - fy) * source[a + 3], ab = fx * (1 - fy) * source[a + 7];
            const ba = (1 - fx) * fy * source[b + 3], bb = fx * fy * source[b + 7];
            const alpha = aa + ab + ba + bb;
            if (alpha < 1) continue;
            const out = 4 * (y * canvas + x);
            for (let color = 0; color < 3; color++) {
                pixels[out + color] = Math.round((aa * source[a + color] + ab * source[a + 4 + color] +
                    ba * source[b + color] + bb * source[b + 4 + color]) / alpha);
            }
            pixels[out + 3] = Math.round(alpha);
        }
    }
    const name = 'enemy_crab_walk_' + String(frame).padStart(2, '0') + '.png';
    execFileSync(magick, ['-size', canvas + 'x' + canvas, '-depth', '8', 'rgba:-',
        '-filter', 'Mitchell', '-resize', '100x100!', '-strip', 'PNG32:' + file(name)], {input: pixels});
}
