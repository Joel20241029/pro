/** 城门打烊的环行粒子贴合城门实际贴图轮廓，避免占用门下血条。时长以常速战斗秒计，仅影响表现。 */
export const SHIELD_VISUAL = {
    widthScale: 1.16, heightScale: 1.07, footGap: 3, compactBattleHeight: 600, compactHeightScale: .94,
    // 五段金光各有一颗主粒子与三颗尾粒子，间隔留出门体图案。碎光用较疏的第二圈。
    castSeconds: .36, fadeSeconds: .50, streams: 5, streamLength: 4, wispsCount: 14, orbitSeconds: 1.72,
    // 受击粒子比绕行粒子更大，三组命中池限制群怪同时触门时的绘制量。
    hitPool: 3, sparksPerHit: 15, hitSeconds: .52, hitSpread: 65, hitLift: 48,
    jade: "#d3e5c7", amber: "#ecc58d", gold: "#ffdfa3", glint: "#fff0ce",
    // 主光点边缘的暖金薄光预绘在粒子自身上，单颗变大时边缘仍柔和。
    halo: "rgba(247,211,152,.26)",
    // 血条上提和盾牌状态标记沿用战斗 HUD 的现有位置口径。
    hud: { iconSize: 24, iconGap: 5, raise: 22, compactFont: 18, fill: "#62eff2", outline: "#175c68" }
} as const;
