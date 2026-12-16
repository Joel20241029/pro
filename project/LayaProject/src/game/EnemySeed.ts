import { BAMBOO_COPTER, type EnemyKind } from "../config/EnemyConfig";
/** 各单位的外观使用独立混合域，装饰不会消耗村庄随机序列。 */
export const APPEARANCE_DOMAIN = { wave: 0x56495355, summon: 0x53554d4d, patrol: 0x50415452, battleLighting: 0x4c494748, bamboo: 0x42414d42 } as const;
/** 开战快照里的地图光照。两档等权，仅控制地图染色，旧快照无值时沿用夜景。 */
export const BATTLE_LIGHTING = { day: "DAY", night: "NIGHT" } as const;
export type BattleLighting = typeof BATTLE_LIGHTING[keyof typeof BATTLE_LIGHTING];
/** 32位整数混合，保存结果可在同一波重进/重试时复现；外观组合用取模而非额外业务抽签。 */
export function appearanceSeed(domain: number, ...values: number[]) {
    let seed = domain >>> 0;
    for (const value of values) { seed = Math.imul(seed ^ value, 0x45d9f3b); seed ^= seed >>> 16; }
    return seed >>> 0;
}
/** BAMB 域以排好阵后的世界种子、波次和原始出场序号抽签，独立于外观，预告和实战共用；不推进出怪、道路或奖励随机数。 */
export function waveCopter(kind: EnemyKind, world: number, day: number, slot: number) {
    return BAMBOO_COPTER.kinds.some(k => k === kind) &&
        appearanceSeed(APPEARANCE_DOMAIN.bamboo, world, day, slot) % BAMBOO_COPTER.percentBase < BAMBOO_COPTER.chance;
}
