import { HeroPhotoReveal } from "./HeroPhotoReveal";
import { VillageAlbum, VillagePhotoFrame } from "./VillageAlbum";
import { AnchoredTip } from "./AnchoredTip";
import { VillagePrologue } from "./VillagePrologue";
import type { WechatMusic } from "../platform/WechatMusic";
import { CARD_DRAW } from "../config/CardDrawConfig";
import { openingDrawPending } from "../game/CardDraw";
import { ResourcePreparation } from "../platform/ResourcePreparation";
import type { BarbecueCue, HeroDrawCue, LaohuCue } from "../config/AudioConfig";
import { drawNightResourcePanel } from "./panels/ResourcePanel";
import { towerActionHints, actionHintsBlocked } from "./ActionHints";
import { GameSession } from "../game/GameSession";
import { DEFAULT_TACTIC } from "../config/TacticConfig";
import { HERO } from "../config/HeroConfig";
import { equippedTactics, nextTacticSlotReady } from "../game/Tactics";
import { patrolSkillUpgradeReason } from "../game/PatrolRules";
import { PATROL_MODE } from "../config/PatrolConfig";
import { selectedHeroes } from "../game/HeroTeam";
import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import { LIANG_ESSENCE, ITEMS, SHOP_PRODUCTS, HORN, ENVELOPE, INCENSE, HANDA_NIGHT } from "../config/ShopConfig";
import { SPECIAL_NIGHTS } from "../config/SpecialNightConfig";
import { incenseDay } from "../game/SpecialWave";
import { AMMO_SUPPLY } from "../config/DefenseConfig";
import { DAILY_GIFT_ITEM } from "../game/DailyRation";
import { BATTLE_LIGHTING } from "../game/EnemySeed";
import { gateCapacity } from "../game/Growth";
import { gateKitUnavailable, heroEssenceTargets } from "../game/ShopRules";
import { backpackInventory } from "./panels/ItemPanels";
import { RULE } from "../game/GameConfig";
import { SpriteFrames } from "./SpriteFrames";
import { GameLayout } from "./GameLayout";
import { Tip } from "./Tip";
import { WechatPlatform } from "../platform/WechatPlatform";
import { UiWidgets } from "./UiWidgets";
import { RewindVisuals } from "./RewindVisuals";
import { VillageWorld } from "./VillageWorld";
import { GameHud } from "./GameHud";
import { GamePanels } from "./GamePanels";
import { NightResultPresentation } from "./NightResultPresentation";
import { BattleLootPresentation } from "./BattleLootPresentation";
import { XuyongExpressPickup } from "./XuyongExpressPickup";
import { XUYONG_EXPRESS } from "../config/XuyongExpressConfig";
import { expressMotionCommitted } from "./panels/XuyongExpressPanel";
import { laohuCoins, newLaohuReceipt } from "../game/Laohu521";
import { StartNightReminder } from "./StartNightReminder";
import { ActivityTip } from "./ActivityTip";
import { guideButton, OpeningGuide, StarterGuide } from "./StarterGuide";
import { EXPRESS_GUIDE, guideText, VILLAGE_TIPS } from "./config/StarterGuideConfig";
import { TacticNotices } from "./TacticNotices";
import { tacticActionReady } from "./panels/TacticLoadoutPanels";
import { drawBoot, drawSessionPanel } from "./panels/SessionPanels";
import { SHOP_DRAW_TAB } from "./panels/CardDrawNavigation";
import { SpecialAnnouncement, SpecialFieldSigns } from "./SpecialNightView";
import { StumpMudVisuals } from "./StumpMudVisuals";

/** 会话到表现的唯一刷新入口；各表现模块不自行订阅 changed，避免同步命令导致重复刷新。 */
export class GameView {
    readonly root = new Laya.Sprite();
    private overlay = new Laya.Sprite();
    private finalImpactInput = new Laya.Sprite();
    private stumpMud = new StumpMudVisuals(this.art);
    private layout = new GameLayout(this.platform.window, this.platform.menu);
    private ui = new UiWidgets(this.art, this.playClick);
    private specialSigns?: SpecialFieldSigns;
    private specialIntro?: SpecialAnnouncement;
    private reminder = new StartNightReminder(this.art);
    private activityTip = new ActivityTip(this.art);
    private openingGuide = new OpeningGuide(this.art, this.ui);
    /** 只约束同一次回村的主动推荐。功能内教学仍跟随玩家选择，不写入村庄存档。 */
    private dayPrompt?: { day: number; key: keyof GameView["weakGuides"]; retired: boolean };
    private expressVisited = false;
    private buildIndex = -1;
    private guideInventory: ReturnType<typeof backpackInventory>;
    private weakGuides = {
        game521: new StarterGuide(this.game.guides.track("game521Start"), this.art, this.ui, [{ text: VILLAGE_TIPS.game521 }]),
        expressUnlock: new StarterGuide(this.game.guides.track("expressUnlock"), this.art, this.ui, [EXPRESS_GUIDE.unlock]),
        expressSend: new StarterGuide(this.game.guides.track("expressSend"), this.art, this.ui, [EXPRESS_GUIDE.send]),
        expressClaim: new StarterGuide(this.game.guides.track("expressClaim"), this.art, this.ui, [EXPRESS_GUIDE.claim]),
        start: new StarterGuide(this.game.guides.track("nightAction"), this.art, this.ui, [{ text: VILLAGE_TIPS.firstNight }]),
        build: new StarterGuide(this.game.guides.track("buildAction"), this.art, this.ui, [{ text: VILLAGE_TIPS.build }]),
        essence: new StarterGuide(this.game.guides.track("essenceAction"), this.art, this.ui, [{ text: VILLAGE_TIPS.life }]),
        gate: new StarterGuide(this.game.guides.track("gateAction"), this.art, this.ui, [{ text: "城门受损了，点大门\n可以修复或加固。" }]),
        items: new StarterGuide(this.game.guides.track("gateKitAction"), this.art, this.ui, [{ text: VILLAGE_TIPS.backpack }]),
        loot: new StarterGuide(this.game.guides.track("lootSale"), this.art, this.ui, [{ text: "战斗拾取的物品在「杂物」页，\n可以出售换尔币。" }]),
        star: new StarterGuide(this.game.guides.track("starAction"), this.art, this.ui, [{ text: VILLAGE_TIPS.star }]),
        slot: new StarterGuide(this.game.guides.track("extraSlotAction"), this.art, this.ui, [{ text: VILLAGE_TIPS.extraSlot }]),
        life: new StarterGuide(this.game.guides.track("heroLifespan"), this.art, this.ui, [{ text: VILLAGE_TIPS.life }])
    };
    private tacticNotices = new TacticNotices(this.game.villagePort, () => this.game.saves.villageId);
    private observedTemporaryTest = false;
    private rewind = new RewindVisuals(this.art, this.ui);
    private village = new VillageWorld(this.game, this.art, this.ui, this.layout, this.playDefeat, id => {
        if (!this.overlay.numChildren && this.game.state?.phase === "DAY") this.panels.open({ type: "heroCommittee", id });
    });
    private panels = new GamePanels(this.game, this.art, this.platform, this.ui, this.overlay, this.layout, () => this.refresh(), this.resources,
        this.tacticNotices, (kind, date, icon) => this.results.claimDaily(this.game, kind, date, icon),
        this.heroDrawSound, (icon, coins, jackpot) => this.results.collectCoins(icon, coins, jackpot), this.laohuSound, this.expressSound, this.bbqSound,
        (icon, coins) => this.results.prepareClaim(icon, this.game.state!.coins, coins), cue => this.music?.clinicSound(cue));
    private hud = new GameHud(this.game, this.art, this.ui, this.panels, () => this.refresh());
    private results = new NightResultPresentation(this.ui, this.hud, () => this.refresh(), () => this.music?.coinArrival());
    private battleLoot = new BattleLootPresentation(this.ui);
    private expressPickup = new XuyongExpressPickup(this.ui);
    private tip: Tip;
    private shownErrorRevision = 0;
    private observedVillageRevision = 0;
    private prologue?: VillagePrologue;
    private reunion?: HeroPhotoReveal;
    private album?: VillageAlbum;
    private albumFrame = new VillagePhotoFrame(this.art, this.ui, () => this.openAlbum());
    private albumTip = new AnchoredTip(this.art, 378, 62, 24, true, 3);
    private albumTipPending = false;
    get inPrologue() { return !!this.prologue; }
    get canReleaseNight() {
        return this.game.state?.phase === "DAY" && !this.game.presentationBattle && !this.game.saves.pending &&
            !this.results.active && !this.panels.current && this.overlay.numChildren === 0;
    }
    showMusicProblem() { this.tip.show("声音暂时无法播放，可在设置中重新开启"); }
    constructor(private game: GameSession, private art: SpriteFrames, private platform: WechatPlatform, private playClick: () => void,
        private resources: ResourcePreparation, private playDefeat?: () => void,
        private heroDrawSound?: (cue: HeroDrawCue | null) => void, private laohuSound?: (cue: LaohuCue | null) => void,
        private expressSound?: (playing: boolean) => void, private bbqSound?: (cue: BarbecueCue | null) => void,
        private music?: WechatMusic) {
        this.root.name = "VillageGame";
        this.root.size(720, this.layout.height);
        this.root.stackingRoot = true;
        [this.village.scenery, this.village.world, this.village.shots, this.hud.node, this.reminder, this.overlay].forEach((layer, i) => { layer.stackingRoot = true; layer.zIndex = i; this.root.addChild(layer); });
        this.albumFrame.node.zIndex = this.hud.node.zIndex - .5;
        this.albumTip.zIndex = this.reminder.zIndex;
        this.root.addChild(this.albumFrame.node);
        this.root.addChild(this.albumTip);
        this.finalImpactInput.name = "FinalImpactInput";
        this.finalImpactInput.stackingRoot = true;
        this.finalImpactInput.zIndex = this.overlay.zIndex - .5;
        this.finalImpactInput.hitArea = new Laya.Rectangle(0, 0, this.root.width, this.root.height);
        this.finalImpactInput.mouseEnabled = true;
        this.finalImpactInput.visible = false;
        this.root.addChild(this.finalImpactInput);
        this.village.bellAura.name = "BellAura";
        this.village.bellAura.zIndex = 2;
        this.village.bellAura.mouseEnabled = false;
        this.village.bellAura.visible = false;
        this.root.addChild(this.village.bellAura);
        this.village.blast.node.stackingRoot = true;
        this.village.blast.node.zIndex = 2;
        this.root.addChild(this.village.blast.node);
        // 飞行外卖覆盖战场中的人物、建筑和地面特效，界面层仍在战场上方。
        this.village.deliveryParcel.stackingRoot = true;
        this.village.deliveryParcel.zIndex = this.village.shots.zIndex;
        this.root.addChild(this.village.deliveryParcel);
        this.rewind.node.stackingRoot = true;
        this.rewind.node.zIndex = this.village.shots.zIndex + .2;
        this.root.addChild(this.rewind.node);
        this.village.heroChest.node.stackingRoot = true;
        this.village.heroChest.node.zIndex = this.village.shots.zIndex + .26;
        this.root.addChild(this.village.heroChest.node);
        this.village.airdrop.node.stackingRoot = true;
        this.village.airdrop.node.zIndex = this.village.shots.zIndex + .25;
        this.root.addChild(this.village.airdrop.node);
        // 泥浆盖在战场和泥下瞄准效果上方，HUD 与菜单仍保持可读。
        this.stumpMud.node.zIndex = (this.village.shots.zIndex + this.hud.node.zIndex) / 2;
        this.root.addChild(this.stumpMud.node);
        this.village.heroTip.name = "HeroThought";
        this.village.deliveryTip.name = "DeliveryThought";
        this.village.zhouboTip.name = "ZhouboThought";
        this.village.maguochengTip.name = "MaguochengSlamTip";
        this.village.sibeierTip.name = "SibeierThanks";
        this.village.caodazhuangTip.name = "CaodazhuangBurstTip";
        for (const node of [this.village.heroTip, this.village.deliveryTip, this.village.zhouboTip, this.village.maguochengTip,
            this.village.caodazhuangTip, this.village.sibeierTip]) {
            node.mouseEnabled = false; node.visible = false; node.zIndex = 3;
            this.root.addChild(node);
        }
        this.reminder.zIndex = 4;
        this.activityTip.zIndex = this.reminder.zIndex;
        this.activityTip.stackingRoot = true;
        this.root.addChild(this.activityTip);
        this.hud.onActivityOpened = panel => this.activityTip.visit(panel, this.game.taskDate);
        this.reminder.stackingRoot = true;
        this.ui.bindClick(this.reminder, () => this.panels.open({ type: "start" }));
        for (const [id, guide] of Object.entries(this.weakGuides)) {
            guide.node.name = `VillageTip:${id}`;
            for (const layer of [guide.spotlight, guide.node]) {
                layer.stackingRoot = true; layer.zIndex = 6;
                this.root.addChild(layer);
            }
        }
        this.tip = new Tip(art, this.ui);
        this.tip.stackingRoot = true;
        this.tip.zIndex = 6;
        this.tip.pos(360, (this.layout.safeTop + this.layout.safeBottom) / 2);
        this.root.addChild(this.tip);
        this.results.layer.stackingRoot = true;
        this.results.layer.zIndex = 7;
        this.root.addChild(this.results.layer);
        this.battleLoot.layer.stackingRoot = true;
        this.battleLoot.layer.zIndex = this.hud.node.zIndex + .5;
        this.root.addChild(this.battleLoot.layer);
        this.expressPickup.layer.stackingRoot = true;
        this.expressPickup.layer.zIndex = this.hud.node.zIndex + .6;
        this.root.addChild(this.expressPickup.layer);
        this.openingGuide.zIndex = this.results.layer.zIndex + 2;
        this.root.addChild(this.openingGuide);
        this.overlay.size(720, this.layout.height);
        this.overlay.mouseEnabled = true;
        this.overlay.on(Laya.Event.CLICK, this, (event: Laya.Event) => {
            if (event.target === this.overlay && this.panels.current?.type === "gate") this.panels.close();
        });
        this.overlay.mouseThrough = true;
        game.changed = () => this.refresh();
        this.refresh();
    }
    /** 保留原面板/开放域实例与人物日程，不执行命令、读档或重复请求授权。 */
    resize() {
        const previous = this.layout;
        const next = new GameLayout(this.platform.window, this.platform.menu, previous.battlePerspective);
        if (next.height === previous.height && next.safeTop === previous.safeTop && next.safeBottom === previous.safeBottom &&
            next.resourcesX === previous.resourcesX && next.resourcesY === previous.resourcesY &&
            next.rightInset === previous.rightInset && next.rightControlsY === previous.rightControlsY) {
            // 等比例窗口缩放可能不改变逻辑布局；原生榜单仍需更新 CSS 像素与触摸区域。
            this.panels.relayout(next);
            return;
        }
        this.village.relayout(next);
        this.layout = next;
        this.root.size(720, next.height);
        (this.finalImpactInput.hitArea as Laya.Rectangle).height = next.height;
        this.tip.pos(360, (next.safeTop + next.safeBottom) / 2);
        this.panels.relayout(next);
        this.refresh(true);
    }
    private openAlbum() {
        const s = this.game.state;
        if (!s || s.phase !== "DAY" || this.album || this.prologue || this.reunion || this.results.active ||
            this.game.pauses.size || this.overlay.numChildren || this.panels.current || this.openingGuide.visible) return;
        this.albumTipPending = false;
        this.albumTip.hide();
        this.game.pause("CHOICE");
        const music = this.music;
        this.album = new VillageAlbum(this.art, this.ui, s, () => {
            this.album!.node.destroy(true);
            this.album = undefined;
            this.game.resume("CHOICE");
            this.refresh();
        }, music && (() => {
            this.album!.node.visible = false;
            this.prologue = new VillagePrologue(this.art, this.game, music);
            this.root.addChild(this.prologue.node);
            this.prologue.resize(this.layout);
        }));
        this.root.addChild(this.album.node);
        this.album.resize(this.layout);
    }
    refresh(preserveOverlay = false) {
        this.game.guides.withSharedReads(() => this.drawScene(preserveOverlay));
    }
    private drawScene(preserveOverlay: boolean) {
        const s = this.game.state;
        // 纯净开局的run会回到1，用成功提交版本识别新村，重置场景、弹窗和引导。
        const newVillage = this.observedVillageRevision !== this.game.villageRevision;
        if (newVillage) {
            this.observedVillageRevision = this.game.villageRevision;
            this.reunion?.node.destroy(true);
            this.reunion = undefined;
            this.album?.node.destroy(true);
            this.album = undefined;
            this.albumTip.hide();
            this.albumTipPending = false;
            this.village.reset();
            this.hud.resetSideMenu();
            this.results.reset();
            this.panels.current = null;
            this.panels.resetGuideProgress();
            this.tip.visible = false;
            this.reminder.reset();
            this.dayPrompt = undefined;
            this.openingGuide.visible = false;
            for (const guide of Object.values(this.weakGuides)) guide.resetProgress();
        }
        // 演出测试保留原面板和滚动位置，重绘时不重复触发，也不消费正式开村或合成事件。
        const tools = this.panels.current?.type === "testTools" ? this.panels.current : null;
        const preview = tools?.photoTest && s?.phase === "DAY" && this.game.canUseTestTools &&
            !this.game.pauses.has("USER") && !this.prologue && !this.reunion ? tools.photoTest : undefined;
        if (tools?.photoTest) delete tools.photoTest;
        if (s && this.music && ((newVillage && this.game.takeVillageOpening()) || preview === "opening")) {
            if (newVillage) this.tacticNotices.observe(s, true);
            this.prologue = new VillagePrologue(this.art, this.game, this.music);
            this.root.addChild(this.prologue.node);
        }
        if (this.prologue) {
            this.prologue.resize(this.layout);
            return;
        }
        for (const guide of Object.values(this.weakGuides)) guide.syncProgress();
        this.guideInventory = s?.phase === "DAY" ? backpackInventory(this.game) : undefined;
        if (s?.phase === "DAY" && !this.panels.current) {
            // 随村务提交、面板关闭和 HUD 重建刷新，避免在每一帧重复查存储。
            this.expressVisited = s.completed >= XUYONG_EXPRESS.unlockWaves && this.panels.guideSeen("expressVisit");
            this.buildIndex = -1;
            if (s.completed > 0) s.towers.forEach((_, i) => {
                const hints = towerActionHints(s, i, false);
                if (hints.build && this.buildIndex < 0) this.buildIndex = i;
            });
        }
        const essence = this.game.takeEssenceFeedback();
        const used = this.game.takeUsedItem();
        let itemTip: string | undefined;
        if (used === HORN.id) itemTip = "新村民来报到啦！劳动力 +1";
        else if (used === HANDA_NIGHT.id) itemTip = "月亮升起来了！下次守村必为夜晚";
        else if (used === ENVELOPE.id) itemTip = "二百说好了！再守住 1 波即可领奖";
        else if (used === INCENSE.id && s?.reservedSpecial)
            itemTip = `第 ${incenseDay(s)} 波已约 · ${SPECIAL_NIGHTS[s.reservedSpecial].name}`;
        if (itemTip) {
            this.tip.show(itemTip);
            // 连续使用时让出背包和确认框。下一条提示由 Tip.show 按其自身高度重新居中。
            this.tip.pivotY = (this.layout.safeBottom - this.layout.safeTop) / 2 - 8;
        }
        if (this.game.takePurchaseFeedback() && this.panels.current?.type === "itemOffer") {
            const offer = SHOP_PRODUCTS.find(product => product.id === this.panels.current?.id);
            this.panels.current = this.panels.current.back ?? null;
            if (!this.panels.current) this.game.resume("CHOICE");
            this.tip.show(offer?.ammo ? `${ITEMS[offer.id].name}已补给 · 可用 ${AMMO_SUPPLY.pack} 场` : "购买成功");
        }
        if (essence) {
            this.panels.current = null;
            this.game.resume("CHOICE");
            const hero = HERO_CARD_ROSTER.find(entry => entry.actorId === essence.person);
            if (hero) this.tip.show(`${hero.name}寿命增加 ${essence.nights} 天`);
        }
        if (this.shownErrorRevision !== this.game.errorRevision) {
            this.shownErrorRevision = this.game.errorRevision;
            if (s && this.game.error && !this.game.saves.pending)
                this.tip.show(this.game.error);
        }
        const challengeNotice = this.results.observe(this.game, s, this.village.hasPatrolImpact);
        if (challengeNotice) this.tip.show(challengeNotice);
        // 最后一击仍展示战场。阻断下方村务入口，直到结算面板真正可操作。
        this.finalImpactInput.visible = this.results.playingFinalImpact;
        const temporaryTest = Boolean(this.game.temporaryTestActive);
        const testScopeChanged = this.game.testEntryEnabled && this.observedTemporaryTest !== temporaryTest;
        if (testScopeChanged) {
            this.observedTemporaryTest = temporaryTest;
            this.tacticNotices.reloadScope();
        }
        if (s) this.tacticNotices.observe(s, newVillage && !testScopeChanged);
        if (this.panels.current?.type === "start") this.reminder.reset();
        if (this.game.saves.pending)
            this.tip.visible = false;
        this.hud.clear();
        // 生存倒计时归零后先放退场动画。等到胜利面板再显示白天的资源栏，避免挡住撤退提示。
        this.hud.node.visible = !(this.results.playingFinalImpact && this.game.presentationBattle?.special?.id === "HOLD" &&
            this.game.presentationBattle.outcome === "WIN");
        const showingBattle = s?.phase === "NIGHT" || this.results.playingFinalImpact;
        const roadLayout = this.village.syncRoad(showingBattle);
        if (roadLayout) {
            this.layout = roadLayout;
            this.panels.relayout(roadLayout);
        }
        const darkTint = showingBattle && this.game.presentationBattle?.base.night?.mapLighting !== BATTLE_LIGHTING.day;
        this.village.drawScenery(showingBattle, darkTint);
        const restoringNight = s?.phase === "NIGHT" && !this.resources.ready("night");
        this.albumFrame.node.visible = s?.phase === "DAY" && !showingBattle && !this.game.temporaryTestActive;
        if (s && this.albumFrame.node.visible) this.albumFrame.sync(s, this.village.scene);
        if (s) {
            this.village.sync(s);
            // 钱已入账。资源栏只把视觉上的加数延后到最后一枚金币飞到。
            const pending = this.panels.current?.laohuPayout, receipt = s.laohu521;
            const chest = this.panels.current?.chickenChest;
            const express = this.panels.current?.expressMotion;
            const clinic = this.panels.current?.clinicTest ? undefined : this.panels.current?.clinicScene;
            const pendingCoins = clinic?.round?.result && !s.clinic?.patient && !clinic.flying ? clinic.round.result.fee :
                pending && newLaohuReceipt(pending.before, receipt) ? laohuCoins(receipt!.reels, receipt!.rewardRule) :
                chest && !s.chickenStreak && !chest.flying ? chest.coins :
                    express && !express.flying && expressMotionCommitted(s, express)
                        ? express.kind === "send" ? XUYONG_EXPRESS.tipCoins : XUYONG_EXPRESS.bonusCoins
                        : 0;
            const visibleCoins = Math.max(0, s.coins - pendingCoins - this.results.heldCoins);
            this.hud.draw(s, this.layout, this.village.scene, this.village, this.results.shownFeatures, this.tacticNotices.unread,
                this.results.revealingSideFeature, visibleCoins);
            if (this.hud.tacticBadge && this.results.revealingTactic && !tacticActionReady(s)) this.hud.tacticBadge.visible = false;
        }
        if (!preserveOverlay) this.panels.redraw(() => {
            if (restoringNight) drawNightResourcePanel(this.panels);
            else if (!s) drawBoot(this.panels);
            else {
                if (this.game.endlessAgain && !this.game.saves.pending && s.phase === "DAY") {
                    this.game.endlessAgain = false;
                    this.game.prepareEndless();
                    this.panels.current = { type: "start", endless: true };
                    this.game.pause("CHOICE");
                    void this.resources.ensure("night");
                }
                const safeHeight = this.layout.safeBottom - this.layout.safeTop;
                drawSessionPanel(this.panels, s, () => {
                    const streak = s.chickenStreak;
                    // 失守先播未达标连胜的退场，确认存档后释放活动面板，才能从战报进入同波备战。
                    if (this.results.hasDefeat && this.panels.current?.type === "chickenStreak" && !streak?.failed) {
                        this.panels.current = null;
                        this.game.resume("CHOICE");
                    }
                    if (this.results.draw(this.panels, safeHeight)) return true;
                    if (actionHintsBlocked(this.game) || !this.resources.ready("village")) return false;
                    // 先完成战斗奖励与解锁，再展示本波村民。保存恢复、每日村礼优先于本回调。
                    if (s.phase === "DAY" && s.population.notice && !this.panels.current) {
                        this.panels.current = { type: "people" };
                        this.game.pause("CHOICE");
                    }
                    const show = streak && s.phase === "DAY" && (streak.failed || streak.shown < streak.wins);
                    if (!show && s.phase === "DAY" && s.bbq && !this.panels.current) {
                        this.panels.current = { type: "bbq" };
                        this.game.pause("CHOICE");
                    }
                    if (!show || this.panels.current && this.panels.current.type !== "chickenStreak") return false;
                    this.panels.current ??= { type: "chickenStreak" };
                    this.game.pause("CHOICE");
                    this.panels.draw(s, this.panels.current);
                    return true;
                }, safeHeight);
            }
        });
        if (s && this.hud.tacticBadge && !this.tacticNotices.unread && !tacticActionReady(s)) this.hud.tacticBadge.visible = false;
        this.updateActors();
        if (this.game.battle?.special && !this.specialIntro) {
            this.specialIntro = new SpecialAnnouncement(this.ui, this.art);
            this.specialIntro.node.zIndex = this.overlay.zIndex - .25;
            this.root.addChild(this.specialIntro.node);
            this.specialSigns = new SpecialFieldSigns(this.ui);
            this.specialSigns.node.zIndex = this.hud.node.zIndex - .2;
            this.root.addChild(this.specialSigns.node);
        }
        if (this.specialIntro && this.resources.ready("night")) this.specialIntro.update(this.game.battle, this.game.specialIntroLeft, this.layout);
        // 合成确认、存档回调和名册恢复会连续重绘。只消费一次事件，原名册与滚动位置保持在下方。
        if (s?.phase === "DAY" && !this.reunion) {
            const id = preview && preview !== "opening" ? preview : this.game.takePhotoHero();
            if (id) {
                if (!preview && id === HERO.actorId) this.albumTipPending = true;
                this.reunion = new HeroPhotoReveal(this.art, s, id, this.heroDrawSound, id === preview);
                this.root.addChild(this.reunion.node);
            }
        }
        if (this.album) {
            this.album.node.visible = !actionHintsBlocked(this.game) && !this.overlay.numChildren;
            this.album.resize(this.layout);
            return;
        }
        if (this.reunion) {
            this.openingGuide.hide();
            this.reunion.node.visible = !actionHintsBlocked(this.game);
            this.reunion.resize(this.layout);
            return;
        }
        this.updateOpeningGuide(!this.game.pauses.has("BACKGROUND") && !this.game.pauses.has("DISABLED") && !this.results.active && !actionHintsBlocked(this.game));
    }
    update(delta: number) {
        if (this.prologue) {
            if (this.prologue.advance(delta)) {
                this.prologue.node.destroy(true);
                this.prologue = undefined;
                this.album?.showReunion();
                this.refresh();
            }
            return;
        }
        const active = !this.game.pauses.has("BACKGROUND") && !this.game.pauses.has("DISABLED");
        const visualDelta = Math.min(RULE.frameCap, Math.max(0, delta));
        const panelClosed = active && this.panels.advance(visualDelta);
        if (this.album) {
            // 「继续游戏」的退场动画结束才会移除遮罩，不会再次触发 drawScene。
            if (panelClosed) this.album.node.visible = !actionHintsBlocked(this.game) && !this.overlay.numChildren;
            if (active && this.album.node.visible) this.album.advance(visualDelta);
            return;
        }
        if (this.reunion) {
            // 名册本身带有 CHOICE 暂停。保存、前后台恢复和跨日村礼仍优先。
            if (!actionHintsBlocked(this.game) && this.reunion.advance(visualDelta)) {
                this.reunion.node.destroy(true);
                this.reunion = undefined;
                this.refresh();
            }
            return;
        }
        if (this.specialIntro && (this.game.specialIntroLeft || this.specialIntro.node.visible) && this.resources.ready("night"))
            this.specialIntro.update(this.game.battle, this.game.specialIntroLeft, this.layout);
        const deathsAtFrameStart = this.village.hasEnemyDeaths;
        if (active) this.tip.advance(visualDelta);
        this.hud.advance(this.game.pauses.size ? 0 : visualDelta);
        if (this.village.advance(delta) || panelClosed)
            this.updateActors();
        const presentation = this.game.presentationBattle;
        this.rewind.update(this.game.battle, this.layout);
        this.specialSigns?.update(presentation, this.layout, !!this.game.specialIntroLeft, this.village.specialRetreat);
        const fieldLoot = this.battleLoot.advance(this.layout, presentation,
            !!this.game.battle || this.results.playingFinalImpact, active && !this.game.pauses.size ? visualDelta : 0);
        const expressCollecting = this.expressPickup.advance(this.layout, presentation,
            this.game.state?.phase === "NIGHT" || this.results.playingFinalImpact, active && !this.game.pauses.size ? visualDelta : 0);
        if (active && !this.game.pauses.has("WAIT_RESUME") && !this.game.pauses.has("DAILY_RATION") && !this.game.pauses.has("ASSETS") && !this.game.pauses.has("SAVE_PENDING"))
            this.results.advance(visualDelta, this.village.hasPatrolImpact, deathsAtFrameStart || this.village.hasEnemyDeaths, fieldLoot || expressCollecting || this.village.specialRetreat, this.village.hasProjectiles);
        else this.results.hideFlights();
        if (presentation?.outcome && !this.results.playingFinalImpact && !fieldLoot && !expressCollecting && !this.village.hasPatrolImpact &&
            !this.village.hasEnemyDeaths && !this.village.hasProjectiles && this.game.releaseFinishedBattle(presentation)) {
            this.battleLoot.advance(this.layout, null, false, 0);
            this.expressPickup.advance(this.layout, null, false, 0);
            this.updateActors();
        }
        if (active && this.game.state?.phase === "DAY" && !this.results.active && !this.panels.current && !this.overlay.numChildren &&
            this.resources.ready("village") && this.game.takeDaily521Exposure()) this.panels.open({ type: "laohu521" });
        // 当天的活动面板先占用画面，避免还没显示过的回村提示被当作已展示。
        this.game.guides.withSharedReads(() => this.updateGuides(active, visualDelta));
    }

    private updateOpeningGuide(free: boolean) {
        const s = this.game.state, panel = this.panels.current;
        if (!free || panel?.type === "testTools" || panel?.bbqTest || panel?.clinicTest || panel?.laohuJackpotTest || s?.phase !== "DAY" || !s.openingGuide || s.openingGuide.complete) {
            this.openingGuide.hide();
            return false;
        }
        if (openingDrawPending(s) && s.coins < CARD_DRAW.price) {
            this.openingGuide.hide();
            return false;
        }
        // 入场或退场的面板还未接受触摸。动画结束以前整屏拦截，不开放上一页的孔。
        if (this.overlay.numChildren && (!panel || !(this.overlay.getChildAt(0) as Laya.Sprite).mouseEnabled)) {
            this.openingGuide.show(this.layout);
            return true;
        }
        const target = (name: string | RegExp) => guideButton(this.overlay, name);
        let sprite: Laya.Sprite | undefined, copy: string, activate: (() => void) | undefined;
        if (panel?.type === "heroDraw") {
            sprite = target("CardDrawDone");
            copy = sprite ? openingDrawPending(s) ? "返回商城，点「单抽」。" : "三类奖励已到账。\n先去合成英雄。"
                : "彩蛋机正在开奖，\n等卡片亮相后就能继续。";
        } else if (openingDrawPending(s)) {
            if (panel?.type === "spendConfirm" && panel.back?.type === "shop") {
                sprite = target("button:确认抽卡");
                copy = "点「确认抽卡」，\n抽取这批守村卡片。";
            } else if (panel?.type === "shop") {
                sprite = target(`CardDrawBuy:${CARD_DRAW.single}`);
                copy = sprite ? "点「单抽」，首抽可得英雄卡、\n淡紫儿技能和战技。" : "点「抽卡」，找到「单抽」。";
                sprite ??= target("OpenCardShop");
            } else {
                sprite = this.hud.featureTarget("ShopButton");
                if (sprite?.name === "ShopButton") {
                    copy = "打开商城的抽卡页，\n完成第一次单抽。";
                    activate = () => {
                        this.playClick();
                        this.panels.open({ type: "shop", tab: SHOP_DRAW_TAB });
                    };
                } else copy = "打开「功能」，找到商城。";
            }
        } else if (!selectedHeroes(s).length) {
            if (panel?.type === "spendConfirm") {
                sprite = target("button:确认合成");
                copy = "点「确认合成」，\n让第一位英雄加入村庄。";
            } else if (panel?.type === "heroCommittee") {
                const recruited = !!s.heroCards?.living[HERO.actorId];
                sprite = target(recruited ? "HeroLineupAction" : "HeroCombineAction");
                copy = recruited ? "点「上阵」，让英雄参战。" : "同名卡已集齐。\n点「合成英雄」迎接新伙伴。";
            } else {
                sprite = guideButton(this.hud.node, "button:英雄");
                copy = "点右下角「英雄」，\n合成第一位英雄。";
            }
        } else if (panel?.type === "heroCommittee") {
            sprite = target("HeroRosterDone");
            copy = "英雄上阵，淡紫儿技能就绪。\n点「完成」，接着装配战技。";
        } else if (panel?.type === "tactics") {
            sprite = target(`TacticEquip:${DEFAULT_TACTIC}`);
            copy = "点「装配」，把首抽战技\n放进第一槽。";
        } else {
            sprite = this.hud.featureTarget("TacticsButton");
            copy = "点底部「战技」，\n装配首抽获得的能力。";
        }
        const stage = openingDrawPending(s) || panel?.type === "heroDraw" ? "1/3 · 首次抽卡"
            : !selectedHeroes(s).length || panel?.type === "heroCommittee" ? "2/3 · 英雄上阵" : "3/3 · 装配战技";
        this.openingGuide.show(this.layout, copy, sprite, { activate, stage });
        return true;
    }

    private updateGuides(active: boolean, delta: number) {
        const s = this.game.state, panel = this.panels.current;
        const free = active && !!s && !this.results.active && !actionHintsBlocked(this.game);
        const opening = this.updateOpeningGuide(free);
        if (opening) this.openingGuide.advance(delta);
        const target = (name: string | RegExp) => guideButton(this.overlay, name);

        // 面板入退场、帮助、存档及恢复流程优先，关闭后再按当前可见控件定位。
        const box = this.overlay.numChildren ? this.overlay.getChildAt(0) as Laya.Sprite : undefined;
        const canPrompt = free && !opening && panel?.type !== "testTools" && panel?.type !== "bbq" && panel?.type !== "clinic" && !panel?.laohuJackpotTest &&
            (panel ? !!box?.mouseEnabled && !box.getChildByName("PanelHelp") : !box);
        const onMap = canPrompt && s?.phase === "DAY" && !this.overlay.numChildren;
        const chosen = this.dayPrompt?.day === s?.day ? this.dayPrompt : undefined;
        if (panel && chosen) chosen.retired = true;
        const day = onMap && !chosen?.retired;
        type Guide = Exclude<keyof typeof this.weakGuides, "life">;
        const steps: Partial<Record<Guide, { copy: string; node?: Laya.Sprite }>> = {};
        // 确认按钮可点时才提示，整张确认框留给玩家核对费用、人选与效果。
        const confirmPage = panel?.type === "towerConfirm" || panel?.type === "spendConfirm" ||
            panel?.type === "essenceConfirm" || panel?.type === "tacticSlotUnlock";
        const step = (guide: Guide, copy: string, node?: Laya.Sprite) => {
            if (node?.visible && node.mouseEnabled) steps[guide] = { copy, node: confirmPage ? box : node };
        };
        if (canPrompt && s) {
            const type = panel?.type, back = panel?.back?.type;
            if (type === "laohu521") {
                const mouse = target("LaohuMouse");
                if (mouse) step("game521", VILLAGE_TIPS.game521, mouse);
            }
            if (day && s.completed >= XUYONG_EXPRESS.unlockWaves && !this.expressVisited) {
                const entrance = this.hud.featureTarget("XuyongExpressButton", true);
                if (entrance) step("expressUnlock", EXPRESS_GUIDE.unlock.text, entrance);
            }
            if (type === "xuyongExpress" && !panel.expressMotion && !this.results.heldCoins) {
                const claim = target("ExpressClaimButton"), send = target("ExpressSendButton");
                if (claim) step("expressClaim", EXPRESS_GUIDE.claim.text, claim);
                else if (send) step("expressSend", EXPRESS_GUIDE.send.text, send);
            }
            if (day && s.completed === 0 && s.openingGuide?.complete)
                step("start", VILLAGE_TIPS.firstNight, this.hud.startButton);
            if (day && s.completed > 0) {
                if (this.buildIndex >= 0) step("build", "点加号查看建塔费用。", guideButton(this.hud.node, `TowerHotspot:${this.buildIndex}`));
            } else if (type === "tower") {
                const hints = towerActionHints(s, panel.index!, false);
                if (hints.build) step("build", "点「建造石炮塔」查看花费。", target("button:建造石炮塔"));
                else if (hints.upgrade) step("build", "点「升级塔身」，\n查看费用和收益。", target("button:升级塔身"));
            } else if (type === "towerConfirm") {
                const confirm = target(/^button:确认(建造|升级)$/);
                if (confirm) step("build", "核对费用后再确认。", confirm);
            }
            const repairReady = !!this.guideInventory?.[DAILY_GIFT_ITEM] && gateKitUnavailable(s) === null;
            const essenceReady = !!this.guideInventory?.[LIANG_ESSENCE.id] && heroEssenceTargets(s).length > 0;
            if (day && s.gate < gateCapacity(s))
                step("gate", "城门受损了，点大门\n可以修复或加固。", guideButton(this.hud.node, "GateHotspot"));
            if (day && repairReady) {
                const bag = this.hud.featureTarget("BackpackButton");
                step("items", bag?.name === "SideMenuToggle" ? "城门受损了。\n点「功能」打开背包。" : "打开背包，用修门工具\n免费修门。", bag);
            }
            if (day && essenceReady) {
                const bag = this.hud.featureTarget("BackpackButton");
                step("essence", bag?.name === "SideMenuToggle" ? "点「功能」打开背包，\n查看靓哥的精华。" : "背包里有靓哥的精华，\n可以给英雄延寿。", bag);
            }
            if (type === "backpack" && s.battleLoot && Object.keys(s.battleLoot).length) {
                if (panel!.backpackPage === "loot") {
                    if (!this.weakGuides.loot.completed) this.weakGuides.loot.finish();
                } else if (!panel.id) {
                    const tab = target("BackpackLootTab");
                    if (tab) step("loot", "战斗拾取的物品在「杂物」页，\n可以出售换尔币。", tab);
                }
            }
            if (type === "backpack" && panel!.backpackPage !== "loot") {
                const kit = target(`BackpackItem:${DAILY_GIFT_ITEM}`), essence = target(`BackpackItem:${LIANG_ESSENCE.id}`);
                if (repairReady && (!panel.id || panel.id === DAILY_GIFT_ITEM))
                    step("items", panel!.id === DAILY_GIFT_ITEM ? "点「使用」，核对能恢复的\n城门耐久。" : "点修门工具图案，\n再点「使用」。",
                        panel!.id === DAILY_GIFT_ITEM ? target("button:使用") : kit);
                if (essenceReady && (!panel.id || panel.id === LIANG_ESSENCE.id))
                    step("essence", panel!.id === LIANG_ESSENCE.id ? "点人选旁的「使用」，\n查看效果。" : "靓哥的精华可以给\n在世英雄延寿。",
                        panel!.id === LIANG_ESSENCE.id ? target("button:使用") : essence);
            } else if (type === "spendConfirm" && back === "backpack" && panel.back.id === DAILY_GIFT_ITEM && repairReady) {
                step("items", "核对耐久变化后再确认。", target("button:确认使用"));
            } else if (type === "essenceConfirm" && essenceReady) {
                step("essence", "核对人选后再使用精华。", target("button:确认使用"));
            }

            if (patrolSkillUpgradeReason(s, PATROL_MODE.spin) === null) {
                if (day) step("star", VILLAGE_TIPS.star, guideButton(this.hud.node, "button:淡紫儿"));
                if (type === "patrol") {
                    const star = target(`PatrolSkillUpgrade:${PATROL_MODE.spin}`);
                    if (star) step("star", "同名卡够了。查看伤害提升，\n点「升星」。", star);
                }
            }

            // 槽位名称从第 1 槽开始，面板索引从 0 开始。
            const slot = (s.tactics.extraSlots?.length ?? 0) + 2;
            if (type === "tactics" && !panel.preview && nextTacticSlotReady(s))
                step("slot", "有新战技可装配，\n点锁槽查看费用。", target(`TacticSlot:${slot}`));
            if (type === "tacticSlotUnlock" && panel.index === slot - 1 && nextTacticSlotReady(s))
                step("slot", "核对费用，点「确认解锁」。\n再给新槽装配战技。", target("button:确认解锁"));
            if (type === "tactics" && !panel.preview) {
                const equipped = equippedTactics(s), selected = panel.index ?? 0;
                const vacant = selected > 0 && equipped[selected] === null ? selected : equipped.findIndex((id, i) => i > 0 && id === null);
                if (s.phase === "DAY" && vacant > 0 && s.tactics.learned.some(id => !equipped.includes(id))) {
                    const equip = target(/^TacticEquip:/);
                    if (selected !== vacant) step("slot", "选中刚解锁的槽位，\n再给它装配一项战技。", target(`TacticSlot:${vacant + 1}`));
                    else step("slot", "已选好一张战技卡，\n点下方按钮装配。", equip);
                }
            }
        }
        let prompting = false;
        // 主界面只挑一个可执行的目标。背包内优先延续当前操作，主动选择其他道具时以选择为准。
        for (const key of ["game521", "expressClaim", "expressSend", "gate", "start", "items", "build",
             "expressUnlock", "essence", "loot", "star", "slot"] as const) {
            const option = !prompting && (!day || !chosen || chosen.key === key) ? steps[key] : undefined;
            const guide = this.weakGuides[key];
            guide.follow(option?.copy, this.layout, option?.node, day ? delta : 0, delta);
            if (guide.node.visible) {
                if (day && !chosen) this.dayPrompt = { day: s.day, key, retired: false };
                prompting = true;
            }
        }
        const life = this.weakGuides.life;
        let lifeTarget: Laya.Sprite | undefined;
        if (canPrompt && !prompting && panel?.type === "heroCommittee" && !panel.heroPortrait && !life.completed) {
            lifeTarget = guideButton(this.overlay, "HeroLifeStats", false);
        }
        life.tick(lifeTarget ? life.nextEligible(1) : null, this.layout, delta, lifeTarget);
        if (chosen && day && !prompting) chosen.retired = true;
        this.reminder.tick(s?.day ?? 0, onMap && !prompting ? this.hud.startButton : null, delta);
        const idle = onMap && !panel && !prompting && !this.game.pauses.size && !this.game.presentationBattle &&
            !this.results.layer.visible && !this.reminder.visible && !this.tip.visible && !this.village.heroTip.visible &&
            !this.village.deliveryTip.visible && !Laya.InputManager.touchCount && this.resources.ready("village");
        const frame = this.albumFrame.node;
        if (frame.visible && onMap) this.albumFrame.advance(delta);
        if (idle && frame.visible && this.albumTipPending && s?.openingGuide?.complete) {
            this.albumTipPending = false;
            const bounds = new Laya.Rectangle(0, 0, frame.width, frame.height);
            this.albumTip.show(guideText("那张老照片，我挂在村口了。"), () => ({ node: frame, bounds }));
        }
        if (!onMap || !frame.visible) this.albumTip.hide();
        else this.albumTip.advance(delta);
        this.activityTip.tick(this.game, this.hud, idle && !this.albumTip.visible, delta);
    }
    private updateActors() {
        this.village.render(this.overlay.numChildren > 0);
        this.hud.update();
        this.stumpMud.update(this.game.battle, this.layout);
        // 每日礼/欢迎回来等自动面板也通过overlay显示，不仅检查主动打开的panels.current。
        if (this.overlay.numChildren) this.reminder.hide();
    }
    destroy() { this.game.changed = () => { }; this.hud.clear(); this.village.destroy(); this.root.destroy(true); }
}
