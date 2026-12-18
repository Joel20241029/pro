import { ResourceStage } from "../config/ResourceConfig";
import { RESOURCE_CONTRACT, REQUIRED_WALK_DIRECTIONS, REQUIRED_BUILDING_LAYOUTS, REQUIRED_ENEMY_LAYOUT_VERSION } from "../config/ResourceManifest";
import { BuildingDefinition, BuildingNode } from "./BuildingLayout";
import { COMPACT_ENEMY_WALK, ENEMY_LOOKS, EnemyLayout, type EnemyArtKind } from "./config/EnemyVisualConfig";
import { ENEMIES } from "../config/EnemyConfig";

export interface Clip {
    id: string; frameIds: string[]; fps: number; restFrame: string; canvas: { w: number; h: number };
    stridePixels?: number; contactFrame?: number; displayScale?: number;
    /** 非等时姿势在片段内的起始秒数。整轮仍长 frameIds.length / fps 秒。 */
    frameStartSeconds?: number[];
}
interface AnimationManifest {
    animations: Clip[];
    walkDirections?: Record<string, Record<string, { clip: string; mirror: boolean }>>;
}
interface LayoutManifest {
    layouts?: Record<string, BuildingDefinition>;
    version?: number;
    definitions?: Record<string, EnemyLayout>;
}
/**
 * 仅检查新建贴图之后的完整包合同，保持原错误顺序和文案。
 * 读取失败及贴图回收由 SpriteFrames.loadStage 负责。
 */
export function validateSpriteStage(content: {
    stage: ResourceStage;
    created: ReadonlyMap<string, Laya.Texture>;
    animations: AnimationManifest;
    definitions?: LayoutManifest;
}, loaded: { textures: ReadonlyMap<string, Laya.Texture>; clips: ReadonlyMap<string, Clip> }) {
    const { stage, created, animations, definitions } = content;
    const clips = animations.animations;
    const required = RESOURCE_CONTRACT[stage];
    if (created.size !== required.frames.length || required.frames.some(id => !created.has(id))) throw new Error("必需素材缺失");
    if (!Array.isArray(clips) || clips.length !== required.clips.length || required.clips.some(id => !clips.some(c => c.id === id))) throw new Error("必需动画缺失");
    if (stage === "village") for (const [identity, directions] of Object.entries(REQUIRED_WALK_DIRECTIONS)) for (const [direction, pose] of Object.entries(directions)) {
        const actual = animations.walkDirections?.[identity]?.[direction];
        if (!actual || actual.clip !== pose.clip || actual.mirror !== pose.mirror) throw new Error("人物方向映射缺失：" + identity + "/" + direction);
    }
    for (const clip of clips) {
        const directContact = /^hero_(erbai|mingbo)_\w+_attack$/.test(clip.id) ||
            /^hero_(maguocheng|erjie)_(down|right|up)_attack$/.test(clip.id);
        // 单锤复用待机起手，双锤多一格收招。两套都在第三格接触，避免回收越界。
        const hammer = /^hero_telang_(down|right|up)_(attack|slam)$/.test(clip.id);
        // 旭勇的攻击片段须同时包含持袋与空手姿势；contactFrame 是独立飞行外卖接替的第一帧。
        const throwContact = /^hero_(delivery|longlong|zhoubo_demon|mengzhaoyi|caodazhuang)_\w+_attack$/.test(clip.id);
        const starts = clip.frameStartSeconds;
        const songleiStrike = clip.id.startsWith("hero_songlei_") && clip.id.endsWith("_single_attack");
        if (loaded.clips.has(clip.id) || !Number.isFinite(clip.fps) || clip.fps <= 0 || clip.frameIds.length < 2 ||
            (clip.id.startsWith("hero_erjie_") && (
                (clip.id.endsWith("_attack") && (clip.frameIds.length !== 2 || clip.contactFrame !== 0)) ||
                (clip.id.endsWith("_uppercut") && (clip.frameIds.length !== 3 || clip.contactFrame !== 1)))) ||
            // 宋磊沿用四格旧节奏，只在命中前插一格。第三格仍在全程的四分之一接触，末格回正，本体与分身共用。
            (songleiStrike && (!starts || clip.contactFrame !== 2 || clip.frameIds.length !== 5 ||
                starts[clip.contactFrame] !== .25 || clip.fps !== clip.frameIds.length || clip.frameIds[4] !== clip.restFrame)) ||
            // 翟毅前两格起跳，第三格落地，三格收招。两种演员均按同一组非等时分界选帧。
            (clip.id.startsWith("hero_zhaiyi_") && clip.id.endsWith("_attack") &&
                (!starts || clip.contactFrame !== 2 || clip.frameIds.length !== 6)) ||
            (starts !== undefined && (!Array.isArray(starts) || starts.length !== clip.frameIds.length || starts[0] !== 0 ||
                starts.some((t, i) => !Number.isFinite(t) || t >= clip.frameIds.length / clip.fps || i > 0 && t <= starts[i - 1]))) ||
            !clip.frameIds.every(id => created.has(id)) || !created.has(clip.restFrame) || !clip.canvas ||
            (clip.displayScale !== undefined && (!Number.isFinite(clip.displayScale) || clip.displayScale <= 0)) ||
            (clip.id.includes("_walk") && stage === "village" && !(clip.stridePixels > 0)) ||
            // 祈祷和复制仅收录独立姿势，收招由演员反向取帧，不重复打包。
            (clip.id.startsWith("hero_sibeier_") && clip.id.endsWith("_attack") &&
                (clip.contactFrame !== 3 || clip.frameIds.length !== 4)) ||
            (clip.id.startsWith("hero_sibeier_") && clip.id.endsWith("_copy") &&
                (clip.contactFrame !== 4 || clip.frameIds.length !== 5)) ||
            // 腰王的普攻和连发共用四张原画。前两格持物，第三格由独立弹体接替。
            (clip.id.startsWith("hero_caodazhuang_") && throwContact && (clip.contactFrame !== 2 || clip.frameIds.length !== 4)) ||
            (hammer && (clip.contactFrame !== 2 || clip.frameIds.length !== (clip.id.endsWith("_slam") ? 5 : 4))) ||
            ((directContact || throwContact) && (!Number.isInteger(clip.contactFrame) ||
                clip.contactFrame < (throwContact ? 1 : 0) || clip.contactFrame >= clip.frameIds.length)))
            throw new Error("动画帧不完整：" + clip.id);
    }
    if (stage === "village") {
        const layouts: Record<string, BuildingDefinition> = definitions.layouts;
        if (!layouts || Object.keys(layouts).length !== REQUIRED_BUILDING_LAYOUTS.length || REQUIRED_BUILDING_LAYOUTS.some(id => !layouts[id])) throw new Error("建筑布局缺失");
        const check = (node: BuildingNode) => {
            if (!node || !node.name || (node.frame && !created.has(node.frame)) || (node.clip && node.clip !== "upgrade" && node.clip !== "attack") || (node.children !== undefined && !Array.isArray(node.children))) throw new Error("建筑部件不完整");
            for (const child of node.children || []) check(child);
        };
        for (const layout of Object.values(layouts)) {
            if (layout.sort?.x !== 64 || layout.sort?.y !== 120 || !layout.bounds || !layout.footprint) throw new Error("建筑足底或范围不完整");
            check(layout);
        }
    }
    const enemyLayouts: Record<string, EnemyLayout> = stage === "night" ? definitions.definitions : null;
    if (stage === "night") {
        if (definitions.version !== REQUIRED_ENEMY_LAYOUT_VERSION || !enemyLayouts || Object.keys(enemyLayouts).length !== Object.keys(ENEMY_LOOKS).length || Object.keys(ENEMY_LOOKS).some(id => !enemyLayouts[id])) throw new Error("怪物布局缺失或版本不符");
        for (const [kind, layout] of Object.entries(enemyLayouts)) {
            const shadow = layout.shadow;
            // 怪物共享进村阶段已载入的影子。
            if (!shadow || !RESOURCE_CONTRACT.village.frames.includes(shadow.frame) || !loaded.textures.has(shadow.frame) ||
                ![shadow.x, shadow.y, shadow.width, shadow.height, shadow.alpha].every(Number.isFinite) || shadow.width <= 0 || shadow.height <= 0 || shadow.alpha <= 0 || shadow.alpha > 1)
                throw new Error("怪物接地影不完整：" + kind);
            const clip = clips.find(c => c.id === kind + "_walk");
            const expectedFrames = COMPACT_ENEMY_WALK[kind as EnemyArtKind] ?? (ENEMIES[kind as keyof typeof ENEMIES].boss ? 8 : 6);
            if (!clip || layout.canvas !== 96 || layout.foot?.x !== 48 || !Number.isFinite(layout.foot?.y) || layout.foot.y < 72 || layout.foot.y > 94 || !(layout.stride > 0) || !Number.isFinite(layout.stride) || !(clip.stridePixels > 0) || Math.abs(layout.stride / layout.canvas - clip.stridePixels / clip.canvas.w) > 1e-9 || layout.fps !== clip.fps || !Array.isArray(layout.frames) || layout.frames.length !== clip.frameIds.length || layout.frames.length !== expectedFrames) throw new Error("怪物帧与挂点不完整");
            for (const [i, frame] of layout.frames.entries()) {
                if (!created.has(frame.body) || frame.body !== clip.frameIds[i] || !Number.isFinite(frame.x) || !Number.isFinite(frame.y) || !frame.parts || Object.keys(frame.parts).length !== 0) throw new Error("怪物主体缺失或含旧配饰：" + kind);
            }
        }
    }
    return enemyLayouts;
}
