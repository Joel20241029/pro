/** 新开守夜的数值。节点的夜数和系数来自开局对照试算；中后段留给升级后的防线。 */
export const BATTLE_BALANCE = {
    wave: {
        count: [[1, .78], [6, .94], [12, 1]],
        ordinaryHealth: [[1, 1.80], [2, 1.665], [3, 1.64], [6, 1.8], [12, 2.16], [24, 2.65], [60, 3.25], [120, 3.6]],
        bossHealth: [[1, 1.95], [12, 2.20], [24, 2.45], [60, 2.85], [120, 3.25]],
        // 末只入场的现实秒数。直接校准首领前后相邻波次，避免旧首领窗口造成下一波突然缩短。
        arrivalSeconds: [[1, 22], [2, 25], [3, 28], [4, 32], [6, 39], [11, 51], [12, 54],
            [24, 75], [36, 80], [60, 92], [120, 111], [200, 167]],
        endlessWindowScale: 2.15,
        // 首夜 67 怪白天旧档仍使用原队列；与新村的 52 怪对照选取其共有的生命系数。
        gateImpact: [[1, .81], [6, .83], [24, .91], [60, 1]],
        speed: [[1, 1], [6, .98], [24, 1], [60, 1.04]],
        // 词缀仍突出同样的强项，攻速扰阵略收敛，减速弹有足够时间创造第二轮输出。
        fastHealth: .88, fastSpeed: 1.13, sturdyHealth: 1.14, sturdySpeed: .89,
        disruptRate: .86
    },
    tower: {
        // 炮塔继续使用直道射击系数。弓箭提高射频；石弹保留群攻代价；冰弹侧重控场。
        ammo: {
            ARROW: { damage: 13, interval: .75, range: 255, splash: 0 },
            STONE: { damage: 24, interval: 1.70, range: 215, splash: 72 },
            SLOW: { damage: 6, interval: 1.48, range: 222, splash: 65 },
            // 春笋一级数值。单体输出低于樱桃，队列贯穿的价值取决于塔位。
            PIERCE: { damage: 17, interval: 1.10, range: 245, splash: 0 },
            // 豌豆的每枚基础伤害与回合充能；三连发概率、间隔由豌豆规则单独管理。
            PEA: { damage: 9, interval: .75, range: 255, splash: 0 },
            // 定稿的一阶杨桃直击基数，轮伤害另按命中的实伤计算。
            STARFRUIT: { damage: 12, interval: 1.10, range: 245, splash: 0 },
            // 爆米花沿用杨桃的射程与周期。这里只算定稿首击，挂粒和分裂由 POPCORN 结算。
            POPCORN: { damage: 12, interval: 1.10, range: 245, splash: 0 }
        },
        ammoPerLevel: .10, slow: .40, slowTicks: 38,
        strong: .40, nimble: .32,
        quality: { COMMON: 1, ELITE: 1.19, HERO: 1.40, LEGENDARY: 1.65 },
        levelPower: { linear: .44, quadratic: .046 }
    },
    patrol: {
        // 旋甩按战斗秒补员；连发仓容、射频和换弹以玩家操作时的现实秒计。
        spin: { damage: 30, growth: .20, firstGrowth: .28, interval: 4.25, floor: 3, minimum: 2.65,
            intervalGrowth: .18, radius: 100, strength: .18, nimble: .10, ration: 1.42, wideImpact: 1.22 },
        rapid: { capacity: 10, roundsPerLevel: 3, damageShare: .96, shotsPerSecond: 4.5,
            reloadSeconds: 3.6, nimbleReloadReduction: .25, firstShotDelaySeconds: .42 },
        pressure: { from: 13, full: 30, start: .02, maximum: .035 }
    },
    // 建设按尔币计，费用三项依次为首级、线性和二次成长。工厂属于同一笔守夜收支。
    economy: {
        buildTower: 38,
        costs: { TOWER: [38, 17, 2], AMMO: [27, 12, 1], PATROL: [38, 16, 2],
            HERO: [28, 14, 0], GATE: [38, 14, 1], FACTORY: [50, 17, 2] },
        repair: { first: 7, perLevel: 3, fraction: .20 },
        reward: { base: 46, perWave: 4, sewingLimit: .45, bossBonus: .28 },
        // 商城每组补给价，沿用确认的三档价格，影响对应弹药的复购成本。
        // 杨桃轮持续打群体，商城补给价按定稿高于其余三种补给弹。
        ammoUnlock: { PEA: 36, SLOW: 48, PIERCE: 60, STARFRUIT: 72, POPCORN: 60 },
        spinRation: 38, spinRadius: 38
    }
} as const;

/** 节点间线性插值，最后一个已校准的系数用于其后的夜晚。 */
export function balanceAtNight(day: number, points: readonly (readonly [number, number])[]) {
    for (let i = 1; i < points.length; i++) {
        const [end, to] = points[i];
        if (day > end) continue;
        const [start, from] = points[i - 1];
        return from + (to - from) * Math.max(0, (day - start) / (end - start));
    }
    return points[points.length - 1][1];
}

/** V13 卡牌守夜。首几波降低碰门之前的生命压力，中段增加塔与技能可用的反应时间。
 * 旋甩以覆盖范围追近连发的单体补漏能力。历史波次继续读取 BATTLE_BALANCE。
 */
export const CARD_BATTLE_BALANCE = {
    wave: {
        ...BATTLE_BALANCE.wave,
        ordinaryHealth: [[1, 1.54], [2, 1.49], [3, 1.49], [6, 1.58], [12, 1.96], [24, 2.39], [60, 2.95], [120, 3.24]],
        bossHealth: [[1, 1.84], [12, 2.08], [24, 2.28], [60, 2.65], [120, 2.96]],
        arrivalSeconds: [[1, 23], [2, 27], [3, 31], [4, 36], [6, 43], [11, 54], [12, 58],
            [24, 80], [36, 88], [60, 103], [120, 127], [200, 181]],
        gateImpact: [[1, .73], [6, .77], [24, .86], [60, .95]]
    },
    patrol: {
        spin: { ...BATTLE_BALANCE.patrol.spin, damage: 40, growth: .22, interval: 3.95, radius: 114 },
        rapid: { ...BATTLE_BALANCE.patrol.rapid, capacity: 9, damageShare: .90, reloadSeconds: 3.85 }
    }
} as const;
