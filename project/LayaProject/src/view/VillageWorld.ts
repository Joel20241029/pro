import { MAGUOCHENG } from "../config/MaguochengHeroConfig";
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
import { EnemyVisuals, enemyDisplayScale, enemyImpactLift, lizardActionPose } from "./EnemyVisuals";
import { actionHintsBlocked, villageBuildingActionHints } from "./ActionHints";
import { EssenceFeedback, GameSession } from "../game/GameSession";
import { LIANG_ESSENCE } from "../config/ShopConfig";
import { GameState, isWorkingAdult } from "../game/GameState";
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
import { SpriteFrames } from "./SpriteFrames";
import { compareDepth, layoutVillage, MOTION, TOWER_VIEW, VillageNavigation, WEDDING } from "./VillageScene";
import { GameLayout, villageActorScale } from "./GameLayout";
import { BATTLE_PERSPECTIVE, battleActorScale, battleScreenX, drawBattleGround, projectBattlePoint } from "./BattleProjection";
import { RESIDENT_DISPLAY } from "./VisibleResidents";
import { VillagerMotion } from "./VillagerMotion";
import { villagerModel } from "./VillagerAppearance";
import { WalkAnimation } from "./WalkAnimation";
import { ProjectileMotion } from "./ProjectileMotion";
import { C } from "./UiTheme";
import { AnchoredTip } from "./AnchoredTip";
import { VillagerThought, VillagerThoughts } from "./VillagerThoughts";
import { CRY, NewbornCry } from "./NewbornCry";
import { SPEECH } from "./config/VillagerSpeechConfig";
import { BuildingLook, BuildingVisuals } from "./BuildingVisuals";
import { BuildingAmbient } from "./BuildingAmbient";
import { UiWidgets } from "./UiWidgets";
import { DELIVERY_SCOOTER_TIP, HOUSE_TIP_NAMES } from "./config/AnchoredTipConfig";
import { HUD, LAYOUT } from "./config/HudConfig";
import { WORLD_ART } from "./config/WorldArtConfig";
import { TowerRageEffects } from "./TowerRageEffects";
import { TowerOvertimeEffects } from "./TowerOvertimeEffects";
import { TowerDisruptEffects } from "./TowerDisruptEffects";
import { GateShieldEffects } from "./GateShieldEffects";
import { WorldInteraction, WorldItem } from "./WorldInteraction";
import { ProjectileVisuals } from "./ProjectileVisuals";
import { PATROL_ACTOR_HEIGHT, PatrolVisuals } from "./PatrolVisuals";
import { COMMITTEE_FLAG, COMMITTEE_FLAGPOLE, FACTORY_PROP, FACTORY_YARD, HERO_COMMITTEE_PROP, HOUSE_PROP, RESIDENT_ART_DEPTH, RESIDENT_ART_SCALE } from "./config/VillageSceneConfig";
import { PATROL } from "../config/PatrolConfig";
import { TimedBlastVisuals } from "./TimedBlastVisuals";
import { HeroVisuals } from "./HeroVisuals";
import { HERO, SONGLEI } from "../config/HeroConfig";
import { paralyzed } from "../game/HeroSortie";
import { DeliveryHeroVisuals } from "./DeliveryHeroVisuals";
import { towerFlag } from "../game/EnemySeed";
import type { TowerFlag } from "../config/DefenseConfig";
/** 动效先播放上箭头，再交给常规两秒气泡；单位为前台表现秒。 */
const ESSENCE_CUE = { riseSeconds: .72, arrowSize: 64, riseDistance: 55 } as const;
/** 英雄的白天台词独立于村民。触发间隔按前台表现秒，仅在村内南侧驻足说话，给城门血条留空。 */
const HERO_SPEECH = {
    first: 1.8, interval: 12, variance: 7, clearOfGateY: 928,
    lines: ["平时巡村，来敌就守门。", "这对瓶子可不能拿去卖。", "城门挺牢靠，我再转一圈。", "绕完这一圈，就该等天黑了。"]
} as const;
/** 右侧巡村的外卖大王独立选词，跟其他气泡错开。 */
const DELIVERY_SPEECH = {
    first: 7, interval: 14, variance: 6,
    lines: ["村东头，还有一单。", "门口就好，我不歇脚。", "这单算村里建设费。", "汤没洒，我先走了。"]
} as const;
// 守夜及最后击飞期间收起日间生产设施，给淡紫儿留出操作空间；建筑状态和占地仍由原系统维护。
const DAY_ONLY_PROPS = new Set([HOUSE_PROP, FACTORY_PROP, HERO_COMMITTEE_PROP]);
/** 旋甩操作区的逻辑像素。牌面下方为手势或进度留位，避开角色热区与底栏。 */
const PATROL_CONTROL = { width: 288, height: 76, face: 50, footGap: 26, footerGap: 16, meter: 144 } as const;
/** 地图、人物、建筑与战斗表现的唯一所有者。视觉时钟不推进 GameSession/业务随机数。 */
export class VillageWorld {
    private readonly villageBuildingAmbient = new BuildingAmbient(this.art);
    readonly scenery = new Laya.Sprite();
    readonly world = new Laya.Sprite();
    readonly shots = new Laya.Sprite();
    readonly deliveryParcel = new Laya.Sprite();
    readonly bellAura = new Laya.Sprite();
    readonly speechTip = new AnchoredTip(this.art, SPEECH.width, SPEECH.height, SPEECH.font, true);
    readonly heroTip = new AnchoredTip(this.art, SPEECH.width, SPEECH.height, SPEECH.font, true, SPEECH.seconds);
    readonly deliveryTip = new AnchoredTip(this.art, DELIVERY_SCOOTER_TIP.width, SPEECH.height, SPEECH.font, true, SPEECH.seconds);
    readonly zhouboTip = new AnchoredTip(this.art, SPEECH.width, SPEECH.height, SPEECH.font, true, SPEECH.seconds);
    readonly maguochengTip = new AnchoredTip(this.art, MAGUOCHENG_TIP.width, MAGUOCHENG_TIP.height, MAGUOCHENG_TIP.font, true, MAGUOCHENG_TIP.seconds);
    private buildingHints?: ReturnType<typeof villageBuildingActionHints>;
    private readonly buildingBadges = new Map<string, Laya.Sprite>();
    private readonly badgeBounds = new Laya.Rectangle();
    private nextHeroSpeech: number = HERO_SPEECH.first;
    private nextDeliverySpeech: number = DELIVERY_SPEECH.first;
    private heroSpeechPoint = new Laya.Point();
    readonly essenceArrow = new Laya.Sprite();
    readonly essenceTip = new AnchoredTip(this.art, SPEECH.width, SPEECH.height, SPEECH.font, true, SPEECH.seconds);
    private essence: (EssenceFeedback & { elapsed: number; spoken: boolean }) | null = null;
    private essencePoint = new Laya.Point();
    readonly cryIcon = new Laya.Sprite();
    readonly blast = new TimedBlastVisuals(this.game, this.art, this.ui, this.layout);
    private people: Laya.Sprite[] = [];
    private enemies: Laya.Sprite[] = [];
    private actorShadows: Laya.Sprite[] = [];
    private qualityRings: { plane: Laya.Sprite; disc: Laya.Sprite }[] = [];
    private enemyVisuals: EnemyVisuals[] = [];
    private retreatAge = 0;
    get specialRetreat() {
        const b = this.game.presentationBattle;
        return b?.special?.id === "HOLD" && b.outcome === "WIN" && this.retreatAge < 1;
    }
    private hearts: Laya.Sprite[] = [];
    private props: WorldItem[] = [];
    private readonly yardDecor: WorldItem[];
    private interaction = new WorldInteraction(() => this.game.state, () => this.motion);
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
    private maguochengVisuals = new MaguochengVisuals(this.world, this.art, this.maguochengTip);
    private mingboVisuals = new MingboVisuals(this.world, this.art, this.ui);
    private handaVisuals = new HandaVisuals(this.world, this.art);
    private laotanerVisuals?: LaotanerVisuals;
    private mengzhaoyiVisuals = new MengzhaoyiVisuals(this.world, this.art);
    private zhaoVisuals = new ZhaoVisuals(this.world, this.art);
    private heroSkills = new HeroSkillEffects(this.world);
    private patrolCountdown: Laya.Sprite;
    private patrolStatus: Laya.Text;
    private patrolCharge: Laya.Sprite;
    private patrolChargeKey = "";
    private committeeFlag: Laya.Sprite | undefined;
    private readonly workBadges: Laya.Sprite[] = [];
    private walkNavigation = this.navigation();
    private motion = new VillagerMotion(this.walkNavigation, this.scene.stops);
    private navigation(scene = this.scene) {
        return new VillageNavigation(scene.props, scene.landscape, scene.bounds);
    }
    private thoughts = new VillagerThoughts();
    private crying = new NewbornCry();
    private cryPoint = new Laya.Point();
    private residentCuesBlocked = false;
    private shownThought: VillagerThought | null = null;
    private walkAnimation = new WalkAnimation(this.art);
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
    private lastBattle: BattleSimulation | null = null;
    private renderedBattle: BattleSimulation | null = null;
    private lastBattleTick = 0;
    /** 城门受击时的营火警戒动作，时间用场景时钟，不写入战斗或存档。 */
    private backgroundKey = "";
    private battleScene = false;
    private renderDelta = 0;
    private sceneSeconds = 0;
    private villageMotionSeconds = 0;
    private hitTop = new Laya.Point();
    private hitBottom = new Laya.Point();
    get hasPatrolImpact() { return this.feedback.hasPatrolImpact || !!this.blast?.hasImpact || !!this.patrolVisuals?.hasLanding || !!this.laotanerVisuals?.hasImpact || this.heroVisuals.hasWhirlImpact ||
        this.deliveryVisuals.hasImpact || this.zhaoVisuals.hasImpact || this.ernanVisuals.hasImpact || this.zhaiyiVisuals.hasImpact ||
        this.erbaiVisuals.hasImpact || this.xuchaoVisuals.hasImpact || this.mingboVisuals.hasImpact || this.maguochengVisuals.hasImpact || this.handaVisuals.hasImpact; }
    get hasEnemyDeaths() { return this.feedback.deaths.size > 0; }
    get hasProjectiles() { return this.projectiles.poses.length > 0 || this.feedback.popcornBursts.length > 0; }
    constructor(private game: GameSession, private art: SpriteFrames, private ui: UiWidgets, private layout: GameLayout,
        houseClicked: (name: string, visual: BuildingVisuals) => void, personClicked: (id: string) => void, private playDefeat?: () => void,
        committeeClicked?: (heroId?: string) => void, factoryClicked?: () => void) {
        this.world.name = "VillageWorld";
        this.rage = new TowerRageEffects(this.world, art);
        this.shield = new GateShieldEffects(this.world);
        this.yardDecor = this.scene.yardDecor.map(({ id, frame, width, displayScale, x, y }) => {
            const node = this.world.addChild(new Laya.Sprite());
            node.name = id;
            node.mouseEnabled = node.visible = false;
            this.art.applyFrame(node, frame, width);
            node.pos(x, y).scale(displayScale, displayScale);
            // 使用独立接地点参加世界排序，ground 让点按透到房屋和行人。
            return { id, y, node, ground: true };
        });
        const clickNodes: Laya.Sprite[] = [this.heroVisuals.body, this.deliveryVisuals.body, this.songLeiVisuals.body, this.zhaoVisuals.body, this.ernanVisuals.body, this.zhaiyiVisuals.body, this.erbaiVisuals.body, this.xuchaoVisuals.body, this.longlongVisuals.body, this.zhouboVisuals.body, this.mingboVisuals.body, this.maguochengVisuals.body, this.mengzhaoyiVisuals.body, this.handaVisuals.body];
        clickNodes.push(this.deliveryVisuals.scooter);
        for (const p of this.scene.props) {
            const node = new Laya.Sprite();
            node.name = p.id;
            node.mouseEnabled = false;
            node.stackingRoot = true;
            this.art.applyFrame(node, p.frame, p.size);
            node.pos(p.displayX, p.y).scale(p.displayScale, p.displayScale);
            this.world.addChild(node);
            const upgradeable = p.id !== FACTORY_PROP && p.id !== HERO_COMMITTEE_PROP && (p.id.startsWith("tower:") || p.id.startsWith("building:"));
            this.props.push({ id: p.id, y: p.ground ? -1 : p.y, node, ground: p.ground, visual: upgradeable ? new BuildingVisuals(node, art) : undefined });
            if (p.id === HERO_COMMITTEE_PROP || p.id === FACTORY_PROP) {
                node.visible = false;
                node.hitArea = new Laya.Rectangle(0, 0, node.width, node.height);
                clickNodes.push(node);
                if (p.id === HERO_COMMITTEE_PROP) {
                    this.villageBuildingAmbient.bindWindow(node, "committee");
                    const assembly = this.committeeFlag = node.addChild(new Laya.Sprite());
                    assembly.name = "CommitteeFlagAssembly";
                    assembly.mouseEnabled = false;
                    assembly.pos(this.scene.straight ? node.width : 0, 0).scale(this.scene.straight ? -1 : 1, 1);
                    const { frame, x, y, width, height } = COMMITTEE_FLAGPOLE;
                    this.ui.image(assembly, frame, x, y, width, height, false).mouseEnabled = false;
                    const loop = COMMITTEE_FLAG, part = new Laya.Sprite();
                    part.name = "Loop:" + loop.clip;
                    part.mouseEnabled = false;
                    part.texture = this.art.get(this.art.frameId(loop.clip, 0));
                    part.pos(loop.x, loop.y).size(loop.width, loop.height);
                    assembly.addChild(part);
                    this.villageBuildingAmbient.bind(part);
                } else {
                    this.villageBuildingAmbient.bindFactory(node);
                }
            }
            if (DAY_ONLY_PROPS.has(p.id)) {
                const badge = this.ui.image(this.world, "icon_action_dot", 0, 0, HUD.actionDot.size);
                badge.name = `BuildingActionHint:${p.id}`;
                badge.visible = false;
                this.buildingBadges.set(p.id, badge);
            }
            if (HOUSE_TIP_NAMES[p.id]) {
                node.hitArea = new Laya.Rectangle();
                clickNodes.push(node);
            }
        }
        for (let i = 0; i < RESIDENT_DISPLAY.limit; i++) {
            const s = new Laya.Sprite();
            s.mouseEnabled = false;
            s.stackingRoot = true;
            this.world.addChild(s);
            this.people.push(s);
            s.hitArea = new Laya.Rectangle();
            clickNodes.push(s);
            // 红心与人物共用足底排序，屋顶仍可遮住他们；固定池随人物销毁，不在逐帧更新中创建节点。
            const heart = new Laya.Sprite();
            heart.name = "WeddingHeart";
            heart.mouseEnabled = false;
            heart.visible = false;
            s.addChild(heart);
            this.hearts.push(heart);
            const badge = this.ui.image(s, "icon_factory_wrench", 0, 0, FACTORY_YARD.wrenchSize);
            badge.name = "FactoryWorkBadge"; badge.mouseEnabled = badge.visible = false;
            this.workBadges.push(badge);
        }
        this.projectileVisuals = new ProjectileVisuals(this.shots, art);
        // 此池仅绘制村民地影；怪物接地影已纳入自己的原生动画，不能再用独立世界节点重复绘制。
        for (let i = 0; i < this.people.length; i++) {
            const shadow = new Laya.Sprite(); shadow.texture = this.art.get("shadow_actor");
            shadow.name = "ContactShadow:" + i; shadow.mouseEnabled = false; shadow.visible = false;
            shadow.alpha = WORLD_ART.shadow.alpha; this.world.addChild(shadow); this.actorShadows.push(shadow);
            const plane = new Laya.Sprite(), disc = new Laya.Sprite();
            plane.name = "QualityFootRing:" + i; plane.visible = false;
            plane.mouseEnabled = disc.mouseEnabled = false;
            plane.addChild(disc); this.world.addChild(plane); this.qualityRings.push({ plane, disc });
        }
        const { width, height, face } = PATROL_CONTROL;
        const plate = this.patrolCountdown = this.world.addChild(new Laya.Sprite()).size(width, height);
        plate.name = "PatrolSpinCountdown";
        const rim = [17, 0, width - 17, 0, width, face / 2, width - 17, face, 17, face, 0, face / 2];
        plate.graphics.drawPoly(0, 4, rim, "rgba(83,55,43,.25)");
        plate.graphics.drawPoly(0, 0, rim, C.cream, C.trim, 2.5);
        plate.graphics.drawLines(0, 0, [9, 29, 20, 44, width - 20, 44, width - 9, 29], C.paper, 3);
        this.patrolStatus = this.ui.label(plate, "", 15, 0, width - 30, 27, C.ink, true, face);
        this.patrolStatus.name = "PatrolSpinStatus";
        this.patrolStatus.align = "center";
        this.patrolStatus.wordWrap = false; this.patrolStatus.overflow = Laya.Text.SHRINK;
        this.patrolCharge = plate.addChild(new Laya.Sprite()).pos(width / 2, face);
        this.patrolCharge.name = "PatrolSpinGesture";
        this.patrolCharge.mouseEnabled = false;
        plate.visible = plate.mouseEnabled = false;
        this.interaction.bind(clickNodes, this.ui, houseClicked, personClicked, committeeClicked, factoryClicked, node => {
            this.hideSpeech();
            this.heroTip.hide();
            this.deliveryTip.show(DELIVERY_SCOOTER_TIP.text, () => ({ node, bounds: node.hitArea as Laya.Rectangle }));
        });
    }
    /** 高清 HUD 沿用像素塔足底下方的标签位置，与塔的左右镜像无关。 */
    towerAnchor(index: number) {
        const at = this.scene.pads[index];
        return { x: at.x, y: at.y + HUD.tower.top };
    }
    /** 返回血条下边沿，复用原2D城门上方布局，不依赖上一帧建筑是否已绘制。 */
    gateAnchor() {
        const battle = this.game.battle;
        const barTop = this.scene.straight ? HUD.gate.stoneArchBarTop : HUD.gate.barTop;
        let barBottom = battle?.patrol?.rapid ? HUD.gate.rapidBarBottom :
            battle?.scheduler?.stable ? HUD.gate.fieldBarBottom : barTop + HUD.gate.barHeight;
        const spin = battle?.patrol?.spin;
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
        for (const node of this.enemies) node.destroy(true);
        this.enemies.length = this.enemyVisuals.length = 0;
        this.projectileVisuals.releaseBattle();
    }
    reset() {
        this.essence = null; this.essenceArrow.visible = false; this.essenceTip.hide();
        this.shield.reset();
        this.interaction.cancelPresses();
        this.interaction.clearDepth();
        this.motion = new VillagerMotion(this.walkNavigation, this.scene.stops);
        this.heroVisuals.stroll.reset();
        this.deliveryVisuals.stroll.reset();
        this.songLeiVisuals.stroll.reset();
        this.zhaoVisuals.stroll.reset();
        this.ernanVisuals.stroll.reset();
        this.zhaiyiVisuals.stroll.reset();
        this.erbaiVisuals.stroll.reset();
        this.xuchaoVisuals.stroll.reset();
        this.longlongVisuals.stroll.reset();
        this.zhouboVisuals.stroll.reset();
        this.mingboVisuals.stroll.reset();
        this.maguochengVisuals.stroll.reset();
        this.mengzhaoyiVisuals.stroll.reset();
        this.handaVisuals.stroll.reset();
        this.heroTip.hide();
        this.deliveryTip.hide();
        this.nextHeroSpeech = HERO_SPEECH.first;
        this.nextDeliverySpeech = DELIVERY_SPEECH.first;
        this.thoughts = new VillagerThoughts(); this.crying = new NewbornCry(); this.cryIcon.visible = false;
        this.hideSpeech(); this.walkAnimation = new WalkAnimation(this.art);
        this.projectiles = new ProjectileMotion();
        this.feedback = new CombatPresentation();
        this.feedbackFrame = -1;
        this.lastBattle = null;
        this.renderedBattle = null;
        this.releaseBattleNodes();
        this.lastBattleTick = 0;
        this.renderDelta = 0;
        this.sceneSeconds = 0;
        this.villageMotionSeconds = 0;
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
        this.motion.relayout(this.walkNavigation, scene.stops, p => ({ x: p.x, y: next.worldY(previous.referenceY(p.y)) }));
        for (const visual of [this.heroVisuals, this.deliveryVisuals, this.songLeiVisuals, this.zhaoVisuals, this.ernanVisuals, this.zhaiyiVisuals, this.erbaiVisuals, this.xuchaoVisuals, this.longlongVisuals, this.zhouboVisuals, this.mingboVisuals, this.maguochengVisuals, this.mengzhaoyiVisuals, this.handaVisuals])
            visual.stroll.relayout(previous, next, this.walkNavigation);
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
            if (p.id === HERO_COMMITTEE_PROP && this.committeeFlag)
                this.committeeFlag.pos(scene.straight ? p.node.width : 0, 0).scale(scene.straight ? -1 : 1, 1);
        });
    }
    sync(s: GameState, preserveOverlay: boolean) {
        this.buildingHints = villageBuildingActionHints(s, actionHintsBlocked(this.game));
        if (!preserveOverlay)
            this.motion.sync(s, this.game.battle ? this.game.battle.base.towers : s.towers, s.phase === "DAY" ? this.essence?.person : undefined);
        this.thoughts.sync(s);
        this.crying.sync(s.people);
    }
    showEssence(effect: EssenceFeedback) {
        this.essence = { ...effect, elapsed: 0, spoken: false };
        this.hideSpeech(); this.essenceTip.hide();
    }
    hideSpeech() { this.thoughts.current = this.shownThought = null; this.speechTip.hide(); }
    drawScenery(battleScene: boolean, darkTint: boolean) {
        this.battleScene = battleScene;
        const key = battleScene ? (darkTint ? "battle-night" : "battle-day") : "village";
        if (this.backgroundKey === key)
            return;
        this.backgroundKey = key;
        if (battleScene && this.layout.battlePerspective)
            this.props.find(prop => prop.id === "building:gate")?.visual?.advance(0, true, false);
        this.scenery.destroyChildren();
        this.scenery.graphics.clear();
        const { mapTop, gateY, footerTop, height } = this.layout;
        const tint = darkTint ? WORLD_ART.nightTint : WORLD_ART.dayTint;
        const frame = WORLD_ART.terrain;
        const texture = this.art.get(frame), terrain = this.art.contentBounds(frame);
        const uv = texture.uv, uvPerRow = (uv[5] - uv[1]) / terrain.sourceSize.h;
        const wallV = uv[1] + uvPerRow * terrain.pivot.y;
        const edge = WORLD_ART.straightEdgeRows;
        const topV = uv[1] + uvPerRow * edge.north;
        const bottomV = uv[5] - uvPerRow * edge.south;
        const graphics = this.scenery.graphics;
        graphics.drawRect(0, 0, LAYOUT.width, height, C.grass);
        // 地表南北两端与主图共用接缝行。
        if (mapTop > 0) {
            const span = (wallV - topV) * mapTop / (gateY - mapTop);
            const northV = Math.max(uv[1], topV - span);
            drawBattleGround(graphics, this.layout, texture, 0, mapTop, northV, topV, tint);
        }
        // 同一不旋转图集帧的两段共享墙脚像素和屏幕坐标，保持土路与动态对象在所有比例下对齐。
        drawBattleGround(graphics, this.layout, texture, mapTop, gateY, topV, wallV, tint);
        drawBattleGround(graphics, this.layout, texture, gateY, footerTop, wallV, bottomV, tint);
        // 南端沿末行续铺地表。最多只采居民区，短屏的安全区也不会映出城墙或截到图集邻图。
        const span = (bottomV - wallV) * Math.min(1, (height - footerTop) / (footerTop - gateY));
        const southV = Math.min(uv[5], bottomV + span);
        drawBattleGround(graphics, this.layout, texture, footerTop, height, bottomV, southV, tint);
        if (this.scene.labelsBelowLastRow) {
            const sign = WORLD_ART.friendshipSign;
            const x = LAYOUT.width - this.layout.rightInset - sign.right - sign.width;
            const y = gateY - sign.fenceGap - sign.height;
            graphics.drawTexture(this.art.get(sign.frame), x, y, sign.width, sign.height, null, 1, tint);
        }
        const shadow = WORLD_ART.shadow;
        for (const prop of this.scene.props) {
            if (battleScene && DAY_ONLY_PROPS.has(prop.id)) continue;
            if (prop.ground || prop.id.startsWith("wall:") || prop.id.startsWith("deco:")) continue;
            const ground = prop.id.startsWith("tower:") ? WORLD_ART.buildingGround.tower
                : DAY_ONLY_PROPS.has(prop.id) ? WORLD_ART.buildingGround.house : null;
            const footprint = prop.footprint;
            const buildingDepth = prop.displayScale / prop.visualScale;
            if (ground && footprint) {
                const soilWidth = footprint.right - footprint.left + ground.side * 2;
                const leftInset = prop.id === HOUSE_PROP ? soilWidth * WORLD_ART.buildingGround.house.residenceLeftInset : 0;
                const rightInset = prop.id === FACTORY_PROP ? soilWidth * WORLD_ART.buildingGround.house.factoryRightInset : 0;
                graphics.drawTexture(this.art.get(ground.frame), prop.displayX + (footprint.left - prop.x - ground.side + leftInset) * buildingDepth,
                    prop.y + (footprint.top - prop.y - ground.back) * buildingDepth,
                    (soilWidth - leftInset - rightInset) * buildingDepth,
                    (footprint.bottom - footprint.top + ground.back + ground.front) * buildingDepth, null, 1, tint);
            }
            const depth = this.scene.perspective && prop.id.startsWith("tower:")
                ? BATTLE_PERSPECTIVE.towerFactors[Math.floor(Number(prop.id.split(":")[1]) / 2)] : 1;
            const width = prop.size * shadow.buildingWidth * depth * buildingDepth;
            const image = this.ui.image(this.scenery, "shadow_actor", prop.displayX - width * shadow.centerX + shadow.x, prop.y - width * shadow.centerY + shadow.y, width, width, false);
            image.alpha = shadow.alpha;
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
            if (s?.phase === "DAY" || s?.phase === "NIGHT") this.villageMotionSeconds += visualTime;
            const closedForBattle = this.battleScene && this.layout.battlePerspective;
            const gateTraffic = !!s && !closedForBattle &&
                (this.motion.crossingGate(this.layout.gateY) || (!daylight && this.game.battle?.heroesAtGate === true));
            this.props.forEach(p => p.visual?.advance(visualTime, s?.phase === "NIGHT" || closedForBattle,
                p.id === "building:gate" && gateTraffic));
            if (daylight) this.villageBuildingAmbient.advance(visualTime, false, false,
                s.phase === "DAY" && s.people.some(p => p.job === "SEWING" && isWorkingAdult(p)));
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
            if (this.motion.update(visualDelta)) this.motion.sync(s, battle ? battle.base.towers : s.towers, s.phase === "DAY" ? this.essence?.person : undefined);
            if (s.phase === "DAY" && !this.residentCuesBlocked) {
                if (heroAvailable(s, HERO.actorId)) this.heroVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                this.heroTip.advance(visualDelta);
                this.nextHeroSpeech = Math.max(0, this.nextHeroSpeech - visualDelta);
                if (heroAvailable(s, DELIVERY_HERO.actorId)) {
                    this.deliveryVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                    this.deliveryTip.advance(visualDelta);
                    this.nextDeliverySpeech = Math.max(0, this.nextDeliverySpeech - visualDelta);
                }
                if (heroAvailable(s, SONGLEI.actorId)) this.songLeiVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                if (heroAvailable(s, ZHAIYI.actorId)) this.zhaiyiVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                if (heroAvailable(s, ERBAI.actorId)) this.erbaiVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                if (heroAvailable(s, XUCHAO.actorId)) this.xuchaoVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                if (heroAvailable(s, LONGLONG.actorId)) this.longlongVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                if (heroAvailable(s, MAGUOCHENG.actorId)) this.maguochengVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                if (heroAvailable(s, MINGBO.actorId)) this.mingboVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                if (heroAvailable(s, HANDA.actorId)) this.handaVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                if (heroAvailable(s, MENGZHAOYI.actorId)) this.mengzhaoyiVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                if (heroAvailable(s, ZHOUBO.actorId)) this.zhouboVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                if (heroAvailable(s, ERNAN.actorId)) this.ernanVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                if (heroAvailable(s, ZHAO.actorId)) this.zhaoVisuals.stroll.advance(visualDelta, this.layout, this.walkNavigation);
                const visible = (id: string) => {
                    if (!this.motion.visiblePeople.some(p => p.id === id)) return false;
                    const pose = this.motion.get(id);
                    return !pose.insideTower && !pose.insideFactory && pose.y > this.layout.worldY(840) && pose.heartElapsed === null;
                };
                if (this.essence) {
                    this.essence.elapsed += visualDelta;
                    this.essenceTip.advance(visualDelta);
                    if (this.essence.spoken && !this.essenceTip.visible) this.essence = null;
                } else {
                    const speaking = this.heroTip.visible || this.deliveryTip.visible;
                    this.crying.advance(visualDelta, !this.thoughts.current && !speaking, visible);
                    if (!this.crying.current && !speaking) this.thoughts.update(s, visualDelta, visible);
                    this.speechTip.advance(visualDelta);
                    if (!speaking && !this.thoughts.current && !this.crying.current) {
                        if (heroAvailable(s, HERO.actorId) && !this.nextHeroSpeech && this.heroVisuals.stroll.standing && this.showHeroSpeech(this.heroVisuals.body, this.heroTip, HERO_SPEECH.lines))
                            this.nextHeroSpeech = HERO_SPEECH.interval + Math.random() * HERO_SPEECH.variance;
                        else if (heroAvailable(s, DELIVERY_HERO.actorId) && !this.nextDeliverySpeech && this.deliveryVisuals.stroll.standing &&
                            this.showHeroSpeech(this.deliveryVisuals.body, this.deliveryTip, DELIVERY_SPEECH.lines))
                            this.nextDeliverySpeech = DELIVERY_SPEECH.interval + Math.random() * DELIVERY_SPEECH.variance;
                    }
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
    /** 两位英雄使用同一套头顶锚点和遮挡规则，屋后和城门血条附近延后显示。 */
    private showHeroSpeech(body: Laya.Sprite, tip: AnchoredTip, lines: readonly string[]) {
        if (!body.visible || body.y < this.layout.worldY(HERO_SPEECH.clearOfGateY)) return false;
        const bounds = body.hitArea as Laya.Rectangle;
        const point = body.localToGlobal(this.heroSpeechPoint.setTo(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2));
        if (this.interaction.pickAt(point.x, point.y)?.node !== body) return false;
        tip.show(lines[Math.floor(Math.random() * lines.length)], () => ({ node: body, bounds }));
        return true;
    }
    /** 同帧绘制战斗反馈，并将献纳成功信号交给上层提示。 */
    render(panelOpen: boolean, houseTipOpen = false) {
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
            (toss && nanlouActionPose(enemy, presentation, toss) || charm && princessActionPose(enemy, charm) ||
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
        this.people.forEach(n => n.visible = false);
        this.workBadges.forEach(n => n.visible = false);
        this.buildingBadges.forEach(n => n.visible = false);
        this.enemies.forEach(n => n.visible = false);
        this.nanlouVisuals.clear();
        this.princessVisuals.clear();
        this.floatfaceVisuals.clear();
        this.actorShadows.forEach(n => n.visible = false);
        this.qualityRings.forEach(({ plane }) => plane.visible = false);
        this.projectileVisuals.clear();
        this.hearts.forEach(n => { n.visible = false; n.alpha = 1; n.scale(1, 1); n.pos(0, 0); });
        this.cryIcon.visible = false;
        this.essenceArrow.visible = false;
        this.residentCuesBlocked = battleScene || panelOpen || houseTipOpen || this.game.pauses.size > 0 || s?.phase !== "DAY";
        if (this.residentCuesBlocked) { this.hideSpeech(); this.heroTip.hide(); this.deliveryTip.hide(); this.crying.dismiss(); }
        if (s?.phase !== "DAY" && this.essence) { this.essence = null; this.essenceTip.hide(); }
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
        countdown.visible = !!spin?.countdownEntry && !battle?.outcome && !panelOpen && !this.game.pauses.size &&
            (!spin.canGather || this.game.patrolDragReady);
        if (countdown.visible && spin && battle) {
            const control = PATROL_CONTROL;
            const wait = spin.secondsUntil(battle.tick);
            const seconds = Math.max(1, Math.ceil(wait / this.game.battleSpeed));
            const aiming = this.game.patrolAiming && this.patrolVisuals.hasLaunchPreview;
            const ready = spin.canGather && !aiming, charging = !spin.canGather && !spin.flying;
            const teachThrow = ready && !this.game.hasLaunchedPatrol;
            const readyHint = !teachThrow ? "淡紫儿就绪" : spin.solo ? "按住村民，向下拉" : "按住任一人，向下拉";
            const caption = spin.flying ? "飞行中" : aiming ? "瞄准后松手发射" : ready ? readyHint : `准备中 · ${seconds} 秒`;
            if (this.patrolStatus.text !== caption) this.patrolStatus.text = caption;
            const progress = Math.max(0, 1 - wait / battle.patrol!.stats.seconds);
            const notch = charging ? Math.round(progress * control.meter) : 0;
            // 与首次成功发射共用设备记录，取消瞄准不算完成。箭头只在操作牌下沿轻跳。
            this.patrolCharge.y = control.face + (teachThrow ? 3 - 3 * Math.cos(this.sceneSeconds * 7) : 0);
            const key = `${teachThrow}:${charging}:${notch}`;
            if (this.patrolChargeKey !== key) {
                this.patrolChargeKey = key;
                const g = this.patrolCharge.graphics;
                g.clear();
                if (teachThrow) {
                    g.drawLines(0, 0, [-11, 9, 0, 19, 11, 9], C.outline, 7);
                    g.drawLines(0, 0, [-11, 8, 0, 18, 11, 8], C.cream, 4);
                } else if (charging) {
                    g.drawRoundRect(-control.meter / 2, -5, control.meter, 5, 2, 2, 2, 2, C.trim);
                    if (notch > 0) g.drawRect(-control.meter / 2, -5, notch, 5, C.fern);
                }
            }
            // 地面操作牌放在双人脚点下，避开城门耐久条和演员头部。
            const statusY = Math.min(this.layout.footerTop - countdown.height - control.footerGap,
                this.layout.worldY(spin.center.y) + control.footGap);
            countdown.pos(battleScreenX(this.layout, spin.center.x, spin.center.y) - countdown.width / 2, statusY);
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
            this.maguochengVisuals.update(null, this.layout, []);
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
            if (DAY_ONLY_PROPS.has(p.id)) p.node.visible = !battleScene;
            if (p.id === HERO_COMMITTEE_PROP || p.id === FACTORY_PROP) p.node.mouseEnabled = s.phase === "DAY" && !panelOpen;
            let kind: BuildingLook | null = null, level = 0, damaged = false, facing = 1;
            let flag: TowerFlag | undefined;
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
                p.node.texture = t.kind ? null : this.art.get("building_tower_pad");
                const scale = this.scene.towerScales[index] * (t.kind ? 1 : TOWER_VIEW.emptyScale);
                p.node.scale(scale, scale);
                facing = this.scene.towerFacing[index];
                kind = t.kind ? "CANNON" : null;
                level = t.level;
                if (t.kind) flag = t.flag ?? towerFlag(s.run, index);
            }
            else if (p.id.startsWith("building:house-")) {
                kind = "HOUSE";
                level = s.houses;
            }
            p.visual?.sync(kind, level, this.freshBuildingVillage, damaged, facing);
            if (p.id.startsWith("tower:")) p.visual!.syncPennant(flag, facing, this.scene.spreadRows && (p.id === "tower:0" || p.id === "tower:1"));
            if (!panelOpen && !this.game.pauses.size) p.visual?.beginVisibleUpgrade();
            if (HOUSE_TIP_NAMES[p.id]) {
                const { node, bounds } = p.visual!.bodyRegion();
                node.localToGlobal(this.hitTop.setTo(bounds.x, bounds.y), false, p.node);
                node.localToGlobal(this.hitBottom.setTo(bounds.x + bounds.width, bounds.y + bounds.height), false, p.node);
                (p.node.hitArea as Laya.Rectangle).setTo(this.hitTop.x, this.hitTop.y, this.hitBottom.x - this.hitTop.x, this.hitBottom.y - this.hitTop.y);
            }
            const badge = this.buildingBadges.get(p.id), hints = this.buildingHints;
            const pending = p.id === HOUSE_PROP ? hints?.house : p.id === FACTORY_PROP ? hints?.factory
                : hints?.committee;
            if (badge && pending && p.node.visible && s.phase === "DAY" && !panelOpen) {
                const body = p.visual?.bodyRegion();
                const owner = body?.node ?? p.node;
                const bounds = body?.bounds ?? p.node.getGraphicBounds(false, this.badgeBounds);
                const anchor = this.hitTop.setTo(bounds.x + bounds.width, bounds.y);
                owner.localToGlobal(anchor, false, this.world);
                const { size, inset } = HUD.actionDot;
                const right = LAYOUT.width - this.layout.rightInset - size - inset;
                badge.pos(Math.max(inset, Math.min(anchor.x - size * .5, right)), anchor.y - size * .35);
                badge.visible = true;
                depth.push({ id: badge.name, y: Infinity, node: badge, ground: true });
            }
            const extra = p.visual?.occluder();
            if (extra) {
                // 分离到世界层的建筑部件也要随主体切换显隐。
                extra.node.visible = p.node.visible;
                if (extra.node.visible) depth.push(extra);
            }
        }
        for (const p of this.props)
            if (p.id.startsWith("tower:") && this.scene.pads[Number(p.id.split(":")[1])])
                p.visual!.updateAttack(presentation, Number(p.id.split(":")[1]), this.feedback.shots.keys(), this.feedback.presentationTick * RULE.step,
                    y => this.layout.worldY(y), (x, y) => battleScreenX(this.layout, x, y));
        this.projectiles.update(presentation, this.layout, this.scene.pads, index => this.props.find(p => p.id === `tower:${index}`)!.visual!.launchPoint(), this.feedback,
            enemy => enemyImpactLift(this.art, enemy, enemyAction(enemy)) * enemyDisplayScale(enemy, presentation?.special?.id),
            this.scene.perspective ? this.scene.towerScales : undefined);
        if (this.feedback.takeDefeatCue() && !this.game.pauses.size) this.playDefeat?.();
        this.freshBuildingVillage = false;
        this.walkAnimation.retain(new Set(this.motion.visiblePeople.map(p => p.id)));
        const gate = this.props.find(p => p.id === "building:gate")!;
        let outdoorAdults = 0;
        if (!battleScene && this.art.ready("village")) this.motion.visiblePeople.forEach((p, i) => {
            const n = this.people[i], pose = this.motion.get(p.id);
            if (pose.insideTower || pose.insideFactory) return;
            if (isWorkingAdult(p) && ++outdoorAdults > RESIDENT_DISPLAY.outdoorAdults) return;
            n.visible = true;
            n.mouseEnabled = true;
            n.name = `person:${p.id}`;
            const model = villagerModel(p), walkingClip = pose.clip.endsWith("_walk");
            const facing = walkingClip ? this.art.walk(model, pose.direction) : { clip: pose.clip, mirror: false };
            const baseScale = this.layout.personScale * RESIDENT_ART_SCALE;
            const scale = baseScale * villageActorScale(this.layout, pose.y, RESIDENT_ART_DEPTH);
            const baseSize = (p.adult ? 56 : 42) * WORLD_ART.villageActor.displayScale;
            const size = p.adult && walkingClip
                ? this.art.widthForVisibleHeight(this.art.animation(this.art.walk(model, "DOWN").clip).restFrame,
                    WORLD_ART.villageActor.standingHeight) / baseScale
                : baseSize;
            const travel = { distance: pose.walkDistance,
                cycleDistance: MOTION.adultSpeed * WORLD_ART.villageActor.walkCycleSeconds };
            const frame = walkingClip ? this.walkAnimation.frameAt(p.id, { ...pose, travel }, facing.clip, size * baseScale, this.layout, this.sceneSeconds)
                : this.art.frameId(facing.clip, pose.elapsed, pose.animated);
            this.art.applyFrame(n, frame, size);
            const bounds = n.getGraphicBounds(false, n.hitArea as Laya.Rectangle);
            n.pos(pose.x, pose.y);
            n.scale((facing.mirror ? -1 : 1) * scale, scale);
            const badge = this.workBadges[i];
            badge.visible = n.visible && s.phase === "DAY" && isWorkingAdult(p) && pose.walkingToWork;
            if (badge.visible) {
                const size = FACTORY_YARD.wrenchSize;
                badge.pos(bounds.x + (bounds.width - size * (facing.mirror ? -1 : 1)) / 2, bounds.y - size - FACTORY_YARD.wrenchGap);
                badge.scaleX = facing.mirror ? -1 : 1;
            }
            if (!battleScene && p.quality !== "COMMON" && n.visible) {
                const { plane, disc } = this.qualityRings[i], ring = WORLD_ART.qualityRing, width = ring.width * scale;
                const ringFrame = ring.frames[p.quality];
                if (disc.name !== ringFrame) {
                    disc.texture = this.art.get(ringFrame);
                    disc.name = ringFrame;
                }
                disc.size(width, width).pivot(width / 2, width / 2);
                disc.rotation = this.sceneSeconds / ring.turnSeconds * 360 % 360;
                plane.pos(pose.x, pose.y + 1).scale(1, ring.heightRatio);
                plane.alpha = ring.alpha; plane.visible = true;
                depth.push({ id: plane.name, y: pose.y - .003, node: plane, ground: true });
            }
            if (pose.heartElapsed !== null && n.visible) {
                const heart = this.hearts[i], elapsed = pose.heartElapsed;
                if (!heart.texture) this.art.applyFrame(heart, "fx_hearts", WEDDING.heartSize);
                heart.visible = true;
                heart.alpha = Math.min(1, elapsed / WEDDING.fadeIn, (WEDDING.heartSeconds - elapsed) / WEDDING.fadeOut);
                const pulse = 1 + WEDDING.pulse * Math.sin(elapsed / WEDDING.pulseSeconds * Math.PI * 2);
                // 局部坐标以人物原画布为基准，减去足底 pivot 后正好位于头顶；反镜像保持红心构图一致。
                heart.pos(n.pivotX, n.pivotY - WEDDING.headOffset - WEDDING.rise * elapsed / WEDDING.heartSeconds);
                heart.scale((facing.mirror ? -1 : 1) * pulse, pulse);
            }
            if (n.visible) depth.push({ id: n.name, y: pose.y, node: n, ground: battleScene, personId: battleScene ? undefined : p.id });
        });
        const essence = this.essence;
        this.essenceTip.alpha = this.residentCuesBlocked ? 0 : 1;
        if (essence && !this.residentCuesBlocked) {
            const actor = this.people.find(node => node.visible && node.name === `person:${essence.person}`);
            if (actor) {
                const bounds = actor.hitArea as Laya.Rectangle;
                if (essence.elapsed < ESSENCE_CUE.riseSeconds) {
                    const t = essence.elapsed / ESSENCE_CUE.riseSeconds, arrow = this.essenceArrow;
                    actor.localToGlobal(this.essencePoint.setTo(bounds.x + bounds.width / 2, bounds.y + bounds.height * .68), false, arrow.parent as Laya.Sprite);
                    if (!arrow.texture) this.art.applyFrame(arrow, "fx_rage_up", ESSENCE_CUE.arrowSize);
                    arrow.pos(this.essencePoint.x, this.essencePoint.y - ESSENCE_CUE.riseDistance * t);
                    arrow.alpha = Math.min(1, t * 7, (1 - t) * 4);
                    arrow.scale(.75 + t * .45, .75 + t * .45);
                    arrow.visible = true;
                } else if (!essence.spoken) {
                    essence.spoken = true;
                    this.essenceTip.show(LIANG_ESSENCE.line, () => ({ node: actor, bounds: actor.hitArea as Laya.Rectangle }));
                }
            }
        }
        const thought = this.thoughts.current;
        const speaker = thought && this.people.find(node => node.visible && node.name === `person:${thought.id}`);
        if (!speaker || !thought) this.hideSpeech();
        else if (thought !== this.shownThought) {
            this.shownThought = thought;
            this.speechTip.show(thought.text, () => ({ node: speaker, bounds: speaker.hitArea as Laya.Rectangle }));
        } else this.speechTip.advance(0);
        const baby = this.crying.current && this.people.find(n => n.visible && n.name === `person:${this.crying.current}`);
        if (baby && this.cryIcon.parent) {
            if (!this.cryIcon.texture) this.art.applyFrame(this.cryIcon, "icon_baby_cry", CRY.size);
            const bounds = baby.hitArea as Laya.Rectangle, age = this.crying.elapsed;
            baby.localToGlobal(this.cryPoint.setTo(bounds.x + bounds.width / 2, bounds.y), false, this.cryIcon.parent as Laya.Sprite);
            this.cryIcon.pos(this.cryPoint.x, this.cryPoint.y - 5 - 2 * Math.sin(age * 10));
            this.cryIcon.alpha = Math.min(1, age / .1, (CRY.duration - age) / .16);
            this.cryIcon.visible = true;
        }
        if (battle && this.art.ready("night")) {
            const ringing = !battle.outcome && battle.bellTicks > 0 && battle.tactic?.effect === "MULTI_TARGET";
            if (ringing) {
                this.bellAura.visible = true;
                // 相位只跟随战斗 tick，暂停和打开面板时冻结。光圈沿用所在塔排的表现倍率。
                const pulse = Math.sin(battle.tick * RULE.step * Math.PI * 2);
                battle.base.towers.forEach((tower, i) => {
                    const pad = this.scene.pads[i];
                    if (pad && tower.kind && tower.operator) {
                        const scale = this.scene.towerScales[i] / this.scene.towerScale;
                        this.bellAura.graphics.drawCircle(pad.x, pad.y - 40 * scale, (46 + pulse * 4) * scale,
                            "rgba(246,207,114,0.12)", "#f6cf72", 3);
                    }
                });
            }
        }
        if (presentation && this.art.ready("night")) {
            const groupAge = presentation.groupAge;
            const mindTime = presentation.mindLocked ? presentation.tick * RULE.step : undefined;
            const leaving = this.specialRetreat;
            const living = presentation.outcome && !leaving ? presentation.enemies.filter(enemy =>
                this.feedback.patrolImpactAge(enemy.seq) !== undefined || this.feedback.blastScatter(enemy.seq, this.layout)) : presentation.enemies;
            const visibleEnemies = [...living.map(enemy => ({ enemy, mindTime })),
                ...Array.from(this.feedback.deaths.values(), ({ enemy }) => ({ enemy, mindTime: undefined as number | undefined }))];
            this.reserveEnemies(visibleEnemies.length);
            visibleEnemies.forEach(({ enemy: e, mindTime }, i) => {
                const n = this.enemies[i], fleeing = leaving && e.hp > 0;
                const at = fleeing ? enemyPoint({ ...e, progress: Math.max(0, e.progress - this.retreatAge * presentation.road.length) }) : enemyPoint(e);
                const size = enemyDisplayScale(e, presentation.special?.id);
                const tossed = e.knockedAt === undefined ? 1 : Math.min(1, (presentation.tick-e.knockedAt)/specialTicks(.5));
                const bounce = e.generation && presentation.tick-e.born < specialTicks(.32)
                    ? 32*Math.sin(Math.PI*(presentation.tick-e.born)/specialTicks(.32)) : 0;
                const screen = projectBattlePoint(this.layout, at), y = screen.y;
                const verticalScale = this.layout.worldY(at.y + 1) - y;
                const ahead = enemyPoint({ ...e, progress: e.progress + 1 });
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
                    e.hp > 0 && e.groupStartHp !== undefined ? groupAge : undefined, this.feedback.popcornMark(e), presentation.special ? e : undefined);
                if (fleeing) n.alpha = Math.max(0, 1 - this.retreatAge);
                const recoil = this.feedback.patrolRecoil(e.seq, verticalScale);
                if (carried) n.pos(carried.x, carried.y);
                else n.pos(screen.x + (scatter?.x ?? ((recoil?.x ?? 0) + (heroImpact?.x ?? 0))),
                    y + (scatter?.y ?? ((recoil?.y ?? 0) + (heroImpact?.y ?? 0))));
                depth.push({ id: n.name, y: carried?.depth ?? n.y, node: n });
                const held = toss && !presentation.outcome && this.nanlouVisuals.hold(e, toss, n);
                if (held) depth.push(held);
            });
            if (toss && !presentation.outcome) depth.push(...this.nanlouVisuals.flights(toss, presentation.tick - 1, this.layout));
            if (!presentation.outcome && presentation.starfruitWheels.length)
                depth.push(...this.projectileVisuals.drawStarfruit(presentation, this.layout, this.world));
            this.projectileVisuals.draw(this.projectiles.poses);
            if (this.feedback.popcornBursts.length) this.projectileVisuals.drawPopcorn(this.feedback, presentation, this.layout);
        }
        let shadowIndex = 0;
        this.people.forEach(actor => { if (actor.visible) {
            const shadow = this.actorShadows[shadowIndex++], spec = WORLD_ART.shadow;
            const width = actor.width * Math.abs(actor.scaleX) * spec.actorWidth;
            shadow.visible = true;
            shadow.size(width, width).pivot(width * spec.centerX, width * spec.centerY);
            shadow.alpha = spec.alpha;
            shadow.pos(actor.x + spec.x, actor.y + spec.y);
            depth.push({ id: shadow.name, y: actor.y - .01, node: shadow, ground: true });
        } });
        // Laya 3.4 的 zIndex 决定渲染顺序；world 为 stackingRoot，不让深度排序覆盖 HUD/弹窗。
        const towerVisuals = this.props.filter(p => p.id.startsWith("tower:")).map(p => ({ node: p.node, visual: p.visual! }));
        const rageDepth = this.rage.update(battle, towerVisuals);
        const overtimeDepth = this.overtime.update(this.art.ready("night") ? battle : null, towerVisuals, this.scene.towerFacing);
        const disruptDepth = this.towerDisrupt.update(this.art.ready("night") ? battle : null, towerVisuals);
        const tractorDepth = this.tractorVisuals.update(battle, this.layout, towerVisuals, { node: gate.node, visual: gate.visual! });
        const shieldDepth = this.shield.update(battle, { node: gate.node, visual: gate.visual! }, this.layout, events);
        const presentedSpin = presentation?.patrol?.spin;
        // 旧夜仍用原房门坐标投影行进路线，战斗画面上的房屋统一隐藏。
        const legacyBooth = presentedSpin && !presentedSpin.countdownEntry ? this.scene.legacyBooth : undefined;
        const patrolDepth = this.patrolVisuals.update(presentation, this.layout, events, this.feedback.time, panelOpen, legacyBooth);
        const dayHero = s.phase === "DAY" && !battleScene;
        const heroDepth = this.heroVisuals.update(presentation, this.layout, events, this.feedback.time, dayHero && heroAvailable(s, HERO.actorId), !this.residentCuesBlocked);
        const deliveryDepth = this.deliveryVisuals.update(presentation, this.layout, events, this.feedback.time,
            this.feedback.presentationTick, dayHero && heroAvailable(s, DELIVERY_HERO.actorId), !this.residentCuesBlocked);
        const songLeiDepth = this.songLeiVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, SONGLEI.actorId), !this.residentCuesBlocked);
        const ernanDepth = this.ernanVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, ERNAN.actorId), !this.residentCuesBlocked);
        const zhaiyiDepth = this.zhaiyiVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, ZHAIYI.actorId), !this.residentCuesBlocked);
        const zhaoDepth = this.zhaoVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, ZHAO.actorId), !this.residentCuesBlocked);
        const erbaiDepth = this.erbaiVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, ERBAI.actorId), !this.residentCuesBlocked);
        const xuchaoDepth = this.xuchaoVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, XUCHAO.actorId), !this.residentCuesBlocked);
        const longlongDepth = this.longlongVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, LONGLONG.actorId), !this.residentCuesBlocked);
        const zhouboDepth = this.zhouboVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, ZHOUBO.actorId), !this.residentCuesBlocked, !panelOpen);
        const maguochengDepth = this.maguochengVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, MAGUOCHENG.actorId), !this.residentCuesBlocked);
        const mingboDepth = this.mingboVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, MINGBO.actorId), !this.residentCuesBlocked);
        const handaDepth = this.handaVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, HANDA.actorId), !this.residentCuesBlocked);
        const mengzhaoyiDepth = this.mengzhaoyiVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, MENGZHAOYI.actorId), !this.residentCuesBlocked);
        const skillDepth = this.heroSkills.update(presentation, this.layout, events, this.feedback.time);
        if (charm && presentation && !presentation.outcome && this.art.ready("night")) {
            depth.push(...this.princessVisuals.update(presentation, charm, this.layout, [
                this.heroVisuals.body, this.songLeiVisuals.body, this.deliveryVisuals.body, this.zhaoVisuals.body,
                this.ernanVisuals.body, this.zhaiyiVisuals.body, this.erbaiVisuals.body, this.xuchaoVisuals.body,
                this.longlongVisuals.body, this.zhouboVisuals.body, this.mingboVisuals.body, this.maguochengVisuals.body, this.mengzhaoyiVisuals.body, this.handaVisuals.body]));
        }
        if (face && presentation && !presentation.outcome && this.art.ready("night")) {
            depth.push(...this.floatfaceVisuals.update(presentation, face, this.layout, [
                heroDepth, songLeiDepth, deliveryDepth, zhaoDepth, ernanDepth, zhaiyiDepth, erbaiDepth,
                xuchaoDepth, longlongDepth, zhouboDepth, mingboDepth, maguochengDepth, mengzhaoyiDepth, handaDepth]));
        }
        if (battle?.scheduler && !battle.outcome) {
            this.restBadges.update(battle.scheduler, [this.heroVisuals.body, this.songLeiVisuals.body,
                this.deliveryVisuals.body, this.zhaoVisuals.body, this.ernanVisuals.body,
                this.zhaiyiVisuals.body, this.erbaiVisuals.body, this.xuchaoVisuals.body, this.longlongVisuals.body]);
        }
        [...depth, ...zhaoDepth, ...rageDepth, ...overtimeDepth, ...disruptDepth, ...tractorDepth, ...shieldDepth, ...patrolDepth, ...heroDepth, ...deliveryDepth, ...songLeiDepth, ...ernanDepth, ...zhaiyiDepth, ...erbaiDepth, ...xuchaoDepth, ...longlongDepth, ...zhouboDepth, ...mingboDepth, ...maguochengDepth, ...mengzhaoyiDepth, ...handaDepth, ...skillDepth]
            .sort(compareDepth).forEach((p, i) => p.node.zIndex = i);
        this.interaction.update((dayHero ? [...depth, ...heroDepth, ...deliveryDepth, ...songLeiDepth, ...zhaoDepth, ...ernanDepth, ...zhaiyiDepth, ...erbaiDepth, ...xuchaoDepth, ...longlongDepth, ...zhouboDepth, ...mingboDepth, ...maguochengDepth, ...mengzhaoyiDepth, ...handaDepth] : depth).sort(compareDepth));
    }
}
