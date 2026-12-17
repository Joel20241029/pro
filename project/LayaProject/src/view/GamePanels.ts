import { drawClinic } from "./panels/ClinicPanel";
import { drawBarbecue } from "./panels/BarbecuePanel";
import { featureUnlocked, TaskKind } from "../config/DailyTaskConfig";
import { drawDailyTaskPanel } from "./panels/DailyTaskPanel";
import { ResourcePreparation } from "../platform/ResourcePreparation";
import { GameSession } from "../game/GameSession";
import { Command } from "../game/VillageRules";
import { GameState } from "../game/GameState";
import { SpriteFrames } from "./SpriteFrames";
import { WechatPlatform } from "../platform/WechatPlatform";
import { GameLayout } from "./GameLayout";
import { UiWidgets } from "./UiWidgets";
import { C, UI } from "./UiTheme";
import { Panel, PanelContext, SpendDetails } from "./panels/PanelContext";
import { actionHintsBlocked } from "./ActionHints";
import { ACTIVITY_VISIT } from "./config/StarterGuideConfig";
import { drawSpendConfirm } from "./panels/PanelCards";
import { drawPeople, updatePeople } from "./panels/PeoplePanels";
import { drawBuildingPanel, drawGateActions } from "./panels/BuildingPanels";
import { drawHeroDraw } from "./panels/HeroDrawPanel";
import { drawHeroCommittee } from "./panels/HeroCommitteePanel";
import { BATTLE_ITEM_PICKER } from "./panels/BattleItemPicker";
import { drawWavePanel } from "./panels/WavePanel";
import { drawJournalPanel } from "./panels/JournalPanels";
import { drawTacticPanel } from "./panels/TacticPanels";
import { equippedTactics } from "../game/Tactics";
import { PanelMotion } from "./PanelMotion";
import { drawPatrolPanel } from "./panels/PatrolPanels";
import { attachPanelHelp, type PanelHelpText } from "./PanelHelp";
import { drawItemPanel } from "./panels/ItemPanels";
import { drawNightExitConfirm } from "./panels/SessionPanels";
import { drawTestToolsPanel } from "./panels/TestToolsPanel";
import { drawLaohu521Panel, startLaohuRound } from "./panels/Laohu521Panel";
import { drawChickenStreakPanel } from "./panels/ChickenStreakPanel";
import { drawXuyongExpressPanel } from "./panels/XuyongExpressPanel";
import type { GuideTrack } from "../storage/VillageGuides";
import type { TacticNotices } from "./TacticNotices";
import type { BarbecueCue, HeroDrawCue, LaohuCue } from "../config/AudioConfig";
/** 面板状态与 CHOICE 暂停的唯一所有者。绘制模块不会各自缓存面板或注册刷新回调。 */
export class GamePanels implements PanelContext {
    private panel: Panel | null = null;
    get current() { return this.panel; }
    set current(next: Panel | null) {
        const previous = this.panel;
        if (previous === next) return;
        this.panel = next;
        if (previous?.type === "start") delete previous.preparationPreview;
        if (previous?.type === "patrol") delete previous.patrolPreview;
        if (previous?.type === "heroDraw") {
            delete previous.heroDrawMotion;
            delete previous.heroRevealedSerial;
            this.heroDrawSound?.(null);
        }
        if (previous?.type === "clinic") this.clinicSound?.(null);
        if (previous?.type === "bbq") {
            this.bbqSound?.(null);
            if (previous.bbq?.phase === "won") this.heroDrawSound?.(null);
            if (previous.bbq?.phase === "lost") this.laohuSound?.(null);
        }
        if (previous?.type === "laohu521") this.laohuSound?.(null);
        if (previous?.type === "xuyongExpress") this.expressSound?.(false);
        const type = next?.type;
        if ((type === "laohu521" || type === "chickenStreak" || type === "xuyongExpress" || type === "clinic") && !next?.laohuJackpotTest && !next?.clinicTest)
            this.finishGuide(ACTIVITY_VISIT[type]);
    }
    private motion = new PanelMotion(this.overlay);
    private deferRankingCanvas = false;
    private seenGuides = new Set<GuideTrack>();
    constructor(readonly game: GameSession, readonly art: SpriteFrames, readonly platform: WechatPlatform, readonly ui: UiWidgets, readonly overlay: Laya.Sprite, public layout: GameLayout, readonly refresh: () => void, readonly resources: ResourcePreparation, private tacticsNotices?: TacticNotices,
        private onDailyClaim?: (kind: TaskKind, date: string, icon: Laya.Sprite) => void,
        readonly heroDrawSound?: (cue: HeroDrawCue | null) => void,
        private onActivityCollect?: (icon: Laya.Sprite, coins: number, jackpot: boolean) => void,
        readonly laohuSound?: (cue: LaohuCue | null) => void,
        readonly expressSound?: (playing: boolean) => void,
        readonly bbqSound?: (cue: BarbecueCue | null) => void,
        readonly prepareCoinClaim?: PanelContext["prepareCoinClaim"],
        readonly clinicSound?: (cue: import("../game/Clinic").Pulse | null) => void) { }
    open(panel: Panel, _preserve = false) {
        if (!this.resources.ready("village") || this.game.pauses.has("ASSETS")) return;
        if (panel.type === "gate" && (this.game.state?.phase !== "DAY" || this.game.heroTrialActive ||
            this.game.bossTrialActive || actionHintsBlocked(this.game))) return;
        if (panel.type === "testTools" && !this.game.canUseTestTools) return;
        if (panel.type === "nightExit") {
            const battle = this.game.battle;
            if (this.game.state?.phase !== "NIGHT" || !battle || battle.outcome || this.game.saves.pending) return;
            panel.nightExitBattle = battle;
        }
        if ((panel.type.startsWith("hero") || panel.type === "people") && this.game.state?.phase !== "DAY") return;
        const bestNight = this.game.state?.legacy.bestNight ?? 0;
        if (panel.type === "dailyTasks" && (!featureUnlocked(bestNight, "dailyTasks") || this.game.state?.phase !== "DAY")) return;
        if (panel.type === "clinic" && panel.clinicTest) {
            if (this.current?.type !== "testTools" || !this.game.canUseTestTools || this.game.state?.phase !== "DAY" ||
                this.game.pauses.has("USER") || actionHintsBlocked(this.game)) return;
        } else if (panel.type === "chickenStreak" || panel.type === "xuyongExpress" || panel.type === "clinic") {
            const s = this.game.state;
            if (panel.type === "clinic" && this.game.temporaryTestActive) return;
            if (s?.phase !== "DAY" || !featureUnlocked(s.completed, panel.type) ||
                s.openingGuide && !s.openingGuide.complete || actionHintsBlocked(this.game)) return;
        }
        if (panel.type === "bbq" && (!panel.bbqTest || this.game.state?.phase !== "DAY" ||
            this.current?.type !== "testTools" || !this.game.canUseTestTools || this.game.pauses.has("USER"))) return;
        if (panel.type === "laohu521") {
            if (this.game.state?.phase !== "DAY") return;
            if (panel.laohuJackpotTest) {
                if (this.current?.type !== "testTools" || !this.game.canUseTestTools || this.game.pauses.has("USER")) return;
            } else if (!featureUnlocked(bestNight, "laohu521") || this.game.state.openingGuide && !this.game.state.openingGuide.complete) return;
        }
        const itemFeature = panel.type === "shop" || panel.type === "itemOffer" ? "shop" :
            ["backpack", "essenceConfirm"].includes(panel.type) ? "backpack" : null;
        if (itemFeature && (this.game.state?.phase !== "DAY" || !featureUnlocked(bestNight, itemFeature))) return;
        if (panel.type === "ranking" && !featureUnlocked(bestNight, "ranking")) return;
        if ((panel.type === "tactics" || panel.type === "tacticSlotUnlock") && !featureUnlocked(bestNight, "tactics")) return;
        this.current = panel; this.game.pause("CHOICE");
        if (panel.type === "laohu521" && panel.laohuJackpotTest) startLaohuRound(this.game, panel, true);
        else this.refresh();
        if (panel.type === "start" || panel.type === "nightDetails") void this.resources.ensure("night");
    }
    close() {
        const notice = this.game.state?.population.notice;
        if (this.current?.type === "people" && notice) {
            if (actionHintsBlocked(this.game)) return;
            this.current.dismissingLabor = true;
            this.game.dismissLabor(notice.day);
            return;
        }
        this.current = null;
        this.game.resume("CHOICE");
        this.refresh();
    }
    unreadTactic(id: string) { return this.tacticsNotices?.hasUnread(id) === true; }
    markTacticRead(id: string) { this.tacticsNotices?.markSeen(id); }
    resetGuideProgress() { this.seenGuides.clear(); }
    guideSeen(track: GuideTrack) {
        if (this.seenGuides.has(track)) return true;
        try {
            if (this.game.guides.get(track) > 0) { this.seenGuides.add(track); return true; }
        } catch (error) { console.warn("[村庄引导] 无法读取进度", error); }
        return false;
    }
    finishGuide(track: GuideTrack) {
        if (this.guideSeen(track)) return;
        this.seenGuides.add(track);
        try { this.game.guides.mark(track); }
        catch (error) { console.warn("[村庄引导] 无法保存进度", error); }
    }
    redraw(draw: () => void) {
        if (this.current?.dismissingLabor && !this.game.saves.pending && !this.game.state?.population.notice) {
            this.current = null;
            this.game.resume("CHOICE");
        }
        if (this.current?.type === "nightExit" && (this.game.state?.phase !== "NIGHT" || this.game.battle?.outcome ||
            this.current.nightExitBattle !== this.game.battle)) {
            this.current = null;
            this.game.resume("CHOICE");
        }
        const change = this.current?.towerChange;
        if (change?.submitted && !this.game.saves.pending) {
            const tower = this.game.state?.towers[this.current!.index!];
            if (tower?.kind === (change.to ?? change.from) &&
                tower?.level === (change.to ? Math.max(1, change.level) : change.level + 1)) {
                this.current = change.from && change.to ? { type: "tower", index: this.current!.index } : null;
                if (!this.current) this.game.resume("CHOICE");
            } else change.submitted = false;
        }
        const animate = !this.game.pauses.has("BACKGROUND") && !this.game.pauses.has("DISABLED");
        this.motion.redraw(this.layout, animate, () => {
            this.deferRankingCanvas = animate;
            try { draw(); }
            finally { this.deferRankingCanvas = false; }
            return this.current;
        });
    }
    relayout(layout: GameLayout) {
        const previous = this.layout;
        this.layout = layout;
        this.motion.relayout(layout, previous.height !== layout.height || previous.safeTop !== layout.safeTop || previous.safeBottom !== layout.safeBottom);
    }
    advance(seconds: number) {
        this.current?.patrolPreview?.(seconds);
        this.current?.shopPreview?.(seconds);
        if (this.current?.type === "start" && !actionHintsBlocked(this.game)) this.current.preparationPreview?.(seconds);
        if (this.current?.type === "people") updatePeople(this, this.current, seconds);
        if (this.current?.bbq && !actionHintsBlocked(this.game)) this.current.bbq.advance(seconds);
        this.current?.clinicScene?.advance?.(seconds);
        return this.motion.advance(seconds, this.layout);
    }
    confirmSpend(details: SpendDetails, commit: () => void) {
        const origin = this.current;
        if (origin?.spend || this.game.state?.phase !== "DAY" || actionHintsBlocked(this.game)) return;
        const revision = this.game.villageRevision;
        const prompt: Panel = { type: "spendConfirm", back: origin ?? undefined, spend: { ...details, commit: () => {
            if (this.current !== prompt || this.game.villageRevision !== revision || this.game.state?.phase !== "DAY" ||
                actionHintsBlocked(this.game)) return;
            // 先恢复原页对象，让既有成功回执、滚动和保存重试继续命中原调用方。
            this.current = origin;
            if (!origin) this.game.resume("CHOICE");
            try { commit(); }
            finally { if (this.current === origin) this.refresh(); }
        } } };
        this.open(prompt, true);
    }
    send(c: Command, keep = true) {
        if (this.game.pauses.has("ASSETS") || (c.type === "NIGHT" && !this.resources.ready("night"))) return;
        if (!keep) {
            this.current = null;
            this.game.resume("CHOICE");
        }
        this.game.command(c);
    }
    modal(title: string, subtitle: string, close = true, size?: {
        width: number;
        height: number;
        hideHeading?: boolean;
        /** 机台或手绘招牌基于自身画幅提供按钮中心，短屏沿已经缩放的位置放置。 */
        headerControls?: { centerY: number; buttonSize: number; right: number };
    }, help?: PanelHelpText) {
        const width = size ? size.width : UI.panelWidth, height = size ? size.height : UI.panelHeight;
        const box = new Laya.Sprite();
        box.name = `panel:${title}`;
        box.pos((720 - width) / 2, this.layout.safeTop + (this.layout.safeBottom - this.layout.safeTop - height) / 2);
        box.size(width, height);
        box.mouseEnabled = true;
        this.art.panel(box, "panel_parchment", width, height);
        this.overlay.addChild(box);
        const custom = size?.hideHeading === true;
        // 公共标题居于82高的栏内。自绘标题用各自的招牌中线，问号和关闭共用一个定位。
        const { centerY, buttonSize, right } = size?.headerControls ?? { centerY: 58, buttonSize: 52, right: 28 };
        const closeX = width - right - buttonSize;
        const controls = () => {
            if (help) {
                const gap = buttonSize * .18;
                attachPanelHelp(box, help, this.art, this.ui,
                    close ? closeX - buttonSize - gap : closeX, centerY, buttonSize, custom);
            }
            if (close) {
                const button = this.ui.button(box, "×", closeX, centerY - buttonSize / 2, buttonSize, () => this.close(), C.red, buttonSize);
                button.name = "button:×";
                if (custom) button.zOrder = 1;
            }
        };
        if (custom) { controls(); return box; }
        const header = new Laya.Sprite(); header.pos(18, 17); header.mouseEnabled = false;
        const page = this.current?.type;
        const battleHeader = page === "start" || page === BATTLE_ITEM_PICKER || page === "ammoShortage" || page === "nightDetails" ||
            page === "nightExit" || page === "tactics" || page === "tacticSlotUnlock" ||
            page === "ranking" || ["守村成功", "附加关挑战成功", "防守资源", "恢复防守", "新战技揭晓"].includes(title);
        const villageHeader = page === "tower" || page === "towerConfirm" || page === "towerAmmo" ||
            page === "ammoUpgrade" || page?.startsWith("hero") || page === "patrol" ||
            page === "spendConfirm" && this.current?.back?.type === "gate";
        const headerSkin = battleHeader ? "panel_header_night" : villageHeader ? "panel_header_fern" : "panel_header";
        this.art.panel(header, headerSkin, width - 36, 82); box.addChild(header);
        const headingInset = help ? 154 : 86;
        const heading = this.ui.label(box, title, headingInset, centerY - 26, width - headingInset * 2, title.replace(/<[^>]*>/g, "").length > 12 ? 32 : UI.title, villageHeader && !battleHeader ? C.outline : C.lightEdge, true, 52);
        heading.name = "PanelHeaderTitle";
        heading.align = "center"; heading.wordWrap = false; heading.overflow = Laya.Text.SHRINK;
        // 字形上下墨迹不对称，按实际可见中心与横幅和按钮中线对齐。
        heading.y = centerY - this.ui.glyphInk(heading).center;
        if (subtitle) {
            // 流程说明可占两行，常驻状态栏只占一行，给紧接的筛选或操作区留白。
            const multiline = subtitle.includes("\n") || !close && subtitle.length > 27;
            const detailInset = UI.inset + 8;
            const detail = this.ui.label(box, subtitle, detailInset, 108, width - detailInset * 2, 27, C.muted, false, multiline ? 82 : 46);
            detail.align = "center"; detail.valign = "middle";
            detail.wordWrap = multiline; detail.overflow = Laya.Text.SHRINK;
        }
        controls();
        return box;
    }
    draw(s: GameState, p: Panel) {
        if (p.pendingChoice && !this.game.saves.pending) {
            const choice = p.pendingChoice;
            delete p.pendingChoice;
            if (!this.game.error && choice.accepted(s)) this.current = p = choice.back;
        }
        if (p.pendingSlotUnlock !== undefined && !this.game.saves.pending) {
            const slot = p.pendingSlotUnlock, list = p.back;
            delete p.pendingSlotUnlock;
            if (!this.game.error && list && equippedTactics(s).length > slot) {
                list.index = slot;
                delete list.scroll;
                delete list.preview;
                delete list.tacticSelection;
                this.current = p = list;
            }
        }
        if (p.pendingTactic && !this.game.saves.pending) {
            const { id, slot, openingEquip } = p.pendingTactic;
            const accepted = !this.game.error && equippedTactics(s)[slot] === id;
            delete p.pendingTactic;
            if (accepted && id) {
                this.finishGuide("tacticAction");
                this.markTacticRead(id);
                if (openingEquip && s.openingGuide?.complete) {
                    this.current = null;
                    this.game.resume("CHOICE");
                    return;
                }
            }
        }
        if (p.type === "gate") return drawGateActions(this, s, p);
        if (p.type === "clinic") return drawClinic(this, s, p, this.onActivityCollect);
        if (p.type === "bbq") return drawBarbecue(this, s, p);
        if (p.spend) drawSpendConfirm(this, s, p);
        else if (p.type === "testTools" && this.game.testEntryEnabled)
            drawTestToolsPanel(this, s, p, this.layout.safeBottom - this.layout.safeTop);
        else if (p.type === "patrol") drawPatrolPanel(this, s, p, this.layout.safeBottom - this.layout.safeTop);
        else if (p.type === "nightExit") drawNightExitConfirm(this, s);
        else if (p.type === "heroDraw") drawHeroDraw(this, s, p, this.layout.safeBottom - this.layout.safeTop);
        else if (p.type === "heroCommittee") drawHeroCommittee(this, s, p, this.layout.safeBottom - this.layout.safeTop);
        else if (p.type === "tactics" || p.type === "tacticSlotUnlock")
            drawTacticPanel(this, s, p, this.layout.safeBottom - this.layout.safeTop);
        else if (p.type === "people") drawPeople(this, s, p);
        else if (p.type === "dailyTasks")
            drawDailyTaskPanel(this, s, (task, date, icon) => this.onDailyClaim?.(task.kind, date, icon), this.layout.safeBottom - this.layout.safeTop);
        else if (p.type === "laohu521")
            drawLaohu521Panel(this, s, p, this.layout.safeBottom - this.layout.safeTop, this.onActivityCollect);
        else if (p.type === "chickenStreak")
            drawChickenStreakPanel(this, s, p, this.layout.safeBottom - this.layout.safeTop, this.onActivityCollect);
        else if (p.type === "xuyongExpress")
            drawXuyongExpressPanel(this, s, p, this.layout.safeBottom - this.layout.safeTop, this.onActivityCollect);
        else if (["backpack", "shop", "itemOffer", "essenceConfirm"].includes(p.type))
            drawItemPanel(this, s, p, this.layout.safeBottom - this.layout.safeTop);
        else if (p.type === "start" || p.type === BATTLE_ITEM_PICKER || p.type === "ammoShortage" || p.type === "nightDetails")
            drawWavePanel(this, s, p, this.layout.safeBottom - this.layout.safeTop);
        else if (p.type === "tower" || p.type === "towerConfirm" || p.type === "towerAmmo" || p.type === "ammoUpgrade")
            drawBuildingPanel(this, s, p, this.layout.safeBottom - this.layout.safeTop);
        else
            drawJournalPanel(this, s, p, this.layout.safeBottom - this.layout.safeTop, this.deferRankingCanvas);
    }
}
