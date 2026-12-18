import { MAGUOCHENG } from "../config/MaguochengHeroConfig";
import { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import { ERJIE } from "../config/ErjieHeroConfig";
import { SIBEIER } from "../config/SibeierHeroConfig";
import { ENDLESS as E, ENDLESS_TALENTS, GOLDEN_SUPPLY as GOLD } from "../config/EndlessConfig";
import { TOWER_AMMO, PAID_AMMO, CURRENT_WAVE_RHYTHM, type PaidAmmo } from "../config/DefenseConfig";
import { BOSS_ROTATION, BOSS_INTERVAL_NIGHTS, ENEMIES, type EnemyKind } from "../config/EnemyConfig";
import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import { tacticDefinition } from "../config/TacticConfig";
import { PATROL_MODE, PATROL_SPIN_ACTOR_FRAME } from "../config/PatrolConfig";
import { patrolSkillStars } from "./PatrolSkills";
import { clone, GameState, HeroChoice, ownsTowerAmmo } from "./GameState";
import { selectedHeroes, validHeroTeam } from "./HeroTeam";
import { gateCapacity } from "./Growth";
import { appearanceSeed } from "./EnemySeed";
import { initialAmmoSupply, ammoRemaining } from "./AmmoSupply";
import { equippedTactics } from "./Tactics";
import { SeededRandom } from "./SeededRandom";
import { battleLootItem } from "../config/BattleLootConfig";

/** 仅本村 DAY 存档保存的关口。战斗副本从这里重建，不保存怪物、子弹、英雄时钟。 */
export interface FlightBox { at: number; kind: "normal" | "chief" | "gold"; }
export interface EndlessFlow {
    next: number; boxes: FlightBox[]; spawned: number; chiefs: number;
    // 保存时尚未退场的首领，冷启动按原种类重新入场，已击杀的首领不能再领奖。
    active: EnemyKind[];
    spent: PaidAmmo[]; casts: Record<string, number>; repeated: boolean;
}
export interface EndlessRun {
    /** 按整轮挑战锁定拳法。旧续局没有此字段，重建夜场时使用首版。 */
    erjieCombat?: typeof ERJIE.rule;
    // 无尽跨断点重建本场角色。与二姐一样，仅选中时登记新规则，未登记的历史挑战沿用原距离。
    maguochengCombat?: typeof MAGUOCHENG.slam.rule;
    caodazhuangCombat?: typeof CAODAZHUANG.rule;
    flow?: EndlessFlow;
    version: typeof E.version | typeof E.formationVersion | typeof E.legacyVersion;
    levels?: Record<string, number>; rescued?: boolean; seed: number; team: HeroChoice[]; slots: (string | null)[];
    won: number; gate: number; coins: number; ammo: NonNullable<GameState["ammoSupply"]>;
    boosts: Record<string, number>; loot: Record<string, number>; kills: number; seconds: number;
    step: "fight" | "drop" | "result"; record: boolean;
}
export interface Supply { id: string; name: string; icon: string; stat: string; amount: number; cap: number; unit: string; golden?: boolean; }
export function nextFlight(seed: number, kills: number) {
    const [low, high] = kills ? E.boxGap : E.firstBox;
    return kills + low + new SeededRandom(appearanceSeed(E.boxSeed, seed, kills)).range(high - low + 1);
}
export function beginEndless(s: GameState, seed: number): EndlessRun {
    if (s.phase !== "DAY" || s.legacy.bestNight < E.unlock || s.endless) throw Error("当前无法挑战无尽");
    if (!validHeroTeam(s, selectedHeroes(s), 1))
        throw Error("请先选择在世英雄");
    return {
        ...(selectedHeroes(s).includes(MAGUOCHENG.actorId) ? { maguochengCombat: MAGUOCHENG.slam.rule } : {}),
        ...(selectedHeroes(s).includes(CAODAZHUANG.actorId) ? { caodazhuangCombat: CAODAZHUANG.rule } : {}),
        ...(selectedHeroes(s).includes(ERJIE.actorId) ? { erjieCombat: ERJIE.rule } : {}),
        version: E.version, flow: { next: nextFlight(seed >>> 0, 0), boxes: [], spawned: 0, chiefs: 0, active: [], spent: [], casts: {}, repeated: false }, levels: {}, seed: seed >>> 0, team: [...selectedHeroes(s)], slots: equippedTactics(s),
        won: 0, gate: gateCapacity(s), coins: s.coins, ammo: initialAmmoSupply(s), boosts: {}, loot: {},
        kills: 0, seconds: 0, step: "fight", record: false
    };
}

/** 此处限定英雄、战技、弹药的候选范围，战报和校验也用同一目录。
 * 伤害、范围、移速按百分比叠加；补给及修复为实际数量，立即结算。 */
export function supplyPool(s: GameState, r: EndlessRun) {
    const pool: Supply[] = [];
    const modern = r.version !== E.legacyVersion;
    const built = s.towers.some(t => t.kind);
    const golden = (id: string, name: string, icon: string, stat: string, unit: string) => {
        pool.push({ id, name, icon, stat, unit, amount: GOLD.limit, cap: GOLD.limit, golden: true });
    };
    const add = (id: string, name: string, icon: string, stat: string, amount: number, cap: number = E.powerCap, unit = "%") =>
        pool.push({ id, name, icon, stat, amount, cap, unit });
    for (const id of r.team) {
        const h = HERO_CARD_ROSTER.find(h => h.actorId === id)!;
        const name = h.name.split("·").pop()!, icon = h.spritePrefix + "_down_idle";
        if (id === SIBEIER.actorId) {
            // 四辈儿本人不会普攻，只有队友在场时才能祈祷和召唤分身。
            if (r.team.length > 1) {
                add(id, name, icon, "分身伤害", E.heroDamage);
                add("prayer", name, icon, "祈祷持续", E.duration, E.reachCap);
                add("copy", name, icon, "分身持续", E.duration, E.reachCap);
            }
            continue;
        }
        if (modern) {
            const [stat, amount, cap] = ENDLESS_TALENTS[id];
            if (id !== "Hero:caodazhuang" || s.coins > 0) add("talent:" + id, name, icon, stat, amount, cap);
        }
        add(id, name, icon, "伤害", E.heroDamage);
        add("speed:" + id, name, icon, "攻速", E.heroSpeed, E.hasteCap);
        add("reach:" + id, name, icon, "攻击范围", E.reach, E.reachCap);
    }
    if (r.team.some(id => id !== SIBEIER.actorId)) add("all", "全队振奋", "icon_population", "英雄伤害", E.party);
    add("move", "健步如飞", "icon_village_horn", "英雄移速", E.party, E.reachCap);
    if (built) {
        add("power", "全体炮塔", "cannon_rest", "伤害", E.towerDamage);
        add("haste", "全体炮塔", "cannon_rest", "攻速", E.towerSpeed, E.hasteCap);
        add("range", "全体炮塔", "cannon_rest", "射程", E.reach, E.reachCap);
    }
    for (const kind of PAID_AMMO) {
        if (!s.towers.some(t => t.kind === kind) || !ownsTowerAmmo(s, kind) || !ammoRemaining(s, kind)) continue;
        add("ammo:" + kind, TOWER_AMMO[kind].name, TOWER_AMMO[kind].icon, "库存", E.ammo, Number.MAX_SAFE_INTEGER, "份");
        add("hit:" + kind, TOWER_AMMO[kind].name, TOWER_AMMO[kind].icon, "伤害", E.ammoDamage);
    }
    for (const id of r.slots) if (id) {
        const t = tacticDefinition(id);
        if (modern && !built && ["ATTACK_DAMAGE", "ATTACK_SPEED", "MULTI_TARGET"].includes(t.effect)) continue;
        if (modern && t.usesPerNight !== undefined) golden(GOLD.cast + id, t.buttonName ?? t.name, t.icon, r.flow ? "可用次数" : "每波施放", "次");
        if (t.cooldownSeconds > 0 && t.usesPerNight !== 1) add("cd:" + id, t.buttonName ?? t.name, t.icon, "冷却", E.cooldown, E.cooldownCap);
        if (["ATTACK_DAMAGE", "ATTACK_SPEED", "GATE_INVULNERABLE", "MULTI_TARGET", "MIND_LOCK"].includes(t.effect))
            add("time:" + id, t.buttonName ?? t.name, t.icon, "持续", E.duration, E.hasteCap);
    }
    if (patrolSkillStars(s, PATROL_MODE.spin) > 0) {
        if (modern) golden(GOLD.repeat, "淡紫儿连投", PATROL_SPIN_ACTOR_FRAME, "首投后再投", "次");
        add("spin", "淡紫儿", PATROL_SPIN_ACTOR_FRAME, "伤害", E.spinDamage);
        add("spinRange", "淡紫儿", PATROL_SPIN_ACTOR_FRAME, "范围", E.spinSpeed, E.reachCap);
        add("ready", "淡紫儿", PATROL_SPIN_ACTOR_FRAME, "就绪加快", E.spinSpeed, E.hasteCap);
    }
    if (modern) {
        if (built) golden(GOLD.volley, "炮塔齐射", "cannon_rest", "攻击目标", "个");
        golden(GOLD.rescue, "绝境护门", "gate_stone_closed", "免失守", "次");
    }
    const base = gateCapacity(s);
    add("capacity", "加固城门", "gate_stone_closed", "耐久上限", Math.ceil(base * E.capacity / 100), base * E.capacityLimit, "点");
    add("guard", "城门防护", "icon_tactic_shield", "减伤", E.armor, E.armorCap);
    if (r.gate < base + (r.boosts.capacity || 0)) add("repair", "紧急修复", "gate_stone_closed", "修复", Math.ceil(base * E.repair / 100), base * (1 + E.capacityLimit), "点");
    return pool;
}

export function supplyChoices(s: GameState, r: EndlessRun) {
    const box = r.flow?.boxes[0];
    if (r.flow && !box) return [];
    const gold = box ? box.kind === "gold" : r.won % E.gold === 0;
    const power = gold ? E.goldPower : 1;
    const pool = supplyPool(s, r).filter(a => (!a.golden || gold) &&
        (a.id !== "talent:Hero:caodazhuang" || r.coins > 0) && (r.boosts[a.id] || 0) < a.cap && (!a.id.startsWith("hit:") || r.ammo[a.id.slice(4) as PaidAmmo] > 0));
    for (const a of pool) {
        a.amount = Math.min(a.amount * power, a.cap - (r.boosts[a.id] || 0));
        if (a.id === "repair") a.amount = Math.min(a.amount, gateCapacity(s) + (r.boosts.capacity || 0) - r.gate);
    }
    const random = new SeededRandom(box ? appearanceSeed(E.supplySeed, r.seed, box.at, box.kind === "normal" ? 0 : 1) : appearanceSeed(E.supplySeed, r.seed, r.won));
    if (!box && r.won % E.boss !== 0) return random.choices(pool, Math.min(1, pool.length));
    // 三选一先展示不同目标，避免同一英雄的三种属性占满整个面板。
    const shuffled = random.choices(pool, pool.length);
    // 旧版根据通用弹药名称分组，保持重进后箱内选项和顺序不变。
    const group = (a: Supply) => r.version === E.legacyVersion && a.id.startsWith("ammo:") ? "弹药补给" :
        r.version === E.legacyVersion && a.id.startsWith("hit:") ? "特殊弹药" : a.name;
    const special = shuffled.findIndex(a => a.golden);
    if (special > 0) shuffled.unshift(...shuffled.splice(special, 1));
    const unique = shuffled.filter((a, i) => shuffled.findIndex(b => group(b) === group(a)) === i);
    return [...unique, ...shuffled.filter(a => !unique.includes(a))].slice(0, E.options);
}
export function selectSupply(s: GameState, r: EndlessRun, id: string) {
    const item = supplyChoices(s, r).find(a => a.id === id);
    if (!item || (r.flow ? !r.flow.boxes.length || r.step !== "fight" : r.step !== "drop")) throw Error("本波空投已变化");
    if (id === "repair") r.gate += item.amount;
    else if (id.startsWith("ammo:")) {
        const kind = id.slice(5) as PaidAmmo;
        r.ammo[kind] = r.ammo[kind]! + item.amount;
    } else {
        r.boosts[id] = (r.boosts[id] || 0) + item.amount;
        if (r.levels) r.levels[id] = (r.levels[id] || 0) + 1;
        if (id === "capacity") r.gate += item.amount;
    }
    if (r.flow) r.flow.boxes.shift();
    r.step = "fight";
    return item;
}
export function supplyText(a: Supply, value = a.amount) {
    return a.stat + (a.id.startsWith("cd:") ? " -" : " +") + value + a.unit;
}

/** 派生临时编队，正式进度只决定可出场的怪物种类；仅随机流及战斗时间来自副本。 */
export function endlessField(village: GameState, r: EndlessRun) {
    const s = clone(village), wave = r.won + 1;
    s.selectedHeroes = r.team.slice(); delete s.selectedHero;
    s.tactics.equipped = r.slots[0];
    if (r.slots.length > 1) s.tactics.extraSlots = r.slots.slice(1);
    s.gate = r.gate; s.coins = r.coins; s.ammoSupply = clone(r.ammo);
    s.rng.world = appearanceSeed(E.waveSeed, r.seed, wave);
    const rng = new SeededRandom(s.rng.world);
    if (r.flow) {
        // 来敌全部按击杀和独立出场序号生成，挑战内昼夜沿用同一场景。
        s.rng.world = appearanceSeed(E.waveSeed, r.seed, 1);
        s.wave = {
            entries: [], budget: 0, tier: s.tier,
            rhythm: CURRENT_WAVE_RHYTHM, ordinaryHealthPercent: 100, affix: "NONE"
        };
        s.day = 1;
        delete s.handaNightReady;
        return s;
    }
    const eligible = (Object.keys(ENEMIES) as EnemyKind[]).filter(k => !ENEMIES[k].boss && ENEMIES[k].weight > 0 &&
        ENEMIES[k].unlock <= Math.min(village.day, wave + 3));
    const modern = r.version !== E.legacyVersion;
    const count = Math.min(E.maxCount, E.initial + E.perWave * wave + (endlessStage(r) === E.stage.swarm ? E.extraEnemies : 0));
    const interval = Math.max(E.minInterval, E.interval - Math.floor(wave / 2));
    const chief = wave % E.boss === 0;
    const bosses = BOSS_ROTATION.filter((_, i) => (i + 1) * BOSS_INTERVAL_NIGHTS <= village.legacy.bestNight);
    const entries = Array.from({ length: count }, (_, i) => {
        const boss = chief && (i === Math.floor(count / 2) || wave % E.doubleBoss === 0 && i === Math.floor(count / 4));
        const offset = modern && i === Math.floor(count / 4) ? 1 : 0;
        const kind = boss ? bosses[(wave / E.boss - 1 + offset) % bosses.length] :
            eligible[rng.range(eligible.length)];
        return { kind, tick: i * interval, appearanceSeed: rng.next() };
    });
    s.wave = {
        entries, budget: entries.reduce((n, e) => n + ENEMIES[e.kind].cost, 0), tier: s.tier,
        rhythm: CURRENT_WAVE_RHYTHM, ordinaryHealthPercent: 100, affix: chief ? "GROUP" : wave % E.boss === 2 ? "STURDY" : "NONE"
    };
    s.day = Math.min(wave, E.unlock);
    // 预约夜晚道具只在原村庄的闯关中使用，不消费，也不借用。
    if (modern) delete s.handaNightReady;
    else s.handaNightReady = true;
    return s;
}
export function endlessStage(r: EndlessRun) {
    const wave = r.won + 1;
    if (wave % E.doubleBoss === 0) return E.stage.pair;
    if (wave % E.gold === 0) return E.stage.gold;
    if (wave % E.boss === 0) return E.stage.chief;
    if (r.version !== E.legacyVersion && wave > E.cycle) {
        switch (wave % E.cycle) {
            case E.swarm: return E.stage.swarm;
            case E.rush: return E.stage.rush;
            case E.heavy: return E.stage.heavy;
        }
    }
    return "";
}
/** 连续场只在出怪时抽一次种类，不把将来的一整批敌人存入队列。 */
export function streamEnemy(s: GameState, r: EndlessRun) {
    const f = r.flow!, seed = appearanceSeed(E.waveSeed, r.seed, f.spawned++);
    const eligible = (Object.keys(ENEMIES) as EnemyKind[]).filter(k => !ENEMIES[k].boss &&
        ENEMIES[k].weight > 0 && ENEMIES[k].unlock <= Math.min(s.completed + 1, r.won + 4));
    return { kind: eligible[new SeededRandom(seed).range(eligible.length)], appearanceSeed: seed };
}
export function streamChiefs(s: GameState, index: number) {
    const options = BOSS_ROTATION.filter((_, i) => (i + 1) * BOSS_INTERVAL_NIGHTS <= s.legacy.bestNight);
    const kinds = [options[(index - 1) % options.length]];
    if (index * E.boss % E.doubleBoss === 0) kinds.push(options[index % options.length]);
    return kinds;
}

export function validEndless(s: GameState, r: EndlessRun) {
    const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
    if (!r || (r.version !== E.version && r.version !== E.formationVersion && r.version !== E.legacyVersion) || s.phase !== "DAY" || s.legacy.bestNight < E.unlock ||
        !validHeroTeam(s, r.team, 1) ||
        (r.maguochengCombat !== undefined && (r.maguochengCombat !== MAGUOCHENG.slam.rule || !r.team.includes(MAGUOCHENG.actorId))) ||
        (r.caodazhuangCombat !== undefined && (r.caodazhuangCombat !== CAODAZHUANG.rule || !r.team.includes(CAODAZHUANG.actorId))) ||
        (r.erjieCombat !== undefined && (r.erjieCombat !== ERJIE.rule || !r.team.includes(ERJIE.actorId))) ||
        !["fight", "drop", "result"].includes(r.step) ||
        ![r.seed, r.won, r.gate, r.coins, r.kills, r.seconds].every(natural) || r.seed > 0xffffffff ||
        typeof r.record !== "boolean" || r.step === "drop" && !r.won || r.step !== "result" && !r.gate ||
        !Array.isArray(r.slots) || r.slots.length !== equippedTactics(s).length ||
        r.slots.some(id => id !== null && !s.tactics.learned.includes(id)) ||
        new Set(r.slots.filter(Boolean)).size !== r.slots.filter(Boolean).length ||
        [r.ammo, r.loot, r.boosts].some(obj => !obj || typeof obj !== "object" || Array.isArray(obj)) ||
        (!r.flow && (r.won > (s.legacy.endlessBest?.waves ?? 0) || r.record && s.legacy.endlessBest?.waves !== r.won)) ||
        Object.keys(initialAmmoSupply(s)).some(k => !Object.prototype.hasOwnProperty.call(r.ammo, k)) ||
        Object.entries(r.loot).some(([id, n]) => n > (s.battleLoot?.[id] ?? 0)) ||
        (!(r.flow ? r.kills : r.won) && (Object.keys(r.boosts).length > 0 || Object.keys(r.loot).length > 0)) || r.gate > gateCapacity(s) + (r.boosts.capacity || 0)) return false;
    const pool = supplyPool(s, r);
    if (r.version === E.legacyVersion && (r.levels !== undefined || r.rescued !== undefined)) return false;
    if (r.version === E.version) {
        const f = r.flow, best = s.legacy.endlessKillBest?.kills ?? 0;
        if (!f || r.step === "drop" || r.won !== Math.floor(r.kills / E.killsPerTier) || r.kills > best ||
            r.record && r.kills !== best || !natural(f.next) || !natural(f.spawned) || !natural(f.chiefs) ||
            f.chiefs > Math.floor(r.won / E.boss) || f.next <= r.kills || f.next > r.kills + E.boxGap[1] ||
            !Array.isArray(f.active) || f.active.length > 2 || f.active.some(k => !f.chiefs || !streamChiefs(s, f.chiefs).includes(k)) ||
            !Array.isArray(f.boxes) || f.boxes.length > 3 || f.boxes.some(b => !b || !natural(b.at) || !b.at || b.at > r.kills ||
                !["normal", "chief", "gold"].includes(b.kind) || b.kind === "gold" && r.won < E.gold) ||
            !Array.isArray(f.spent) || f.spent.some(k => !PAID_AMMO.includes(k) || !ownsTowerAmmo(s, k)) ||
            !f.casts || typeof f.casts !== "object" || Array.isArray(f.casts) ||
            Object.entries(f.casts).some(([k, n]) => !r.slots.includes(k) || !natural(n)) || typeof f.repeated !== "boolean") return false;
    } else if (r.flow !== undefined) return false;
    if (r.version !== E.legacyVersion) {
        if (!r.levels || typeof r.levels !== "object" || Array.isArray(r.levels) ||
            Object.keys(r.levels).length !== Object.keys(r.boosts).length ||
            Object.entries(r.levels).some(([id, n]) => !natural(n) || !n || !r.boosts[id]) ||
            Object.values(r.levels).reduce((n, x) => n + x, 0) > (r.flow ? r.kills : r.won - Number(r.step === "drop")) ||
            (r.rescued !== undefined && (r.rescued !== true || !r.boosts[GOLD.rescue]))) return false;
    }
    return Object.entries(r.loot).every(([id, n]) => !!battleLootItem(id) && natural(n) && n > 0) &&
        Object.entries(r.ammo).every(([k, n]) => PAID_AMMO.some(id => id === k) && natural(n) && (!n || ammoRemaining(s, k as PaidAmmo) > 0)) &&
        Object.entries(r.boosts).every(([k, n]) => natural(n) && n > 0 && pool.some(a => a.id === k && n <= a.cap &&
            k !== "repair" && !k.startsWith("ammo:") && (!a.golden || r.won >= E.gold))) &&
        (r.step !== "drop" || supplyChoices(s, r).length > 0);
}
