import { ERJIE } from "../config/ErjieHeroConfig";
import { tacticClock } from "../game/Tactics";
import { SIBEIER } from "../config/SibeierHeroConfig";
import { SibeierVisuals } from "./SibeierVisuals";
import type { HeroStroll } from "./HeroStroll";
import { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import { CAODAZHUANG_TIP, CaodazhuangVisuals } from "./CaodazhuangVisuals";
import { castSilhouette } from "./HeroGroundShadow";
import { AirdropVisuals, HeroChestVisuals } from "./AirdropVisuals";
import { MAGUOCHENG } from "../config/MaguochengHeroConfig";
import { ErjieVisuals } from "./ErjieVisuals";
import { MAGUOCHENG_TIP, MaguochengVisuals, maguochengCarryPose } from "./MaguochengVisuals";
import { HANDA } from "../config/HandaHeroConfig";
import { HandaVisuals } from "./HandaVisuals";
import { LaotanerVisuals } from "./LaotanerVisuals";
import { MENGZHAOYI } from "../config/MengzhaoyiHeroConfig";
import { MengzhaoyiVisuals } from "./MengzhaoyiVisuals";
import { MINGBO } from "../config/MingboHeroConfig";
import { MingboVisuals } from "./MingboVisuals";
import { ZHOUBO } from "../config/ZhouboHeroConfig";
import { ZhouboVisuals } from "./ZhouboVisuals";
import { LONGLONG } from "../config/LonglongHeroConfig";
import { DELIVERY_HERO } from "../config/DeliveryHeroConfig";
import { ZHAO } from "../config/ZhaoHeroConfig";
import { ERNAN } from "../config/ErnanHeroConfig";
import { XUCHAO } from "../config/XuchaoHeroConfig";
import { LonglongVisuals } from "./LonglongVisuals";
import { XuchaoVisuals } from "./XuchaoVisuals";
import { ERBAI } from "../config/ErbaiHeroConfig";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { heroAvailable } from "../game/HeroTeam";
import { ZhaiyiVisuals } from "./ZhaiyiVisuals";
import { ErbaiVisuals } from "./ErbaiVisuals";
import { ErnanVisuals } from "./ErnanVisuals";
import { spiced } from "../game/ErnanSortie";
import { ZhaoVisuals, zhaoLiftPose } from "./ZhaoVisuals";
import { HeroSkillEffects } from "./HeroSkillEffects";
import { CombatPresentation } from "./CombatPresentation";
import { specialTicks } from "../game/SpecialWave";
import { copterActionPose } from "./BambooCopter";
import { EnemyVisuals, enemyDisplayScale, enemyImpactLift, lizardActionPose } from "./EnemyVisuals";
import { GameSession } from "../game/GameSession";
import { GameState } from "../game/GameState";
import { RULE } from "../game/GameConfig";
import { NIGHT_PACE } from "../config/RuleConfig";
import { HeroRestBadges } from "./HeroRestBadges";
import { BattleSimulation, type Enemy } from "../game/BattleSimulation";
import { nanlouActionPose, NanlouVisuals } from "./NanlouVisuals";
import { princessActionPose, PrincessVisuals } from "./PrincessVisuals";
import { stumpActionPose } from "./StumpMudVisuals";
import { floatfaceActionPose, FloatfaceVisuals } from "./FloatfaceVisuals";
import { tractorActionPose, TractorVisuals } from "./TractorVisuals";
import { centeredSixTowerRoad, enemyPoint, spreadStraightRoad, type BattleRoad } from "../game/BattleRoad";
import { deliveryEnemySlow } from "../game/DeliverySortie";
import { gateCapacity } from "../game/Growth";
import { SpriteFrames, drawTintedFrame } from "./SpriteFrames";
import { compareDepth, layoutVillage, TOWER_VIEW, VillageNavigation } from "./VillageScene";
import { GameLayout } from "./GameLayout";
import { battleActorScale, battleScreenX, battleScreenY, drawBattleGround, projectBattlePoint } from "./BattleProjection";
import { ProjectileMotion } from "./ProjectileMotion";
import { C } from "./UiTheme";
import { AnchoredTip } from "./AnchoredTip";
import { SPEECH } from "./config/ActorSpeechConfig";
import { BuildingLook, BuildingVisuals } from "./BuildingVisuals";
import { BuildingAmbient, drawLightPool, VillageBreeze } from "./BuildingAmbient";
import { paintFence, paintTowerSite } from "./VillageGround";
import { UiWidgets } from "./UiWidgets";
import { DELIVERY_SCOOTER_TIP } from "./config/AnchoredTipConfig";
import { HUD, LAYOUT } from "./config/HudConfig";
import { WORLD_ART } from "./config/WorldArtConfig";
import { TowerRageEffects } from "./TowerRageEffects";
import { TowerOvertimeEffects } from "./TowerOvertimeEffects";
import { TowerDisruptEffects } from "./TowerDisruptEffects";
import { BunProjectiles, steamerPose } from "./GoubuliVisuals";
import { GateShieldEffects } from "./GateShieldEffects";
import { WorldInteraction, WorldItem } from "./WorldInteraction";
import { ProjectileVisuals } from "./ProjectileVisuals";
import { PATROL_ACTOR_HEIGHT, PatrolVisuals } from "./PatrolVisuals";
import { GARDEN, VILLAGE_FENCE, VILLAGE_GATE } from "./config/VillageSceneConfig";
import { PATROL } from "../config/PatrolConfig";
import { TimedBlastVisuals } from "./TimedBlastVisuals";
import { HeroVisuals } from "./HeroVisuals";
import { HERO, SONGLEI } from "../config/HeroConfig";
import { paralyzed } from "../game/HeroSortie";
import { DeliveryHeroVisuals } from "./DeliveryHeroVisuals";
/** 英雄仅在白天村内南侧驻足说话，给城门血条留空。 */
const HERO_SPEECH = {
    first: 1.8, interval: 12, variance: 7, clearOfGateY: 928,
    lines: ["平时巡村，来敌就守门。", "这对瓶子可不能拿去卖。", "城门挺牢靠，我再转一圈。", "绕完这一圈，就该等天黑了。"]
} as const;
/** 右侧巡村的外卖大王独立选词，跟其他气泡错开。 */
const DELIVERY_SPEECH = {
    first: 7, interval: 14, variance: 6,
    lines: ["村东头，还有一单。", "门口就好，我不歇脚。", "这单算村里建设费。", "汤没洒，我先走了。"]
} as const;
/** 泥刷原稿宽 336，主笔迹高约 46，外围飞白不排字。下方留给首教手势和冷却进度。 */
const PATROL_CONTROL = { width: 336, height: 90, face: 68, footGap: 27, footerGap: 12, meter: 144 } as const;
/** 地图、人物、建筑与战斗表现的唯一所有者。视觉时钟不推进 GameSession/业务随机数。 */
export class VillageWorld {
    private readonly villageBuildingAmbient = new BuildingAmbient(this.art);
    readonly scenery = new Laya.Sprite();
    readonly world = new Laya.Sprite();
    readonly shots = new Laya.Sprite();
    readonly deliveryParcel = new Laya.Sprite();
    readonly bellAura = new Laya.Sprite();
    readonly heroTip = new AnchoredTip(this.art, SPEECH.width, SPEECH.height, SPEECH.font, true, SPEECH.seconds);
    readonly deliveryTip = new AnchoredTip(this.art, DELIVERY_SCOOTER_TIP.width, SPEECH.height, SPEECH.font, true, SPEECH.seconds);
    readonly zhouboTip = new AnchoredTip(this.art, SPEECH.width, SPEECH.height, SPEECH.font, true, SPEECH.seconds);
    readonly sibeierTip = new AnchoredTip(this.art, 244, 60, 28, true, SIBEIER.prayer.tipSeconds);
    readonly caodazhuangTip = new AnchoredTip(this.art, CAODAZHUANG_TIP.width, CAODAZHUANG_TIP.height, CAODAZHUANG_TIP.font, true, CAODAZHUANG_TIP.seconds);
    readonly maguochengTip = new AnchoredTip(this.art, MAGUOCHENG_TIP.width, MAGUOCHENG_TIP.height, MAGUOCHENG_TIP.font, true, MAGUOCHENG_TIP.seconds);
    private nextHeroSpeech: number = HERO_SPEECH.first;
    private nextDeliverySpeech: number = DELIVERY_SPEECH.first;
    private heroSpeechPoint = new Laya.Point();
    readonly heroChest = new HeroChestVisuals(this.game, this.art, this.ui);
    readonly airdrop = new AirdropVisuals(this.game, this.art, this.ui);
    readonly blast = new TimedBlastVisuals(this.game, this.art, this.ui, this.layout);
    private enemies: Laya.Sprite[] = [];
    private enemyVisuals: EnemyVisuals[] = [];
    private retreatAge = 0;
    get specialRetreat() {
        const b = this.game.presentationBattle;
        return b?.special?.id === "HOLD" && b.outcome === "WIN" && this.retreatAge < 1;
    }
    private props: WorldItem[] = [];
    private readonly friendshipSign = new Laya.Sprite();
    private readonly yardDecor: WorldItem[];
    private interaction = new WorldInteraction(() => this.game.state);
    private freshBuildingVillage = true;
    private road: BattleRoad = spreadStraightRoad;
    scene = layoutVillage(this.layout, this.road);
    private patrolVisuals = new PatrolVisuals(this.world, this.art, this.game);
    private heroVisuals = new HeroVisuals(this.world, this.art);
    private songLeiVisuals = new HeroVisuals(this.world, this.art, SONGLEI);
    private deliveryVisuals = new DeliveryHeroVisuals(this.world, this.deliveryParcel, this.art);
    private readonly restBadges = new HeroRestBadges(this.world);
    private ernanVisuals = new ErnanVisuals(this.world, this.art);
    private zhaiyiVisuals = new ZhaiyiVisuals(this.world, this.art);
    private erbaiVisuals = new ErbaiVisuals(this.world, this.art);
    private xuchaoVisuals = new XuchaoVisuals(this.world, this.art);
    private longlongVisuals = new LonglongVisuals(this.world, this.art);
    private zhouboVisuals = new ZhouboVisuals(this.world, this.art, this.zhouboTip);
    private readonly sibeierVisuals = new SibeierVisuals(this.world, this.art, this.sibeierTip);
    private readonly heroBodies: Laya.Sprite[];
    private readonly caodazhuangVisuals = new CaodazhuangVisuals(this.world, this.art, this.caodazhuangTip);
    private readonly erjieVisuals = new ErjieVisuals(this.world, this.art);
    private maguochengVisuals = new MaguochengVisuals(this.world, this.art, this.maguochengTip);
    private mingboVisuals = new MingboVisuals(this.world, this.art, this.ui);
    private handaVisuals = new HandaVisuals(this.world, this.art);
    private laotanerVisuals?: LaotanerVisuals;
    private mengzhaoyiVisuals = new MengzhaoyiVisuals(this.world, this.art);
    private zhaoVisuals = new ZhaoVisuals(this.world, this.art);
    private readonly walkers = [
        { id: HERO.actorId, stroll: this.heroVisuals.stroll },
        { id: DELIVERY_HERO.actorId, stroll: this.deliveryVisuals.stroll },
        { id: SONGLEI.actorId, stroll: this.songLeiVisuals.stroll },
        { id: ZHAIYI.actorId, stroll: this.zhaiyiVisuals.stroll },
        { id: ERBAI.actorId, stroll: this.erbaiVisuals.stroll },
        { id: XUCHAO.actorId, stroll: this.xuchaoVisuals.stroll },
        { id: LONGLONG.actorId, stroll: this.longlongVisuals.stroll },
        { id: MAGUOCHENG.actorId, stroll: this.maguochengVisuals.stroll },
        { id: MINGBO.actorId, stroll: this.mingboVisuals.stroll },
        { id: HANDA.actorId, stroll: this.handaVisuals.stroll },
        { id: MENGZHAOYI.actorId, stroll: this.mengzhaoyiVisuals.stroll },
        { id: ZHOUBO.actorId, stroll: this.zhouboVisuals.stroll },
        { id: ERNAN.actorId, stroll: this.ernanVisuals.stroll },
        { id: ZHAO.actorId, stroll: this.zhaoVisuals.stroll },
        { id: SIBEIER.actorId, stroll: this.sibeierVisuals.stroll },
        { id: CAODAZHUANG.actorId, stroll: this.caodazhuangVisuals.stroll },
        { id: ERJIE.actorId, stroll: this.erjieVisuals.stroll },
    ];
    private dayWalkers: HeroStroll[] = [];
    private heroSkills = new HeroSkillEffects(this.world);
    private patrolCountdown: Laya.Sprite;
    private patrolBrush: Laya.Sprite;
    private patrolSwirl: Laya.Sprite;
    private patrolPullArrow: Laya.Sprite;
    private patrolReadyAt = 0;
    private patrolWasCharging = false;
    private patrolStatus: Laya.Text;
    private patrolCharge: Laya.Sprite;
    private patrolChargeKey = "";
    private walkNavigation = this.navigation();
    private navigation(scene = this.scene) {
        return new VillageNavigation(scene.props, scene.landscape, scene.bounds);
    }
    private heroCuesBlocked = false;
    private feedback = new CombatPresentation();
    // 结算会同步刷新；同一 Laya 帧随后收到的旧 delta 不得跳过刚出现的接触/红闪。
    private feedbackFrame = -1;
    private projectiles = new ProjectileMotion();
    private projectileVisuals: ProjectileVisuals;
    private rage: TowerRageEffects;
    private readonly overtime = new TowerOvertimeEffects(this.world);
    private readonly towerDisrupt = new TowerDisruptEffects(this.world);
    private readonly nanlouVisuals = new NanlouVisuals(this.world, this.art);
    private readonly princessVisuals = new PrincessVisuals(this.world, this.art);
    private readonly floatfaceVisuals = new FloatfaceVisuals(this.world, this.art);
    private readonly tractorVisuals = new TractorVisuals(this.world);
    private shield: GateShieldEffects;
    private bunProjectiles?: BunProjectiles;
    private lastBattle: BattleSimulation | null = null;
    private renderedBattle: BattleSimulation | null = null;
    private lastBattleTick = 0;
    /** 城门受击时的营火警戒动作，时间用场景时钟，不写入战斗或存档。 */
    private backgroundKey = "";
    // 地表可跨帧缓存，塔位是否已建以当前画面所用的战斗快照或村庄为准。
    private readonly towerGrounds = new Map<string, { soil: Laya.Sprite; stones: Laya.Sprite; cast: Laya.Sprite }>();
    private battleScene = false;
    private readonly towerPads = new Map<number, Laya.Sprite>();
    private edgeLight?: Laya.Sprite;
    private entranceAt = 0;
    private renderDelta = 0;
    private readonly breeze = new VillageBreeze();
    private sceneSeconds = 0;
    get hasPatrolImpact() { return this.feedback.hasPatrolImpact || !!this.blast?.hasImpact || !!this.patrolVisuals?.hasLanding || !!this.laotanerVisuals?.hasImpact || this.heroVisuals.hasWhirlImpact ||
        this.deliveryVisuals.hasImpact || this.zhaoVisuals.hasImpact || this.ernanVisuals.hasImpact || this.zhaiyiVisuals.hasImpact ||
        this.erbaiVisuals.hasImpact || this.xuchaoVisuals.hasImpact || this.mingboVisuals.hasImpact || this.maguochengVisuals.hasImpact || this.caodazhuangVisuals.hasImpact || this.handaVisuals.hasImpact; }
    get hasEnemyDeaths() { return this.feedback.deaths.size > 0; }
    get hasProjectiles() { return this.projectiles.poses.length > 0 || this.feedback.popcornBursts.length > 0; }
    constructor(private game: GameSession, private art: SpriteFrames, private ui: UiWidgets, private layout: GameLayout,
        private playDefeat?: () => void, committeeClicked?: (heroId?: string) => void) {
        this.world.name = "VillageWorld";
        this.rage = new TowerRageEffects(this.world, art);
        this.shield = new GateShieldEffects(this.world);
        this.yardDecor = this.scene.yardDecor.map(({ id, frame, width, displayScale, x, y }) => {
            const node = this.world.addChild(new Laya.Sprite());
            node.name = id;
            node.mouseEnabled = node.visible = false;
            this.art.applyFrame(node, frame, width);
            node.pos(x, y).scale(displayScale, displayScale);
            this.villageBuildingAmbient.bindGarden(node, frame);
            // 装饰不参与命中检测，保留人物点击。
            return { id, y, node, ground: true };
        });
        this.villageBuildingAmbient.reset();
        const heroBodies = this.heroBodies = [this.heroVisuals.body, this.deliveryVisuals.body, this.songLeiVisuals.body, this.zhaoVisuals.body,
            this.ernanVisuals.body, this.zhaiyiVisuals.body, this.erbaiVisuals.body, this.xuchaoVisuals.body,
            this.longlongVisuals.body, this.zhouboVisuals.body, this.mingboVisuals.body, this.maguochengVisuals.body, this.erjieVisuals.body,
            this.caodazhuangVisuals.body, this.sibeierVisuals.body, this.mengzhaoyiVisuals.body, this.handaVisuals.body];
        const clickNodes = [...heroBodies, this.deliveryVisuals.scooter];
        for (const p of this.scene.props) {
            const node = new Laya.Sprite();
            node.name = p.id;
            node.mouseEnabled = false;
            node.stackingRoot = true;
            if (p.frame === VILLAGE_FENCE.frame) {
                // 共用同一纹理和中心足点，只翻转栏杆。两块牌各自正向绘制，沿用墙脚排序。
                const rail = node.addChild(new Laya.Sprite());
                rail.name = p.frame;
                rail.mouseEnabled = false;
                this.art.applyFrame(rail, p.frame, p.size);
                if (p.id === VILLAGE_FENCE.east) {
                    rail.scaleX = -1;
                    this.friendshipSign.name = WORLD_ART.friendshipSign.frame;
                    this.friendshipSign.mouseEnabled = false;
                    node.addChild(this.friendshipSign);
                } else if (p.id === VILLAGE_FENCE.west) {
                    const sign = WORLD_ART.villageSign;
                    this.ui.image(node, sign.frame, -sign.width / 2, -sign.height - sign.fenceGap,
                        sign.width, sign.height, false).name = sign.frame;
                }
                const flowers = p.id === VILLAGE_FENCE.east ? WORLD_ART.eastFlowers : WORLD_ART.westFlowers;
                this.ui.image(node, flowers.frame, flowers.x, flowers.y, flowers.width, flowers.height, false).name = flowers.frame;
            } else this.art.applyFrame(node, p.frame, p.size);
            node.pos(p.displayX, p.y).scale(p.displayScale, p.displayScale);
            this.world.addChild(node);
            const upgradeable = p.id.startsWith("tower:") || p.id === VILLAGE_GATE.id;
            this.props.push({ id: p.id, y: p.ground ? -1 : p.y, node, ground: p.ground, visual: upgradeable ? new BuildingVisuals(node, art) : undefined });
            if (p.id.startsWith("tower:")) {
                // 石圈随塔脚排序。按原画足点抵消空位倍率，让前草和地基使用相同坐标。
                node.texture = null;
                const pad = node.addChild(new Laya.Sprite()).pos(node.pivotX, node.pivotY);
                pad.name = "VacantTowerPad";
                pad.mouseEnabled = false;
                pad.scale(1 / TOWER_VIEW.emptyScale, 1 / TOWER_VIEW.emptyScale);
                this.towerPads.set(Number(p.id.split(":")[1]), pad);
            }
        }
        this.projectileVisuals = new ProjectileVisuals(this.shots, art);
        const { width, height, face } = PATROL_CONTROL;
        const plate = this.patrolCountdown = this.world.addChild(new Laya.Sprite()).size(width, height);
        plate.name = "PatrolSpinCountdown";
        plate.pivot(width / 2, face / 2);
        this.patrolBrush = plate.addChild(new Laya.Sprite()).pos(width / 2, face / 2);
        this.patrolSwirl = plate.addChild(new Laya.Sprite());
        this.patrolPullArrow = plate.addChild(new Laya.Sprite());
        this.patrolPullArrow.rotation = 180;
        this.patrolBrush.mouseEnabled = this.patrolSwirl.mouseEnabled = this.patrolPullArrow.mouseEnabled = false;
        this.patrolStatus = this.ui.label(plate, "", 76, 0, 230, 27, "#fff1c1", true, face);
        this.patrolStatus.name = "PatrolSpinStatus";
        this.patrolStatus.html = true;
        this.patrolStatus.valign = "middle";
        this.patrolStatus.align = "center";
        this.patrolStatus.wordWrap = false; this.patrolStatus.overflow = Laya.Text.SHRINK;
        this.patrolCharge = plate.addChild(new Laya.Sprite()).pos(width / 2, face);
        this.patrolCharge.name = "PatrolSpinGesture";
        this.patrolCharge.mouseEnabled = false;
        plate.visible = plate.mouseEnabled = false;
        this.interaction.bind(clickNodes, this.ui, committeeClicked, node => {
            this.heroTip.hide();
            this.deliveryTip.show(DELIVERY_SCOOTER_TIP.text, () => ({ node, bounds: node.hitArea as Laya.Rectangle }));
        });
    }
    /** 高清 HUD 沿用像素塔足底下方的标签位置，与塔的左右镜像无关。 */
    towerAnchor(index: number) {
        const at = this.scene.pads[index];
        return { x: at.x, y: at.y + HUD.tower.top };
    }
    // 这三位按战场脚点出手。用稳定阵型的门下血条，旋转巡逻占用门下时改放门右侧，避免门楼和耐久读数遮挡近门交战。
    private fightsAtGate(battle: BattleSimulation) {
        return this.layout.battlePerspective && !!(battle.maguocheng || battle.caodazhuang || battle.meleeHero(SONGLEI.actorId));
    }
    /** 返回血条下边沿，复用原2D城门上方布局，不依赖上一帧建筑是否已绘制。 */
    gateAnchor() {
        const battle = this.game.battle;
        const barTop = this.scene.straight ? HUD.gate.stoneArchBarTop : HUD.gate.barTop;
        let barBottom = battle?.patrol?.rapid ? HUD.gate.rapidBarBottom :
            battle && (battle.scheduler?.stable || this.fightsAtGate(battle)) ? HUD.gate.fieldBarBottom : barTop + HUD.gate.barHeight;
        const spin = battle?.patrol?.spin;
        if (spin?.countdownEntry && this.fightsAtGate(battle)) {
            // 门右侧牌匾下沿，给门前近身动作、门下巡逻和护盾标记各留独立空间。
            return { x: LAYOUT.width / 2 + (HUD.gateAction.width + HUD.gate.width) / 2,
                y: this.layout.gateY + HUD.gate.height };
        }
        if (spin?.countdownEntry) {
            const actorTop = this.layout.worldY(spin.center.y) - PATROL_ACTOR_HEIGHT * battleActorScale(this.layout, spin.center.y);
            barBottom = Math.min(barBottom, actorTop - this.layout.gateY - HUD.gate.spinActorGap);
        }
        return { x: HUD.gate.x + HUD.gate.width / 2, y: this.layout.gateY + barBottom };
    }
    destroy() {
        this.patrolVisuals.destroy();
        this.interaction.cancelPresses();
        this.releaseBattleNodes();
    }
    /** 尸体停留时活怪仍会入场；池只增长到实际峰值，随后复用，禁止按原容量静默漏画死亡动画。 */
    private reserveEnemies(count: number) {
        while (this.enemies.length < count) {
            const node = new Laya.Sprite(); node.mouseEnabled = false; node.visible = false;
            this.world.addChild(node); this.enemies.push(node); this.enemyVisuals.push(new EnemyVisuals(node, this.art));
        }
    }
    private releaseBattleNodes() {
        this.bunProjectiles?.reset();
        this.patrolWasCharging = false;
        this.patrolReadyAt = 0;
        for (const visual of this.enemyVisuals) visual.groupMark?.destroy(true);
        for (const node of this.enemies) node.destroy(true);
        this.enemies.length = this.enemyVisuals.length = 0;
        this.heroChest.reset();
        this.airdrop.reset();
        this.projectileVisuals.releaseBattle();
    }
    reset() {
        this.shield.reset();
        this.interaction.cancelPresses();
        this.interaction.clearDepth();
        for (const { stroll } of this.walkers) stroll.reset();
        this.dayWalkers = [];
        this.heroTip.hide();
        this.deliveryTip.hide();
        this.nextHeroSpeech = HERO_SPEECH.first;
        this.nextDeliverySpeech = DELIVERY_SPEECH.first;
        this.projectiles = new ProjectileMotion();
        this.feedback = new CombatPresentation();
        this.feedbackFrame = -1;
        this.lastBattle = null;
        this.renderedBattle = null;
        this.releaseBattleNodes();
        this.lastBattleTick = 0;
        this.renderDelta = 0;
        this.sceneSeconds = 0;
        this.villageBuildingAmbient.reset();
        this.freshBuildingVillage = true;
    }
    syncRoad(presentingBattle: boolean) {
        const state = this.game.state;
        const road = (presentingBattle ? this.game.presentationBattle?.road : undefined) ?? (state && !state.towerLayout ? spreadStraightRoad : centeredSixTowerRoad);
        const perspective = road === centeredSixTowerRoad;
        if (this.road !== road || this.layout.battlePerspective !== perspective) {
            this.road = road;
            const next = this.layout.forBattlePerspective(perspective);
            this.relayout(next);
            return next;
        }
    }
    relayout(next: GameLayout) {
        const previous = this.layout;
        const scene = layoutVillage(next, this.road);
        this.walkNavigation = this.navigation(scene);
        for (const { stroll } of this.walkers) stroll.relayout(previous, next, this.walkNavigation);
        this.layout = next;
        this.scene = scene;
        this.backgroundKey = "";
        this.yardDecor.forEach((item, index) => {
            const { x, y, displayScale } = scene.yardDecor[index];
            item.y = y;
            item.node.pos(x, y).scale(displayScale, displayScale);
        });
        this.props.forEach(p => {
            const at = scene.props.find(prop => prop.id === p.id);
            if (!at) {
                p.node.visible = false;
                const occluder = p.visual?.occluder();
                if (occluder) occluder.node.visible = false;
                return;
            }
            if (p.id.startsWith("tower:")) p.node.visible = true;
            p.y = at.ground ? -1 : at.y;
            p.node.pos(at.displayX, at.y);
            p.node.scaleX = p.node.scaleY = at.displayScale;
        });
    }
    sync(s: GameState) {
        if (s.phase === "DAY") {
            this.dayWalkers = this.walkers.filter(w => heroAvailable(s, w.id)).map(w => w.stroll);
            for (const stroll of this.dayWalkers) stroll.settle(this.layout, this.walkNavigation, this.dayWalkers);
        }
    }
    drawScenery(battleScene: boolean, darkTint: boolean) {
        this.battleScene = battleScene;
        const key = battleScene ? (darkTint ? "battle-night" : "battle-day") + (this.game.battle?.special?.id ?? "") : "village";
        if (this.backgroundKey === key)
            return;
        this.backgroundKey = key;
        this.entranceAt = this.sceneSeconds;
        this.edgeLight = undefined;
        this.art.darkGround = darkTint;
        this.towerGrounds.clear();
        this.scenery.destroyChildren();
        this.scenery.graphics.clear();
        const { mapTop, gateY, footerTop, height } = this.layout;
        this.art.groundGateY = gateY;
        const frame = WORLD_ART.terrain;
        const texture = this.art.get(frame), terrain = this.art.contentBounds(frame);
        const uv = texture.uv, uvPerRow = (uv[5] - uv[1]) / terrain.sourceSize.h;
        const wallV = uv[1] + uvPerRow * terrain.pivot.y;
        const edge = WORLD_ART.straightEdgeRows;
        const topV = uv[1] + uvPerRow * edge.north;
        const bottomV = uv[5] - uvPerRow * edge.south;
        // 月光只处理静态地表，动态塔影、角色与 HUD 不进入滤镜的离屏画布。
        const groundLayer = darkTint ? this.scenery.addChild(new Laya.Sprite()) : this.scenery;
        if (darkTint) {
            groundLayer.name = "MoonlitTerrain";
            groundLayer.mouseEnabled = false;
            groundLayer.size(LAYOUT.width, height);
            groundLayer.filters = [new Laya.ColorFilter([...WORLD_ART.moonlight])];
        }
        const surface = groundLayer.graphics;
        surface.drawRect(0, 0, LAYOUT.width, height, C.grass);
        // 地表南北两端与主图共用接缝行。
        if (mapTop > 0) {
            const span = (wallV - topV) * mapTop / (gateY - mapTop);
            const northV = Math.max(uv[1], topV - span);
            drawBattleGround(surface, this.layout, texture, 0, mapTop, northV, topV, WORLD_ART.dayTint);
        }
        // 同一不旋转图集帧的两段共享墙脚像素和屏幕坐标，保持土路与动态对象在所有比例下对齐。
        drawBattleGround(surface, this.layout, texture, mapTop, gateY, topV, wallV, WORLD_ART.dayTint);
        drawBattleGround(surface, this.layout, texture, gateY, footerTop, wallV, bottomV, WORLD_ART.dayTint);
        // 南端沿末行续铺地表。最多只采庭院，短屏的安全区也不会映出城墙或截到图集邻图。
        const span = (bottomV - wallV) * Math.min(1, (height - footerTop) / (footerTop - gateY));
        const southV = Math.min(uv[5], bottomV + span);
        drawBattleGround(surface, this.layout, texture, footerTop, height, bottomV, southV, WORLD_ART.dayTint);
        const groundShadows = darkTint ? this.scenery.addChild(new Laya.Sprite()) : this.scenery;
        if (darkTint) groundShadows.mouseEnabled = false;
        const graphics = groundShadows.graphics;
        // 仅在远处林带收起颜色反差，沿用原图、原网格和现成衰减纹理，人物与路口特效画在其上。
        const forest = mapTop + (gateY - mapTop) * .08;
        if (darkTint) {
            drawLightPool(graphics, LAYOUT.width / 2, 0, LAYOUT.width * 2, gateY * .37, "#152a51", .45);
            drawLightPool(graphics, LAYOUT.width / 2, height, LAYOUT.width * 2, height - gateY, "#031a3a", .57);
        }
        for (const x of [73, LAYOUT.width - 73])
            drawLightPool(graphics, x, forest, 363, gateY * .38, darkTint ? "#365784" : "#c3d9a2", darkTint ? .22 : .19);
        // 守村沿用原来的淡入时间。仅保留两侧静物，收至屏边，给淡紫儿留出后拉空间。
        if (battleScene) {
            const edges = this.edgeLight = this.scenery.addChild(new Laya.Sprite());
            edges.name = "VillageBattleEdges";
            edges.mouseEnabled = false;
            edges.alpha = 0;
            for (const piece of this.scene.yardDecor) {
                if (!piece.night) continue;
                const w = piece.width * piece.displayScale, h = piece.height * piece.displayScale;
                const x = piece.west ? -w * .38 : LAYOUT.width - w * .62, y = piece.y - h;
                const tint = darkTint ? "#567c92" : "#ced69b";
                const crown = piece.west ? GARDEN.flowers : GARDEN.branch, scale = piece.displayScale;
                drawTintedFrame(edges.graphics, this.art.get(piece.frame), x, y, w, h, tint);
                drawTintedFrame(edges.graphics, this.art.get(crown.frame), x + crown.x * scale, y + crown.y * scale,
                    crown.width * scale, crown.height * scale, tint);
            }
        }
        this.friendshipSign.visible = this.scene.labelsBelowLastRow;
        if (this.friendshipSign.visible) {
            const sign = WORLD_ART.friendshipSign;
            const x = LAYOUT.width - this.layout.rightInset - sign.right - sign.width;
            const y = gateY - sign.fenceGap - sign.height;
            const wall = this.friendshipSign.parent as Laya.Sprite;
            this.friendshipSign.pos(x - wall.x, y - wall.y).size(sign.width, sign.height);
        }
        this.breeze.bind(this.scenery, this.art, gateY, footerTop - gateY, !darkTint,
            this.game.battle?.special?.id, mapTop);
        this.breeze.update(this.sceneSeconds);
        const shade = darkTint ? .13 : .29, soft = WORLD_ART.shadow;
        for (const prop of this.scene.props) {
            if (prop.ground || prop.id.startsWith("deco:")) continue;
            const x = prop.displayX, y = prop.y, w = prop.size * prop.displayScale;
            if (prop.id.startsWith("tower:")) {
                const index = Number(prop.id.split(":")[1]), scale = this.scene.towerScales[index];
                const soil = this.scenery.addChild(new Laya.Sprite());
                const stones = this.scenery.addChild(new Laya.Sprite());
                const cast = stones.addChild(new Laya.Sprite());
                for (const node of [soil, stones, cast]) node.mouseEnabled = false;
                soil.pos(x, y).scale(scale, scale);
                stones.pos(x, y).scale(scale, scale);
                paintTowerSite(this.art, soil.graphics, stones.graphics, this.towerPads.get(index)!,
                    index, this.scene.towerFacing[index], this.scene.perspective);
                cast.pos(0, -9);
                this.towerGrounds.set(prop.id, { soil, stones, cast });
                continue;
            }
            // 门楼接地阴影。
            const rail = prop.frame === VILLAGE_FENCE.frame, gate = prop.id === "building:gate";
            if (gate) {
                // 门楼底部与门槛的接地阴影。
                drawLightPool(graphics, x, y - 49, 85, 98, "#331523", .85);
                drawLightPool(graphics, x, y + 1, 94, 16, "#322017", .54);
            }
            if (rail) {
                paintFence(this.art, this.props.find(p => p.id === prop.id)!.node, prop.id === VILLAGE_FENCE.east);
                drawLightPool(graphics, x, y, 172, 19, "#232317", .76);
                for (const offset of [-105, 54, 92])
                    drawTintedFrame(graphics, this.art.get("yard_sprig"), x + offset, y - 10, 24, 19,
                        darkTint ? "#538cb3" : "#d6df8e");
            }
            // 两盏门灯投在门柱内侧和门槛，向两端的篱笆逐渐转冷。
            if (gate && darkTint) {
                for (const dx of [-88, 88]) {
                    drawLightPool(graphics, x + dx, y + 1, 119, 59, "#ff9c20", .59);
                    drawLightPool(graphics, x + dx, y + 2, 65, 19, "#ffdc55", .52);
                }
                drawLightPool(graphics, x, y + 1, 82, 21, "#ffc65a", .32);
            }
            const width = w * (gate ? 2.28 : 1);
            const source = this.art.contentBounds(prop.frame);
            castSilhouette(graphics, this.art.get(prop.frame), x, y - 3, width, source.sourceSize.w / 2,
                rail ? source.pivot.y : source.sourceSize.h, shade, prop.id === VILLAGE_FENCE.east, false,
                rail ? .52 : gate ? .39 : .36);
            const h = width * (rail ? .32 : gate ? .46 : .78);
            graphics.drawTexture(this.art.get("shadow_actor"), x - width * soft.centerX, y - h * soft.centerY, width, h, null, shade * 1.6);
        }
    }
    advance(delta: number): boolean {
        const s = this.game.state;
        const advancing = !this.game.pauses.size;
        const daylight = s?.phase === "DAY" || s?.phase === "DAWN";
        if (this.game.battle) this.retreatAge = 0;
        else if (advancing && this.specialRetreat) this.retreatAge += Math.min(RULE.frameCap, delta);
        const presentationRate = !daylight && this.game.presentationBattle?.fixedMovement ? NIGHT_PACE.presentationRate : 1;
        const visualTime = Math.min(RULE.frameCap, Math.max(0, delta)) * presentationRate * (this.game.patrolAiming ? PATROL.spin.aimSpeedRatio : 1);
        if (advancing) {
            this.props.forEach(p => p.visual?.advance(visualTime));
            if (daylight) this.villageBuildingAmbient.advance(visualTime);
        }
        const battle = this.game.battle;
        if (battle !== this.lastBattle) {
            this.lastBattle = battle;
            this.lastBattleTick = 0;
        }
        const visualDelta = battle ? Math.max(0, battle.tick - this.lastBattleTick) * RULE.step : Math.min(RULE.frameCap, Math.max(0, delta));
        this.lastBattleTick = battle ? battle.tick : 0;
        if (advancing && this.feedbackFrame !== Laya.timer.currFrame)
            this.feedback.advance(visualTime);
        if (s && advancing && (daylight || s.phase === "NIGHT")) {
            this.sceneSeconds += visualDelta;
            this.breeze.update(this.sceneSeconds, this.game.specialIntroLeft);
            if (this.edgeLight) this.edgeLight.alpha = Math.min(1, (this.sceneSeconds - this.entranceAt) / .62) *
                (this.art.darkGround ? .76 : .86);
            if (s.phase === "DAY" && !this.heroCuesBlocked) {
                for (const stroll of this.dayWalkers) {
                    stroll.settle(this.layout, this.walkNavigation, this.dayWalkers);
                    stroll.advance(visualDelta, this.layout, this.walkNavigation, this.dayWalkers);
                }
                this.heroTip.advance(visualDelta);
                this.nextHeroSpeech = Math.max(0, this.nextHeroSpeech - visualDelta);
                if (heroAvailable(s, DELIVERY_HERO.actorId)) {
                    this.deliveryTip.advance(visualDelta);
                    this.nextDeliverySpeech = Math.max(0, this.nextDeliverySpeech - visualDelta);
                }
                if (!this.heroTip.visible && !this.deliveryTip.visible) {
                    if (heroAvailable(s, HERO.actorId) && !this.nextHeroSpeech && this.heroVisuals.stroll.standing && this.showHeroSpeech(this.heroVisuals.body, this.heroTip, HERO_SPEECH.lines))
                        this.nextHeroSpeech = HERO_SPEECH.interval + Math.random() * HERO_SPEECH.variance;
                    else if (heroAvailable(s, DELIVERY_HERO.actorId) && !this.nextDeliverySpeech && this.deliveryVisuals.stroll.standing &&
                        this.showHeroSpeech(this.deliveryVisuals.body, this.deliveryTip, DELIVERY_SPEECH.lines))
                        this.nextDeliverySpeech = DELIVERY_SPEECH.interval + Math.random() * DELIVERY_SPEECH.variance;
                }
            }
        }
        this.renderDelta += delta;
        if (this.renderDelta < 1 / 30)
            return false;
        // Keep the fractional frame so 16/17 ms host updates do not alternate between two and three updates per draw.
        this.renderDelta %= 1 / 30;
        return true;
    }
    /** 两位英雄使用同一套头顶锚点和遮挡规则，在前景遮挡或靠近城门血条时延后显示。 */
    private showHeroSpeech(body: Laya.Sprite, tip: AnchoredTip, lines: readonly string[]) {
        if (!body.visible || body.y < this.layout.worldY(HERO_SPEECH.clearOfGateY)) return false;
        const bounds = body.hitArea as Laya.Rectangle;
        const point = body.localToGlobal(this.heroSpeechPoint.setTo(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2));
        if (this.interaction.pickAt(point.x, point.y)?.node !== body) return false;
        tip.show(lines[Math.floor(Math.random() * lines.length)], () => ({ node: body, bounds }));
        return true;
    }
    /** 同帧绘制战斗反馈和地图实体。 */
    render(panelOpen: boolean) {
        this.feedbackFrame = Laya.timer.currFrame;
        const s = this.game.state, battle = this.game.battle;
        const battleScene = this.battleScene;
        const presentation = this.game.presentationBattle;
        if (this.renderedBattle !== presentation) {
            if (this.renderedBattle) this.releaseBattleNodes();
            this.renderedBattle = presentation;
        }
        const toss = presentation?.nanlouToss;
        const charm = presentation?.princessCharm;
        const mud = presentation?.stumpMud;
        const face = presentation?.floatfaceShift;
        const enemyAction = (enemy: Enemy) => presentation &&
            (enemy.steamer ? { steamer: steamerPose(enemy, presentation.normalPace) } : copterActionPose(this.art, enemy, presentation.tick - 1, presentation.normalPace) ||
                toss && nanlouActionPose(enemy, presentation, toss) || charm && princessActionPose(enemy, charm) ||
                mud && stumpActionPose(enemy, mud) ||
                face && floatfaceActionPose(this.art, enemy, presentation.tick - 1, presentation, face) ||
                tractorActionPose(enemy) ||
                lizardActionPose(this.art, enemy, presentation.tick - 1, presentation.normalPace));
        const events = this.game.takeCombatFeedback();
        this.feedback.sync(presentation, events);
        this.blast.update(this.layout, presentation, events, this.feedback.time, panelOpen);
        this.restBadges.update(null, []);
        this.bellAura.visible = false;
        this.bellAura.graphics.clear();
        this.enemies.forEach((n, i) => {
            n.visible = false;
            const mark = this.enemyVisuals[i].groupMark;
            if (mark) mark.visible = false;
        });
        this.nanlouVisuals.clear();
        this.princessVisuals.clear();
        this.floatfaceVisuals.clear();
        this.projectileVisuals.clear();
        this.heroCuesBlocked = battleScene || panelOpen || this.game.pauses.size > 0 || s?.phase !== "DAY";
        if (this.heroCuesBlocked) { this.heroTip.hide(); this.deliveryTip.hide(); }
        const depth = this.props.slice();
        if (battleScene && (presentation?.laotaner || events.some(event => event.type === "laotanerHit")))
            this.laotanerVisuals ??= new LaotanerVisuals(this.world, this.art);
        if (this.laotanerVisuals)
            depth.push(...this.laotanerVisuals.update(battleScene ? presentation : null, this.layout, events, this.feedback.time));
        for (const item of this.yardDecor) {
            item.node.visible = !!s && !battleScene;
            if (item.node.visible) depth.push(item);
        }
        const spin = battle?.patrol?.spin, countdown = this.patrolCountdown;
        countdown.visible = !!spin?.countdownEntry && this.art.ready("night") && !battle?.outcome && !panelOpen && !this.game.pauses.size &&
            (!spin.canGather || this.game.patrolDragReady);
        if (countdown.visible && spin && battle) {
            const control = PATROL_CONTROL;
            if (!this.patrolBrush.texture) this.art.applyFrame(this.patrolBrush, "fx_spin_mud_brush", control.width);
            if (!this.patrolSwirl.texture) this.art.applyFrame(this.patrolSwirl, "fx_spin_mud_swirl", 42);
            if (!this.patrolPullArrow.texture) this.art.applyFrame(this.patrolPullArrow, "fx_spin_mud_arrow", 24);
            const wait = spin.secondsUntil(battle.tick);
            const seconds = Math.max(1, Math.ceil(wait / this.game.battleSpeed));
            const angle = this.patrolVisuals.launchAngle;
            const aiming = this.game.patrolAiming && angle !== null;
            const ready = spin.canGather && !aiming, charging = !spin.canGather && !spin.flying;
            const teachThrow = ready && !this.game.hasLaunchedPatrol;
            const readyHint = !teachThrow ? "淡紫儿" : spin.solo ? "按住淡紫儿，" : "按住任一人，";
            const lead = spin.flying ? "" : aiming ? "瞄准后" : ready ? readyHint : "准备中 · ";
            const action = spin.flying ? "飞行中" : aiming ? "松手发射" : ready ? (teachThrow ? "向下拉" : "就绪") : `${seconds} 秒`;
            const caption = `${lead}<font color="#ffcf45">${action}</font>`;
            if (this.patrolStatus.text !== caption) {
                this.patrolStatus.text = caption;
                // 以文字实宽居中整组，短句只收窄泥刷，不压缩字形和旋涡。
                const span = this.patrolStatus.textWidth;
                this.patrolSwirl.pos(control.width / 2 - span / 2 - 4, control.face / 2);
                this.patrolBrush.scaleX = Math.min(1, (span + 139) / control.width);
            }
            if (ready && this.patrolWasCharging) this.patrolReadyAt = this.sceneSeconds;
            this.patrolWasCharging = charging;
            const pop = ready ? Math.min(1, (this.sceneSeconds - this.patrolReadyAt) / .24) : 1;
            const toss = spin.flying ? Math.min(1, spin.flightProgress(battle.tick) * 1.8) : 1;
            const bounce = Math.sin(Math.PI * pop) * .06 - Math.sin(Math.PI * 2 * toss) * .055;
            countdown.scale(1 + bounce, 1 + bounce);
            const progress = Math.max(0, 1 - wait / battle.patrol!.stats.seconds);
            const notch = charging ? Math.round(progress * control.meter) : 0;
            // 与首次成功发射共用设备记录，取消瞄准不算完成。箭头只在操作牌下沿轻跳。
            this.patrolPullArrow.visible = teachThrow;
            this.patrolPullArrow.pos(control.width / 2, control.face + 7 - 3 * Math.cos(this.sceneSeconds * 7));
            const key = `${charging}:${notch}:${toss}`;
            if (this.patrolChargeKey !== key) {
                this.patrolChargeKey = key;
                const g = this.patrolCharge.graphics;
                g.clear();
                if (charging) {
                    g.drawRoundRect(-control.meter / 2 - 2, -8, control.meter + 4, 10, 5, 5, 5, 5, "#5b2b15");
                    if (notch > 0) g.drawRect(-control.meter / 2, -6, notch, 5, "#ffcf45");
                } else if (toss < 1) {
                    for (const side of [-1, 1]) {
                        const x = side * (98 + 62 * toss), y = -30 - 27 * Math.sin(toss * Math.PI);
                        g.drawCircle(x, y, 5 * (1 - toss), "#923e12", "#68290c", 1);
                        g.drawCircle(x + side * 13, y + 8, 3 * (1 - toss), "#d88332");
                    }
                }
            }
            // 地面操作牌放在双人脚点下，避开城门耐久条和演员头部。
            const statusY = Math.min(this.layout.footerTop - countdown.height - control.footerGap,
                this.layout.worldY(spin.center.y) + control.footGap);
            countdown.pos(battleScreenX(this.layout, spin.center.x, spin.center.y), statusY + control.face / 2);
            depth.push({ id: countdown.name, y: Infinity, node: countdown, ground: true });
        }
        if (!s) {
            this.patrolVisuals.update(null, this.layout);
            this.heroVisuals.update(null, this.layout, []);
            this.deliveryVisuals.update(null, this.layout, [], 0, 0, false, false);
            this.songLeiVisuals.update(null, this.layout, []);
            this.ernanVisuals.update(null, this.layout, []);
            this.zhaiyiVisuals.update(null, this.layout, []);
            this.erbaiVisuals.update(null, this.layout, []);
            this.xuchaoVisuals.update(null, this.layout, [], 0);
            this.longlongVisuals.update(null, this.layout, [], 0);
            this.zhouboVisuals.update(null, this.layout, []);
            this.mingboVisuals.update(null, this.layout, []);
            this.erjieVisuals.update(null, this.layout);
            this.maguochengVisuals.update(null, this.layout, []);
            this.caodazhuangVisuals.update(null, this.layout, []);
            this.sibeierVisuals.update(null, this.layout, []);
            this.mengzhaoyiVisuals.update(null, this.layout, []);
            this.handaVisuals.update(null, this.layout, []);
            this.heroSkills.update(null, this.layout, [], 0);
            this.zhaoVisuals.update(null, this.layout, [], 0, false, false);
            this.rage.update(null, []);
            this.overtime.update(null, [], []);
            this.towerDisrupt.update(null, []);
            this.shield.reset();
            depth.sort(compareDepth).forEach((p, i) => p.node.zIndex = i);
            this.interaction.clearDepth();
            return;
        }
        for (const p of this.props) {
            if (p.id.startsWith("tower:") && !this.scene.pads[Number(p.id.split(":")[1])]) continue;
            let kind: BuildingLook | null = null, level = 0, damaged = false, facing = 1;
            if (p.id === "building:gate") {
                damaged = (battle ? battle.effectiveGate : s.gate) / gateCapacity(s) < .35;
                kind = "GATE";
                level = s.gateLevel;
            }
            else if (p.id.startsWith("tower:")) {
                p.node.visible = !this.game.heroTrialActive;
                const index = Number(p.id.split(":")[1]);
                // 最后一击仍沿用战斗塔位，回村后显示当前已提交的塔。
                const t = (battleScene && presentation?.road === this.road ? presentation.base.towers : s.towers)[index];
                const scale = this.scene.towerScales[index] * (t.kind ? 1 : TOWER_VIEW.emptyScale);
                p.node.scale(scale, scale);
                facing = this.scene.towerFacing[index];
                this.towerPads.get(index)!.visible = !t.kind;
                kind = t.kind ? "CANNON" : null;
                level = t.level;
            }
            p.visual?.sync(kind, level, this.freshBuildingVillage, damaged, facing);
            if (!panelOpen && !this.game.pauses.size) p.visual?.beginVisibleUpgrade();
            const ground = this.towerGrounds.get(p.id);
            if (ground) {
                ground.soil.visible = p.node.visible && !kind;
                ground.stones.visible = p.node.visible && !!kind;
            }
            const extra = p.visual?.occluder();
            if (extra) {
                // 分离到世界层的建筑部件也要随主体切换显隐。
                extra.node.visible = p.node.visible;
                if (extra.node.visible) depth.push(extra);
            }
        }
        for (const p of this.props)
            if (p.id.startsWith("tower:") && this.scene.pads[Number(p.id.split(":")[1])]) {
                p.visual!.updateAttack(presentation, Number(p.id.split(":")[1]), this.feedback.shots.keys(), this.feedback.presentationTick * RULE.step,
                    y => battleScreenY(this.layout, y), (x, y) => battleScreenX(this.layout, x, y));
                const ground = this.towerGrounds.get(p.id);
                if (ground?.stones.visible) p.visual!.syncTowerShadow(ground.cast, this.art.darkGround ? .13 : .29);
            }
        const impactLift = (enemy: Enemy) => enemyImpactLift(this.art, enemy, enemyAction(enemy)) * enemyDisplayScale(enemy, presentation?.special?.id);
        this.projectiles.update(presentation, this.layout, this.scene.pads, index => this.props.find(p => p.id === `tower:${index}`)!.visual!.launchPoint(), this.feedback,
            impactLift,
            this.scene.perspective ? this.scene.towerScales : undefined);
        if (this.feedback.takeDefeatCue() && !this.game.pauses.size) this.playDefeat?.();
        this.freshBuildingVillage = false;
        const gate = this.props.find(p => p.id === "building:gate")!;
        if (battle && this.art.ready("night")) {
            const ringing = !battle.outcome && !!tacticClock(battle, "MULTI_TARGET")?.bellTicks;
            if (ringing) {
                this.bellAura.visible = true;
                // 相位只跟随战斗 tick，暂停和打开面板时冻结。光圈沿用所在塔排的表现倍率。
                const pulse = Math.sin(battle.tick * RULE.step * Math.PI * 2);
                battle.base.towers.forEach((tower, i) => {
                    const pad = this.scene.pads[i];
                    if (pad && tower.kind) {
                        const scale = this.scene.towerScales[i] / this.scene.towerScale;
                        this.bellAura.graphics.drawCircle(pad.x, pad.y - 40 * scale, (46 + pulse * 4) * scale,
                            "rgba(246,207,114,0.12)", "#f6cf72", 3);
                    }
                });
            }
        }
        if (presentation && this.art.ready("night")) {
            const groupAge = presentation.groupAge;
            const groupHeads: Laya.Sprite[] | undefined = groupAge === undefined ? undefined : [];
            const mindTime = presentation.mindLocked ? presentation.tick * RULE.step : undefined;
            const leaving = this.specialRetreat;
            const living = presentation.outcome && !leaving ? presentation.enemies.filter(enemy =>
                this.feedback.patrolImpactAge(enemy.seq) !== undefined || this.feedback.blastScatter(enemy.seq, this.layout)) : presentation.enemies;
            this.reserveEnemies(living.length + this.feedback.deaths.size);
            const drawEnemy = (e: Enemy, i: number, mindTime?: number) => {
                const n = this.enemies[i], fleeing = leaving && e.hp > 0;
                const at = fleeing ? enemyPoint({ ...e, progress: Math.max(0, e.progress - this.retreatAge * presentation.road.length) }) : enemyPoint(e);
                const size = enemyDisplayScale(e, presentation.special?.id);
                const tossed = e.knockedAt === undefined ? 1 : Math.min(1, (presentation.tick-e.knockedAt)/specialTicks(.5));
                const bounce = e.generation && presentation.tick-e.born < specialTicks(.32)
                    ? 32*Math.sin(Math.PI*(presentation.tick-e.born)/specialTicks(.32)) : 0;
                const screen = projectBattlePoint(this.layout, at), y = screen.y;
                const verticalScale = y - battleScreenY(this.layout, at.y - 1);
                const ahead = enemyPoint({ seq: e.seq, kind: e.kind, progress: e.progress + 1, roadLane: e.roadLane, roadVersion: e.roadVersion });
                const mirror = !e.floatface && !e.tractor && this.art.enemyMirror(e.kind, battleScreenX(this.layout, ahead.x, ahead.y) - screen.x);
                const scatter = this.feedback.blastScatter(e.seq, this.layout);
                const scatterAir = scatter?.air;
                const carried = e.maguochengHeld && !presentation.outcome ? maguochengCarryPose(presentation, e.seq, this.layout) : undefined;
                const heroImpact = this.feedback.heroImpact(e.seq, verticalScale);
                const electric = { paralyzed: e.hp > 0 && paralyzed(e, presentation.tick), age: heroImpact?.electric ? heroImpact.age : undefined };
                const zhaiyi = !presentation.outcome && e.hp > 0 && (presentation.zhaiyi || e.zhaiyiWeakness) ? {
                    stenchTime: presentation.zhaiyi?.isAuraContact(e.seq) ? this.feedback.time : undefined,
                    weakened: (e.zhaiyiWeakness?.until ?? 0) > presentation.tick
                } : undefined;
                n.visible = true;
                n.name = `enemy:${e.seq}`;
                this.enemyVisuals[i].draw(e.kind, e.appearanceSeed, e.walkDistance + (fleeing ? this.retreatAge * presentation.road.length : 0), fleeing ? !mirror : mirror,
                    this.feedback.flashing(e.seq) || !!e.raging && presentation.tick % 18 < 7, this.feedback.deathPose(e.seq), this.feedback.hitShake(e.seq), mindTime,
                    e.hp > 0 && presentation.isPoisoned(e.seq),
                    e.hp > 0 && e.slowTicks > 0 && this.feedback.okraSlowed(e.seq),
                    this.feedback.patrolImpactAge(e.seq), carried ? carried.air : e.hp > 0 && e.zhaoLift ?
                        zhaoLiftPose(e, presentation.tick - 1, this.layout) : scatterAir ?
                            { ...scatterAir, degrees: mirror ? -scatterAir.degrees : scatterAir.degrees } : tossed < 1 ? { lift: 72 * Math.sin(tossed*Math.PI), degrees: 360 * tossed } :
                            bounce ? { lift: bounce, degrees: 0 } : this.feedback.patrolAir(e.seq),
                    heroImpact?.delivery || heroImpact?.electric ? undefined : heroImpact?.age,
                    electric.paralyzed || electric.age !== undefined ? electric : undefined, e.hp > 0 && spiced(e, presentation.tick), zhaiyi,
                    e.hp > 0 && deliveryEnemySlow(e, presentation.tick) > (e.slowTicks > 0 ? e.slow : 0),
                    this.feedback.spiceFlashAge(e.seq), battleActorScale(this.layout, at.y) * size, enemyAction(e),
                    this.feedback.starfruitImpactAge(e.seq), e.hp > 0 && presentation.tick < (e.maguochengStunnedUntil ?? 0),
                    e.hp > 0 && e.groupStartHp !== undefined ? groupAge : undefined, this.feedback.popcornMark(e), presentation.special ? e : undefined,
                    groupHeads?.length, e.rewind && e.hp > 0 && !presentation.outcome && !carried && !e.zhaoLift ? presentation.rewindAge : undefined,
                    !!e.rewind && presentation.tick > e.rewind.start && presentation.tick <= e.rewind.end);
                if (fleeing) n.alpha = Math.max(0, 1 - this.retreatAge);
                const recoil = this.feedback.patrolRecoil(e.seq, verticalScale);
                if (carried) n.pos(carried.x, carried.y);
                else n.pos(screen.x + (scatter?.x ?? ((recoil?.x ?? 0) + (heroImpact?.x ?? 0))),
                    y + (scatter?.y ?? ((recoil?.y ?? 0) + (heroImpact?.y ?? 0))));
                depth.push({ id: n.name, y: carried?.depth ?? n.y, node: n });
                // 复用各怪物原有群标。用实际头点（含击飞、镜像、受击）换算到地图层，避免被前排身体盖住。
                const mark = this.enemyVisuals[i].groupMark;
                if (groupHeads && mark?.visible) {
                    if (mark.parent !== this.shots) {
                        this.shots.addChild(mark);
                        mark.zIndex = 1;
                    }
                    const x = n.x + (mark.x - n.pivotX) * n.scaleX, y = n.y + (mark.y - n.pivotY) * n.scaleY;
                    const zoom = mark.scaleY * n.scaleY;
                    mark.pos(x, y);
                    mark.scale(zoom, zoom);
                    groupHeads.push(mark);
                }
                const held = toss && !presentation.outcome && this.nanlouVisuals.hold(e, toss, n);
                if (held) depth.push(held);
            };
            // 沿用活怪在前、死亡动画在后的池位与绘制顺序，死亡动画不带控场时间。
            let index = 0;
            for (const enemy of living) drawEnemy(enemy, index++, mindTime);
            for (const death of this.feedback.deaths.values()) drawEnemy(death.enemy, index++);
            if (groupHeads) {
                // 自下而上错开邻标，位移不超过一枚图标，避免把图标抬到另一只怪的头上。
                groupHeads.sort((a, b) => b.y - a.y);
                groupHeads.forEach((mark, index) => {
                    const gap = mark.width;
                    let rise = 0;
                    for (let i = 0; i < index; i++) {
                        const other = groupHeads[i], dx = Math.abs(other.x - mark.x);
                        if (dx >= gap || other.y - mark.y >= gap) continue;
                        rise = Math.max(rise, Math.sqrt(gap * gap - dx * dx) - (other.y - mark.y));
                    }
                    mark.y -= Math.min(gap, rise);
                    const burst = mark.getChildAt(0);
                    if (burst.visible) burst.alpha *= 1 - Math.min(1, rise / gap) * .55;
                });
            }
            if (toss && !presentation.outcome) depth.push(...this.nanlouVisuals.flights(toss, presentation.tick - 1, this.layout));
            if (!presentation.outcome && presentation.starfruitWheels.length)
                depth.push(...this.projectileVisuals.drawStarfruit(presentation, this.layout, this.world));
            this.projectileVisuals.draw(this.projectiles.poses);
            if (this.feedback.popcornBursts.length) this.projectileVisuals.drawPopcorn(this.feedback, presentation, this.layout);
        }
        // Laya 3.4 的 zIndex 决定渲染顺序；world 为 stackingRoot，不让深度排序覆盖 HUD/弹窗。
        const towerVisuals = this.props.filter(p => p.id.startsWith("tower:")).map(p => ({ node: p.node, visual: p.visual! }));
        const rageDepth = this.rage.update(battle, towerVisuals);
        const overtimeDepth = this.overtime.update(this.art.ready("night") ? battle : null, towerVisuals, this.scene.towerFacing);
        const disruptDepth = this.towerDisrupt.update(this.art.ready("night") ? battle : null, towerVisuals);
        const tractorDepth = this.tractorVisuals.update(battle, this.layout, towerVisuals, { node: gate.node, visual: gate.visual! });
        const shieldDepth = this.shield.update(battle, { node: gate.node, visual: gate.visual! }, this.layout, events);
        if (presentation?.buns.length || events.some(e => e.type === "bunGate"))
            this.bunProjectiles ??= new BunProjectiles(this.shots, this.art);
        this.bunProjectiles?.update(presentation, this.layout, gate.visual!, events, this.feedback.time);
        const presentedSpin = presentation?.patrol?.spin;
        // 旧夜仍用原房门坐标投影行进路线，战斗画面上的房屋统一隐藏。
        const legacyBooth = presentedSpin && !presentedSpin.countdownEntry ? this.scene.legacyBooth : undefined;
        const patrolDepth = this.patrolVisuals.update(presentation, this.layout, events, this.feedback.time, panelOpen, legacyBooth);
        // 与同帧脚下泥圈和落点旋涡同速，不滞后一帧。
        if (countdown.visible) this.patrolSwirl.rotation = (this.patrolVisuals.launchAngle ?? 0) * .3 * 180 / Math.PI;
        const dayHero = s.phase === "DAY" && !battleScene;
        const heroDepth = this.heroVisuals.update(presentation, this.layout, events, this.feedback.time, dayHero && heroAvailable(s, HERO.actorId), !this.heroCuesBlocked);
        const deliveryDepth = this.deliveryVisuals.update(presentation, this.layout, events, this.feedback.time,
            this.feedback.presentationTick, dayHero && heroAvailable(s, DELIVERY_HERO.actorId), !this.heroCuesBlocked);
        const songLeiDepth = this.songLeiVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, SONGLEI.actorId), !this.heroCuesBlocked);
        const ernanDepth = this.ernanVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, ERNAN.actorId), !this.heroCuesBlocked);
        const zhaiyiDepth = this.zhaiyiVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, ZHAIYI.actorId), !this.heroCuesBlocked);
        const zhaoDepth = this.zhaoVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, ZHAO.actorId), !this.heroCuesBlocked);
        const erbaiDepth = this.erbaiVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, ERBAI.actorId), !this.heroCuesBlocked);
        const xuchaoDepth = this.xuchaoVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, XUCHAO.actorId), !this.heroCuesBlocked);
        const longlongDepth = this.longlongVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, LONGLONG.actorId), !this.heroCuesBlocked);
        const zhouboDepth = this.zhouboVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, ZHOUBO.actorId), !this.heroCuesBlocked, !panelOpen);
        const caodazhuangDepth = this.caodazhuangVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, CAODAZHUANG.actorId), !this.heroCuesBlocked, impactLift);
        const erjieDepth = this.erjieVisuals.update(presentation, this.layout, this.feedback.time,
            dayHero && heroAvailable(s, ERJIE.actorId), !this.heroCuesBlocked);
        const maguochengDepth = this.maguochengVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, MAGUOCHENG.actorId), !this.heroCuesBlocked);
        const mingboDepth = this.mingboVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, MINGBO.actorId), !this.heroCuesBlocked);
        const handaDepth = this.handaVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, HANDA.actorId), !this.heroCuesBlocked);
        const mengzhaoyiDepth = this.mengzhaoyiVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, MENGZHAOYI.actorId), !this.heroCuesBlocked);
        const sibeierDepth = this.sibeierVisuals.update(presentation, this.layout, this.heroBodies, this.feedback.time,
            dayHero && heroAvailable(s, SIBEIER.actorId), !this.heroCuesBlocked);
        const skillDepth = this.heroSkills.update(presentation, this.layout, events, this.feedback.time);
        if (charm && presentation && !presentation.outcome && this.art.ready("night")) {
            depth.push(...this.princessVisuals.update(presentation, charm, this.layout, [
                this.heroVisuals.body, this.songLeiVisuals.body, this.deliveryVisuals.body, this.zhaoVisuals.body,
                this.ernanVisuals.body, this.zhaiyiVisuals.body, this.erbaiVisuals.body, this.xuchaoVisuals.body,
                this.longlongVisuals.body, this.zhouboVisuals.body, this.mingboVisuals.body, this.maguochengVisuals.body, this.erjieVisuals.body, this.caodazhuangVisuals.body, this.sibeierVisuals.body, this.mengzhaoyiVisuals.body, this.handaVisuals.body]));
        }
        if (face && presentation && !presentation.outcome && this.art.ready("night")) {
            depth.push(...this.floatfaceVisuals.update(presentation, face, this.layout, [
                heroDepth, songLeiDepth, deliveryDepth, zhaoDepth, ernanDepth, zhaiyiDepth, erbaiDepth,
                xuchaoDepth, longlongDepth, zhouboDepth, mingboDepth, caodazhuangDepth, sibeierDepth, maguochengDepth, erjieDepth, mengzhaoyiDepth, handaDepth]));
        }
        this.heroChest.update(this.layout, panelOpen);
        if (battle?.airdrop) {
            const allies = [this.heroVisuals.body, this.songLeiVisuals.body, this.deliveryVisuals.body, this.zhaoVisuals.body,
                this.ernanVisuals.body, this.zhaiyiVisuals.body, this.erbaiVisuals.body, this.xuchaoVisuals.body,
                this.longlongVisuals.body, this.zhouboVisuals.body, this.mingboVisuals.body, this.maguochengVisuals.body, this.erjieVisuals.body, this.caodazhuangVisuals.body, this.sibeierVisuals.body,
                this.mengzhaoyiVisuals.body, this.handaVisuals.body, this.xuchaoVisuals.companion];
            for (const item of handaDepth) if (item.node.name.startsWith("HandaCopy:")) allies.push(item.node);
            this.airdrop.update(this.layout, panelOpen, allies);
        } else this.airdrop.node.visible = false;
        if (battle?.scheduler && !battle.outcome) {
            this.restBadges.update(battle.scheduler, [this.heroVisuals.body, this.songLeiVisuals.body,
                this.deliveryVisuals.body, this.zhaoVisuals.body, this.ernanVisuals.body,
                this.zhaiyiVisuals.body, this.erbaiVisuals.body, this.xuchaoVisuals.body, this.longlongVisuals.body]);
        }
        [...depth, ...zhaoDepth, ...rageDepth, ...overtimeDepth, ...disruptDepth, ...tractorDepth, ...shieldDepth, ...patrolDepth, ...heroDepth, ...deliveryDepth, ...songLeiDepth, ...ernanDepth, ...zhaiyiDepth, ...erbaiDepth, ...xuchaoDepth, ...longlongDepth, ...zhouboDepth, ...mingboDepth, ...caodazhuangDepth, ...sibeierDepth, ...maguochengDepth, ...erjieDepth, ...mengzhaoyiDepth, ...handaDepth, ...skillDepth]
            .sort(compareDepth).forEach((p, i) => p.node.zIndex = i);
        this.interaction.update((dayHero ? [...depth, ...heroDepth, ...deliveryDepth, ...songLeiDepth, ...zhaoDepth, ...ernanDepth, ...zhaiyiDepth, ...erbaiDepth, ...xuchaoDepth, ...longlongDepth, ...zhouboDepth, ...mingboDepth, ...caodazhuangDepth, ...sibeierDepth, ...maguochengDepth, ...erjieDepth, ...mengzhaoyiDepth, ...handaDepth] : depth).sort(compareDepth));
    }
}
