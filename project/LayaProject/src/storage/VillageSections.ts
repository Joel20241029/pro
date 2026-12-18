import type { GameState } from "../game/GameState";

/** 分区从 1 开始各自演进。只在某个分区不再能直接读取时改它的版本并提供该区的读取规则。
 * 数据同属一份村庄提交，钱包、招募、任务、活动和守村结果不能各自选取不同槽位。 */
const VERSIONS = {
    progress: 1, village: 1, defense: 1, heroes: 1, skills: 1, battle: 1, inventory: 1,
    shop: 1, tasks: 1, machine521: 1, streak: 1, express: 1, barbecue: 1
} as const;
type Section = keyof typeof VERSIONS;
type Payload = Record<Section, { version: number; data: Partial<GameState> }>;

/** 每个顶层字段只能归属一个分区。增加 GameState 字段时由编译器检查是否漏存。 */
const OWNER: Record<keyof GameState, Section> = {
    run: "progress", day: "progress", completed: "progress", defeats: "progress", phase: "progress",
    legacy: "progress", summary: "progress", openingGuide: "progress", settings: "progress",
    houses: "village", population: "village", stats: "village", tier: "village",
    towers: "defense", towerLayout: "defense", ammoLevels: "defense", ammoSupply: "defense",
    iceAmmoUnlocked: "defense", gate: "defense", gateLevel: "defense",
    heroCards: "heroes", selectedHeroes: "heroes", selectedHero: "heroes", heroLevels: "heroes",
    deliveryUnlocked: "heroes", songLeiUnlocked: "heroes", zhaoUnlocked: "heroes",
    ernanUnlocked: "heroes", zhaiyiUnlocked: "heroes", erbaiUnlocked: "heroes",
    patrol: "skills", tactics: "skills",
    endless: "battle", wave: "battle", night: "battle", rng: "battle", lastSpecialDay: "battle",
    reservedSpecial: "battle", handaNightReady: "battle",
    coins: "inventory", battleLoot: "inventory", lastCardDraw: "shop", dailyTasks: "tasks", clinic: "tasks",
    laohu521: "machine521", chickenStreak: "streak", xuyongExpress: "express", bbq: "barbecue"
};
const sections = Object.keys(VERSIONS) as Section[];
export function packVillage(state: GameState): Payload {
    const payload = {} as Payload;
    for (const name of sections) payload[name] = { version: VERSIONS[name], data: {} };
    for (const key of Object.keys(state) as (keyof GameState)[]) {
        if (!Object.prototype.hasOwnProperty.call(OWNER, key)) throw new Error("未登记的存档字段 " + key);
        (payload[OWNER[key]].data as Record<string, unknown>)[key] = state[key];
    }
    return payload;
}

/** 先由 SaveStore 验证整个封套。未知分区、版本或字段交给版本保护，不能当坏槽回退覆盖。 */
export function unpackVillage(payload: unknown): GameState | "version" {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("存档分区无效");
    const state = {} as GameState;
    for (const name of Object.keys(payload) as Section[]) {
        if (!Object.prototype.hasOwnProperty.call(VERSIONS, name)) return "version";
        const part = (payload as Payload)[name];
        if (!part || !Number.isSafeInteger(part.version) || part.version < 1) throw new Error("分区版本无效");
        if (part.version !== VERSIONS[name] || Object.keys(part).some(k => k !== "version" && k !== "data")) return "version";
        if (!part.data || typeof part.data !== "object" || Array.isArray(part.data)) throw new Error("分区内容无效");
        for (const key of Object.keys(part.data) as (keyof GameState)[]) {
            if (!Object.prototype.hasOwnProperty.call(OWNER, key)) return "version";
            if (OWNER[key] !== name) throw new Error("存档字段归属错误");
        }
        Object.assign(state, part.data);
    }
    if (Object.keys(payload).length !== sections.length) throw new Error("存档分区不完整");
    return state;
}
