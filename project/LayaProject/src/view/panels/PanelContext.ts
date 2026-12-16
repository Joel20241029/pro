import { ResourcePreparation } from "../../platform/ResourcePreparation";
import type { GameState, HeroChoice } from "../../game/GameState";
import type { BattleSimulation } from "../../game/BattleSimulation";
import { GameSession } from "../../game/GameSession";
import { Command } from "../../game/VillageRules";
import type { GuideTrack } from "../../storage/VillageGuides";
import { WechatPlatform } from "../../platform/WechatPlatform";
import { SpriteFrames } from "../SpriteFrames";
import { UiWidgets } from "../UiWidgets";
import type { TowerKind } from "../../config/DefenseConfig";
import type { PanelHelpText } from "../PanelHelp";
import type { HeroDrawCue, LaohuCue } from "../../config/AudioConfig";
import type { LaohuRound, LaohuReels } from "../../game/Laohu521";
/** 二次确认只保存本次操作的展示报价。实际扣费仍由原命令校验和提交。 */
export type SpendDetails = {
    title: string;
    actionText: string;
    /** 只在标题隐藏身份时显示小头像，供玩家确认选中的对象。 */
    image?: string;
    avatarOnly?: boolean;
    detail?: string;
    starChange?: readonly [number, number];
    coins?: number;
    quantity?: string;
    showBadge?: boolean;
};
export type ShopCatalogPage = "heroes" | "patrol" | "tactics";
export type Panel = {
    type: string;
    /** 退出选项只对打开面板时的那一局生效，同一夜重来后关闭旧面板。 */
    nightExitBattle?: BattleSimulation;
    id?: string;
    index?: number;
    scroll?: number;
    /** 村委会中浏览的人选和今晚出战人选分开。回到名单仍显示原卡片和滚动位置。 */
    heroPreview?: HeroChoice;
    /** 卡片的合成链接只滚动到对应的名册行，继续由玩家点原有合成按钮。 */
    heroFocus?: HeroChoice;
    /** 立绘浮层只存在于当前英雄名册或资料页，关闭后保留本页的滚动与页签。 */
    heroPortrait?: HeroChoice;
    bbqTest?: true;
    bbq?: import("./BarbecuePanel").BarbecueScene;
    /** 播放游标只在本次打开期间存在，窗口重绘时也不会重放已发出的音效。 */
    patrolPreview?: (seconds: number) => void;
    heroDrawMotion?: { after: number; started?: number; cue?: HeroDrawCue };
    /** 仅在本次打开中展示已揭晓的序号。存档回执仍由抽卡事务保留。 */
    heroRevealedSerial?: number;
    /** 从测试工具进入的一次大奖演示。关闭后随面板销毁。 */
    laohuJackpotTest?: true;
    /** 鼠标反馈和滚轮位移只跟随当前面板与已提交的那次结果。 */
    laohuMotion?: { before: LaohuRound | undefined; from: LaohuReels; started?: number; audioStage?: "spin" | "settled" };
    /** 已停轮的气泡展示秒数，面板或资源栏重绘时续播，仅属于这次打开的面板。 */
    laohuTipElapsed?: number;
    /** 本次点击请求的回执。结算提交并揭晓后消费一次，重新打开面板不补播。 */
    laohuPayout?: { before: LaohuRound | undefined };
    /** 领取前的同名卡数用于读取本次提交结果，重绘期间保留已经确认的卡数。 */
    chickenChest?: { coins: number; beforeCards: number; cards?: number; elapsed: number; flying: boolean };
    /** 仅当前面板播放，状态及奖励以已经保存的进度为准。 */
    expressMotion?: { kind: "send" | "bonus"; beforeDelivered: number; beforeCards: number; elapsed: number; flying: boolean };
    /** 候选高亮只保存在打开的面板，战斗或存档以实际提交结果为准。 */
    preview?: string;
    pendingChoice?: { accepted: (state: GameState) => boolean; back: Panel };
    spend?: SpendDetails & { commit: () => void };
    /** 仅本次面板进入的条目身份顺序，不进入存档。 */
    rowOrder?: string[];
    /** 战技详情/战前返回链仅用于当前面板，保存失败时保留，成功后按来源导航。 */
    back?: Panel;
    pendingTactic?: { id: string | null; slot: number; openingEquip: boolean };
    /** 只在这次购买的存档提交成功后选中新槽。 */
    pendingSlotUnlock?: number;
    /** 确认前的塔型与等级快照，用于防止重复提交和校验成功结果。 */
    towerChange?: { from: TowerKind | null; level: number; to?: TowerKind; submitted?: boolean };
    tab?: number;
    /** 标签换页后为新的选中按钮延续松手动效，在本次渲染消费。 */
    tabFeedback?: boolean;
    /** 商城打开期间分别保存消耗品与弹药列表的位置。 */
    shopScroll?: [number?, number?];
    /** 同一次打开商城期间记住卡册分类和各自的列表位置，返回时沿用原面板。 */
    shopCatalog?: { page: ShopCatalogPage; scroll: Partial<Record<ShopCatalogPage, number>>; tabFeedback?: boolean };
    /** 背包页签和杂物列表位置独立于精华选择及普通道具列表。 */
    backpackPage?: "items" | "loot";
    lootId?: string;
    lootScroll?: number;
    /** 玩法说明每一页保留各自的阅读位置。 */
    guideScroll?: (number | undefined)[];
    /** 岗位链接携带原岗位和当前人员，仍打开同一村民名册。 */
    rosterTarget?: "factory" | "tower";
    rosterFocus?: string;
    /** 电子厂满员时，在同一列表为此人选一位现任工人换下。 */
    rosterIncoming?: string;
};
/** 绘制模块只访问这些明确服务；current 由 GamePanels 唯一持有，滚动回调沿用同一个 Panel 对象。 */
export interface PanelContext {
    readonly game: GameSession;
    readonly resources: ResourcePreparation;
    readonly art: SpriteFrames;
    readonly platform: WechatPlatform;
    readonly ui: UiWidgets;
    current: Panel | null;
    readonly refresh: () => void;
    readonly heroDrawSound?: (cue: HeroDrawCue | null) => void;
    readonly laohuSound?: (cue: LaohuCue | null) => void;
    readonly expressSound?: (playing: boolean) => void;
    unreadTactic(id: string): boolean;
    markTacticRead(id: string): void;
    guideSeen(track: GuideTrack): boolean;
    finishGuide(track: GuideTrack): void;
    open(panel: Panel, preserve?: boolean): void;
    close(): void;
    send(command: Command, keep?: boolean): void;
    confirmSpend(details: SpendDetails, commit: () => void): void;
    modal(title: string, subtitle: string, close?: boolean, size?: {
        width: number;
        height: number;
        hideHeading?: boolean;
        headerControls?: { centerY: number; buttonSize: number; right: number };
    }, help?: PanelHelpText): Laya.Sprite;
    draw(state: GameState, panel: Panel): void;
}
