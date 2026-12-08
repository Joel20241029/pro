import { EnemyKind } from "../../config/EnemyConfig";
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
const ENEMY_SIZE_SCALE = {
    ordinary: 1.15 * 1.08 * 1.05 * ENEMY_DISPLAY_GROWTH,
    boss: 1.25 * 1.08 * 1.10 * 1.05 * ENEMY_DISPLAY_GROWTH
} as const;
/** 各类怪物使用原显示尺寸的中档值，用于身体、阴影、动画步幅和受击位置。 */
export const ENEMY_LOOKS: Record<EnemyKind, { size: number }> = {
    enemy_raider: { size: 72 * ENEMY_SIZE_SCALE.ordinary },
    enemy_runner: { size: 72 * ENEMY_SIZE_SCALE.ordinary },
    enemy_armored: { size: 72 * ENEMY_SIZE_SCALE.ordinary },
    enemy_boar: { size: 67.5 * ENEMY_SIZE_SCALE.ordinary },
    enemy_disruptor: { size: 72 * ENEMY_SIZE_SCALE.ordinary },
    enemy_chief: { size: 96.75 * ENEMY_SIZE_SCALE.boss },
    enemy_commander: { size: 99 * ENEMY_SIZE_SCALE.boss },
    enemy_wolfking: { size: 96.75 * ENEMY_SIZE_SCALE.boss },
    enemy_tuskking: { size: 103.5 * ENEMY_SIZE_SCALE.boss },
    enemy_shaman: { size: 99 * ENEMY_SIZE_SCALE.boss },
};
