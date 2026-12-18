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
    /** 左卡标题或英雄升星前后的星级。 */
    benefit: string | readonly [before: number, after: number];
    icon?: string;
    detail?: string;
    showBadge?: boolean;
} & ({ coins: number; material?: never } | { material: ConfirmMaterial; coins?: never });

/** 按实际道具或英雄卡显示单次消耗，不从说明文字反解数量。 */
export type ConfirmMaterial = { image: string; count: number; name: string; avatarOnly?: boolean };
export type ShopCatalogPage = "heroes" | "patrol" | "tactics";
export type Panel = {
    endless?: boolean;
    type: string;
    /** 退出选项只对打开面板时的那一局生效，同一夜重来后关闭旧面板。 */
    nightExitBattle?: BattleSimulation;
    id?: string;
    index?: number;
    scroll?: number;
    /** 村委会中浏览的人选和今晚出战人选分开。回到名单仍显示原卡片和滚动位置。 */
    heroPreview?: HeroChoice;
    /** 当前卡片只决定固定操作栏，不写入出战阵容。 */
    heroSelection?: HeroChoice;
    /** 卡册选中项只决定操作栏，preview 单独记录是否正在读资料。 */
    tacticSelection?: string;
    /** 抽卡结果首次到达名册时选中并滚到该英雄，之后保留玩家自己的滚动位置。 */
    heroFocus?: HeroChoice;
    /** 立绘浮层只存在于当前英雄名册或资料页，关闭后保留本页的滚动与页签。 */
    heroPortrait?: HeroChoice;
    bbqTest?: true;
    /** 白天测试面板的一次性演出请求，由 GameView 在当次刷新中取走，不进入村庄命令。 */
    photoTest?: "opening" | HeroChoice;
    clinicTest?: true;
    clinicScene?: import("./ClinicPanel").ClinicScene;
    bbq?: import("./BarbecuePanel").BarbecueScene;
    /** 播放游标只在本次打开期间存在，窗口重绘时也不会重放已发出的音效。 */
    patrolPreview?: (seconds: number) => void;
    /** 本次备战列阵的画面时钟。切页注销绘制，返回时沿用已经走过的时间。 */
    preparationTime?: number;
    preparationPreview?: (seconds: number) => void;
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
    /** 商城打开期间按各商品页签分别记住滚动位置。 */
    shopScroll?: number[];
    /** 页内选中的货位与只读详情均不进入购买指令或存档。 */
    shopSelection?: number[];
    shopDetails?: boolean;
    shopPreview?: (seconds: number) => void;
    /** 仅供战斗道具选择页使用，筛选不改变已携带的物品。 */
    onlyAvailable?: boolean;
    /** 本次守村准备选择的一件道具；返回英雄、补给等页面后沿用，退出备战即撤销。 */
    battleItem?: import("../../config/ShopConfig").BattleItemId;
    /** 同一次打开商城期间记住卡册分类和各自的列表位置，返回时沿用原面板。 */
    shopCatalog?: { page: ShopCatalogPage; scroll: Partial<Record<ShopCatalogPage, number>>; tabFeedback?: boolean };
    /** 背包页签和杂物列表位置独立于精华选择及普通道具列表。 */
    backpackPage?: "items" | "loot";
    lootId?: string;
    lootScroll?: number;
    /** 玩法说明每一页保留各自的阅读位置。 */
    guideScroll?: (number | undefined)[];
    /** 仅自动弹出的村民页需要保存关闭回执。失败重试期间保留同一页。 */
    dismissingLabor?: boolean;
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
    readonly prepareCoinClaim?: (icon: Laya.Sprite, coins: number | "labor") => void;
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
