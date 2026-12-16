import type { SpriteFrames } from "./SpriteFrames";
import { WORLD_ART } from "./config/WorldArtConfig";

// 左上日照。沿足底向右下压扁原图的透明轮廓，光向不随精灵翻面。长度是相对可见高度的比例。
export const GROUND_LIGHT = { x: .51, y: .285, day: .27, night: .13, contact: .48, airborne: .72 } as const;
// 纹理上缘投到影子末端，顶点透明度从脚下的全强度过渡到末端的 38%。
const penumbra = new Map<string, Float32Array>();
const QUAD = new Uint16Array([0, 1, 2, 0, 2, 3]);
// 每张图只存左右朝向和有限种固定投影。步行深度和腾空高度不进入缓存键，分包卸载后可随纹理回收。
const meshes = new WeakMap<Laya.Texture, Map<string, { vertices: Float32Array; uv: Float32Array }>>();

/** 源画布内的接地点为原点。敌人由父节点镜像，需反向抵消光线的水平翻转。 */
export function castSilhouette(g: Laya.Graphics, texture: Laya.Texture, x: number, y: number, width: number,
    footX: number, footY: number, alpha: number, mirror = false, flipLight = false, length = 1, tint = "#251b13") {
    let variants = meshes.get(texture);
    if (!variants) meshes.set(texture, variants = new Map());
    const key = [width, footX, footY, mirror, flipLight, length].join("/");
    let mesh = variants.get(key);
    if (!mesh) {
        const scale = width / texture.sourceWidth;
        const left = (texture.offsetX - footX) * scale * (mirror ? -1 : 1);
        const right = left + texture.width * scale * (mirror ? -1 : 1);
        const top = (footY - texture.offsetY) * scale * length;
        const bottom = top - texture.height * scale * length;
        const dx = GROUND_LIGHT.x * (flipLight ? -1 : 1), dy = GROUND_LIGHT.y;
        mesh = { vertices: new Float32Array([left + top * dx, top * dy, right + top * dx, top * dy,
            right + bottom * dx, bottom * dy, left + bottom * dx, bottom * dy]), uv: new Float32Array(texture.uv) };
        variants.set(key, mesh);
    }
    // Laya 顶点色覆盖命令的统一色，四角都要带上地面的色调，否则投影中会透出人物原色。
    let colors = penumbra.get(tint);
    if (!colors) {
        const rgb = parseInt(tint.slice(1), 16);
        const r = (rgb >> 16) / 255, b = (rgb & 255) / 255, green = ((rgb >> 8) & 255) / 255;
        colors = new Float32Array([r,green,b,.38, r,green,b,.38, r,green,b,1, r,green,b,1]);
        penumbra.set(tint, colors);
    }
    g.drawTriangles(texture, x, y, mesh.vertices, mesh.uv, QUAD, null, alpha, tint).colors = colors;
}

// 缓存布局对象而非图集纹理。重新加载分包后布局身份变化，第一次显示会补回绘制命令。
const lastPose = new WeakMap<Laya.Sprite, {
    body: ReturnType<SpriteFrames["contentBounds"]>; contact: ReturnType<SpriteFrames["contentBounds"]>;
    mirror: boolean; opacity: number; tint: string; spread: number;
}>();

/** 英雄按同一形态的正面站姿量脚印，手中的物件和旋转时加宽的画布都不改变它。 */
function footprintWidth(art: SpriteFrames, frame: string, size: { w: number; h: number }) {
    if (frame === "delivery_bike") return size.w * .82;
    if (!frame.startsWith("hero_")) return size.w * .52;
    let reference: string;
    if (frame.startsWith("hero_zhoubo_demon_")) reference = "hero_zhoubo_demon_down_idle";
    else if (frame.startsWith("hero_handa_pink_")) reference = "hero_handa_pink_down_hover_0";
    else if (frame.startsWith("hero_delivery_") && frame.includes("_ride")) reference = "hero_delivery_down_ride";
    else reference = frame.slice(0, frame.indexOf("_", 5)) + "_down_idle";
    const standing = art.contentBounds(reference);
    return Math.min(standing.sourceSize.w * .78, standing.rect.w * 1.05) * size.h / standing.sourceSize.h;
}

/** 脚边软接触与身形投影共用地面坐标，跳跃只改变浓度，不把地影带上天。 */
export function paintActorShadow(shadow: Laya.Sprite, art: SpriteFrames, frame: string, width: number, mirror: boolean,
    lift = 0, contactFrame = frame, landing = 0) {
    const f = art.contentBounds(contactFrame), foot = f.groundContact ?? f.pivot;
    const g = shadow.graphics, spec = WORLD_ART.shadow;
    const air = Math.min(1, Math.max(0, lift / width));
    const opacity = (art.darkGround ? GROUND_LIGHT.night : GROUND_LIGHT.day) * (1 - GROUND_LIGHT.airborne * air);
    const tint = art.darkGround ? "#171931" : shadow.y >= art.groundGateY ? "#233510" : "#44270f";
    const spread = 1 - .38 * air + .16 * landing;
    const body = art.contentBounds(frame), size = f.sourceSize.w;
    shadow.scaleX = shadow.scaleY = width / size;
    const last = lastPose.get(shadow);
    if (last && last.body === body && last.contact === f && last.mirror === mirror && last.opacity === opacity &&
        last.tint === tint && last.spread === spread) return;
    const diameter = footprintWidth(art, contactFrame, f.sourceSize) * spread;
    const scale = body.sourceSize.w / size;
    g.clear();
    castSilhouette(g, art.get(frame), 0, 0, size, body.pivot.x + (foot.x - f.pivot.x) * scale,
        body.pivot.y + (foot.y - f.pivot.y) * scale, opacity, mirror, false, 1, tint);
    g.drawTexture(art.get("shadow_actor"), -diameter * spec.centerX, -diameter * spec.centerY,
        diameter, diameter, null, opacity * GROUND_LIGHT.contact / GROUND_LIGHT.day);
    lastPose.set(shadow, { body, contact: f, mirror, opacity, tint, spread });
}

/** 英雄用帧内鞋底或轮胎中心对齐，抱摔沿用站姿的落点。 */
export function drawHeroGroundShadow(shadow: Laya.Sprite, art: SpriteFrames, frame: string,
    at: { x: number; y: number }, width: number, mirrored = false, lift = 0, bodyFrame = frame, landing = 0) {
    const { pivot, sourceSize, groundContact } = art.contentBounds(frame);
    if (!groundContact) throw new Error("英雄帧缺少阴影接地点：" + frame);
    const scale = width / sourceSize.w;
    shadow.pos(at.x + (groundContact.x - pivot.x) * scale * (mirrored ? -1 : 1),
        at.y + (groundContact.y - pivot.y) * scale);
    paintActorShadow(shadow, art, bodyFrame, width, mirrored, lift, frame, landing);
}
