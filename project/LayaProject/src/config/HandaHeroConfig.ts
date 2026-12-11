import { LONGLONG } from "./LonglongHeroConfig";
import { NIGHT_PACE } from "./RuleConfig";

/** 首版以同卡池远程射程作白天基准。夜间攻击是名册养成和开战快照的基准。 */
export const HANDA = {
    actorId: "Hero:handa",
    name: "鞭妇侠·韩达",
    givenName: "韩达",
    portrait: "hero_handa_down_idle",
    spritePrefix: "hero_handa",
    attackName: "昼夜换装",
    lore: "韩达白天戴着眼罩在村里巡逻，防守时抬手就能把胸罩甩出去。天色一暗，他会变成粉色三角裤，贴着敌人飞掠。",
    recruitment: LONGLONG.recruitment,
    damage: 130,
    rule: "HANDA_LIGHTING_V1",
    // 秒数为战斗时间，离手读第二格。射程沿用同档龙龙的单目标距离。
    day: { ...LONGLONG.note, damage: 60, pose: .8 },
    // 贴身撞击沿用同档伴随近战的接触距离。冲刺占用出手时序，结算仍读取触点。
    night: { movementScale: 1.5, reach: 65, rushRange: 88, interval: 2, windup: .30, pose: .60,
        transform: .60 * NIGHT_PACE.normal, sweep: 0,
        // 出门 48 个道路单位再变身，越过门洞最深的显隐区和血条。
        transformDepth: 48 },
    // 20 个常速实秒，暂停时不流逝。分身只归本体的一席，达到上限不刷新原有分身。
    copy: { limit: 5, seconds: 20, damageRatio: .25, interval: 2.4 },
} as const;

/** 白天与夜间使用同一份星级成长，按确认的一星昼夜伤害比例换算。 */
export function handaBraDamage(nightDamage: number) {
    return Math.round(nightDamage * HANDA.day.damage / HANDA.damage);
}
