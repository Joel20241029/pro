/** 玩家在之家选择的守夜打法，也是存档标识。缺少选择的村庄沿用旋甩；变更标识会影响旧档。 */
export const PATROL_MODE = { spin: "spin", rapid: "rapid" } as const;
export type PatrolMode = typeof PATROL_MODE[keyof typeof PATROL_MODE];
/** 商城结果卡与之家技能列表共用展示文案和既有插画。按当前两个可选招式排序。 */
/** 同造型旋甩沿用村民原稿的秃头背影，战场与技能卡共用这张帧。 */
export const PATROL_SPIN_ACTOR_FRAME = "hd_elite_male_up_idle";
export const PATROL_CARD_ART = {
    spin: { name: "淡紫儿飞速旋转", icon: PATROL_SPIN_ACTOR_FRAME },
    rapid: { name: "淡紫儿连发", icon: "patrol_rapid_gun" }
} as const;

/** 新旋甩在到点时直接就位。标记冻结每场的出场时机，已有夜战仍按进出房屋的路径重演。 */
export const PATROL_SPIN_COUNTDOWN = "AT_COUNTDOWN_END" as const;
/** 体验版的单人规则仅供已开守夜续接。 */
export const PATROL_SPIN_SOLO = "SOLO_COUNTDOWN" as const;
/** 旧双人快照沿用原抛飞和怪物落地时序。一人留地，一人飞出，结算一次落点。 */
export const PATROL_SPIN_TWIN = "TWIN_COUNTDOWN" as const;
/** 1.0.243 起双人出场沿用旧站位，松手至命中及击杀落地更快。开战时冻结此规则。 */
export const PATROL_SPIN_FAST_TWIN = "FAST_TWIN_COUNTDOWN" as const;
export type PatrolSpinEntry = typeof PATROL_SPIN_COUNTDOWN | typeof PATROL_SPIN_SOLO |
    typeof PATROL_SPIN_TWIN | typeof PATROL_SPIN_FAST_TWIN;

export function isPatrolSpinEntry(rule: unknown): rule is PatrolSpinEntry {
    return rule === PATROL_SPIN_COUNTDOWN || rule === PATROL_SPIN_SOLO ||
        rule === PATROL_SPIN_TWIN || rule === PATROL_SPIN_FAST_TWIN;
}

/** 复用村民的静止帧，供出征、速射和面板共用。调整顺序改变表现选人，不影响驻人或战斗。 */
export const PATROL_ACTOR_FRAMES = ["hd_red_down_idle", "hd_blue_down_idle"] as const;

/** 淡紫儿之家出征配置。时间以战斗秒计，调参后用同种子对照漏门和出征人数。 */
export const PATROL = {
    building: "淡紫儿之家", actor: "淡紫儿", role: "淡紫队长", appoint: "任命淡紫队长",
    // 开村配发 1 级；首次升级沿用原巡防升级费用。
    startLevel: 1,
    powerShare: .45, strongBonus: .15,
    first: 3, interval: 7.5, minimum: 4.5, nimbleBonus: .08,
    qualityHaste: { COMMON: 0, ELITE: .05, HERO: .10, LEGENDARY: .15 },
    // 1.0.71 单人规则只用于恢复已开始的旧夜战，保持数值、速度及碰撞轨迹。
    legacy: { damage: 26, perLevel: .25, maxActive: 4, speed: 46, lanes: [0, -.19, .19] },
    // 保留旧巡卫贴路脚位和碰撞半径，供旧巡防出征重演。改动会改变旧出征轨迹和接触范围。
    roadFootprint: { halfWidth: 10, back: 16, front: 3 },
    legacyContact: { ordinary: { x: 24, y: 14 }, boss: { x: 33, y: 19 } },
    // 每次出征只派一人。沿用半速的四档步速（逻辑像素/战斗秒）、车道和在场上限。
    squad: { maxActive: 12, damage: 16, speeds: [19, 21.5, 24.5, 27], lanes: [-.30, .30, -.10, .10] },
    // 走过城门前这段逻辑距离后展到目标车道，沿用单人的道路约束。
    spreadDistance: 55,
    // 淡紫儿连发按实际操作秒计时。一级八发，此后每升一级加三发，延长一仓可连射的时间。
    rapid: {
        name: PATROL_CARD_ART.rapid.name, capacity: 8, roundsPerLevel: 3, shotsPerSecond: 4, reloadSeconds: 4,
        // 每次拉出有效方向后先留半个现实秒瞄准，再开始扣弹。后续扫动沿用本次连射节奏。
        firstShotDelaySeconds: .5,
        // 灵巧队长的整仓补弹由 4 秒减为 3 秒，不改变连射节奏。
        nimbleReloadReduction: .25,
        // 连发单发基于同级无道具旋甩伤害。按首夜常见袭村怪 35 生命校准，普通队长一级每发 20，两发击倒。
        damageShare: 1.25,
        // 标准地图的城门转台和枪口；触摸时表现层提供当前屏幕对应的屋顶投影。弹速以参考像素/现实秒计。
        origin: { x: 360, y: 777 }, muzzleDistance: 104, speed: 700,
        // 小人撞到角色躯干即退场；碰撞中心从脚底上移，首领按较大的形体对齐。
        ordinaryCenterHeight: 22, bossCenterHeight: 35,
        // 单发扫掠的躯干椭圆半轴（地图逻辑像素）。在 1.0.113 的判定上横纵各扩大 50%，分别匹配普通怪和首领的体型。
        contact: { ordinary: { x: 48, y: 28.5 }, boss: { x: 66, y: 37.5 } }
    },
    // 双人旋转按战斗步推进。冷却来自补员，后期每级仍加伤害，补员趋近保底时间。
    spin: {
        name: PATROL_CARD_ART.spin.name,
        // 瞄准采用固定守夜常速的一半。弧顶与横摆以逻辑像素计，只影响飞行演出。
        aimSpeedRatio: .5, arcHeight: 155, arcSway: 70,
        damageGrowth: .16, earlyDamageGrowth: .24,
        // 以两人到位为准，从开战或前一组落地开始计时。首级 4.5 秒，队长或升级可缩短。
        interval: 4.5, intervalGrowth: .16, intervalFloor: 3.2, minimum: 2.8,
        // 落地按足点判断圈内所有活怪。半径为地图参考像素，调整会改变命中范围。
        radius: 90,
        // 房门坐标供旧夜回放。集合点是新旧两种出场共用的发射位。
        house: { x: 190, y: 926 }, houseExit: { x: 224, y: 931 }, center: { x: 360, y: 910 },
        exitOffset: 9, shoulder: 43, orbitDepth: 19, walkSpeeds: [72, 78, 82, 87],
        flight: 1.7, flightByDistance: .55,
        // 新双人夜的飞行时长按距离增长，常速约 500–670 毫秒。只改变落点结算所需步数。
        fastFlight: { base: 1.2, byDistance: .4 },
        // 地图参考坐标横跨战场与村内。拖拽用 GameLayout 投影，伤害始终在参考坐标计算。
        map: { width: 720, top: 140, bottom: 1038 },
        // 新玩法启用的夜战从第 13 波加 3% 普通来敌生命，到第 30 波过渡为 5%。
        pressure: { from: 13, full: 30, start: .03, maximum: .05 }
    },
    /** 前十二波维持原难度；新增单位在基线出场窗口内分散，首领数值不变。 */
    pressure: { firstDay: 13, secondDay: 25, kinds: ["enemy_runner", "enemy_armored"] }
} as const;
