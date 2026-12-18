import { BOSS_INTERVAL_NIGHTS } from "./EnemyConfig";
/** 无尽守村。解锁跟随南楼大叔首胜，3 波给一次选择，12 波提升品质。
 * 局内余额以入场余额为起点，不向村庄借款。波次、强化和敌群均使用单独的种子域。
 * 数值只作用于挑战副本；调整成长斜率会影响后段极限波次，改变已存档选项时需迁移版本。 */
export const ENDLESS = {
    // 1.1.0201 的未完成挑战继续使用第一版出怪及抽取顺序。新挑战独立启用职业强化和多首领。
    legacyVersion: 1, formationVersion: 2, version: 3, unlock: BOSS_INTERVAL_NIGHTS, boss: 3, gold: 12, options: 3, goldPower: 2,
    // 连续挑战每 20 杀存档和提升一档难度，三档一位首领，金色和双首领沿用原档位间隔。
    // 首箱在熟悉操作后出现，此后每约 27 杀投放一次。独立种子保证未领箱重进不换选项。
    killsPerTier: 20, firstBox: [6, 10], boxGap: [20, 35], boxSeed: 0x534b5942,
    // 敌人和空投使用两个独立随机域，旧挑战保留原始种子与计算顺序。
    waveSeed: 0x57415645, supplySeed: 0x44524f50,
    // 固定同时调度的普通编队规模，后期主要提高质量；出场间隔用实际战斗步。
    // 第七波起每六波一组，分为密集、疾行、首领、重装、常规和首领。群体增量受总上限约束。
    stage: { swarm: "怪物大军", rush: "疾行突袭", heavy: "重装来袭", chief: "首领来袭", gold: "金色首领", pair: "双首领" },
    cycle: 6, swarm: 1, rush: 2, heavy: 4, extraEnemies: 6, rushScale: 1.2, heavyScale: 1.22,
    initial: 14, perWave: 2, maxCount: 68, interval: 24, minInterval: 9,
    healthStart: .65, healthStep: .048, lateStep: .007, speedStep: .009, speedMax: 1.65,
    impactStep: .018, chiefScale: 1.5, doubleBoss: 24,
    // 常规强化单位为百分数，修门及扩建按初始最大耐久计算。上限防止无限控制、零冷却和溢出。
    // 空投数值在候选、显示和实际生效时共享。damage 类按攻强上限叠加，急速和射程独立封顶。
    heroDamage: 20, heroSpeed: 12, reach: 10, party: 12, towerDamage: 18, towerSpeed: 15,
    ammo: 3, ammoDamage: 30, cooldown: 10, duration: 15, spinDamage: 25, spinSpeed: 12,
    capacity: 10, capacityLimit: 3, armor: 8,
    repair: 20, armorCap: 60, cooldownCap: 50, hasteCap: 150, reachCap: 60, powerCap: 600,
    // 波间演出以秒计，停止推进战斗模拟，停留在地面的宝箱仍可点击。
    fly: 1.2, fall: 1.65, reward: .68
} as const;

/** 局内专属强化按英雄实例的技能定向生效。概率采用百分点，百分比为原数值的增幅。
 * 上限按既有触发率和动作时长设置，金色空投也不能突破上限。四辈儿已分祈祷与分身两种。 */
export const ENDLESS_TALENTS = {
    "Hero:zhizhuo": ["旋风半径", 15, 60],
    "Hero:songlei": ["连锁概率", 8, 40],
    "Hero:delivery": ["爆炸半径", 15, 60],
    "Hero:zhaoliang": ["浮空概率", 5, 25],
    "Hero:ernan": ["辣味时长", 20, 80],
    "Hero:zhaiyi": ["光环半径", 15, 60],
    "Hero:erbai": ["重击概率", 8, 40],
    "Hero:xuchao": ["召唤伤害", 25, 150],
    "Hero:longlong": ["起舞概率", 5, 25],
    "Hero:zhoubo": ["变身概率", 2, 10],
    "Hero:mingbo": ["当铺收益", 25, 100],
    "Hero:mengzhaoyi": ["图腾概率", 5, 25],
    "Hero:handa": ["昼夜伤害", 25, 100],
    "Hero:erjie": ["升拳概率", 5, 25],
    "Hero:maguocheng": ["坐摔概率", 5, 25],
    "Hero:caodazhuang": ["连发概率", 5, 25]
} as const;

/** 每十二波至少提供一项未获得的金色能力。额外次数、目标数按整数结算，每局仅可选一次。
 * 护门在本局首次致命伤时消耗，保留基础耐久的四分之一，连投每档首发落地后立即再就绪。 */
export const GOLDEN_SUPPLY = {
    rescue: "rescue", volley: "volley", repeat: "repeat", cast: "cast:", limit: 1, recoverPercent: 25
} as const;
