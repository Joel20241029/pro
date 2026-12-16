import { TOWER_AMMO } from "../config/DefenseConfig";
import type { HeroStroll } from "./HeroStroll";
import { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import { CAODAZHUANG_TIP, CaodazhuangVisuals } from "./CaodazhuangVisuals";
import { castSilhouette, paintActorShadow } from "./HeroGroundShadow";
import { AirdropVisuals } from "./AirdropVisuals";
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
import { copterActionPose } from "./BambooCopter";
import { EnemyVisuals, enemyDisplayScale, enemyImpactLift, lizardActionPose } from "./EnemyVisuals";
import { actionHintsBlocked, constructionHints } from "./ActionHints";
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
import { SpriteFrames, drawTintedFrame } from "./SpriteFrames";
import { compareDepth, layoutVillage, MOTION, VILLAGE_STOPS, TOWER_VIEW, VillageNavigation, WEDDING } from "./VillageScene";
import { GameLayout, villageActorScale } from "./GameLayout";
import { battleActorScale, battleScreenX, drawBattleGround, projectBattlePoint } from "./BattleProjection";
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
import { BuildingAmbient, drawLightPool, VillageBreeze } from "./BuildingAmbient";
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
import { GARDEN, FACTORY_PROP, FACTORY_YARD, VILLAGE_FENCE, VILLAGE_GATE, RESIDENT_ART_DEPTH, RESIDENT_ART_SCALE } from "./config/VillageSceneConfig";
import { PATROL } from "../config/PatrolConfig";
import { TimedBlastVisuals } from "./TimedBlastVisuals";
import { HeroVisuals } from "./HeroVisuals";
import { HERO, SONGLEI } from "../config/HeroConfig";
import { paralyzed } from "../game/HeroSortie";
import { DeliveryHeroVisuals } from "./DeliveryHeroVisuals";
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
    readonly speechTip = new AnchoredTip(this.art, SPEECH.width, SPEECH.height, SPEECH.font, true);
    readonly heroTip = new AnchoredTip(this.art, SPEECH.width, SPEECH.height, SPEECH.font, true, SPEECH.seconds);
    readonly deliveryTip = new AnchoredTip(this.art, DELIVERY_SCOOTER_TIP.width, SPEECH.height, SPEECH.font, true, SPEECH.seconds);
    readonly zhouboTip = new AnchoredTip(this.art, SPEECH.width, SPEECH.height, SPEECH.font, true, SPEECH.seconds);
    readonly caodazhuangTip = new AnchoredTip(this.art, CAODAZHUANG_TIP.width, CAODAZHUANG_TIP.height, CAODAZHUANG_TIP.font, true, CAODAZHUANG_TIP.seconds);
    readonly maguochengTip = new AnchoredTip(this.art, MAGUOCHENG_TIP.width, MAGUOCHENG_TIP.height, MAGUOCHENG_TIP.font, true, MAGUOCHENG_TIP.seconds);
    private factoryHint = false;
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
    readonly airdrop = new AirdropVisuals(this.game, this.art, this.ui);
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
    private readonly friendshipSign = new Laya.Sprite();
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
    private readonly caodazhuangVisuals = new CaodazhuangVisuals(this.world, this.art, this.caodazhuangTip);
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
        { id: CAODAZHUANG.actorId, stroll: this.caodazhuangVisuals.stroll },
    ];
    private dayWalkers: HeroStroll[] = [];
    private roadWalker = 0;
    private roadDelay: number = MOTION.outings.firstHero;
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
    // 地表可跨帧缓存，塔位是否已建以当前画面所用的战斗快照或村庄为准。
    private readonly towerGrounds = new Map<string, { soil: Laya.Sprite; stones: Laya.Sprite; cast: Laya.Sprite }>();
    private battleScene = false;
    private readonly towerEmblems = new Map<number, Laya.Sprite>();
    private edgeLight?: Laya.Sprite;
    private entranceAt = 0;
    private renderDelta = 0;
    private readonly breeze = new VillageBreeze();
    private sceneSeconds = 0;
    private villageMotionSeconds = 0;
    private hitTop = new Laya.Point();
    private hitBottom = new Laya.Point();
    get hasPatrolImpact() { return this.feedback.hasPatrolImpact || !!this.blast?.hasImpact || !!this.patrolVisuals?.hasLanding || !!this.laotanerVisuals?.hasImpact || this.heroVisuals.hasWhirlImpact ||
        this.deliveryVisuals.hasImpact || this.zhaoVisuals.hasImpact || this.ernanVisuals.hasImpact || this.zhaiyiVisuals.hasImpact ||
        this.erbaiVisuals.hasImpact || this.xuchaoVisuals.hasImpact || this.mingboVisuals.hasImpact || this.maguochengVisuals.hasImpact || this.caodazhuangVisuals.hasImpact || this.handaVisuals.hasImpact; }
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
            if (frame === GARDEN.peach.frame) this.villageBuildingAmbient.bindPeach(node);
            // 装饰不参与命中检测，保留人物点击。
            return { id, y, node, ground: true };
        });
        const clickNodes: Laya.Sprite[] = [this.heroVisuals.body, this.deliveryVisuals.body, this.songLeiVisuals.body, this.zhaoVisuals.body, this.ernanVisuals.body, this.zhaiyiVisuals.body, this.erbaiVisuals.body, this.xuchaoVisuals.body, this.longlongVisuals.body, this.zhouboVisuals.body, this.mingboVisuals.body, this.maguochengVisuals.body, this.caodazhuangVisuals.body, this.mengzhaoyiVisuals.body, this.handaVisuals.body];
        clickNodes.push(this.deliveryVisuals.scooter);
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
            const upgradeable = p.id !== FACTORY_PROP && (p.id.startsWith("tower:") || p.id.startsWith("building:"));
            this.props.push({ id: p.id, y: p.ground ? -1 : p.y, node, ground: p.ground, visual: upgradeable ? new BuildingVisuals(node, art) : undefined });
            if (p.id.startsWith("tower:")) {
                // 铜章嵌在石塔原有的海报位置，不改塔身、转轴和升级动作。
                const badge = node.addChild(new Laya.Sprite()).size(26, 26);
                badge.mouseEnabled = false;
                this.towerEmblems.set(Number(p.id.split(":")[1]), badge);
            }
            if (p.id === FACTORY_PROP) {
                node.visible = false;
                node.hitArea = new Laya.Rectangle(0, 0, node.width, node.height);
                clickNodes.push(node);
                this.villageBuildingAmbient.bindFactory(node);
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
            const shadow = new Laya.Sprite();
            shadow.name = "ContactShadow:" + i; shadow.mouseEnabled = false; shadow.visible = false;
            this.world.addChild(shadow); this.actorShadows.push(shadow);
            const plane = new Laya.Sprite(), disc = new Laya.Sprite();
            plane.name = "QualityFootRing:" + i; plane.visible = false;
            plane.mouseEnabled = disc.mouseEnabled = false;
            plane.addChild(disc); this.world.addChild(plane); this.qualityRings.push({ plane, disc });
        }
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
        this.patrolWasCharging = false;
        this.patrolReadyAt = 0;
        for (const visual of this.enemyVisuals) visual.groupMark?.destroy(true);
        for (const node of this.enemies) node.destroy(true);
        this.enemies.length = this.enemyVisuals.length = 0;
        this.airdrop.reset();
        this.projectileVisuals.releaseBattle();
    }
    reset() {
        this.essence = null; this.essenceArrow.visible = false; this.essenceTip.hide();
        this.shield.reset();
        this.interaction.cancelPresses();
        this.interaction.clearDepth();
        this.motion = new VillagerMotion(this.walkNavigation, this.scene.stops);
        for (const { stroll } of this.walkers) stroll.reset();
        this.dayWalkers = [];
        this.roadWalker = 0;
        this.roadDelay = MOTION.outings.firstHero;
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
        for (const { stroll } of this.walkers) stroll.relayout(previous, next, this.walkNavigation);
        this.layout = next;
        const previousFactoryFrame = this.scene.props.find(prop => prop.id === FACTORY_PROP)!.frame;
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
            if (p.id === FACTORY_PROP && at.frame !== previousFactoryFrame) {
                this.art.applyFrame(p.node, at.frame, at.size);
                (p.node.hitArea as Laya.Rectangle).setTo(0, 0, p.node.width, p.node.height);
            }
        });
    }
    sync(s: GameState, preserveOverlay: boolean) {
        this.factoryHint = constructionHints(s, actionHintsBlocked(this.game)).FACTORY;
        if (!preserveOverlay)
            this.motion.sync(s, this.game.battle ? this.game.battle.base.towers : s.towers, s.phase === "DAY" ? this.essence?.person : undefined);
        if (s.phase === "DAY") {
            this.dayWalkers = this.walkers.filter(w => heroAvailable(s, w.id)).map(w => w.stroll);
            for (const stroll of this.dayWalkers) stroll.settle(this.layout, this.walkNavigation, this.dayWalkers, this.motion);
        }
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
        const key = battleScene ? (darkTint ? "battle-night" : "battle-day") + (this.game.battle?.special?.id ?? "") : "village";
        if (this.backgroundKey === key)
            return;
        this.backgroundKey = key;
        this.entranceAt = this.sceneSeconds;
        this.edgeLight = undefined;
        this.art.darkGround = darkTint;
        this.towerGrounds.clear();
        if (battleScene && this.layout.battlePerspective)
            this.props.find(prop => prop.id === "building:gate")?.visual?.advance(0, true, false);
        this.scenery.destroyChildren();
        this.scenery.graphics.clear();
        const { mapTop, gateY, footerTop, height } = this.layout;
        this.art.groundGateY = gateY;
        const tint = darkTint ? WORLD_ART.nightTint : WORLD_ART.dayTint;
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
        // 南端沿末行续铺地表。最多只采居民区，短屏的安全区也不会映出城墙或截到图集邻图。
        const span = (bottomV - wallV) * Math.min(1, (height - footerTop) / (footerTop - gateY));
        const southV = Math.min(uv[5], bottomV + span);
        drawBattleGround(surface, this.layout, texture, footerTop, height, bottomV, southV, WORLD_ART.dayTint);
        const groundShadows = darkTint ? this.scenery.addChild(new Laya.Sprite()) : this.scenery;
        if (darkTint) groundShadows.mouseEnabled = false;
        const graphics = groundShadows.graphics;
        if (darkTint) {
            // 远端林带与村后草坪渐暗，主战区和门口保留月光。
            drawLightPool(graphics, LAYOUT.width / 2, 0, LAYOUT.width * 2, gateY * .37, "#051737", .51);
            drawLightPool(graphics, LAYOUT.width / 2, height, LAYOUT.width * 2, height - gateY, "#031a3a", .57);
        }
        // 静态边景复用院子母帧，贴近屏幕两端，只露池岸和玻璃窗，不挤占中线的拖拽区。
        if (battleScene) {
            const edges = this.edgeLight = this.scenery.addChild(new Laya.Sprite());
            edges.name = "VillageBattleEdges";
            edges.mouseEnabled = false;
            edges.alpha = 0;
            const h = footerTop - gateY;
            const tree = this.scene.yardDecor[0], tw = tree.width * tree.displayScale;
            const house = this.scene.props.find(p => p.id === FACTORY_PROP)!;
            const fw = house.size * house.displayScale;
            const fh = house.frame === FACTORY_YARD.lowFrame ? FACTORY_YARD.lowHeight : FACTORY_YARD.height;
            drawTintedFrame(edges.graphics, this.art.get(tree.frame), -tw * .38, gateY + 5, tw, tw * GARDEN.peach.height / GARDEN.peach.width,
                darkTint ? "#477b9e" : "#ced69b");
            const workWindow = edges.addChild(new Laya.Sprite());
            workWindow.mouseEnabled = false;
            workWindow.scaleX = -1;
            workWindow.x = LAYOUT.width + fw * .64;
            drawTintedFrame(workWindow.graphics, this.art.get(house.frame), 0,
                house.y - fh * house.displayScale, fw, fh * house.displayScale, darkTint ? "#816483" : "#e5ccab");
            if (darkTint) {
                drawLightPool(edges.graphics, 47, gateY + h * .76, 90, 38, "#47cbe2", .36);
                drawLightPool(edges.graphics, LAYOUT.width - 24, house.y - 34, 104, 95, "#ffaf38", .65);
            }
        }
        this.friendshipSign.visible = this.scene.labelsBelowLastRow;
        if (this.friendshipSign.visible) {
            const sign = WORLD_ART.friendshipSign;
            const x = LAYOUT.width - this.layout.rightInset - sign.right - sign.width;
            const y = gateY - sign.fenceGap - sign.height;
            const wall = this.friendshipSign.parent as Laya.Sprite;
            this.friendshipSign.pos(x - wall.x, y - wall.y).size(sign.width, sign.height);
            this.friendshipSign.graphics.clear();
            this.friendshipSign.graphics.drawTexture(this.art.get(sign.frame), 0, 0, sign.width, sign.height, null, 1, WORLD_ART.dayTint);
        }
        this.breeze.bind(this.scenery, this.art, gateY, footerTop - gateY, !darkTint,
            this.game.battle?.special?.id, mapTop);
        this.breeze.update(this.sceneSeconds);
        const shade = darkTint ? .13 : .29, soft = WORLD_ART.shadow;
        for (const prop of this.scene.props) {
            if (battleScene && prop.id === FACTORY_PROP) continue;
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
                const tower = WORLD_ART.buildingGround.tower;
                soil.graphics.drawTexture(this.art.get(tower.frame), -64, -40, 128, 62, null, darkTint ? .65 : 1,
                    darkTint ? "#71849d" : tint);
                soil.graphics.drawTexture(this.art.get("shadow_actor"), -51, -77, 107, 102, null, shade);
                // 石圈前缘只露一排石块，贴在塔底和小铜牌之间，升级时不随塔身弹起。
                stones.graphics.drawTexture(this.art.get("shadow_actor"), -87, -134, 180, 174, null, shade * 2);
                const paving = tower.paving[index % tower.paving.length];
                drawTintedFrame(stones.graphics, this.art.get(paving), -86, tower.front - 44, 172, 44, tint);
                const side = index % 2 ? 1 : -1;
                drawTintedFrame(stones.graphics, this.art.get("yard_sprig"), side * 57 - 12, -17, 26, 21, darkTint ? "#50a5cc" : tint);
                if (darkTint) {
                    // 光来自已建塔前的徽灯，只有下方石阶受暖光。空地仅保留冷色石面。
                    const near = this.scene.perspective ? Math.floor(index / 2) / 2 : 1;
                    drawLightPool(stones.graphics, 0, -9, 68 + 25 * near, 46, "#ff9225", .19 + .21 * near);
                    drawLightPool(stones.graphics, 0, 0, 47, 12, "#ffd46e", .26 + .19 * near);
                }
                cast.pos(0, -9);
                this.towerGrounds.set(prop.id, { soil, stones, cast });
                continue;
            }
            const ground = WORLD_ART.buildingGround.house, footprint = prop.footprint;
            const buildingDepth = prop.displayScale / prop.visualScale;
            if (prop.id === FACTORY_PROP && footprint) {
                const soilWidth = footprint.right - footprint.left + ground.side * 2;
                const rightInset = soilWidth * ground.factoryRightInset;
                graphics.drawTexture(this.art.get(ground.frame), x + (footprint.left - prop.x - ground.side) * buildingDepth,
                    y + (footprint.top - prop.y - ground.back) * buildingDepth, (soilWidth - rightInset) * buildingDepth,
                    (footprint.bottom - footprint.top + ground.back + ground.front) * buildingDepth, null, 1, tint);
            }
            // 门楼与民房按编辑器部件的实际展开宽度，围栏仅投低矮的墙脚。门洞留空，避免开门时仍是一堵实影。
            const rail = prop.frame === VILLAGE_FENCE.frame, gate = prop.id === "building:gate";
            if (gate) {
                // 门洞后沿与门槛的短阴影位于人物脚下，开门后能看到从暗到亮的过渡。
                drawLightPool(graphics, x, y - 49, 85, 98, "#331523", .85);
                drawLightPool(graphics, x, y + 1, 94, 16, "#322017", .54);
            }
            if (rail) {
                drawLightPool(graphics, x, y, 172, 19, "#232317", .76);
                for (const offset of [-105, 54, 92])
                    drawTintedFrame(graphics, this.art.get("yard_sprig"), x + offset, y - 10, 24, 19,
                        darkTint ? "#538cb3" : "#d6df8e");
            }
            // 两盏门灯投在门柱内侧和门槛，向两端的篱笆逐渐转冷。
            if (gate && darkTint) {
                for (const dx of [-88, 88]) {
                    drawLightPool(graphics, x + dx, y + 1, 139, 65, "#ff9c20", .60);
                    drawLightPool(graphics, x + dx, y + 2, 65, 19, "#ffdc55", .52);
                }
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
            if (s?.phase === "DAY" || s?.phase === "NIGHT") this.villageMotionSeconds += visualTime;
            const closedForBattle = this.battleScene && this.layout.battlePerspective;
            const gateTraffic = !!s && !closedForBattle &&
                (this.motion.crossingGate(this.layout.gateY) || s.phase === "DAY" && this.walkers.some(({id, stroll}) => {
                    if (!stroll.walking || !heroAvailable(s, id)) return false;
                    const at = stroll.position(this.layout);
                    return Math.abs(at.x - VILLAGE_GATE.x) <= MOTION.gateApproachWidth && Math.abs(at.y - this.layout.gateY) <= MOTION.gateApproachDepth;
                }) || (!daylight && this.game.battle?.heroesAtGate === true));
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
            this.breeze.update(this.sceneSeconds, this.game.specialIntroLeft);
            if (this.edgeLight) this.edgeLight.alpha = Math.min(1, (this.sceneSeconds - this.entranceAt) / .62) *
                (this.art.darkGround ? .76 : .86);
            if (this.motion.update(visualDelta)) this.motion.sync(s, battle ? battle.base.towers : s.towers, s.phase === "DAY" ? this.essence?.person : undefined);
            if (s.phase === "DAY" && !this.residentCuesBlocked) {
                this.roadDelay -= visualDelta;
                if (this.roadDelay <= 0) {
                    for (let i = 0; i < this.walkers.length; i++) {
                        const walker = this.walkers[this.roadWalker++ % this.walkers.length];
                        if (!heroAvailable(s, walker.id) || walker.stroll.onOuting) continue;
                        walker.stroll.visitRoad(VILLAGE_STOPS.outings[this.roadWalker % VILLAGE_STOPS.outings.length]);
                        break;
                    }
                    this.roadDelay = MOTION.outings.heroGap;
                }
                for (const stroll of this.dayWalkers) {
                    stroll.settle(this.layout, this.walkNavigation, this.dayWalkers, this.motion);
                    stroll.advance(visualDelta, this.layout, this.walkNavigation, this.dayWalkers);
                }
                this.heroTip.advance(visualDelta);
                this.nextHeroSpeech = Math.max(0, this.nextHeroSpeech - visualDelta);
                if (heroAvailable(s, DELIVERY_HERO.actorId)) {
                    this.deliveryTip.advance(visualDelta);
                    this.nextDeliverySpeech = Math.max(0, this.nextDeliverySpeech - visualDelta);
                }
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
            (copterActionPose(this.art, enemy, presentation.tick - 1, presentation.normalPace) ||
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
        this.people.forEach(n => n.visible = false);
        this.workBadges.forEach(n => n.visible = false);
        this.buildingBadges.forEach(n => n.visible = false);
        this.enemies.forEach((n, i) => {
            n.visible = false;
            const mark = this.enemyVisuals[i].groupMark;
            if (mark) mark.visible = false;
        });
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
            const readyHint = !teachThrow ? "淡紫儿" : spin.solo ? "按住村民，" : "按住任一人，";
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
            this.maguochengVisuals.update(null, this.layout, []);
            this.caodazhuangVisuals.update(null, this.layout, []);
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
            if (p.id === FACTORY_PROP) p.node.visible = !battleScene;
            if (p.id === FACTORY_PROP) p.node.mouseEnabled = s.phase === "DAY" && !panelOpen;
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
                p.node.texture = t.kind ? null : this.art.get("building_tower_pad");
                const scale = this.scene.towerScales[index] * (t.kind ? 1 : TOWER_VIEW.emptyScale);
                p.node.scale(scale, scale);
                facing = this.scene.towerFacing[index];
                const emblem = this.towerEmblems.get(index)!;
                emblem.visible = !!t.kind;
                if (t.kind && emblem.name !== t.kind + this.art.darkGround) {
                    emblem.name = t.kind + this.art.darkGround;
                    const g = emblem.graphics;
                    g.clear();
                    if (this.art.darkGround) drawLightPool(g, 13, 23, 29, 36, "#ffac32", .53);
                    g.drawCircle(13, 14, 13, "#783c25", "#55241d", 1.4);
                    g.drawCircle(13, 12, 12, "#ffcf65", "#9f5626", 1);
                    g.drawCircle(13, 12, 9, this.art.darkGround ? "#fff6bb" : "#fff1c3");
                    drawTintedFrame(g, this.art.get(TOWER_AMMO[t.kind].icon), 3, 2, 20, 20, "#ffffff");
                }
                if (t.kind) emblem.pos(49, 68);
                else p.node.alpha = this.art.darkGround ? .64 : 1;
                if (t.kind) p.node.alpha = 1;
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
            if (HOUSE_TIP_NAMES[p.id]) {
                const { node, bounds } = p.visual!.bodyRegion();
                node.localToGlobal(this.hitTop.setTo(bounds.x, bounds.y), false, p.node);
                node.localToGlobal(this.hitBottom.setTo(bounds.x + bounds.width, bounds.y + bounds.height), false, p.node);
                (p.node.hitArea as Laya.Rectangle).setTo(this.hitTop.x, this.hitTop.y, this.hitBottom.x - this.hitTop.x, this.hitBottom.y - this.hitTop.y);
            }
            const badge = this.buildingBadges.get(p.id);
            if (badge && this.factoryHint && p.node.visible && s.phase === "DAY" && !panelOpen) {
                const body = p.visual?.bodyRegion();
                const owner = body?.node ?? p.node;
                const bounds = body?.bounds ?? p.node.getGraphicBounds(false, this.badgeBounds);
                const anchor = this.hitTop.setTo(bounds.x + bounds.width, bounds.y);
                owner.localToGlobal(anchor, false, this.world);
                const { size, inset } = HUD.actionDot;
                const right = LAYOUT.width - this.layout.rightInset - size - inset;
                badge.pos(Math.max(inset, Math.min(anchor.x - size * .04, right)), anchor.y - size * .63);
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
            if (p.id.startsWith("tower:") && this.scene.pads[Number(p.id.split(":")[1])]) {
                p.visual!.updateAttack(presentation, Number(p.id.split(":")[1]), this.feedback.shots.keys(), this.feedback.presentationTick * RULE.step,
                    y => this.layout.worldY(y), (x, y) => battleScreenX(this.layout, x, y));
                const ground = this.towerGrounds.get(p.id);
                if (ground?.stones.visible) p.visual!.syncTowerShadow(ground.cast, this.art.darkGround ? .13 : .29);
            }
        const impactLift = (enemy: Enemy) => enemyImpactLift(this.art, enemy, enemyAction(enemy)) * enemyDisplayScale(enemy, presentation?.special?.id);
        this.projectiles.update(presentation, this.layout, this.scene.pads, index => this.props.find(p => p.id === `tower:${index}`)!.visual!.launchPoint(), this.feedback,
            impactLift,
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
            // 人物进入拱顶下的阴影后逐渐变暗，离开门洞恢复。不会更改穿门判定。
            const passage = Math.max(0, 1 - Math.abs(pose.y - this.layout.gateY) / MOTION.gateApproachDepth);
            n.alpha = Math.abs(pose.x - VILLAGE_GATE.x) < MOTION.gateApproachWidth ? 1 - .24 * passage : 1;
            n.scale((facing.mirror ? -1 : 1) * scale, scale);
            const shadow = this.actorShadows[i];
            shadow.visible = true;
            shadow.pos(pose.x, pose.y);
            paintActorShadow(shadow, this.art, frame, size * scale, facing.mirror);
            depth.push({ id: shadow.name, y: pose.y - .01, node: shadow, ground: true });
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
            const groupHeads: Laya.Sprite[] | undefined = groupAge === undefined ? undefined : [];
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
                    e.hp > 0 && e.groupStartHp !== undefined ? groupAge : undefined, this.feedback.popcornMark(e), presentation.special ? e : undefined,
                    groupHeads?.length);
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
            });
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
        const presentedSpin = presentation?.patrol?.spin;
        // 旧夜仍用原房门坐标投影行进路线，战斗画面上的房屋统一隐藏。
        const legacyBooth = presentedSpin && !presentedSpin.countdownEntry ? this.scene.legacyBooth : undefined;
        const patrolDepth = this.patrolVisuals.update(presentation, this.layout, events, this.feedback.time, panelOpen, legacyBooth);
        // 与同帧脚下泥圈和落点旋涡同速，不滞后一帧。
        if (countdown.visible) this.patrolSwirl.rotation = (this.patrolVisuals.launchAngle ?? 0) * .3 * 180 / Math.PI;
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
        const caodazhuangDepth = this.caodazhuangVisuals.update(presentation, this.layout, events, this.feedback.time,
            dayHero && heroAvailable(s, CAODAZHUANG.actorId), !this.residentCuesBlocked, impactLift);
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
                this.longlongVisuals.body, this.zhouboVisuals.body, this.mingboVisuals.body, this.maguochengVisuals.body, this.caodazhuangVisuals.body, this.mengzhaoyiVisuals.body, this.handaVisuals.body]));
        }
        if (face && presentation && !presentation.outcome && this.art.ready("night")) {
            depth.push(...this.floatfaceVisuals.update(presentation, face, this.layout, [
                heroDepth, songLeiDepth, deliveryDepth, zhaoDepth, ernanDepth, zhaiyiDepth, erbaiDepth,
                xuchaoDepth, longlongDepth, zhouboDepth, mingboDepth, caodazhuangDepth, maguochengDepth, mengzhaoyiDepth, handaDepth]));
        }
        if (battle?.airdrop) {
            const allies = [this.heroVisuals.body, this.songLeiVisuals.body, this.deliveryVisuals.body, this.zhaoVisuals.body,
                this.ernanVisuals.body, this.zhaiyiVisuals.body, this.erbaiVisuals.body, this.xuchaoVisuals.body,
                this.longlongVisuals.body, this.zhouboVisuals.body, this.mingboVisuals.body, this.maguochengVisuals.body, this.caodazhuangVisuals.body,
                this.mengzhaoyiVisuals.body, this.handaVisuals.body, this.xuchaoVisuals.companion];
            for (const item of handaDepth) if (item.node.name.startsWith("HandaCopy:")) allies.push(item.node);
            this.airdrop.update(this.layout, panelOpen, allies);
        } else this.airdrop.node.visible = false;
        if (battle?.scheduler && !battle.outcome) {
            this.restBadges.update(battle.scheduler, [this.heroVisuals.body, this.songLeiVisuals.body,
                this.deliveryVisuals.body, this.zhaoVisuals.body, this.ernanVisuals.body,
                this.zhaiyiVisuals.body, this.erbaiVisuals.body, this.xuchaoVisuals.body, this.longlongVisuals.body]);
        }
        [...depth, ...zhaoDepth, ...rageDepth, ...overtimeDepth, ...disruptDepth, ...tractorDepth, ...shieldDepth, ...patrolDepth, ...heroDepth, ...deliveryDepth, ...songLeiDepth, ...ernanDepth, ...zhaiyiDepth, ...erbaiDepth, ...xuchaoDepth, ...longlongDepth, ...zhouboDepth, ...mingboDepth, ...caodazhuangDepth, ...maguochengDepth, ...mengzhaoyiDepth, ...handaDepth, ...skillDepth]
            .sort(compareDepth).forEach((p, i) => p.node.zIndex = i);
        this.interaction.update((dayHero ? [...depth, ...heroDepth, ...deliveryDepth, ...songLeiDepth, ...zhaoDepth, ...ernanDepth, ...zhaiyiDepth, ...erbaiDepth, ...xuchaoDepth, ...longlongDepth, ...zhouboDepth, ...mingboDepth, ...caodazhuangDepth, ...maguochengDepth, ...mengzhaoyiDepth, ...handaDepth] : depth).sort(compareDepth));
    }
}
