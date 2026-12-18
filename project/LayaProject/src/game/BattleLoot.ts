import { ENEMIES } from "../config/EnemyConfig";
import { ERJIE } from "../config/ErjieHeroConfig";
import { SIBEIER } from "../config/SibeierHeroConfig";
import { HANDA } from "../config/HandaHeroConfig";
import { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import { BATTLE_LOOT, BATTLE_LOOT_ITEMS, BATTLE_LOOT_V1, BATTLE_LOOT_V3, BATTLE_LOOT_V4, BATTLE_LOOT_V5, type BattleLootRule } from "../config/BattleLootConfig";
import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import { defeatedEnemies } from "./DailyTaskCombat";
import { enemyPoint, RoadPoint } from "./BattleRoad";
import type { CombatFeedback } from "./BattleSimulation";
import { appearanceSeed } from "./EnemySeed";
import type { GameState } from "./GameState";
import { SeededRandom } from "./SeededRandom";

export interface BattleLootDrop { id: string; at: RoadPoint; }

/** 一场战斗内的暂存。战斗结果负责提交，表现帧只读取这里记录的物品与落点。 */
export class BattleLoot {
    readonly drops: BattleLootDrop[] = [];
    chiefKills = 0;
    private readonly killed = new Set<number>();
    /** 失败战报与掉落共用按敌人编号去重的击倒数，撞门不计。 */
    get killCount() { return this.killed.size; }
    private readonly thresholds?: readonly number[];
    private readonly seed: number;
    private readonly heroes: typeof HERO_CARD_ROSTER[number][];

    constructor(state: GameState, rule: BattleLootRule) {
        this.seed = appearanceSeed(BATTLE_LOOT.seedDomain, state.rng.world, state.run, state.day);
        if (rule === BATTLE_LOOT_V1.rule) {
            const early = state.day <= BATTLE_LOOT_V1.earlyLastWave;
            const bonus = early && new SeededRandom(this.seed).range(100) < BATTLE_LOOT_V1.bonusPercent;
            this.thresholds = early ? bonus ? [...BATTLE_LOOT_V1.earlyKills, BATTLE_LOOT_V1.bonusKill] : BATTLE_LOOT_V1.earlyKills
                : BATTLE_LOOT_V1.lateKills;
        }
        this.heroes = HERO_CARD_ROSTER.filter(hero => hero.opensAfter <= state.completed &&
            (rule === BATTLE_LOOT.rule || hero.actorId !== ERJIE.actorId) &&
            (rule === BATTLE_LOOT.rule || rule === BATTLE_LOOT_V5 || hero.actorId !== SIBEIER.actorId) &&
            (rule === BATTLE_LOOT.rule || rule === BATTLE_LOOT_V5 || rule === BATTLE_LOOT_V4 || hero.actorId !== CAODAZHUANG.actorId) &&
            (rule === BATTLE_LOOT.rule || rule === BATTLE_LOOT_V5 || rule === BATTLE_LOOT_V4 || rule === BATTLE_LOOT_V3 || hero.actorId !== HANDA.actorId));
    }

    observe(events: readonly CombatFeedback[], countOnly = false) {
        const thresholds = this.thresholds;
        if (thresholds && this.killed.size >= thresholds[thresholds.length - 1]) return;
        for (const event of events) for (const enemy of defeatedEnemies(event)) {
            if (this.killed.has(enemy.seq)) continue;
            this.killed.add(enemy.seq);
            if (ENEMIES[enemy.kind].boss) this.chiefKills++;
            if (countOnly) continue;
            if (thresholds && !thresholds.includes(this.killed.size)) continue;
            // V1 按实际击杀次序抽物品。V2 按怪物编号抽取，密集同帧击杀和逐个击杀得到同一批物品。
            const random = new SeededRandom(appearanceSeed(BATTLE_LOOT.seedDomain, this.seed, thresholds ? this.killed.size : enemy.seq));
            if (!thresholds && random.range(100) >= BATTLE_LOOT.killPercent) continue;
            const hero = this.heroes[random.range(this.heroes.length)];
            const items = Object.keys(BATTLE_LOOT_ITEMS);
            this.drops.push({ id: `${hero.actorId}/${items[random.range(items.length)]}`, at: enemyPoint(enemy) });
        }
    }
}
