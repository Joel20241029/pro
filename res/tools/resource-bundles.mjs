import fs from 'node:fs';
import path from 'node:path';

export const atlasGroups = {
    ui: { category: 'ui', stage: 'village' },
    // 单张整图保持原采样尺寸；散件页按实际占位输出。
    // 不透明整图使用已选的 94 品质及全色度采样；保留草纹和路边颜色。
    terrain_straight: { category: 'map', stage: 'village', standalone: true, jpegQuality: 94 },
    // 鸡头连胜的农庄是一张不透明背景，JPG 减少源图页大小，微信包再编码为 ASTC。
    chicken_streak_map: { category: 'activity', stage: 'village', standalone: true, jpegQuality: 88 },
    express_road: { category: 'activity', stage: 'village', standalone: true, jpegQuality: 84 },
    // 十波奖励关独立背景缩至 480×640，原画动作另页，避免重新排列其他活动。
    bbq_stall: { category: 'activity', stage: 'village', standalone: true, jpegQuality: 84 },
    // 开村镜头独立分组，课桌压缩最强，合影保留相纸题字的分辨率。
    prologue_desk: { category: 'prologue', stage: 'village', standalone: true, jpegQuality: 78 },
    prologue_mount: { category: 'prologue', stage: 'village', standalone: true },
    // 合照显影的人物与相纸使用同一档 8×8，独立打包以免改变开场的压缩率。
    prologue_friends: { category: 'prologue', stage: 'village' },
    prologue: { category: 'prologue', stage: 'village' },
    // 吴家窑诊所独立图页，静态立绘和工具走角色清晰度。背景单独按活动整图编码。
    clinic_room: { category: 'activity', stage: 'village', standalone: true },
    clinic: { category: 'activity', stage: 'village' },
    bbq: { category: 'activity', stage: 'village' },
    activity: { category: 'activity', stage: 'village' },
    map: { category: 'map', stage: 'village' },
    buildings: { category: 'buildings', stage: 'village' },
    characters: { category: 'characters', stage: 'village' },
    village_effects: { category: 'effects', stage: 'village' },
    enemies: { category: 'enemies', stage: 'night' },
    heroes: { category: 'characters', stage: 'village' },
    delivery_combat: { category: 'characters', stage: 'night' },
    // 短效独立页可提高压缩率，文字、状态和范围提示沿用高清页。
    night_bursts: { category: 'effects', stage: 'night' },
    night_effects: { category: 'effects', stage: 'night' },
    // 全身立绘一人一页，随村庄分包加载。
    ...Object.fromEntries(['zhizhuo', 'delivery', 'songlei', 'zhaoliang', 'ernan', 'zhaiyi', 'erbai', 'xuchao', 'longlong', 'zhoubo', 'mingbo', 'mengzhaoyi', 'handa', 'maguocheng', 'caodazhuang', 'sibeier', 'erjie']
        .map(hero => [`portrait_hero_${hero}_full`, { category: 'characters', stage: 'village', standalone: true }]))
};
/** 村庄加载时需使用的特效，英雄载具及空投提示共用这一页。 */
const villageEffects = new Set(['fx_dung_roll_0', 'fx_airdrop_finger', 'fx_rage_up', 'delivery_bike']);

/** 英雄和召唤物只发布右侧画帧。四向映射可引用右向动画，不能登记单独的左动画。 */
export function checkHeroSideAssets(frameIds, clips) {
    const independentLeft = /^hero_[a-z0-9_]+_left(?:_|$)/;
    const leftFrame = frameIds.find(id => independentLeft.test(id));
    const leftClip = clips.find(clip => [clip.id, clip.restFrame, ...clip.frameIds].some(id => independentLeft.test(id)));
    if (leftFrame || leftClip) throw new Error('英雄侧向只保留右侧原画：' + (leftFrame ?? leftClip.id));
}

export function atlasGroup(asset) {
    const category = asset.category.split('/')[0];
    switch (category) {
        case 'prologue': return atlasGroups[asset.id]?.standalone ? asset.id : asset.id.startsWith('prologue_friend_') ? 'prologue_friends' : 'prologue';
        case 'activity': return atlasGroups[asset.id]?.standalone ? asset.id : asset.id.startsWith('clinic_') ? 'clinic' : asset.id.startsWith('bbq_') ? 'bbq' : 'activity';
        // 村民静态形象与同页庭院、星芒共用原人物图页，不给通用 UI 增页。
        case 'ui': return asset.category === 'ui/resident-panel' ? 'characters' : 'ui';
        case 'terrain': return 'terrain_straight';
        case 'decorations': return 'map';
        case 'building-parts': return 'buildings';
        case 'characters':
            if (asset.id.startsWith('portrait_hero_') && atlasGroups[asset.id]?.standalone) return asset.id;
            if (asset.id.startsWith('hero_zhizhuo_spin_')) return 'delivery_combat';
            if (/^hero_(longlong|mengzhaoyi|maguocheng|caodazhuang|sibeier|erjie)_/.test(asset.id))
                return /_(attack|dance|slam|copy|uppercut)_/.test(asset.id) ? 'delivery_combat' : 'heroes';
            if (asset.id.startsWith('hero_zhoubo_demon_')) return 'delivery_combat';
            if (asset.id.startsWith('hero_zhoubo_')) return 'heroes';
            if (asset.id.startsWith('hero_handa_')) return /_(pink|throw|transform)_/.test(asset.id) ? 'delivery_combat' : 'heroes';
            if (asset.id.startsWith('hero_telang_')) return 'delivery_combat';
            if (/^hero_(zhaoliang|ernan|zhaiyi|erbai|xuchao|mingbo)_/.test(asset.id)) return asset.id.includes('_attack_') ? 'delivery_combat' : 'heroes'; {
            if (asset.id.startsWith('hero_delivery_'))
                return /_(ride(?:_\d+)?|attack_\d+|windup|throw|recover)$/.test(asset.id) ? 'delivery_combat' : 'heroes';
            return /^hero_(zhizhuo|songlei)_/.test(asset.id) ? 'heroes' : 'characters';
        }
        case 'enemies':
        case 'enemy-parts': return 'enemies';
        case 'effects':
            if (villageEffects.has(asset.id)) return 'village_effects';
            if (/^(floatface_(arrive|vanish)|fx_(dung_|impact_arrow|tower_(walnut|okra|cherry)_impact|timed_blast_cloud|sibeier_(halo|portal)|rage_(glow|hit)|caodazhuang_(blast|flare|ring)|princess_hit|spin_mud_dust))/.test(asset.id))
                return 'night_bursts';
            return 'night_effects';
        default: throw new Error('素材缺少发布分类：' + asset.id);
    }
}

export function writeBundles(root, pages, frames, animations, buildingFiles, audio, enemyFile) {
    const result = { village: [], night: [] }, mainAudio = [], required = {};
    const copy = (files, source, relative) => {
        const destination = path.join(root, 'bundles', relative);
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.copyFileSync(path.join(root, source), destination);
        files.push('bundles/' + relative);
    };
    const writeJson = (stage, relative, data) => {
        const destination = path.join(root, 'bundles', relative);
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.writeFileSync(destination, JSON.stringify(data));
        result[stage].push('bundles/' + relative);
    };
    for (const stage of Object.keys(result)) {
        const village = stage === 'village';
        const selected = pages.filter(p => atlasGroups[p.group].stage === stage);
        const pageIds = new Set(selected.map(p => p.id));
        const stageFrames = Object.fromEntries(Object.entries(frames).filter(([, f]) => pageIds.has(f.page)));
        const clips = animations.animations.filter(c => stageFrames[c.frameIds[0]]);
        for (const clip of clips) {
            if (!stageFrames[clip.restFrame] || !clip.frameIds.every(id => stageFrames[id]))
                throw new Error('动画跨越加载阶段：' + clip.id);
        }
        writeJson(stage, (village ? 'map' : 'enemies') + '/frames.bin', {
            version: 4, stage, pages: selected.map(p => ({ id: p.id, runtimeFile: p.runtimeFile })), frames: stageFrames
        });
        writeJson(stage, (village ? 'characters' : 'enemies') + '/animations.bin', {
            animations: clips,
            walkDirections: village ? animations.walkDirections : {},
            enemyNativeFacing: village ? {} : animations.enemyNativeFacing
        });
        for (const p of selected) copy(result[stage], p.path, p.runtimeFile);
        for (const file of village ? buildingFiles : [enemyFile]) {
            copy(result[stage], file, (village ? 'buildings/' : 'enemies/') + path.basename(file).replace(/\.json$/, '.bin'));
        }
        required[stage] = { frames: Object.keys(stageFrames).sort(), clips: clips.map(c => c.id).sort() };
    }
    for (const track of audio.tracks) copy(mainAudio, track.runtimeFile, (track.bundle === 'activity' ? 'activity/' : 'music/') + track.packageFile);
    const buildings = JSON.parse(fs.readFileSync(path.join(root, 'native/buildings.json'))).layouts;
    const enemies = JSON.parse(fs.readFileSync(path.join(root, enemyFile)));
    const villageFrames = new Set(required.village.frames), nightFrames = new Set(required.night.frames);
    const villageClips = new Set(required.village.clips);
    for (const poses of Object.values(animations.walkDirections)) for (const pose of Object.values(poses)) {
        if (!villageClips.has(pose.clip)) throw new Error('英雄动作需要在进村前准备：' + pose.clip);
    }
    const checkBuilding = node => {
        if (node.frame && !villageFrames.has(node.frame)) throw new Error('建筑引用的素材需在进村前加载：' + node.frame);
        for (const child of node.children || []) checkBuilding(child);
    };
    for (const layout of Object.values(buildings)) checkBuilding(layout);
    for (const layout of Object.values(enemies.definitions)) {
        if (!villageFrames.has(layout.shadow.frame)) throw new Error('怪物共享阴影需在进村前准备：' + layout.shadow.frame);
        for (const frame of layout.frames) {
            if (!nightFrames.has(frame.body) || Object.keys(frame.parts).some(id => !nightFrames.has(id)))
                throw new Error('怪物主体或配饰需在守夜前准备：' + frame.body);
        }
    }
    const lines = [
        '/** 由 res/tools/build-resources.mjs 生成。运行期按阶段校验图集、方向、建筑与怪物布局。 */',
        'export const RESOURCE_CONTRACT: Record<"village" | "night", { frames: string[]; clips: string[] }> = ' + JSON.stringify(required) + ';',
        'export const REQUIRED_ENEMY_LAYOUT_VERSION = ' + enemies.version + ';',
        'export const REQUIRED_WALK_DIRECTIONS = ' + JSON.stringify(animations.walkDirections) + ';',
        'export const REQUIRED_BUILDING_LAYOUTS = ' + JSON.stringify(Object.keys(buildings).sort()) + ';'
    ];
    fs.writeFileSync(path.resolve(root, '../project/LayaProject/src/config/ResourceManifest.ts'), lines.join('\n') + '\n');
    return { stages: result, mainAudio };
}

export function syncGameplayAssets(root, files, previousFiles, mainAudio) {
    const destination = path.resolve(root, '../project/LayaProject/assets/resources');
    const allowed = new Set(files.map(file => file.slice('bundles/'.length)));
    const audio = new Set(mainAudio.map(file => file.slice('bundles/'.length)));
    // 只清理上一份发布清单明确列出的工程生成文件。
    for (const file of previousFiles) {
        if (!/^bundles\/[a-z_]+\/[a-z0-9_.]+$/.test(file)) throw new Error('历史运行文件路径不合法：' + file);
        const relative = file.slice('bundles/'.length);
        const stagedAsset = path.join(destination, 'gameplay', relative);
        if (!allowed.has(relative) || audio.has(relative)) {
            fs.rmSync(stagedAsset, { force: true });
            fs.rmSync(stagedAsset + '.meta', { force: true });
        }
        if (relative.endsWith('.mp3') && !audio.has(relative)) {
            const local = path.join(destination, relative);
            fs.rmSync(local, { force: true });
            fs.rmSync(local + '.meta', { force: true });
        }
    }
    for (const file of files) {
        const relative = file.slice('bundles/'.length);
        const target = audio.has(relative) ? path.join(destination, relative) : path.join(destination, 'gameplay', relative);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(root, file), target);
    }
}
