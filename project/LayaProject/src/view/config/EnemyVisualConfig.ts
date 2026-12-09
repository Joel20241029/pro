import { BUTTON_RABBIT_KIND, CATTAIL_KIND, EnemyKind, FLOATFACE_BOSS, NANLOU_BOSS, PRINCESS_BOSS, STUMP_BOSS, TRACTOR_BOSS } from "../../config/EnemyConfig";
export type EnemyArtKind = EnemyKind | typeof FLOATFACE_BOSS.art | typeof TRACTOR_BOSS.art;
export interface EnemyLayout {
    canvas: number; fps: number; stride: number; foot: { x: number; y: number };
    /** 来自原生ContactShadow节点；与身体共用96画布根变换，纹理复用已加载的建筑包。 */
    shadow: { frame: string; x: number; y: number; width: number; height: number; alpha: number };
    frames: { body: string; x: number; y: number; parts: Record<string, never> }[];
}
/** 1.0.18 小怪相对1.0.17放大15%、Boss放大25%；只改显示，足部通行范围见RoadMovementConfig。
 * 配套发布采样从原始高清稿重制，不能对旧小图直接插值放大。
 */
/** 普通怪与首领等比放大，身体和地影共用足点。 */
export const ENEMY_DISPLAY_GROWTH = 1.25;
/** 稻田小怪逐个压缩到五张以内。这里只记录距离驱动的正面位移帧，原有怪物沿用自己的帧数。 */
export const COMPACT_ENEMY_WALK: Partial<Record<EnemyArtKind, number>> = { enemy_runner: 5, enemy_armored: 4, enemy_boar: 4, [CATTAIL_KIND]: 4,
    [NANLOU_BOSS.kind]: 6, [PRINCESS_BOSS.kind]: 6, [STUMP_BOSS.kind]: 6, [BUTTON_RABBIT_KIND]: 4,
    [FLOATFACE_BOSS.art]: 6, [TRACTOR_BOSS.art]: 6 };
const ENEMY_SIZE_SCALE = {
    boss: 1.25 * 1.08 * 1.10 * 1.05 * ENEMY_DISPLAY_GROWTH
} as const;
/** 地图画布显示尺寸，同时缩放身体、阴影与受击位置。同景深下蛙和史莱姆接近同高，
 * 田螺的高壳与撞头芋的宽身略大；迷絮蒲按同组高度缩放，配方反向补偿步幅。 */
export const ENEMY_LOOKS: Record<EnemyArtKind, { size: number }> = {
    enemy_raider: { size: 92 },
    enemy_runner: { size: 102 },
    enemy_armored: { size: 98 },
    enemy_boar: { size: 98 },
    [CATTAIL_KIND]: { size: 92 },
    // 确认稿的可见高度约等于同景深撞头芋的 1.8 倍；独立布偶低于普通小怪。
    [NANLOU_BOSS.kind]: { size: 182 },
    [BUTTON_RABBIT_KIND]: { size: 65 },
    // 评审稿按158可见像素占192画布折算，战场同景深约132单位高。
    [PRINCESS_BOSS.kind]: { size: 160 },
    // 概念稿保持低而宽，180画布单位使宽根在普通怪之间可读。
    [STUMP_BOSS.kind]: { size: 180 },
    enemy_tuskking: { size: 103.5 * ENEMY_SIZE_SCALE.boss },
    enemy_shaman: { size: 99 * ENEMY_SIZE_SCALE.boss },
    // 对齐已确认的演示比例，悬浮身体约为同景深普通怪物高度的 1.6 倍。
    [FLOATFACE_BOSS.art]: { size: 158 },
    // 驾驶员和车身沿用已确认的正面比例，帽檐和四只车轮保留在同一显示范围内。
    [TRACTOR_BOSS.art]: { size: 175 },
};
