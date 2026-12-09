import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const magick = process.env.VILLAGE_MAGICK || 'magick';
const file = name => fileURLToPath(new URL(name, import.meta.url));
const columns = 3;
const rows = 2;
const cellSize = 512;
const targetSize = 100;
const scaledCellSize = 102;
// All six frames share one scale and the native prefab's ground point (48, 82) in 96 units.
const sourceFootY = 444;
const cropX = (scaledCellSize - targetSize) / 2;
const cropY = Math.round(sourceFootY * scaledCellSize / cellSize - targetSize * 82 / 96);

const source = file('walk-strip.png');
const dimensions = execFileSync(magick, ['identify', '-format', '%wx%h', source], { encoding: 'utf8' });
if (dimensions !== `${columns * cellSize}x${rows * cellSize}`) {
    throw new Error(`Unexpected bell animation sheet dimensions: ${dimensions}`);
}

for (let index = 0; index < columns * rows; index++) {
    const x = (index % columns) * cellSize;
    const y = Math.floor(index / columns) * cellSize;
    const output = file(`enemy_bell_walk_${String(index).padStart(2, '0')}.png`);
    // Clear the generated sub-3% background spill while preserving the antialiased outline.
    execFileSync(magick, [source, '-crop', `${cellSize}x${cellSize}+${x}+${y}`, '+repage',
        '-channel', 'A', '-level', '3.2%,99%', '+channel', '-filter', 'Lanczos',
        '-resize', `${scaledCellSize}x${scaledCellSize}!`,
        '-crop', `${targetSize}x${targetSize}+${cropX}+${cropY}`, '+repage',
        '-depth', '8', '-strip', `PNG32:${output}`]);
}
