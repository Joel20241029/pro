import type { WalkDirection } from "./WalkDirection";
import { BuildingDefinition } from "./BuildingLayout";
import { EnemyLayout } from "./config/EnemyVisualConfig";
import { Clip, validateSpriteStage } from "./SpriteResourceValidation";
import { GAMEPLAY_ROOT, ResourceStage, STAGE_METADATA } from "../config/ResourceConfig";
import { releaseLoadedResource } from "../platform/LoadedResource";
interface Frame { page: string; rect: { x: number; y: number; w: number; h: number }; sourceSize: { w: number; h: number }; trimOffset: { x: number; y: number }; pivot: { x: number; y: number }; groundContact?: { x: number; y: number }; standingWidthRatio?: number; nineSlice: { top: number; right: number; bottom: number; left: number; repeat: number; scale: number } | null; }
type PackedFrame = Frame & { rotated?: boolean };
const ROTATED_QUAD = new Uint16Array([0, 1, 2, 0, 2, 3]);
const rotatedMeshes = new WeakMap<Laya.Texture, Map<string, { vertices: Float32Array; uv: Float32Array }>>();

/** 以顶点色给透明图集帧着色。旋转裁图按原 UV 绘制，调用方用稳定尺寸以复用顶点数据。 */
export function drawTintedFrame(graphics: Laya.Graphics, texture: Laya.Texture, x: number, y: number, width: number, height: number, tint: string) {
    if (!texture.rotate) {
        graphics.drawImage(texture, x, y, width, height, tint);
        return;
    }
    let bySize = rotatedMeshes.get(texture);
    if (!bySize) rotatedMeshes.set(texture, bySize = new Map());
    const size = `${width}:${height}`;
    let mesh = bySize.get(size);
    if (!mesh) {
        const scaleX = width / texture.sourceWidth, scaleY = height / texture.sourceHeight;
        const left = texture.offsetX * scaleX, top = texture.offsetY * scaleY;
        const right = left + texture.width * scaleX, bottom = top + texture.height * scaleY;
        mesh = { vertices: new Float32Array([left, top, right, top, right, bottom, left, bottom]), uv: new Float32Array(texture.uv) };
        bySize.set(size, mesh);
    }
    graphics.drawTriangles(texture, x, y, mesh.vertices, mesh.uv, ROTATED_QUAD, null, 1, tint);
}
/** 村庄配方允许独立不透明背景以 JPG 图页声明，微信交付用同一路径键读取 ASTC。 */
const VILLAGE_JPEG_PAGES: Readonly<Record<string, string>> = {
    terrain_straight_0: "map/terrain_straight_0.jpg", chicken_streak_map_0: "activity/chicken_streak_map_0.jpg",
    prologue_desk_0: "prologue/prologue_desk_0.jpg",
    express_road_0: "activity/express_road_0.jpg", bbq_stall_0: "activity/bbq_stall_0.jpg"
};
/** 高清预渲染二维合同：恢复源画布、共同足底与真实方向，九宫格保留原图的固定角和描边。 */
export class SpriteFrames {
    // 与当前地表共用同一昼夜状态，夜间降低地影对比度。
    darkGround = false;
    // 地表墙脚的屏幕位置，用于区分村内草地和村外土路的地影颜色。
    groundGateY = 0;
    enemyLayouts: Record<string, EnemyLayout> = {};
    buildingLayouts: Record<string, BuildingDefinition> = {};
    buildingUpgrade!: Laya.AnimationClip2D;
    buildingAttack!: Laya.AnimationClip2D;
    private textures = new Map<string, Laya.Texture>();
    private clips = new Map<string, Clip>();
    private layouts = new Map<string, Frame>();
    private directions: Record<string, Record<WalkDirection, { clip: string; mirror: boolean }>> = {};
    private enemyFacing: Record<string, string> = {};
    private stages = new Set<ResourceStage>();
    private files: Record<ResourceStage, Map<string, unknown>> = { village: new Map(), night: new Map() };
    private stageFrames: Record<ResourceStage, string[]> = { village: [], night: [] };
    private stageClips: Record<ResourceStage, string[]> = { village: [], night: [] };
    private failedUrls = new Set<string>();
    private disposed = false;
    constructor(private readFile: (file: string, options: Laya.ILoadOptions, stage: ResourceStage) => Promise<any> =
        (file, options) => Laya.loader.load(GAMEPLAY_ROOT + "/" + file, options),
        private releaseFile: (file: string, stage: ResourceStage, resource: unknown) => void =
        (file, _stage, resource) => releaseLoadedResource(GAMEPLAY_ROOT + "/" + file, resource)) {}
    ready(stage: ResourceStage) { return this.stages.has(stage); }
    /** 失败 URL 绕过 Laya 的 null 缓存；成功图页继续复用。同批请求全部结算后才允许下一次手动重试。 */
    private async readBatch(stage: ResourceStage, requests: { url: string; type?: string }[]) {
        const results = await Promise.all(requests.map(async request => {
            try {
                const value = await this.readFile(request.url, { type: request.type, ignoreCache: this.failedUrls.has(request.url) }, stage);
                if (!value) throw new Error("素材读取失败：" + request.url);
                if (this.disposed) {
                    this.releaseFile(request.url, stage, value);
                    throw new Error("资源容器已经销毁");
                }
                this.files[stage].set(request.url, value);
                this.failedUrls.delete(request.url); return { value, error: null as unknown };
            } catch (error) { if (!this.disposed) this.failedUrls.add(request.url); return { value: null, error }; }
        }));
        const failed = results.find(result => result.error !== null);
        if (failed) throw failed.error;
        return results.map(result => result.value);
    }
    async loadStage(stage: ResourceStage) {
        if (this.disposed) throw new Error("资源容器已经销毁");
        if (this.ready(stage)) return;
        const metadata = STAGE_METADATA[stage];
        const result = await this.readBatch(stage, metadata.map(file => ({ url: file, type: file.endsWith(".bin") ? Laya.Loader.JSON : undefined })));
        if (this.disposed) throw new Error("资源容器已经销毁");
        const created = new Map<string, Laya.Texture>();
        const logicalFrames = new Map<string, Frame>();
        try {
            const table = result[0].data;
            if (table.stage !== stage || table.version !== 4 || !table.pages?.length || !table.frames) throw new Error("图集清单与加载阶段不匹配");
            const descriptors = table.pages as { id: string; runtimeFile: string }[];
            if (new Set(descriptors.map(p => p.id)).size !== descriptors.length || descriptors.some(p =>
                !/^[a-z_]+\/[a-z0-9_]+\.png$/.test(p.runtimeFile) &&
                !(stage === "village" && VILLAGE_JPEG_PAGES[p.id] === p.runtimeFile))) throw new Error("图集页名不合法");
            const loaded = await this.readBatch(stage, descriptors.map(p => ({ url: p.runtimeFile, type: Laya.Loader.IMAGE })));
            if (this.disposed) throw new Error("资源容器已经销毁");
            const pages: Record<string, Laya.Texture> = {}; descriptors.forEach((p, i) => {
                pages[p.id] = loaded[i]; pages[p.id].bitmap.filterMode = Laya.FilterMode.Bilinear;
                // 编辑器和微信图集采用同一采样设置。
                pages[p.id].bitmap.anisoLevel = 1;
            });
            const frames: Record<string, PackedFrame> = table.frames, clips: Clip[] = result[1].data.animations;
            for (const id of Object.keys(frames)) {
                const f = frames[id], r = f.rect, page = pages[f.page];
                if (this.textures.has(id) || !page || !r || r.w <= 0 || r.h <= 0 || r.x < 0 || r.y < 0 || r.x + r.w > page.width || r.y + r.h > page.height || !f.sourceSize || !f.trimOffset || !f.pivot) throw new Error("图集帧不完整：" + id);
                if ((f.rotated !== undefined && typeof f.rotated !== "boolean") || (f.rotated && f.nineSlice)) throw new Error("图集旋转标记不合法：" + id);
                if (f.standingWidthRatio !== undefined && (!Number.isFinite(f.standingWidthRatio) || f.standingWidthRatio <= 0)) throw new Error("站姿画布比例不合法：" + id);
                created.set(id, Laya.Texture.create(page, r.x, r.y, r.w, r.h, f.trimOffset.x, f.trimOffset.y, f.sourceSize.w, f.sourceSize.h, f.rotated === true));
                logicalFrames.set(id, f.rotated ? { ...f, rect: { ...r, w: r.h, h: r.w } } : f);
            }
            const enemyLayouts = validateSpriteStage({ stage, created, animations: result[1].data, definitions: result[2].data }, { textures: this.textures, clips: this.clips });
            // 完整校验完成后一次发布，失败不会把半套素材暴露给界面。
            this.stageFrames[stage] = [...created.keys()];
            this.stageClips[stage] = clips.map(clip => clip.id);
            for (const [id, texture] of created) { this.textures.set(id, texture); this.layouts.set(id, logicalFrames.get(id)!); }
            for (const clip of clips) this.clips.set(clip.id, clip);
            Object.assign(this.directions, result[1].data.walkDirections);
            Object.assign(this.enemyFacing, result[1].data.enemyNativeFacing);
            if (stage === "village") { this.buildingLayouts = result[2].data.layouts; this.buildingUpgrade = result[3]; this.buildingAttack = result[4]; }
            if (enemyLayouts) this.enemyLayouts = enemyLayouts;
            this.stages.add(stage);
        } catch (error) {
            for (const texture of created.values()) texture.destroy();
            // 元数据结构校验失败后重读清单；有效 PNG 缓存不清除。
            metadata.forEach(file => this.failedUrls.add(file));
            throw error;
        }
    }
    get(id: string): Laya.Texture { const t = this.textures.get(id); if (!t) throw new Error(`未声明的图片：${id}`); return t; }
    /** UI按透明裁框居中；世界动画仍使用共同母画布，不能逐帧套用此布局。 */
    contentBounds(id: string): Readonly<Frame> { const f = this.layouts.get(id); if (!f) throw new Error(`未声明的图片：${id}`); return f; }
    frameId(clipId: string, time: number, animated = true): string {
        const clip = this.animation(clipId);
        if (!animated) return clip.restFrame;
        if (clip.frameStartSeconds) {
            // 本体和分身都传入已按攻速换算的动画秒数。直接比较分界点，避免截断百分秒造成晚一帧。
            const elapsed = time % (clip.frameIds.length / clip.fps);
            let i = 0;
            while (i + 1 < clip.frameIds.length && elapsed >= clip.frameStartSeconds[i + 1]) i++;
            return clip.frameIds[i];
        }
        return clip.frameIds[Math.floor(time * clip.fps) % clip.frameIds.length];
    }
    /** 完整母画布与整轮步幅供距离驱动行走使用；不能用裁切后的纹理宽度替代。 */
    animation(clipId: string): Readonly<Clip> { const clip = this.clips.get(clipId); if (!clip) throw new Error(`未声明的动画：${clipId}`); return clip; }
    /** 世界精灵统一以图集声明的足底为 pivot；尺寸、镜像、换帧不改变地面坐标。 */
    applyFrame(sprite: Laya.Sprite, id: string, size: number) {
        sprite.texture = this.get(id);
        const f = this.layouts.get(id)!;
        const height = size * f.sourceSize.h / f.sourceSize.w;
        sprite.size(size, height).pivot(f.pivot.x / f.sourceSize.w * size, f.pivot.y / f.sourceSize.h * height);
    }
    /** 用固定站姿的原采样可见高度换算母画布宽度，供同一角色所有动作共用。 */
    widthForVisibleHeight(reference: string, height: number) {
        const f = this.contentBounds(reference);
        return f.standingWidthRatio === undefined ? height * f.sourceSize.w / f.rect.h : height * f.standingWidthRatio;
    }
    walk(character: string, direction: WalkDirection) { const pose = this.directions[character]?.[direction]; if (!pose) throw new Error(`未声明的方向：${character}/${direction}`); return pose; }
    enemyMirror(kind: string, dx: number) { return dx > 0 && this.enemyFacing[kind] === "LEFT"; }
    panel(sprite: Laya.Sprite, id: string, width: number, height: number, top = 0) {
        const grid = this.layouts.get(id)?.nineSlice;
        if (!grid) throw new Error("未声明的高清面板：" + id);
        // 只缩放高清背景的绘制坐标。短按钮缩小边宽时，图标/字体/点击尺寸保持原值。
        const scale = Math.min(grid.scale, width / (grid.left + grid.right + 1), height / (grid.top + grid.bottom + 1));
        // AIArt 纸面保留半透明的纸色和高光。内衬避开圆角，滚动和战斗时不透出后景。
        if (id === "panel_parchment" || id === "panel_card") {
            const radius = grid.top * scale * .8;
            const paper = id === "panel_parchment" ? "#fff1cb" : "#fffaf0";
            sprite.graphics.drawRoundRect(3, top + 3, width - 6, height - 6, radius, radius, radius, radius, paper);
        }
        sprite.graphics.save();
        sprite.graphics.scale(scale, scale);
        sprite.graphics.draw9Grid(this.get(id), 0, top / scale, width / scale, height / scale, [grid.top, grid.right, grid.bottom, grid.left, grid.repeat]);
        sprite.graphics.restore();
    }
    releaseNight(root: Laya.Sprite) {
        const textures = new Set(this.stageFrames.night.map(id => this.textures.get(id)!));
        // 白天仍复用英雄等节点。移除其中残留的夜间贴图命令，其余画面和动画节点继续工作。
        const detach = (node: Laya.Node) => {
            if (node instanceof Laya.Sprite) {
                if (node.texture && textures.has(node.texture)) node.texture = null;
                const graphics = node.graphics;
                const commands = graphics.cmds;
                for (let index = commands.length - 1; index >= 0; index--) {
                    const cmd = commands[index] as Laya.IGraphicsCmd & { texture?: Laya.Texture };
                    if (cmd.texture && textures.has(cmd.texture)) graphics.removeCmd(cmd, true);
                }
            }
            for (let i = 0; i < node.numChildren; i++) detach(node.getChildAt(i));
        };
        if (textures.size) detach(root);
        this.releaseStage("night");
    }
    private releaseStage(stage: ResourceStage) {
        this.stages.delete(stage);
        for (const id of this.stageFrames[stage]) {
            this.textures.get(id)?.destroy();
            this.textures.delete(id);
            this.layouts.delete(id);
        }
        for (const id of this.stageClips[stage]) this.clips.delete(id);
        this.stageFrames[stage].length = this.stageClips[stage].length = 0;
        for (const [file, resource] of this.files[stage]) this.releaseFile(file, stage, resource);
        this.files[stage].clear();
        if (stage === "night") { this.enemyLayouts = {}; this.enemyFacing = {}; }
        else {
            this.buildingLayouts = {}; this.directions = {};
            this.buildingUpgrade = this.buildingAttack = null!;
        }
    }
    destroy() {
        this.disposed = true;
        this.releaseStage("night");
        this.releaseStage("village");
        this.failedUrls.clear();
    }
}
