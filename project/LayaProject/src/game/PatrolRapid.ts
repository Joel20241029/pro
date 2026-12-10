import { PATROL } from "../config/PatrolConfig";
import { ENEMIES } from "../config/EnemyConfig";
import { CARD_BATTLE_BALANCE, BATTLE_BALANCE } from "../config/BattleBalanceConfig";
import { WAVE_RHYTHM, type WaveRhythm } from "../config/DefenseConfig";
import type { EnemyRoadStep, RoadPoint, RoadStep } from "./BattleRoad";
import type { PatrolCollision } from "./Patrol";

import type { Person } from "./GameState";

const spec = PATROL.rapid;

function contactTime(unit: RoadStep, target: EnemyRoadStep, size: Readonly<RoadPoint>) {
    // 相对位移与按脚部尺寸归一化的圆相交。除以 end，保留截断前的速度。
    const x = (unit.from.x - target.from.x) / size.x, y = (unit.from.y - target.from.y) / size.y;
    const dx = ((unit.to.x - unit.from.x) / (unit.end || 1) - (target.to.x - target.from.x) / (target.end || 1)) / size.x;
    const dy = ((unit.to.y - unit.from.y) / (unit.end || 1) - (target.to.y - target.from.y) / (target.end || 1)) / size.y;
    const c = x * x + y * y - 1;
    if (c <= 0) return 0;
    const a = dx * dx + dy * dy, b = x * dx + y * dy, d = b * b - a * c;
    return a && b < 0 && d >= 0 ? c / (-b + Math.sqrt(d)) : Infinity;
}

export function patrolRapidNumbers(rhythm?: WaveRhythm) {
    return rhythm === WAVE_RHYTHM.cardTuned ? CARD_BATTLE_BALANCE.patrol.rapid : rhythm === WAVE_RHYTHM.rebalanced ? BATTLE_BALANCE.patrol.rapid : spec;
}

export function patrolRapidCapacity(level: number, rhythm?: WaveRhythm) {
    const balance = patrolRapidNumbers(rhythm);
    return balance.capacity + (level - PATROL.startLevel) * balance.roundsPerLevel;
}

export function patrolRapidDamage(spinDamage: number, rhythm?: WaveRhythm) {
    return Math.max(1, Math.round(spinDamage * patrolRapidNumbers(rhythm).damageShare));
}

/** 灵巧在机关枪模式，仅缩短打空后的整仓补弹。 */
export function patrolReloadSeconds(captain?: Person, rhythm?: WaveRhythm) {
    const balance = patrolRapidNumbers(rhythm);
    return balance.reloadSeconds * (captain?.traits.includes("trait_nimble") ? 1 - balance.nimbleReloadReduction : 1);
}

interface RapidProjectile {
    index: number;
    at: RoadPoint;
    direction: RoadPoint;
}

/** 城门弹仓和在途小人属于单场夜战。射向取自扣弹瞬间，松手只停后续发射。 */
export class PatrolRapid {
    readonly capacity: number;
    ammo: number;
    reloadRemaining = 0;
    shotsFired = 0;
    elapsedSeconds = 0;
    direction: RoadPoint = { x: 0, y: -1 };
    readonly projectiles: RapidProjectile[] = [];
    readonly damage: number;
    private held = false;
    private singleShot = false;
    private intervalLeft = 0;
    private muzzle: RoadPoint = spec.origin;
    private readonly numbers: ReturnType<typeof patrolRapidNumbers>;

    constructor(spinDamage: number, level: number, readonly reloadSeconds: number, rhythm?: WaveRhythm) {
        this.numbers = patrolRapidNumbers(rhythm);
        this.capacity = patrolRapidCapacity(level, rhythm);
        this.ammo = this.capacity;
        this.damage = patrolRapidDamage(spinDamage, rhythm);
    }

    aim(direction: RoadPoint, origin: RoadPoint, muzzleDistance: number) {
        const length = Math.hypot(direction.x, direction.y);
        if (!this.ammo || !Number.isFinite(length) || length === 0 || !Number.isFinite(origin.x) ||
            !Number.isFinite(origin.y) || !Number.isFinite(muzzleDistance) || muzzleDistance < 0) return false;
        this.direction = { x: direction.x / length, y: direction.y / length };
        this.muzzle = { x: origin.x + muzzleDistance * this.direction.x, y: origin.y + muzzleDistance * this.direction.y };
        if (!this.held && !this.singleShot) this.intervalLeft = this.numbers.firstShotDelaySeconds;
        this.singleShot = false;
        this.held = true;
        return true;
    }

    /** 轻点最多排一发，和连发共用剩余射击间隔、弹仓、碰撞和反馈。 */
    fireOnce(direction: RoadPoint, origin: RoadPoint, muzzleDistance: number) {
        if (this.held || this.singleShot) return false;
        const remaining = this.intervalLeft;
        if (!this.aim(direction, origin, muzzleDistance)) return false;
        this.held = false;
        this.singleShot = true;
        this.intervalLeft = Math.max(0, remaining);
        return true;
    }

    stop() { this.held = this.singleShot = false; this.intervalLeft = Math.max(0, this.intervalLeft); }

    get needsTargets() { return this.held || this.singleShot || this.projectiles.length > 0; }

    advance(realSeconds: number, traces: readonly EnemyRoadStep[]): PatrolCollision[] {
        this.elapsedSeconds += realSeconds;
        if (!this.ammo) {
            this.reloadRemaining = Math.max(0, this.reloadRemaining - realSeconds);
            if (this.reloadRemaining < 1e-9) { this.reloadRemaining = 0; this.ammo = this.capacity; }
        }
        this.intervalLeft -= realSeconds;
        let fired: RapidProjectile | undefined;
        if ((this.held || this.singleShot) && this.intervalLeft <= 1e-9) {
            fired = { index: this.shotsFired++, at: this.muzzle, direction: this.direction };
            this.projectiles.push(fired);
            this.ammo--;
            if (this.singleShot) this.intervalLeft = 0;
            this.singleShot = false;
            this.intervalLeft += 1 / this.numbers.shotsPerSecond;
            if (!this.ammo) { this.stop(); this.reloadRemaining = this.reloadSeconds; }
        }
        // 半速时两发之间是 7.5 个战斗步。连射保留不足一步的余量，停火不积攒弹数。
        if (!this.held) this.intervalLeft = Math.max(0, this.intervalLeft);
        const hits: PatrolCollision[] = [];
        const distance = spec.speed * realSeconds;
        for (let i = 0; i < this.projectiles.length;) {
            const bullet = this.projectiles[i], from = bullet.at;
            // 这一控制步末才扣弹，不能拿新发的小人与发射前的运动轨迹做碰撞。
            if (bullet === fired) { i++; continue; }
            const dx = bullet.direction.x * distance, dy = bullet.direction.y * distance;
            const to = { x: from.x + dx, y: from.y + dy };
            // 同一弹步只有普通/首领两个躯干高度，不逐怪为弹道创建临时对象。
            const ordinary = { from: { x: from.x, y: from.y + spec.ordinaryCenterHeight },
                to: { x: to.x, y: to.y + spec.ordinaryCenterHeight }, end: 1 };
            const boss = { from: { x: from.x, y: from.y + spec.bossCenterHeight },
                to: { x: to.x, y: to.y + spec.bossCenterHeight }, end: 1 };
            let first = Infinity, contact: EnemyRoadStep | undefined;
            for (const trace of traces) {
                if (trace.enemy.hp <= 0) continue;
                const isBoss = ENEMIES[trace.enemy.kind].boss;
                const point = contactTime(isBoss ? boss : ordinary, trace, isBoss ? spec.contact.boss : spec.contact.ordinary);
                if (point <= trace.end && (point < first || point === first && contact && trace.enemy.seq < contact.enemy.seq)) {
                    first = point;
                    contact = trace;
                }
            }
            if (contact) {
                contact.enemy.hp -= this.damage;
                hits.push({ enemy: { ...contact.enemy }, index: bullet.index, at: { x: from.x + dx * first, y: from.y + dy * first }, dx, dy });
            }
            if (contact || to.x < 0 || to.x > PATROL.spin.map.width || to.y < PATROL.spin.map.top || to.y > PATROL.spin.map.bottom) {
                this.projectiles.splice(i, 1);
            } else {
                bullet.at = to;
                i++;
            }
        }
        return hits;
    }
}
