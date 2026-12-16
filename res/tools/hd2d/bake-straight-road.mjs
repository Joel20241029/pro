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
const magick = process.env.VILLAGE_MAGICK || '/opt/homebrew/bin/magick';
// 林荫坡路已按直道和墙脚绘制，路端在 989/1713 行。整幅配准，保留草坎的自然起伏，弯道与透视只在游戏里做一次。
const width = 1072, height = 2001, north = 208, south = 1675;
const run = args => execFileSync(magick, args, { cwd: root });
if (run([master, '-format', '%wx%h', 'info:']).toString() !== '918x1713')
    throw new Error('春日地表原稿尺寸与配准不符');
run([master, '-resize', `${width}x${height}!`, '-strip', 'PNG24:' + surface]);
run([surface, '-crop', `${width}x${south - north}+0+${north}`, '+repage', '-strip', 'PNG24:' + base]);

const recipeFile = path.join(root, 'source/asset_recipe.json');
const recipe = JSON.parse(fs.readFileSync(recipeFile, 'utf8'));
const terrain = recipe.assets.find(asset => asset.id === 'map_scene_straight_road_v1');
const hash = name => createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex');
const sourceHash = hash(surface);
terrain.provenance = { source: surface, sourceHash, outputHash: sourceHash,
    renderer: 'tools/hd2d/bake-straight-road.mjs', base, master, masterHash: hash(master), tool: 'OpenAI ImageGen',
    usage: '林荫入口、草坡车辙与院内双岔石径，按原墙脚配准，昼夜共用，塔基和建筑另绘' };
fs.writeFileSync(recipeFile, JSON.stringify(recipe, null, 2) + '\n');
