import { endlessStage } from "../game/Endless";
import { endlessDelivery } from "./AirdropVisuals";
import { ENDLESS } from "../config/EndlessConfig";
import { clinicDay } from "../game/Clinic";
import { PATROL } from "../config/PatrolConfig";
import { WORLD_ART } from "./config/WorldArtConfig";
import { specialPreview } from "./SpecialNightView";
import { TOWER_AMMO } from "../config/DefenseConfig";
import { FEATURE_WINS, featureUnlocked } from "../config/DailyTaskConfig";
import { ITEMS, REWIND, PERMIT, XUCHAO_CALL } from "../config/ShopConfig";
import { BLAST_TACTIC, DRAGON_POISON, tacticDefinition } from "../config/TacticConfig";
import { dailyTasksClaimable } from "../game/DailyTaskState";
import { HUD, LAYOUT } from "./config/HudConfig";
import { GameSession } from "../game/GameSession";
import { populationCounts } from "../game/Population";
import { capacity, economy } from "../game/VillageRules";
import { GameState } from "../game/GameState";
import { RULE } from "../game/GameConfig";
import { gateCapacity } from "../game/Growth";
import { SpriteFrames } from "./SpriteFrames";
import { layoutVillage, TOWER_VIEW } from "./VillageScene";
import { GameLayout } from "./GameLayout";
import { C, UI } from "./UiTheme";
import { UiWidgets } from "./UiWidgets";
import { GamePanels } from "./GamePanels";
import { amount } from "./ViewText";
import { actionHints, actionHintsBlocked, villageBuildingActionHints } from "./ActionHints";
import { itemActionHints } from "./panels/ItemPanels";
import { tacticActionReady } from "./panels/TacticLoadoutPanels";
import { patrolActionHints } from "./PatrolActionHints";
import { NightControls } from "./NightControls";
import { XUYONG_EXPRESS as FEATURE_EXPRESS } from "../config/XuyongExpressConfig";
import { SIDE_FEATURES, TACTIC_UI } from "./config/TacticUiConfig";
import { SHIELD_VISUAL } from "./config/ShieldVisualConfig";
import { ACTIVITY_VISIT, guideText } from "./config/StarterGuideConfig";
import type { Activity } from "./ActivityTip";
interface WorldHudAnchors { towerAnchor(index: number): { x: number; y: number }; gateAnchor(): { x: number; y: number }; }
/** 图标只占右侧炮塔外的窄空地，效果多时向下增加行。 */
const NIGHT_EFFECTS = { width: 122, margin: 8, titleHeight: 28, cell: 38, rowHeight: 48, columns: 3, icon: 26 } as const;
/** 日间活动常驻右侧，可独立于左侧功能菜单操作。 */
const RIGHT_FEATURE_COLUMN = "RightFeatureColumn";
/** 六塔地图从远到近的铭牌左缘和宽度，按 720 宽地图的路肩和侧栏留白调整，仅影响塔下标识。 */
const TOWER_PLATE_ROWS = [
    { left: 138, right: 458, width: 124 },
    { left: 118, right: 478, width: 124 },
    { left: 114, right: 488, width: 118 }
] as const;
/** 常驻信息与操作区。每次 refresh 重画 chrome；战斗帧只更新文字、血条，不重建按钮。 */
export class GameHud {
    readonly node = new Laya.Sprite();
    private hp!: Laya.Text;
    private gateGauge: Laya.Sprite | null = null;
    private drawnGate?: { node: Laya.Sprite; ratio: number; protectedGate: boolean };
    private gateShield: Laya.Sprite | null = null;
    private gateAnchorY = 0;
    private shieldCompact = false;
    private nightControls: NightControls | null = null;
    private itemSlot?: { node: Laya.Sprite; face: Laya.Sprite; icon: Laya.Sprite; tip: Laya.Text; hint?: string; teach: boolean };
    private permitNotice?: { node: Laya.Sprite; seals: Laya.Sprite[]; label: Laya.Text };
    private nightStatus: Laya.Text | null = null;
    private burstHud?: {
        spent: number; balance: (spent: number) => Laya.Sprite;
        debit: Laya.Text; status: Laya.Sprite; ribbon: Laya.Sprite; timer: Laya.Text;
    };
    private nightEffects: Laya.Sprite | null = null;
    private shownNightEffects = "";
    private buildHints: Laya.Sprite[] = [];
    private hintSeconds = 0;
    private sideExpanded = false;
    private sideMenu: Laya.Sprite | null = null;
    private readonly openedForGuides = new Set<string>();
    private sideMenuBadge: Laya.Sprite | null = null;
    coinIcon: Laya.Sprite | null = null;
    readonly featureButtons: Laya.Sprite[] = [];
    onActivityOpened?: (panel: Activity) => void;
    startButton: Laya.Sprite | null = null;
    tacticBadge: Laya.Sprite | null = null;
    constructor(private game: GameSession, private art: SpriteFrames, private ui: UiWidgets, private panels: GamePanels, private refresh: () => void) { }
    private streamBag?: Laya.Text;
    private delivery?: () => void;
    clear() {
        this.streamBag = undefined;
        this.delivery = undefined;
        this.gateGauge = this.gateShield = null;
        this.drawnGate = undefined;
        this.nightControls = null;
        this.itemSlot = undefined;
        this.permitNotice = undefined;
        this.nightStatus = null;
        this.burstHud = undefined;
        this.nightEffects = null;
        this.shownNightEffects = "";
        this.buildHints.length = 0;
        this.startButton = this.tacticBadge = null;
        this.coinIcon = null;
        this.featureButtons.length = 0;
        this.sideMenu = this.sideMenuBadge = null;
        this.node.destroyChildren();
        this.node.graphics.clear();
    }
    resetSideMenu() {
        this.sideExpanded = false;
        this.openedForGuides.clear();
    }
    featureTarget(name: string, openForGuide = false) {
        const entry = this.featureButtons.find(button => button.name === name);
        if (entry?.parent === this.node || entry?.parent?.name === RIGHT_FEATURE_COLUMN) return entry.visible ? entry : undefined;
        if (openForGuide && entry?.visible && !this.openedForGuides.has(name)) {
            this.openedForGuides.add(name);
            if (!this.sideExpanded) {
                this.sideExpanded = true;
                this.refresh();
                return undefined;
            }
        }
        return this.sideExpanded && entry?.visible ? entry : openForGuide ? undefined : this.sideMenu ?? undefined;
    }
    /** 主面板侧栏独立换肤。沿用按钮的点击、果冻按压及固定热区。 */
    private sideButton(parent: Laya.Sprite, title: string, x: number, y: number,
        size: number, art: string, action: () => void, enabled = true) {
        const button = this.ui.button(parent, title, x, y, size, action, C.muted, size, enabled);
        const face = button.getChildByName("buttonFace") as Laya.Sprite;
        face.graphics.clear();
        // 标题和图案共用定稿裁片。保留按钮名称和标题节点供引导与自动化定位，避免重复绘字。
        face.getChildByName("buttonText").visible = false;
        const extent = HUD.sideButton.artSize, offset = (size - extent) / 2;
        this.ui.image(face, art, offset, offset, extent, extent, false).name = "buttonIcon";
        if (!enabled) face.alpha = .55;
        return button;
    }
    draw(s: GameState, layout: GameLayout, scene: ReturnType<typeof layoutVillage>, anchors: WorldHudAnchors, shownFeatures: number = SIDE_FEATURES.length, tacticUnread = false, revealingFeature?: string, displayedCoins = s.coins) {
        const battle = this.game.battle, bottomY = layout.footerTop;
        const blocked = actionHintsBlocked(this.game);
        const hints = actionHints(s, blocked);
        const resource = HUD.resource, top = HUD.top, night = s.phase === "NIGHT";
        const resourceWidth = night ? top.nightStatusWidth : resource.width;
        const readouts = this.node.addChild(new Laya.Sprite()).pos(layout.resourcesX, layout.resourcesY)
            .size(resourceWidth, resource.height);
        readouts.name = "VillageResourceReadout";
        const half = resourceWidth / 2, cell = (night ? resourceWidth : half) - 2 * resource.cellInset, radius = resource.radius;
        const cellHeight = night ? resource.height / 2 : resource.height;
        const resourceFont = night ? UI.mapLabel : resource.font;
        readouts.graphics.drawRoundRect(0, 3, resourceWidth, resource.height, radius, radius, radius, radius, C.outline);
        readouts.graphics.drawRoundRect(0, 0, resourceWidth, resource.height, radius, radius, radius, radius, C.cream, C.trim, 2);
        if (night) readouts.graphics.drawLine(12, cellHeight, resourceWidth - 12, cellHeight, C.trim, 1);
        else readouts.graphics.drawLine(half, 12, half, resource.height - 12, C.trim, 2);
        // 离手才暂扣。结算后由已提交余额接管，不从上一局的演出再次扣款。
        const balance = (spent: number) => this.ui.iconValue(readouts, "icon_coin", amount(displayedCoins - spent, true), resource.cellInset, 0,
            cell, cellHeight, C.ink, resourceFont);
        this.coinIcon = balance(battle?.caodazhuang?.coinsSpent ?? 0);
        this.ui.iconValue(readouts, "icon_population", `${amount(populationCounts(s).total, true)}/${amount(capacity(s), true)}`, (night ? 0 : half) + resource.cellInset, night ? cellHeight : 0,
            cell, cellHeight, C.ink, resourceFont);
        if (s.phase === "DAY" && !blocked) {
            const population = readouts.addChild(new Laya.Sprite()).pos(half, 0).size(half, resource.height);
            population.name = "PopulationHotspot";
            this.ui.bindClick(population, () => this.panels.open({ type: "people" }));
        }
        const statusWidth = night ? top.nightStatusWidth : top.statusWidth;
        const status = this.node.addChild(new Laya.Sprite()).pos(layout.resourcesX, layout.statusY).size(statusWidth, top.statusHeight);
        status.name = "VillageStatusChip";
        const statusRadius = top.statusHeight / 2;
        status.graphics.drawRoundRect(0, 0, statusWidth, top.statusHeight, statusRadius, statusRadius, statusRadius, statusRadius,
            night ? C.nightRibbon : C.dayRibbon);
        const textInset = UI.frameText.compactX;
        this.nightStatus = this.ui.label(status, night ? `守村 · ${amount(s.completed)}波`
            : `第 ${s.day} 天 · 已守 ${amount(s.completed)} 波`, textInset, 4,
            statusWidth - 2 * textInset, 22, C.lightEdge, true, top.statusHeight - 8);
        this.nightStatus.align = "center";
        this.nightStatus.wordWrap = false;
        this.nightStatus.overflow = Laya.Text.SHRINK;
        if (battle?.caodazhuang && this.art.ready("night")) {
            const debit = this.ui.label(readouts, "−1", resourceWidth - 10, 0, 44, 27, "#ffeba1", true, 32);
            debit.name = "CaodazhuangDebit";
            debit.stroke = 4; debit.strokeColor = "#5e2315"; debit.align = "center";
            // 暂借左侧波数的位置，保持道路、首领血条和空投区域清晰。
            const ribbon = this.ui.image(this.node, "fx_spin_mud_brush", status.x - 12, status.y - 5,
                statusWidth + 24, top.statusHeight + 10, false);
            ribbon.name = "CaodazhuangBurstClock";
            const timer = this.ui.label(ribbon, "", 13, 0, statusWidth - 2, 24, "#ffe791", true, ribbon.height);
            timer.align = "center"; timer.wordWrap = false; timer.stroke = 2; timer.strokeColor = "#693414";
            debit.visible = ribbon.visible = false;
            this.burstHud = { spent: battle.caodazhuang.coinsSpent, balance, debit, status, ribbon, timer };
        }
        const side = TACTIC_UI.side, sideX = layout.resourcesX - top.inset + side.x;
        if (battle) {
            const effects = this.nightEffects = this.node.addChild(new Laya.Sprite());
            effects.name = "NightEffects";
            effects.pos(LAYOUT.width - NIGHT_EFFECTS.width - NIGHT_EFFECTS.margin - layout.rightInset, layout.rightControlsY);
            effects.mouseEnabled = effects.visible = false;
            this.drawNightEffects();
        }
        // 开村即开放的入口也参与排布；其余入口按已提交的最高守夜记录逐项开放。
        if (s.phase !== "NIGHT") {
            const itemHints = itemActionHints(this.game, s, blocked);
            const right = HUD.activity;
            const unlocked = SIDE_FEATURES.filter(({ panel }) => {
                if (panel === "clinic" && this.game.temporaryTestActive) return false;
                const currentVillage = panel === "chickenStreak" || panel === "xuyongExpress" || panel === "clinic";
                return featureUnlocked(currentVillage ? s.completed : s.legacy.bestNight, panel);
            });
            const rightEntries = unlocked.filter(entry => entry.category === "activity");
            const showTest = this.game.testEntryEnabled && s.phase === "DAY";
            // 白天首格给设置，功能按钮在下一格；无设置的阶段由功能按钮占首格。
            const step = side.size + side.gap, menuY = layout.leftControlsY + (s.phase === "DAY" ? step : 0);
            const layer = this.node.addChild(new Laya.Sprite());
            layer.name = "SideMenuLayer";
            layer.zOrder = 1;
            layer.mouseEnabled = true;
            if (unlocked.some(entry => entry.name === revealingFeature && entry.category !== "activity")) this.sideExpanded = true;
            const menu = this.sideMenu = this.sideButton(layer, this.sideExpanded ? "收起" : "功能", sideX, menuY,
                side.size, this.sideExpanded ? "hud_side_collapse" : "hud_side_menu", () => {
                    this.sideExpanded = !this.sideExpanded;
                    this.refresh();
                });
            menu.name = "SideMenuToggle";
            if (s.phase === "DAY")
                this.sideButton(layer, "设置", sideX, layout.leftControlsY, side.size, "hud_side_settings",
                    () => this.panels.open({ type: "settings" }));
            // 保持按钮原尺寸和固定行距，短屏的末项可以越过城墙位置。
            const column = layer.addChild(new Laya.Sprite()).pos(sideX, menuY + step);
            column.name = "SideMenuColumn";
            column.visible = column.mouseEnabled = this.sideExpanded;
            const rightColumn = layer.addChild(new Laya.Sprite()).pos(LAYOUT.width - right.right - right.size - layout.rightInset,
                layout.rightControlsY);
            rightColumn.name = RIGHT_FEATURE_COLUMN;
            let leftSlot = 0, rightSlot = 0;
            unlocked.forEach(entry => {
                const onRight = rightEntries.some(rightEntry => rightEntry === entry);
                const spec = onRight ? right : side;
                const slot = onRight ? rightSlot++ : leftSlot++;
                const b = this.sideButton(onRight ? rightColumn : column, entry.title, 0, slot * (spec.size + spec.gap),
                    spec.size, "hud_side_" + entry.panel, () => {
                        this.panels.open({ type: entry.panel });
                        if (entry.category === "activity" && this.panels.current?.type === entry.panel)
                            this.onActivityOpened?.(entry.panel);
                    });
                b.name = entry.name;
                b.visible = FEATURE_WINS[entry.panel] === 0 || SIDE_FEATURES.indexOf(entry) < shownFeatures;
                b.mouseEnabled = b.visible;
                this.featureButtons.push(b);

                const dot = HUD.sideButton.dot;
                if (entry.panel === "dailyTasks" && !blocked && dailyTasksClaimable(s, this.game.taskDate))
                    this.ui.actionBadge(b, "DailyTasksActionHint", dot);
                if (b.visible && !blocked && s.phase === "DAY") {
                    const streak = s.chickenStreak, express = s.xuyongExpress;
                    if (entry.panel === "clinic" && (s.clinic?.patient || clinicDay(s, this.game.taskDate).remaining ||
                        !this.panels.guideSeen(ACTIVITY_VISIT.clinic)))
                        this.ui.actionBadge(b, "ClinicVisitHint", dot);
                    if (entry.panel === "laohu521" && !this.panels.guideSeen(ACTIVITY_VISIT.laohu521))
                        this.ui.actionBadge(b, "Laohu521VisitHint", dot);
                    if (entry.panel === "chickenStreak" &&
                        (streak && !streak.failed && streak.wins === streak.target || !this.panels.guideSeen(ACTIVITY_VISIT.chickenStreak)))
                        this.ui.actionBadge(b, "ChickenStreakChestHint", dot);
                    if (entry.panel === "xuyongExpress" &&
                        (express && (express.orders > 0 || express.delivered === FEATURE_EXPRESS.ordersPerBonus) ||
                            !this.panels.guideSeen(ACTIVITY_VISIT.xuyongExpress)))
                        this.ui.actionBadge(b, "XuyongExpressOrderHint", dot);
                }
                if ((entry.panel === "shop" || entry.panel === "backpack") && itemHints[entry.panel])
                    this.ui.actionBadge(b, `ActionHint:${entry.panel}`, dot);
                if (!onRight && !this.sideExpanded && b.visible && !this.sideMenuBadge &&
                    (entry.panel === "shop" || entry.panel === "backpack") && itemHints[entry.panel])
                    this.sideMenuBadge = this.ui.actionBadge(menu, "SideMenuActionHint", dot);
            });
            if (showTest) {
                const testY = leftSlot * step;
                // 短屏将仅开发可见的测试按钮放在末项旁边，给底栏的守村奖励腾出空间。
                const fits = column.y + testY + side.size <= bottomY;
                const test = this.sideButton(column, "测试", fits ? 0 : step, fits ? testY : testY - step,
                    side.size, "hud_side_test", () => this.panels.open({ type: "testTools" }), !blocked);
                test.name = "TestJumpButton";
            }
        }
        const gate = battle ? battle.effectiveGate : s.gate, gateAnchor = anchors.gateAnchor();
        this.gateAnchorY = gateAnchor.y;
        this.shieldCompact = layout.gateY - layout.mapTop < SHIELD_VISUAL.compactBattleHeight;
        // 血量与血条对齐二维城门上沿，窗口重排时使用同一布局挂点。
        // 沿用资源栏的整数千进制显示，避免高等级数值变长挤到右侧塔身；血条仍按真实耐久比例绘制。
        if (s.phase === "DAY" && !blocked && !this.game.heroTrialActive && !this.game.bossTrialActive) {
            const { width, height } = HUD.gateAction;
            const door = this.node.addChild(new Laya.Sprite()).size(width, height).pos(gateAnchor.x - width / 2, layout.gateY - height);
            door.name = "GateHotspot";
            this.ui.bindClick(door, () => this.panels.open({ type: "gate" }));
            const hammer = door.addChild(new Laya.Sprite()).size(50, 50).pivot(25, 25).pos(width - 25, 48);
            hammer.name = "GateHammer";
            hammer.mouseEnabled = false;
            const danger = s.gate / gateCapacity(s) < HUD.gate.dangerRatio;
            hammer.graphics.drawCircle(25, 25, 25, danger ? C.red : "#75411d");
            hammer.graphics.drawCircle(25, 23, 22, "#ffcf68", "#ffe5a6", 2);
            this.ui.image(hammer, "icon_build", 8, 6, 34);
            if (hints.gate) this.ui.actionBadge(hammer, "GateActionHint", { size: 18, inset: 5 });
            if (danger) this.buildHints.push(hammer);
        }
        const gateLeft = gateAnchor.x - HUD.gate.width / 2, gateRight = gateAnchor.x + HUD.gate.width / 2;
        const gateTop = gateAnchor.y - HUD.gate.height - HUD.gate.barHeight - 5;
        this.hp = this.ui.label(this.node, `${amount(gate, true)}/${amount(gateCapacity(s), true)}`.replace(/\.\d(?=[kmbtq])/g, ""), gateLeft, gateTop, HUD.gate.width, HUD.gate.font, C.cream, true, HUD.gate.height);
        this.hp.name = "GateHealthReadout";
        this.hp.fontSize = HUD.gate.font;
        this.hp.stroke = HUD.gate.stroke;
        this.hp.strokeColor = "#50291f";
        this.hp.align = "center";
        this.hp.wordWrap = false;
        this.hp.overflow = Laya.Text.SHRINK;
        this.gateGauge = new Laya.Sprite();
        this.gateGauge.pos(gateAnchor.x - HUD.gate.barWidth / 2, gateAnchor.y - HUD.gate.barHeight);
        this.gateGauge.mouseEnabled = false;
        this.node.addChild(this.gateGauge);
        const shield = SHIELD_VISUAL.hud;
        this.gateShield = this.ui.image(this.node, "icon_tactic_shield",
            gateAnchor.x + HUD.gate.width / 2 + shield.iconGap,
            gateAnchor.y - HUD.gate.height - HUD.gate.barHeight - 5, shield.iconSize);
        this.gateShield.name = "GateShieldBadge"; this.gateShield.visible = !!(battle?.gateProtected || battle?.testGateInvulnerable);
        const towers = battle?.base.towers ?? (scene.pads.length > s.towers.length ? this.game.presentationBattle?.base.towers : undefined) ?? s.towers;
        for (let i = 0; i < scene.pads.length && !this.game.heroTrialActive; i++) {
            const t = towers[i], pos = anchors.towerAnchor(i);
            const b = new Laya.Sprite();
            const pad = scene.pads[i];
            // 靠近的塔按两座塔的中线划开。视觉位置与炮口位置不受点击区影响。
            const baseHitWidth = scene.revised ? scene.pads.reduce<number>((width, other) =>
                other !== pad && Math.abs(other.y - pad.y) < HUD.towerBuildHint.hitHeight
                    ? Math.min(width, Math.abs(other.x - pad.x)) : width, HUD.tower.hitWidth) : HUD.tower.hitWidth;
            let hitTop = pad.y + HUD.tower.hitY;
            let hitBottom = hitTop + (t.kind ? HUD.tower.hitHeight : HUD.towerBuildHint.hitHeight);
            const scale = scene.perspective && t.kind ? scene.towerScales[i] : 0;
            const hitWidth = Math.max(baseHitWidth, TOWER_VIEW.size * scale);
            if (scale) {
                const weaponTop = pad.y + scene.towerFootOffset - TOWER_VIEW.hudClearance * scale;
                hitTop = Math.max(layout.mapTop, Math.min(hitTop, weaponTop));
            }
            if (scene.straight) {
                const centerAbovePad = HUD.tower.hitY + HUD.tower.hitHeight / 2;
                for (const other of scene.pads) {
                    if (other === pad || (scene.perspective ? (other.x < LAYOUT.width / 2) !== (pad.x < LAYOUT.width / 2)
                        : other.x !== pad.x)) continue;
                    const divide = (other.y + pad.y) / 2 + centerAbovePad;
                    if (other.y < pad.y) hitTop = Math.max(hitTop, divide);
                    else hitBottom = Math.min(hitBottom, divide);
                }
            }
            b.pos(pad.x - hitWidth / 2, hitTop);
            b.size(hitWidth, hitBottom - hitTop);
            b.name = `TowerHotspot:${i}`;
            // 塔面板只使用 open/close 配对管理的 CHOICE 暂停。
            this.ui.bindClick(b, () => this.panels.open({ type: "tower", index: i }));
            if (!this.game.endless) this.node.addChild(b);
            if (!t.kind) {
                if (this.game.endless) continue;
                const hint = HUD.towerBuildHint;
                // 只缩放石圈上的十字；引导高亮与整块点击区不变。
                const depth = scene.perspective ? scene.towerScales[i] / scene.towerScale : 1;
                const size = Math.round(hint.size * depth);
                const icon = this.ui.image(this.node, "icon_build_plus", pos.x, pad.y - hint.centerAbovePad * depth, size);
                icon.name = `BuildTowerHint:${i}`;
                icon.pivot(size / 2, size / 2);
                icon.alpha = s.phase === "DAY" ? 1 : .28;
                if (s.phase === "DAY") this.buildHints.push(icon);
                continue;
            }
            // 紧邻城门的单行铭牌避开耐久读数。
            const left = pos.x - HUD.tower.labelWidth / 2, right = pos.x + HUD.tower.labelWidth / 2;
            const sharesGateSpace = scene.revised && pos.y < gateAnchor.y && pos.y + HUD.tower.plateHeight > gateTop &&
                right > gateLeft && left < gateRight;
            const gateOnRight = pos.x < gateAnchor.x;
            const towerLabel = TOWER_VIEW.straightLabels;
            const lastRow = scene.labelsBelowLastRow ? i >= scene.pads.length - 2 : pad.y === scene.pads[scene.pads.length - 1].y;
            const atWall = scene.expanded && lastRow && !scene.labelsBelowLastRow;
            const labelWidth = atWall ? towerLabel.wallLabelWidth : HUD.tower.labelWidth;
            const labelX = atWall ? (gateOnRight ? towerLabel.wallInset : LAYOUT.width - labelWidth - towerLabel.wallInset) : sharesGateSpace
                ? gateOnRight ? gateLeft - HUD.gate.barInset - HUD.tower.labelWidth : gateRight + HUD.gate.barInset
                : left;
            const towerInfo = `${TOWER_AMMO[t.kind].name} ${amount(t.level)}阶`;
            const labelY = atWall ? pad.y + towerLabel.wallLabelY : scene.straight ? pad.y + scene.towerFootOffset + scene.straightLabelTopGap : pos.y;
            const bank = scene.labelsBelowLastRow ? TOWER_PLATE_ROWS[Math.floor(i / 2)] : null;
            const width = bank ? bank.width : Math.min(124, labelWidth);
            const leftEdge = bank ? (gateOnRight ? bank.left : bank.right) : labelX + (labelWidth - width) / 2;
            const x = Math.round(Math.min(LAYOUT.width - width - 2, Math.max(2, leftEdge)));
            const foundation = WORLD_ART.buildingGround.tower;
            const plateTop = bank ? pad.y + scene.towerFootOffset + foundation.front * scene.towerScales[i] +
                (lastRow ? 1 : foundation.captionGap) : labelY - 2;
            const plate = this.node.addChild(new Laya.Sprite()).pos(x, Math.round(plateTop)).size(width, HUD.tower.plateHeight);
            plate.name = `TowerPlate:${i}`;
            plate.mouseEnabled = false;
            if (bank) plate.alpha = (battle ? .80 : .92) + Math.floor(i / 2) * .04;
            // 弹种徽章使用换弹面板的图标，跟随实际装填更新。
            const g = plate.graphics, rim = "#592b1d";
            const r = HUD.tower.plateHeight / 2, cy = r - 1;
            g.drawRoundRect(r, 0, width - r - 1, cy * 2, 6, 6, 6, 6, "#f6b54d", rim, 1.5);
            g.drawRoundRect(r + 2, 2, width - r - 5, cy * 2 - 4, 5, 5, 5, 5, "#264841", rim, 1);
            g.drawLine(r + 6, 3, width - 8, 3, "#528479", 1);
            g.drawCircle(r + 1, cy + 1, r, "#853c23", rim, 1.5);
            g.drawCircle(r + 1, cy, r - 1, "#eda540");
            g.drawCircle(r + 1, cy - 1, r - 3, "#fff09d");
            g.drawCircle(r + 1, cy, r - 4, "#ffe6a7", "#9b5128", 1);
            this.ui.image(plate, TOWER_AMMO[t.kind].icon, 4, cy - r + 3, 2 * r - 6).name = `TowerAmmoIcon:${i}`;
            const textX = 2 * r + 1, textWidth = width - textX - 4;
            const title = this.ui.label(plate, towerInfo, textX, 1, textWidth, 18, "#fff3c3", true, cy * 2 - 1);
            title.name = `TowerAmmo:${i}`;
            title.fontSize = 18;
            title.leading = title.stroke = 0;
            title.align = "center";
            title.valign = "middle";
            title.wordWrap = false;
            title.overflow = Laya.Text.SHRINK;
        }
        const footer = HUD.footer;
        if (s.phase === "DAY") {
            const e = economy(s), info = footer.info, wave = footer.wave, start = footer.start;
            const y = bottomY + info.y, incoming = s.wave?.entries.length || 0;
            const reward = this.node.addChild(new Laya.Sprite()).pos(info.x, y).size(info.width, info.height);
            reward.name = "NightRewardChip";
            reward.mouseEnabled = false;
            this.art.panel(reward, "panel_card", info.width, info.height);
            this.ui.iconValue(reward, "icon_coin", `基础结算 +${amount(e.total, true)}`, 0, 0, info.width, info.height, C.ink, info.font);
            const preview = this.ui.button(this.node, `来敌 ${amount(incoming, true)} ›`, wave.x, bottomY + wave.y, wave.width,
                () => this.panels.open({ type: "nightDetails", back: { type: "start" } }), C.muted, wave.height);
            preview.name = "button:本波来敌";
            const previewFace = preview.getChildByName("buttonFace") as Laya.Sprite;
            const previewText = previewFace.getChildByName("buttonText") as Laya.Text;
            previewText.fontSize = wave.font; previewText.color = C.ink;
            previewText.wordWrap = false; previewText.overflow = Laya.Text.SHRINK;
            const primary = this.ui.button(this.node, "", start.x, bottomY + start.y, start.size, () => this.panels.open({ type: "start" }), C.green, start.size);
            this.startButton = primary;
            primary.name = "button:开始守村";
            const face = primary.getChildByName("buttonFace") as Laya.Sprite;
            face.graphics.clear();
            const skin = face.addChild(new Laya.Sprite()).pos(2, 34);
            skin.name = "buttonSkin";
            this.art.panel(skin, "panel_button_gold", 168, 132);
            this.ui.image(face, "gate_stone_closed", 34, start.iconY, start.icon, 80).name = "buttonIcon";
            const caption = this.ui.label(face, "开始守村", start.textX, start.textY, start.textWidth, start.font, C.ink, true, start.textHeight);
            caption.name = "buttonText"; caption.align = "center"; caption.wordWrap = false; caption.overflow = Laya.Text.SHRINK;
            caption.stroke = 0; caption.strokeColor = C.outline;
            if (s.wave?.special) specialPreview(this.ui, primary, start.size / 2);
            else if (!this.game.temporaryTestActive && s.legacy.bestNight >= ENDLESS.unlock && !this.panels.guideSeen("endless")) {
                const badge = face.addChild(new Laya.Sprite()).pos(-5, -36);
                badge.name = "EndlessUnlocked";
                this.art.panel(badge, "panel_card", 182, 54);
                this.ui.image(badge, "panel_anchored_tip_tail", 81, 48, 20, 14);
                this.ui.label(badge, "∞", 13, 0, 42, 39, C.green, true, 53).align = "center";
                this.ui.label(badge, "无尽开启", 55, 1, 112, 25, C.ink, true, 52).align = "center";
            }
        }
        else if (s.phase === "NIGHT") {
            this.nightControls = new NightControls(this.game, this.ui, this.panels, this.refresh);
            this.nightControls.node.y = bottomY;
            this.node.addChild(this.nightControls.node);
            const r = this.game.endless;
            if (r) {
                if (r.step === "fight" && !r.flow) {
                    const stage = endlessStage(r), left = ENDLESS.boss - r.won % ENDLESS.boss - 1;
                    const strip = this.node.addChild(new Laya.Sprite()).pos(status.x, status.y + top.statusHeight + 5);
                    strip.name = "EndlessStage";
                    strip.graphics.drawRoundRect(0, 0, statusWidth, 46, 15, 15, 15, 15, "#513529d9");
                    const hint = this.ui.label(strip, stage || ("距首领 " + left + " 波"), 5, 1, statusWidth - 10, 20,
                        left ? C.lightEdge : "#ffe590", true, 29);
                    hint.align = "center";
                    const w = (statusWidth - 24) / ENDLESS.boss;
                    for (let i = 0; i < ENDLESS.boss; i++) strip.graphics.drawRoundRect(10 + i * w, 32, w - 4, 7, 3, 3, 3, 3,
                        i <= r.won % ENDLESS.boss ? "#ffd678" : "#93745d");
                }
                const review = this.ui.button(this.node, "强化 ›", 16, bottomY + 12, 149, () => {
                    if (this.game.endlessBlocked) return;
                    this.game.endlessReview = true; this.refresh();
                }, C.muted, 52, !this.game.endlessBlocked);
                const face = review.getChildByName("buttonFace") as Laya.Sprite;
                const label = face.getChildByName("buttonText") as Laya.Text;
                label.x += 18; label.fontSize = 24;
                this.ui.image(face, "chicken_streak_chest_open", 11, 7, 38);
                this.ui.image(this.node, "icon_backpack", 20, bottomY + 73, 49);
                const n = Object.values(r.loot).reduce((a, b) => a + b, 0);
                const count = this.ui.label(this.node, n + " 件", 78, bottomY + 73, 99, 24, C.lightEdge, true, 48);
                if (r.flow) this.streamBag = count;
                count.stroke = 3; count.strokeColor = C.ink;
                if (((r.step === "drop" || this.game.flightBox) && !this.game.endlessPicker && !this.game.endlessReview || this.game.endlessLast) && this.art.ready("night"))
                    this.delivery = endlessDelivery(this.game, this.art, this.ui, this.node, layout.mapTop, bottomY);
            }
            if (s.night?.battleItem?.id === PERMIT.id) {
                // 使用后竹匾消失。反馈层独立保留，重绘时直接按本场施放时刻还原。
                const node = this.node.addChild(new Laya.Sprite()).pos(LAYOUT.width / 2, layout.mapTop + (layout.gateY - layout.mapTop) * .38);
                node.name = "PermitStamps";
                node.mouseEnabled = node.visible = false;
                const seals = [-1, 1].map(side => {
                    const seal = node.addChild(new Laya.Sprite()).pos(side * 39, side * 4);
                    seal.rotation = side * 13;
                    const ink = seal.graphics;
                    ink.drawCircle(0, 0, 42, "#fff3cc", "#7e2218", 4);
                    ink.drawCircle(0, 0, 38, null, "#d22c1c", 5);
                    ink.drawCircle(0, 0, 32, null, "#d22c1c", 1.5);
                    for (const y of [-22, 22]) ink.drawPoly(0, y, [0,-6,2,-2,7,-2,3,1,4,6,0,3,-4,6,-3,1,-7,-2,-2,-2], "#c52217");
                    const mark = this.ui.label(seal, "特批", -32, -17, 64, 26, "#be2317", true, 34);
                    mark.align = "center";
                    seal.mouseEnabled = false;
                    return seal;
                });
                const label = this.ui.label(node, PERMIT.line, -194, 53, 388, 29, "#fff6bb", true, 45);
                label.align = "center";
                label.stroke = 5; label.strokeColor = "#532414";
                label.mouseEnabled = false;
                this.permitNotice = { node, seals, label };
            }
            if (battle && s.night?.battleItem && !battle.battleItemUsed) {
                const spec = HUD.battleItem, size = spec.hit, mid = size / 2;
                const y = layout.worldY(PATROL.spin.center.y) - spec.lift;
                const node = this.node.addChild(new Laya.Sprite()).size(size, size).pos(spec.x - mid, y - mid);
                node.name = "BattleItemSlot";
                const face = node.addChild(new Laya.Sprite()).size(size, size);
                face.mouseEnabled = false;
                this.ui.image(face, spec.tray, (size - spec.trayWidth) / 2, size - spec.trayHeight - 4, spec.trayWidth, spec.trayHeight);
                const item = ITEMS[s.night.battleItem.id];
                const icon = this.ui.image(face, item.icon, mid - spec.icon / 2, 13, spec.icon);
                const tip = this.ui.label(node, "", mid - 81, size - 1, 162, 22, C.lightEdge, true, 31);
                tip.html = true; tip.align = "center"; tip.stroke = 4; tip.strokeColor = C.ink; tip.mouseEnabled = false;
                this.ui.bindClick(node, () => this.game.useBattleItem(battle), face);
                this.itemSlot = { node, face, icon, tip, teach: !this.panels.guideSeen(s.night.battleItem.id === XUCHAO_CALL.id ? "callHero" : s.night.battleItem.id === PERMIT.id ? "usePermit" : s.night.battleItem.id === REWIND.id ? "rewindTape" : "callPager") };
            }
        }
        if (s.phase === "NIGHT") return;
        const nav = footer.navigation;
        HUD.navigation.forEach(({ title, panel, icon }, i) => {
            const width = nav.width;
            const button = this.ui.button(this.node, title, nav.xs[i], bottomY + nav.y, width,
                () => this.panels.open({ type: panel }), C.muted, nav.height, true, true);
            const face = button.getChildByName("buttonFace") as Laya.Sprite;
            const text = face.getChildByName("buttonText") as Laya.Text;
            text.fontSize = nav.font;
            text.color = C.ink; text.stroke = 0;
            const hitWidth = nav.hitWidth;
            button.hitArea = new Laya.Rectangle((width - hitWidth) / 2, 0, hitWidth, nav.height);
            if (panel === "patrol") this.ui.patrolPair(face, (width - 80) / 2, 0, 80);
            else this.ui.image(face, icon, (width - nav.icon) / 2, nav.iconY, nav.icon).name = "buttonIcon";
            text.pos(nav.textX, nav.textY); text.size(width - nav.textX * 2, nav.textHeight);
            text.wordWrap = false; text.overflow = Laya.Text.SHRINK;
            if (panel === "tactics") {
                button.name = "TacticsButton";
                this.featureButtons.push(button);
                if (!blocked && (tacticUnread || tacticActionReady(s)))
                    this.tacticBadge = this.ui.actionBadge(button, "TacticActionHint", nav.dot);
            } else if (panel === "patrol") {
                const patrol = patrolActionHints(s, blocked);
                if (patrol.upgrade || patrol.skillUpgrade) this.ui.actionBadge(button, "PatrolActionDot", nav.dot);
            } else if (panel === "heroCommittee" ? villageBuildingActionHints(s, blocked).committee : hints[panel]) this.ui.actionBadge(button, `ActionHint:${panel}`, nav.dot);
        });
    }
    update() {
        const s = this.game.state, battle = this.game.battle;
        if (!s)
            return;
        this.delivery?.();
        if (this.streamBag && this.game.endless?.flow) {
            const total = Object.values(this.game.endless.loot).reduce((n, x) => n + x, 0) + this.game.pendingStreamLoot;
            this.streamBag.text = total + " 件";
        }
        this.nightControls?.update();
        if (this.itemSlot && battle) {
            const { node, face, icon, tip, teach } = this.itemSlot;
            node.visible = !battle.battleItemUsed && !battle.outcome;
            const ready = this.game.canUseBattleItem;
            node.mouseEnabled = node.visible && ready;
            face.alpha = ready ? 1 : .56;
            icon.y = ready ? 13 - 2 * Math.sin(4 * battle.tick * RULE.step / battle.normalPace) : 13;
            const drop = battle.airdrop;
            const hint = s.night?.battleItem?.id === XUCHAO_CALL.id ? (ready && teach ? "点我叫兄弟" : "") :
                s.night?.battleItem?.id === PERMIT.id ?
                (battle.permitPending ? "选第二招" : ready ? "点我特批" : !battle.bellTicks && teach ? "先放战技" : "") :
                s.night?.battleItem?.id === REWIND.id ?
                (ready ? (teach ? "点我倒带" : "") : !battle.battleItemReady ? "等待来敌" : "") :
                ready ? (teach ? "点我叫金伞" : "") :
                drop?.busy(battle.tick) ? (drop.active(battle.tick) ? "强化中" : "空投中") : "";
            if (this.itemSlot.hint !== hint) {
                this.itemSlot.hint = hint;
                tip.text = guideText(hint, "field");
            }
        }
        if (this.permitNotice && battle) {
            const { node, seals, label } = this.permitNotice, age = battle.permitAge;
            node.visible = age !== undefined && age < PERMIT.noticeSeconds;
            if (age !== undefined && node.visible) {
                node.alpha = Math.min(1, (PERMIT.noticeSeconds - age) / .32);
                for (let i = 0; i < seals.length; i++) {
                    const seal = seals[i], elapsed = age - i * PERMIT.stampGap;
                    seal.visible = elapsed >= 0;
                    if (!seal.visible) continue;
                    const scale = 1 + .6 * (1 - Math.min(1, elapsed / .1)) ** 2
                        - .09 * Math.sin(Math.PI * Math.min(1, elapsed / .16));
                    seal.scale(scale, scale);
                }
                label.alpha = Math.max(0, Math.min(1, (age - PERMIT.stampGap) / .12));
            }
        }
        this.drawNightEffects();
        if (battle) {
            const ringing = !battle.outcome && battle.bellTicks > 0, seconds = Math.ceil(battle.bellTicks * RULE.step / this.game.battleSpeed);
            const actor = battle.caodazhuang, hud = this.burstHud;
            if (actor && hud) {
                if (hud.spent !== actor.coinsSpent) {
                    // 数字跨位时一并重排图标和数字，维持同一行居中。
                    this.coinIcon!.parent!.destroy(true);
                    hud.spent = actor.coinsSpent;
                    this.coinIcon = hud.balance(hud.spent);
                }
                const age = (battle.tick - actor.lastSpendAt) * RULE.step / battle.normalPace;
                hud.debit.visible = age >= 0 && age < .45;
                if (hud.debit.visible) {
                    hud.debit.y = 10 - age * 54;
                    hud.debit.alpha = Math.min(1, (.45 - age) * 8);
                }
                const remaining = actor.burstSecondsLeft(battle.tick);
                hud.ribbon.visible = remaining > 0 && !battle.outcome;
                hud.status.visible = !hud.ribbon.visible || ringing || this.game.blastAiming;
                if (hud.ribbon.visible) {
                    hud.ribbon.x = hud.status.x + (hud.status.visible ? hud.status.width : -12);
                    hud.timer.text = `腰爆 ${(Math.ceil(remaining * 10) / 10).toFixed(1)} 秒`;
                }
            }
            if (this.nightStatus) {
                const tactic = battle.tactic;
                const effect = tactic?.effect === "GATE_INVULNERABLE" ? "城门无敌" :
                    tactic?.effect === "DAMAGE_SHARE" ? `群内 ${battle.groupSize} 只` :
                    tactic?.effect === "MULTI_TARGET" ? `同时攻击 ${tactic.targets} 目标` :
                    tactic?.effect === "MIND_LOCK" ? "全场定身" : tactic?.effect === "TIMED_BLAST" ? "即将引爆" :
                        tactic?.effect === "DRAGON_POISON" ? "毒伤持续" : tactic?.effect === "LAOTANER_CHARGE" ? "粪球滚动" : tactic && "multiplier" in tactic ?
                        `${tactic?.effect === "ATTACK_DAMAGE" ? "伤害" : "攻速"} +${Math.round((tactic.multiplier - 1) * 100)}%` : "";
                const second = battle.extraCast;
                const duration = ` · 还剩 ${seconds}秒`;
                this.nightStatus.text = this.game.endless?.flow ? `击杀 ${this.game.endless.kills} 只` : this.game.blastAiming ? `点友谊路埋弹 · 再点「${tacticDefinition(BLAST_TACTIC).name}」取消` :
                    ringing && second ? `${tactic!.name} ${seconds}秒 · ${second.tactic.name} ${Math.ceil(second.bellTicks * RULE.step / this.game.battleSpeed)}秒` :
                    battle.permitPending ? `选另一种战技 · 还剩 ${seconds}秒` : ringing && tactic ?
                            `${tactic.name} · ${effect}${duration}` : this.game.endless ?
                                `无尽 · 第${this.game.endless.won + (this.game.endless.step === "drop" ? 0 : 1)}波` : `守村中 · 已守 ${amount(s.completed)} 波`;
            }
            if (this.hp)
                this.hp.text = `${amount(battle.effectiveGate, true)}/${amount(gateCapacity(s), true)}`.replace(/\.\d(?=[kmbtq])/g, "");
        }
        if (this.gateGauge) {
            const ratio = (battle ? battle.effectiveGate : s.gate) / gateCapacity(s);
            const protectedGate = !!(battle?.gateProtected || battle?.testGateInvulnerable), shield = SHIELD_VISUAL.hud;
            const y = this.gateAnchorY - (protectedGate && !this.shieldCompact ? shield.raise : 0);
            this.hp.fontSize = protectedGate && this.shieldCompact ? shield.compactFont : HUD.gate.font;
            this.hp.y = y - HUD.gate.height - HUD.gate.barHeight - 5;
            const fullDay = s.phase === "DAY" && ratio >= 1;
            this.hp.visible = !fullDay;
            this.gateGauge.visible = !fullDay;
            this.gateGauge.y = y - HUD.gate.barHeight;
            if (this.gateShield) { this.gateShield.visible = protectedGate; this.gateShield.y = this.hp.y; }
            if (this.drawnGate?.node !== this.gateGauge || this.drawnGate.ratio !== ratio || this.drawnGate.protectedGate !== protectedGate) {
                this.gateGauge.graphics.clear();
                this.gateGauge.graphics.drawRect(0, 0, HUD.gate.barWidth, HUD.gate.barHeight, protectedGate ? shield.outline : C.outline);
                this.gateGauge.graphics.drawRect(HUD.gate.barInset, HUD.gate.barInset, HUD.gate.fillWidth * ratio, HUD.gate.fillHeight, protectedGate ? shield.fill : ratio < HUD.gate.dangerRatio ? C.red : C.gold);
                this.drawnGate = { node: this.gateGauge, ratio, protectedGate };
            }
        }
    }
    private drawNightEffects() {
        const box = this.nightEffects, battle = this.game.battle;
        if (!box || !battle) return;
        const signature = String(battle.wavePoisoned);
        if (signature === this.shownNightEffects) return;
        this.shownNightEffects = signature;
        const effects: { icon: string; name: string; value: string }[] = [];
        if (battle.wavePoisoned) effects.push({ icon: DRAGON_POISON.icon, name: "整波来敌中毒", value: "中毒" });
        box.destroyChildren();
        box.graphics.clear();
        box.visible = effects.length > 0;
        const { width, titleHeight, rowHeight, columns, cell, icon } = NIGHT_EFFECTS;
        const height = titleHeight + Math.ceil(effects.length / columns) * rowHeight + 5;
        if (!box.visible) return;
        box.size(width, height);
        box.graphics.drawRoundRect(0, 0, width, height, 15, 15, 15, 15, C.paper, C.lockedRim, 3);
        this.ui.label(box, "本场效果", 12, 2, width - 24, 21, C.ink, true, titleHeight - 4).align = "center";
        effects.forEach((effect, i) => {
            const row = Math.floor(i / columns), count = Math.min(columns, effects.length - row * columns);
            const x = (width - count * cell) / 2 + (i % columns) * cell, y = titleHeight + row * rowHeight;
            this.ui.image(box, effect.icon, x + (cell - icon) / 2, y + 2, icon).name = effect.name;
            const value = this.ui.label(box, effect.value, x, y + icon, cell, 17, C.green, true, rowHeight - icon);
            value.align = "center"; value.fontSize = 17; value.wordWrap = false; value.overflow = Laya.Text.SHRINK;
        });
    }
    /** 与游戏共用暂停后的视觉时间，刷新HUD只重建节点，不重置呼吸相位。 */
    advance(delta: number) {
        const hint = HUD.towerBuildHint;
        this.hintSeconds = (this.hintSeconds + delta) % hint.seconds;
        const scale = 1 + Math.sin(this.hintSeconds / hint.seconds * Math.PI * 2) * hint.amplitude;
        for (const icon of this.buildHints) icon.scale(scale, scale);
    }
}
