import { COMPACT_VILLAGE, HUD, LAYOUT } from "./config/HudConfig";
/** 微信窗口使用逻辑屏幕像素；safeArea/胶囊为屏幕坐标，screenTop为窗口起点。
 * 字段依据官方 minigame-api-typings；部分设备不返回 safeArea。
 */
export interface WindowMetrics {
    windowWidth: number;
    windowHeight: number;
    screenTop?: number;
    statusBarHeight: number;
    safeArea?: {
        top: number;
        bottom: number;
        left: number;
        right: number;
    };
}
export interface MenuBounds {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
}
/** 城门到村内底边的默认表现倍率，适用于白天英雄和停放载具。 */
const VILLAGE_ACTOR_DEPTH: Readonly<{ far: number; near: number }> = { far: .96, near: 1.04 };
export function villageActorScale(layout: GameLayout, y: number, range = VILLAGE_ACTOR_DEPTH): number {
    const depth = Math.max(0, Math.min(1, (y - layout.gateY) / (layout.footerTop - layout.gateY)));
    return (range.far + (range.near - range.far) * depth) * (layout.battlePerspective ? COMPACT_VILLAGE.actorScale : 1);
}
/** 固定720宽、动态高度的纯表现布局，不修改PATH/PADS、射程或战斗推进速度。
 * 地图北端140给高级塔顶部留白，城墙足底830、底边1038来自原VillageScene；只映射位置，图片不拉伸。
 */
export class GameLayout {
    readonly height: number;
    readonly safeTop: number;
    readonly safeBottom: number;
    readonly resourcesX: number;
    readonly resourcesY: number;
    readonly statusY: number;
    readonly leftControlsY: number;
    readonly rightControlsY: number;
    readonly rightInset: number;
    readonly mapTop: number;
    readonly footerTop: number;
    private readonly standardBattleHeight: number;
    constructor(window: WindowMetrics, menu: MenuBounds, public battlePerspective = false) {
        const scale = LAYOUT.width / window.windowWidth;
        this.height = window.windowHeight * scale;
        // 本游戏为showStatusBar:false的全屏窗口；screenTop缺失时顶部起点为0。
        // 只补缺失字段，保留平台提供的有效偏移；三处屏幕到窗口换算必须共用同一起点，避免NaN使整屏不可见。
        const screenTop = window.screenTop === undefined ? 0 : window.screenTop;
        // 无safeArea时按真实状态栏/窗口边界布局，不猜刘海型号或固定底部手势高度。
        this.safeTop = Math.max(0, (window.safeArea ? window.safeArea.top : window.statusBarHeight) - screenTop) * scale;
        this.safeBottom = Math.min(window.windowHeight, window.safeArea ? window.safeArea.bottom - screenTop : window.windowHeight) * scale;
        const top = HUD.top, hasMenu = menu.width > 0 && menu.height > 0;
        const menuBottom = hasMenu ? (menu.bottom - screenTop) * scale : this.safeTop;
        this.resourcesX = Math.max(0, window.safeArea?.left ?? 0) * scale + top.inset;
        this.rightInset = Math.max(0, window.windowWidth - (window.safeArea?.right ?? window.windowWidth)) * scale;
        const resourceRight = this.resourcesX + HUD.resource.width + top.menuGap;
        const menuLeft = menu.left * scale - top.moreGamesWidth;
        const alignedTop = (menu.top + menu.bottom - screenTop * 2) * scale / 2 - HUD.resource.height / 2;
        const belowMenu = hasMenu && resourceRight > menuLeft;
        const systemBottom = Math.max(this.safeTop, menuBottom);
        this.resourcesY = belowMenu ? systemBottom + top.menuGap : Math.max(this.safeTop + top.menuGap, hasMenu ? alignedTop : 0);
        this.statusY = this.resourcesY + HUD.resource.height + top.statusGap;
        this.leftControlsY = this.statusY + top.statusHeight + top.sideGap;
        // 顶部可见地形继续铺到屏幕边缘，战场入口从设备胶囊下方映射，给炮口和顶部读数留净空。
        this.mapTop = belowMenu ? this.resourcesY + HUD.resource.height : systemBottom;
        this.rightControlsY = systemBottom + top.sideGap;
        // 先求历史画幅，再按当前六塔确认稿把村内余量交给守村路。
        this.footerTop = this.safeBottom - LAYOUT.footerHeight;
        const mapHeight = this.footerTop - this.mapTop;
        this.standardBattleHeight = Math.min(LAYOUT.battleMax, mapHeight - LAYOUT.villageMin, Math.max(LAYOUT.battleMin, mapHeight * LAYOUT.battleRatio));
    }
    get gateY() {
        const villageHeight = this.footerTop - this.mapTop - this.standardBattleHeight;
        const { roadGain, villageRatio, minimumVillageHeight } = COMPACT_VILLAGE;
        const extraRoad = this.battlePerspective
            ? Math.max(0, Math.min(roadGain, Math.round(villageHeight * villageRatio), villageHeight - minimumVillageHeight)) : 0;
        return this.mapTop + this.standardBattleHeight + extraRoad;
    }
    get personScale() {
        // 基础成人画布86～90，再应用统一的村民显示倍率。
        const personWidth = Math.min(LAYOUT.personMax, LAYOUT.personMin + Math.max(0, this.footerTop - this.gateY - LAYOUT.personGrowthHeight) / LAYOUT.personGrowthStep);
        return personWidth / LAYOUT.personBase * LAYOUT.personDisplayScale;
    }
    /** 切换地图时保留旧投影用于反算脚点，窗口和安全区仍使用同一份数据。 */
    forBattlePerspective(enabled: boolean) {
        return enabled === this.battlePerspective ? this
            : Object.assign(Object.create(GameLayout.prototype) as GameLayout, this, { battlePerspective: enabled });
    }
    worldY(y: number): number {
        return y <= LAYOUT.referenceGate ? this.mapTop + (y - LAYOUT.referenceTop) / LAYOUT.referenceBattleHeight * (this.gateY - this.mapTop)
            : this.gateY + (y - LAYOUT.referenceGate) / LAYOUT.referenceVillageHeight * (this.footerTop - this.gateY);
    }
    /** 换窗口时把现有行人位置转换回基准地图，随后映射到新区域；不重建游戏状态。 */
    referenceY(y: number): number {
        return y <= this.gateY ? LAYOUT.referenceTop + (y - this.mapTop) / (this.gateY - this.mapTop) * LAYOUT.referenceBattleHeight
            : LAYOUT.referenceGate + (y - this.gateY) / (this.footerTop - this.gateY) * LAYOUT.referenceVillageHeight;
    }
}
