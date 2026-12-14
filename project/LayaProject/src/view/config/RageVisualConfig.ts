/** 塔塔发火的显示参数，塔上位置和大小采用炮塔编辑器像素，动画时长采用常速游玩秒。
 * 2026-12-10 确认用红热炮塔替换旋刃，塔架两侧采用比概念 GIF 更高的火苗。
 * 调整只影响显示，弹体缩放跟随原有透视。
 */
export const RAGE_VISUAL = {
    weaponToGround: 68, depth: .001,
    castSeconds: .40, fadeSeconds: .56, flicker: 10, embers: 5,
    flames: [
        { x: -36, y: 16, width: 31, height: 72, behind: true },
        { x: 36, y: 10, width: 34, height: 78, behind: true },
        { x: -38, y: 48, width: 26, height: 64, behind: false },
        { x: 39, y: 50, width: 28, height: 69, behind: false },
    ],
    flameLayers: [
        { width: 1, height: 1, color: "#85352a" },
        { width: .84, height: .92, color: "#e3532c" },
        { width: .60, height: .72, color: "#ff9639" },
        { width: .38, height: .49, color: "#ffd172" },
        { width: .18, height: .28, color: "#fff2ba" },
    ],
    seams: [
        { y: 14, edge: 32, gap: 14 },
        { y: 32, edge: 37, gap: 16 },
        { y: 53, edge: 42, gap: 21 },
    ],
    // 春笋沿用直射樱桃的强化弹体倍率。秋葵柔光较弱，保留绿色切面。
    shotScale: { ARROW: 1.20, STONE: 1.25, SLOW: 1.09, PIERCE: 1.20, PEA: 1.20, STARFRUIT: 1.20, POPCORN: 1.20 },
    projectileScale: 1.18, projectileAlpha: { ARROW: .72, STONE: .80, SLOW: .42, PIERCE: .72, PEA: .72, STARFRUIT: .72, POPCORN: .72 },
    // 命中闪光沿用现有接触及追帧时序，时长由战斗秒计。
    hitSeconds: .2, hitSize: { ARROW: 34, STONE: 44, SLOW: 34, PIERCE: 34, PEA: 34, STARFRUIT: 34, POPCORN: 34 },
} as const;
