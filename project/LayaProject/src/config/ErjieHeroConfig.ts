import { MINGBO } from "./MingboHeroConfig";

/** 二姐与明波同档，基础值是整套双拳的总伤害。修改拳法需给新开局单独登记规则。 */
export const ERJIE = {
    actorId: "Hero:erjie", name: "阿拉蕾·二姐", portrait: "erjie_portrait", spritePrefix: "hero_erjie",
    attackName: "左右直拳",
    // 新开战斗按每次起手判定群体升拳。已开打的夜场、援军和无尽存档按旧版回放。
    rule: "ERJIE_BOXING_V2", legacy: { rule: "ERJIE_BOXING_V1", cooldown: 5, radius: 100 },
    lore: "村里出了名的女光棍，也是孩子们的拳击教练。媒人问她想找个什么样的，她举起拳套说，先陪我练两回合。",
    recruitment: MINGBO.recruitment, damage: MINGBO.damage,
    strike: {
        windupRange: MINGBO.strike.windupRange, hitRange: MINGBO.strike.hitRange,
        sweep: MINGBO.strike.sweep, interval: MINGBO.strike.interval,
        // 对齐近战双拳节拍。两次出手间和收招均回到原站姿，实战和分身读取同一组时点。
        contacts: [.16, .38], retract: [.29, .58], end: .74
    },
    uppercut: {
        // 按审定三姿势的常速秒数：蹲下、离地命中、着地、收拳。新规则不另计冷却，每次命中伤害不变。
        name: "冲天上勾拳", chance: 15, radius: 140, primaryDamage: 2, splashDamage: 1,
        // 群体控制只占用这段战斗时间。首领短暂离地，两种目标都在原地落下。
        liftSeconds: 1.2, bossLiftSeconds: .4,
        rise: .23, land: .87, end: 1.02,
        // 二姐的独立随机域，避免牵动出怪、掉落和队友随机。
        randomDomain: 0x45524a49
    }
} as const;
