import type { CombatFeedback, Enemy } from "./BattleSimulation";
import { ENEMIES, EnemyKind } from "./GameConfig";

/** 胜利任务和掉落共用真正的击杀来源，撞门消失的敌人不计入。 */
export function defeatedEnemies(event: CombatFeedback): readonly Enemy[] {
    switch (event.type) {
        case "patrol": return !event.enemy.noKillCredit && event.enemy.hp <= 0 ? [event.enemy] : [];
        case "shot":
        case "popcornBurst":
        case "starfruitPulse":
        case "blast":
        case "laotanerHit":
        case "zhaiyiHit":
        case "zhaiyiAura":
        case "ernanHit":
        case "erbaiHit":
        case "longlongHit":
        case "erjieHit":
        case "maguochengHit":
        case "sibeierHit":
        case "caodazhuangHit":
        case "mingboHit":
        case "handaHit":
        case "mengzhaoyiHit":
        case "zhouboHit":
        case "zhouboBurn":
        case "xuchaoHit":
        case "heroHit":
        case "zhizhuoWhirl":
        case "deliveryHit":
        case "zhaoHit":
        case "zhaoFall":
        case "groupShare":
        case "bowling":
        case "poison": return event.hurt.filter(enemy => !enemy.noKillCredit && enemy.hp <= 0);
        default: return [];
    }
}

/** Captures rule outcomes, independent of presentation timing and frame speed. Only winning nights credit these counters. */
export class DailyTaskCombat {
    readonly kills = new Map<EnemyKind, number>();
    readonly casts = new Map<string, number>();
    readonly towers = new Set<number>();
    readonly arrows = new Set<number>();
    readonly frost = new Set<number>();
    gateHits = 0;
    splash = 0;
    pierce = 0;
    peaBursts = 0;

    cast(id: string) { this.casts.set(id, (this.casts.get(id) ?? 0) + 1); }

    observe(events: readonly CombatFeedback[]) {
        for (const event of events) {
            switch (event.type) {
                case "gate": this.gateHits++; break;
                case "shot":
                    if (!event.shot.missed) this.towers.add(event.shot.tower);
                    if (event.shot.peaBurst) this.peaBursts++;
                    if (event.shot.kind === "ARROW") this.arrows.add(event.target);
                    if (event.shot.kind === "STONE") this.splash = Math.max(this.splash, event.hurt.length);
                    if (event.shot.kind === "PIERCE") this.pierce = Math.max(this.pierce, event.hurt.length);
                    if (event.slowed) for (const seq of event.slowed) this.frost.add(seq);
                    break;
            }
            for (const { kind } of defeatedEnemies(event)) this.kills.set(kind, (this.kills.get(kind) ?? 0) + 1);
        }
    }

    get totalKills() { return [...this.kills.values()].reduce((sum, count) => sum + count, 0); }
    get ordinaryTypes() { return [...this.kills.keys()].filter(kind => !ENEMIES[kind].boss).length; }
    get totalCasts() { return [...this.casts.values()].reduce((sum, count) => sum + count, 0); }
}
