import { PAID_OPENING_DRAW } from "../config/CardDrawConfig";
import { STARTER_AMMO } from "../config/DefenseConfig";
import { RULE } from "./GameConfig";
import { SIX_TOWER_PADS, STRAIGHT_ROAD_V6 } from "../config/StraightRoadConfig";
import { clone, GameState, Legacy, Tower } from "./GameState";
import { generateWave } from "./WaveGenerator";
import { initialPopulation } from "./Population";
import { requireRule } from "./VillageStateOps";
import { PATROL } from "../config/PatrolConfig";
import { newHeroCollection } from "./HeroCollection";
import { newPatrolCollection } from "./PatrolSkills";

export function createGame(seed: number, old?: Legacy): GameState {
    // 每日村礼按当前村庄领取；即使传承其他记录，新村也从未领取开始。
    const legacy: Legacy = old ? { ...clone(old), lastRationDate: null } : { births: 0, retirees: 0, bestNight: 0, nextRun: 1, lastRationDate: null };
    requireRule(Number.isSafeInteger(legacy.nextRun + 1), "村落编号已达安全范围");
    const s: GameState = {
        run: legacy.nextRun++, day: 1, completed: 0, defeats: 0,
        phase: "DAY", coins: RULE.initialCoins, gate: RULE.gateMax,
        houses: 1, gateLevel: 1, tier: RULE.maxTier,
        population: initialPopulation(), towers: [], towerLayout: STRAIGHT_ROAD_V6, wave: null, night: null,
        heroCards: newHeroCollection(seed, true), selectedHeroes: [], openingGuide: { firstDraw: PAID_OPENING_DRAW },
        ammoLevels: { ARROW: 1, STONE: 1, SLOW: 1 },
        patrol: { level: PATROL.startLevel, skillCards: newPatrolCollection(true) },
        tactics: { learned: [], equipped: null },
        // 排波随机流独立于人口更替。
        rng: { world: (seed ^ 0xc8013ea4) >>> 0 },
        stats: { births: 0, retirees: 0 }, legacy, settings: { speed: RULE.battleSpeed, music: true }, summary: ""
    };
    s.towers = SIX_TOWER_PADS.map((_, i): Tower => i < STARTER_AMMO.length
        ? { kind: STARTER_AMMO[i], level: 1 } : { kind: null, level: 0 });
    s.wave = generateWave(s);
    return s;
}
