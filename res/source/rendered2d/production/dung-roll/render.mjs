// 正面原画沿赤道镜像到背面，球体向上滚动时保持左上光源固定。
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL(".", import.meta.url));
const magick = process.env.VILLAGE_MAGICK || "/opt/homebrew/bin/magick";
const sourceSide = 512;
const data = execFileSync(magick, ["ball.png", "-depth", "8", "rgba:-"], { cwd, maxBuffer: 2048 ** 2 });
// 小样的四帧等角采样。偏移 0.28 帧使叶片避开两半球的交界。
const frames = 4, side = 220;
const clamp = value => Math.max(0, Math.min(1, value));
const outline = [49, 22, 10];
for (let frame = 0; frame < frames; frame++) {
    const pixels = new Uint8ClampedArray(side * side * 4);
    const angle = 2 * Math.PI * (frame + .28) / frames;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
        const u = (x + .5 - side / 2) / (side * .481), v = (y + .5 - side / 2) / (side * .481);
        const radius = Math.hypot(u, v), a = Math.atan2(v, u);
        // 保留滚动时不规则的轮廓以及一圈深色描边。
        const edge = 1 + .011 * Math.cos(a * 11 - angle * 2) + .009 * Math.cos(a * 16 + angle * 3) + .009 * Math.sin(7 * a - angle);
        if (radius > edge + .008) continue;
        const z = Math.sqrt(Math.max(0, 1 - radius * radius));
        const sy = v * cos + z * sin, sz = z * cos - v * sin;
        const h = Math.sqrt(Math.max(.001, 1 - u * u));
        const latitude = Math.asin(Math.max(-1, Math.min(1, sy / h))) / (Math.PI / 2);
        // 母画布球心 (242, 261)，向内收至无透明边缘的有效纹理区。
        const ix = Math.round(242 + 199 * u), iy = Math.round(261 + 200 * h * (.55 * sy / h + .45 * latitude));
        const from = (iy * sourceSide + ix) * 4, to = (y * side + x) * 4;
        const light = (1 - .26 * v + .17 * (z - .6)) / (1 - .24 * sy + .14 * (Math.abs(sz) - .6));
        const fill = clamp((edge - radius - .028) * 108);
        for (let channel = 0; channel < 3; channel++)
            pixels[to + channel] = outline[channel] * (1 - fill) + fill * data[from + channel] * light;
        pixels[to + 3] = 255 * clamp((edge - radius + .008) * 70);
    }
    execFileSync(magick, ["-size", side + "x" + side, "-depth", "8", "rgba:-", "-strip", "roll_" + frame + ".png"], { cwd, input: pixels });
}
