import { BattleSimulation, CombatFeedback, Enemy, Shot } from '../game/BattleSimulation';
import { enemyPoint, type RoadPoint } from '../game/BattleRoad';
import { FEEDBACK, TOWER_IMPACT } from './config/FeedbackConfig';
import { ENEMIES, RULE } from '../game/GameConfig';
import { spiced } from '../game/ErnanSortie';
import { projectBattlePoint } from './BattleProjection';
import type { GameLayout } from './GameLayout';
interface PatrolHop { at: number; seconds: number; dx: number; dy: number; distance: number; lift: number; }
interface Defeat { enemy: Enemy; fatal: Shot | null; started: number | null; hop?: PatrolHop; }
interface BlastScatter { started: number; center: RoadPoint; foot: RoadPoint; lethal: boolean; }
const HERO_FACING = { RIGHT: { x: 1, y: 0 }, LEFT: { x: -1, y: 0 }, UP: { x: 0, y: -1 }, DOWN: { x: 0, y: 1 } } as const;
/** 加辣火星的表现秒数。只在现有弹体第一次到达时记录一次。 */
export const SPICED_TOWER_FLASH = .18;
/** 独立视觉时间线。死亡快照不进入 simulation.enemies；保留统一死亡位置供迟到弹道使用。 */
export class CombatPresentation {
    private battle: BattleSimulation | null = null;
    private clock = 0;
    private tailSeconds = 0;
    private defeatCue = false;
    get time() { return this.clock; }
    /** 逻辑结算后仅补完在途弹体，绝不改写 simulation.tick 或重新运行战斗。 */
    get presentationTick() { return this.battle ? this.battle.tick + this.tailSeconds / RULE.step : 0; }
    readonly shots = new Map<Shot, Extract<CombatFeedback, { type: 'shot' }>>();
    readonly deaths = new Map<number, Defeat>();
    private deathPositions = new Map<number, { x: number; y: number }>();
    private flashes = new Map<number, number>();
    private visibleOkraSlow = new Set<number>();
    private spiceFlashes = new Map<number, number>();
    private retired = new Set<number>();
    private patrolHits = new Map<number, { started: number; recoil: { dx: number; dy: number; pixels: number } | null }>();
    private heroHits = new Map<number, { started: number; dx: number; dy: number; pixels: number; delivery: boolean; electric: boolean; slam?: true }>();
    private kernels = new Map<number, { until: number; since: number; hot: boolean }>();
    readonly popcornBursts: { source: Enemy; hurt: Enemy[]; trigger?: Shot; start: number; next: number }[] = [];
    private starfruitHits = new Map<number, number>();
    private blastScatters = new Map<number, BlastScatter>();
    sync(battle: BattleSimulation | null, events: CombatFeedback[]) {
        if (battle !== this.battle || !battle) {
            this.battle = battle; this.shots.clear(); this.deaths.clear(); this.deathPositions.clear(); this.flashes.clear(); this.retired.clear();
            this.visibleOkraSlow.clear();
            this.spiceFlashes.clear();
            this.patrolHits.clear();
            this.heroHits.clear();
            this.starfruitHits.clear();
            this.kernels.clear();
            this.popcornBursts.length = 0;
            this.blastScatters.clear();
            this.tailSeconds = 0; this.defeatCue = false;
        }
        if (!battle) return;
        if (this.visibleOkraSlow.size) {
            const active = new Set(battle.enemies.filter(e => e.hp > 0 && e.slowTicks > 0).map(e => e.seq));
            for (const seq of this.visibleOkraSlow) if (!active.has(seq)) this.visibleOkraSlow.delete(seq);
        }
        for (const event of events) {
            if (event.type === 'patrolLanding') continue;
            if (event.type === 'gate') {
                this.deathPositions.set(event.enemy.seq, enemyPoint(event.enemy));
                this.flashes.delete(event.enemy.seq);
                if (!this.retired.has(event.enemy.seq)) this.deaths.set(event.enemy.seq, { enemy: event.enemy, fatal: null, started: this.clock });
            } else if (event.type === 'patrol') {
                if (event.type === 'patrol') {
                    const spec = FEEDBACK.patrolHit;
                    const boss = ENEMIES[event.enemy.kind].boss;
                    const pixels = boss ? spec.bossRecoil : spec.commonRecoil;
                    const angle = (event.enemy.seq % 8) * Math.PI / 4;
                    const vector = event.dx === 0 && event.dy === 0
                        ? { dx: Math.cos(angle), dy: Math.sin(angle) } : { dx: event.dx, dy: event.dy };
                    const recoil = battle.patrol?.spin ? { ...vector, pixels } : null;
                    this.patrolHits.set(event.enemy.seq, { started: this.clock, recoil });
                    if (recoil && event.enemy.hp <= 0) {
                        const death = FEEDBACK.patrolDeath;
                        const air = battle.patrol?.spin?.fastFlight ? death.fastAir : death;
                        this.deathPositions.set(event.enemy.seq, event.at);
                        this.deaths.set(event.enemy.seq, { enemy: event.enemy, fatal: null, started: null,
                            hop: { ...vector, at: this.clock, seconds: boss ? air.bossAirSeconds : air.airSeconds,
                                distance: boss ? death.bossDistance : death.distance, lift: boss ? death.bossLift : death.lift } });
                        this.flashes.delete(event.enemy.seq);
                        continue;
                    }
                }
                this.immediateHit(event.enemy);
            } else if (event.type === "heroHit" || event.type === "zhizhuoWhirl" || event.type === "deliveryHit" || event.type === "zhaoHit" || event.type === "zhaoFall" ||
                event.type === "ernanHit" || event.type === "zhaiyiHit" || event.type === "zhaiyiAura" || event.type === "erbaiHit" || event.type === "xuchaoHit" || event.type === "longlongHit" || event.type === "zhouboHit" || event.type === "mingboHit" || event.type === "erjieHit" || event.type === "maguochengHit" ||
                event.type === "sibeierHit" || event.type === "caodazhuangHit" || event.type === "handaHit" || event.type === "mengzhaoyiHit" || event.type === "laotanerHit") {
                for (const enemy of event.hurt) {
                    if (this.retired.has(enemy.seq)) continue;
                    if (event.type === "xuchaoHit" && event.swallowed) {
                        this.deathPositions.set(enemy.seq, event.at);
                        this.retired.add(enemy.seq);
                        this.flashes.delete(enemy.seq);
                        continue;
                    }
                    const point = enemyPoint(enemy);
                    let dx = point.x - event.at.x, dy = point.y - event.at.y;
                    if (event.type === "laotanerHit" || Math.hypot(dx, dy) < 1)
                        ({ x: dx, y: dy } = "direction" in event ? HERO_FACING[event.direction] : HERO_FACING.UP);
                    const spec = FEEDBACK.heroRecoil, boss = ENEMIES[enemy.kind].boss;
                    const distance = boss ? spec.bossPixels : spec.commonPixels;
                    const slam = !boss && event.type === "maguochengHit" && event.slam && event.expanded;
                    this.heroHits.set(enemy.seq, { started: this.clock, dx, dy,
                        pixels: distance * (event.type === "zhaiyiAura" ? spec.auraShare : slam ? 1.55 : 1),
                        ...(slam ? { slam: true } : {}), delivery: event.type === "deliveryHit",
                        electric: event.type === "heroHit" && event.electric === true });
                    this.immediateHit(enemy);
                }
            } else if (event.type === "blast") {
                for (const enemy of event.hurt) {
                    if (this.retired.has(enemy.seq)) continue;
                    this.immediateHit(enemy);
                    if (!ENEMIES[enemy.kind].boss) this.blastScatters.set(enemy.seq, {
                        started: this.clock, center: event.at, foot: enemyPoint(enemy), lethal: enemy.hp <= 0
                    });
                }
            } else if (event.type === "popcornBurst") {
                // 追帧时同帧可能有几发，等实际引爆的那一发接触。非塔击致死直接开始。
                const { source, hurt } = event;
                let trigger: Shot | undefined;
                for (const shot of this.shots.values()) {
                    if (shot.hurt.some(e => e.seq === source.seq && e.popcorn?.until === source.popcorn?.until &&
                        e.hp === source.hp && e.popcorn?.hits === source.popcorn?.hits)) trigger = shot.shot;
                }
                this.popcornBursts.push({ source, hurt, trigger, start: this.clock, next: 0 });
                for (const enemy of hurt) if (enemy.hp <= 0 && !this.retired.has(enemy.seq)) {
                    this.deathPositions.set(enemy.seq, enemyPoint(enemy));
                    this.deaths.set(enemy.seq, { enemy, fatal: null, started: null });
                }
            } else if (event.type === "starfruitPulse") {
                for (const enemy of event.hurt) {
                    if (this.retired.has(enemy.seq)) continue;
                    this.immediateHit(enemy);
                    this.starfruitHits.set(enemy.seq, this.clock);
                    this.flashes.set(enemy.seq, this.clock + FEEDBACK.flashSeconds);
                }
            } else if (event.type === "bowling" || event.type === "groupShare" || event.type === "poison" || event.type === "zhouboBurn") {
                event.hurt.forEach(enemy => this.immediateHit(enemy));
            } else if (event.type === 'shot') {
                this.shots.set(event.shot, event);
                for (const enemy of event.hurt) if (enemy.hp <= 0 && !this.retired.has(enemy.seq)) {
                    this.deathPositions.set(enemy.seq, enemyPoint(enemy));
                    if (!this.deaths.has(enemy.seq)) this.deaths.set(enemy.seq, { enemy, fatal: event.shot, started: null });
                }
            }
        }
        for (const [seq, mark] of this.kernels) {
            if (battle.enemies.some(e => e.seq === seq && e.popcorn?.until === mark.until)) continue;
            if (!this.popcornBursts.some(b => b.trigger && b.source.seq === seq && b.source.popcorn?.until === mark.until))
                this.kernels.delete(seq);
        }
    }
    private immediateHit(enemy: Enemy) {
        if (enemy.hp > 0) {
            this.flashes.set(enemy.seq, this.clock + FEEDBACK.flashSeconds);
            return;
        }
        if (this.deaths.get(enemy.seq)?.hop) return;
        const death: Defeat = { enemy, fatal: null, started: null };
        this.deathPositions.set(enemy.seq, enemyPoint(enemy));
        this.deaths.set(enemy.seq, death);
        this.flashes.delete(enemy.seq);
        this.startDefeat(death);
    }
    advance(delta: number) {
        this.clock += delta;
        if (this.battle?.outcome) this.tailSeconds += delta;
        for (const [seq, end] of this.flashes) if (end <= this.clock) this.flashes.delete(seq);
        for (const [seq, start] of this.spiceFlashes)
            if (this.clock - start >= SPICED_TOWER_FLASH) this.spiceFlashes.delete(seq);
        for (const [seq, hit] of this.patrolHits) {
            const spec = FEEDBACK.patrolHit;
            if (this.clock - hit.started >= (hit.recoil ? Math.max(spec.seconds, spec.recoilSeconds) : spec.seconds)) this.patrolHits.delete(seq);
        }
        for (const [seq, hit] of this.heroHits)
            if (this.clock - hit.started >= Math.max(FEEDBACK.heroRecoil.seconds, hit.electric ? FEEDBACK.electricImpactSeconds : 0)) this.heroHits.delete(seq);
        const starfruit = TOWER_IMPACT.STARFRUIT;
        for (const [seq, start] of this.starfruitHits)
            if (this.clock - start >= starfruit.frameCount / starfruit.fps) this.starfruitHits.delete(seq);
        const spec = FEEDBACK.popcorn;
        for (let i = this.popcornBursts.length - 1; i >= 0; i--) {
            const burst = this.popcornBursts[i];
            if (burst.trigger) continue;
            const flight = this.clock - burst.start - spec.swell - spec.bloom;
            while (burst.next < burst.hurt.length && flight >= spec.flight + burst.next * spec.stagger) {
                const enemy = burst.hurt[burst.next++];
                if (this.retired.has(enemy.seq) || (enemy.hp > 0 && this.deaths.has(enemy.seq))) continue;
                this.immediateHit(enemy);
                this.starfruitHits.set(enemy.seq, this.clock);
                this.flashes.set(enemy.seq, this.clock + FEEDBACK.flashSeconds);
            }
            if (flight >= 0 && burst.next === burst.hurt.length) this.popcornBursts.splice(i, 1);
        }
        const blast = FEEDBACK.blastScatter;
        for (const [seq, hit] of this.blastScatters) {
            if (this.clock - hit.started < blast.airSeconds + blast.settleSeconds) continue;
            this.blastScatters.delete(seq);
            if (hit.lethal) {
                this.deaths.delete(seq); this.flashes.delete(seq); this.retired.add(seq);
            }
        }
        for (const [seq, death] of this.deaths) {
            if (death.hop && death.started === null && this.clock >= death.hop.at + death.hop.seconds)
                this.startDefeat(death, death.hop.at + death.hop.seconds);
            const spec = death.hop ? FEEDBACK.patrolDeath : FEEDBACK.death;
            const duration = spec.squashSeconds + spec.holdSeconds + spec.fadeSeconds;
            if (death.started !== null && this.clock - death.started >= duration) {
                this.deaths.delete(seq); this.flashes.delete(seq); this.retired.add(seq);
            }
        }
    }
    get hasPatrolImpact() {
        if (this.patrolHits.size) return true;
        for (const death of this.deaths.values()) if (death.hop) return true;
        return false;
    }
    starfruitImpactAge(seq: number) {
        const started = this.starfruitHits.get(seq);
        return started === undefined ? undefined : this.clock - started;
    }
    patrolImpactAge(seq: number) {
        const hit = this.patrolHits.get(seq);
        if (!hit) return undefined;
        const age = this.clock - hit.started;
        return age < FEEDBACK.patrolHit.seconds ? age : undefined;
    }
    heroImpact(seq: number, verticalScale: number): { age: number; x: number; y: number; delivery: boolean; electric?: true } | undefined {
        const hit = this.heroHits.get(seq);
        if (!hit) return undefined;
        const age = this.clock - hit.started, spec = FEEDBACK.heroRecoil;
        const y = hit.dy * verticalScale, distance = Math.hypot(hit.dx, y);
        const strength = age < spec.peakSeconds ? Math.sin(age / spec.peakSeconds * Math.PI / 2)
            : Math.max(0, (spec.seconds - age) / (spec.seconds - spec.peakSeconds)) ** 2;
        const scale = distance > 0 ? strength * hit.pixels / distance : 0;
        // 沿用黄色命中反馈；普通怪坐摔受击时额外抬起再落回原足点。
        const lift = hit.slam ? Math.sin(Math.PI * Math.min(1, age / spec.seconds)) * 20 : 0;
        const impact = { age, x: hit.dx * scale, y: y * scale - lift, delivery: hit.delivery };
        return hit.electric ? { ...impact, electric: true } : impact;
    }
    patrolRecoil(seq: number, verticalScale: number) {
        const hop = this.deaths.get(seq)?.hop;
        if (hop) {
            const t = Math.min(1, (this.clock - hop.at) / hop.seconds);
            const y = hop.dy * verticalScale;
            const distance = t * t * (3 - 2 * t) * hop.distance / Math.hypot(hop.dx, y);
            return { x: hop.dx * distance, y: y * distance };
        }
        const hit = this.patrolHits.get(seq), spec = FEEDBACK.patrolHit;
        if (!hit?.recoil) return undefined;
        const age = this.clock - hit.started;
        if (age >= spec.recoilSeconds) return undefined;
        const { dx, dy, pixels } = hit.recoil;
        const y = dy * verticalScale, length = Math.hypot(dx, y);
        const strength = age < spec.recoilPeak ? Math.sin(age / spec.recoilPeak * Math.PI / 2)
            : (1 - (age - spec.recoilPeak) / (spec.recoilSeconds - spec.recoilPeak)) ** 2;
        const scale = strength * pixels / length;
        return { x: dx * scale, y: y * scale };
    }
    patrolAir(seq: number) {
        const hop = this.deaths.get(seq)?.hop;
        if (!hop) return undefined;
        const t = (this.clock - hop.at) / hop.seconds;
        if (t >= 1) return undefined;
        return { lift: hop.lift * Math.sin(t * Math.PI),
            degrees: (hop.dx < 0 ? -1 : 1) * 360 * t * FEEDBACK.patrolDeath.turns };
    }
    blastScatter(seq: number, layout: GameLayout) {
        const hit = this.blastScatters.get(seq);
        if (!hit) return undefined;
        const spec = FEEDBACK.blastScatter, age = this.clock - hit.started;
        const flight = Math.min(1, age / spec.airSeconds);
        const settle = Math.max(0, (age - spec.airSeconds) / spec.settleSeconds);
        const center = projectBattlePoint(layout, hit.center), foot = projectBattlePoint(layout, hit.foot);
        let dx = foot.x - center.x, dy = foot.y - center.y, length = Math.hypot(dx, dy);
        if (length < 1) {
            const angle = (seq % 8) * Math.PI / 4;
            dx = Math.cos(angle); dy = Math.sin(angle); length = 1;
        }
        const reach = spec.distance * (1 - (1 - flight) ** 2) * (hit.lethal ? 1 : 1 - settle ** 2 * (3 - 2 * settle));
        return { x: dx / length * reach, y: dy / length * reach,
            air: flight < 1 ? { lift: 4 * flight * (1 - flight) * spec.lift,
                degrees: dx / length * Math.sin(flight * Math.PI) * spec.tilt } : undefined };
    }
    /** 死亡帧固定于快照；只压缩脚底以上的高度并淡出，等待致死弹体时仍保持完整身形。 */
    deathPose(seq: number): { scaleY: number; alpha: number } | undefined {
        const death = this.deaths.get(seq);
        if (!death || death.started === null) return undefined;
        const scatter = this.blastScatters.get(seq);
        if (scatter?.lethal) {
            const spec = FEEDBACK.blastScatter;
            const fade = Math.max(0, (this.clock - scatter.started - spec.airSeconds) / spec.settleSeconds);
            return { scaleY: 1 - .32 * fade, alpha: 1 - fade };
        }
        const spec = death.hop ? FEEDBACK.patrolDeath : FEEDBACK.death, age = this.clock - death.started;
        const t = Math.min(1, age / spec.squashSeconds);
        return { scaleY: 1 - (1 - spec.scaleY) * (1 - (1 - t) * (1 - t)),
            alpha: 1 - Math.max(0, Math.min(1, (age - spec.squashSeconds - spec.holdSeconds) / spec.fadeSeconds)) };
    }
    target(shot: Shot): { x: number; y: number } {
        const event = this.shots.get(shot);
        if (!event || shot.missed) return { x: shot.x, y: shot.y }; // 现有Shot单独预览仍使用其原始落点。
        const alive = this.battle?.enemies.find(e => e.seq === event.target);
        // 已结算的弹道仍飞到原位置，不能在回送期间跟住离地目标。
        if (alive && this.battle?.zhaoReturnProtected?.(alive)) return shot;
        return alive ? enemyPoint(alive) : this.deathPositions.get(event.target) || { x: shot.x, y: shot.y };
    }
    /** 视觉落点使用活体或致死前的姿态快照，旁支飞来的子弹不会瞄准被压扁的残影。 */
    targetEnemy(shot: Shot): Enemy | undefined {
        const event = this.shots.get(shot);
        if (!event || shot.missed) return undefined;
        return this.battle?.enemies.find(enemy => enemy.seq === event.target) ??
            this.deaths.get(event.target)?.enemy ?? event.hurt.find(enemy => enemy.seq === event.target);
    }
    impact(shot: Shot, contact?: number) {
        const event = this.shots.get(shot);
        if (!event) return;
        this.revealOkraSlow(shot);
        this.revealPopcorn(shot, contact);
        for (const enemy of event.hurt) {
            if (contact !== undefined && enemy.seq !== contact || this.retired.has(enemy.seq)) continue;
            const death = this.deaths.get(enemy.seq);
            if (death && death.started !== null) continue;
            const alive = this.battle?.enemies.find(e => e.seq === enemy.seq);
            if ((alive && !this.battle?.zhaoReturnProtected?.(alive)) || this.deaths.has(enemy.seq)) {
                this.flashes.set(enemy.seq, this.clock + FEEDBACK.flashSeconds);
                if (spiced(enemy, shot.tick)) this.spiceFlashes.set(enemy.seq, this.clock);
            }
            if (death?.fatal === shot) this.startDefeat(death);
        }
    }
    flashing(seq: number) { return this.flashes.has(seq) || this.patrolImpactAge(seq) !== undefined; }
    okraSlowed(seq: number) { return this.visibleOkraSlow.has(seq); }
    spiceFlashAge(seq: number) {
        const start = this.spiceFlashes.get(seq);
        return start === undefined ? undefined : this.clock - start;
    }
    hitShake(seq: number) {
        const patrolAge = this.patrolImpactAge(seq);
        if (patrolAge !== undefined && patrolAge < FEEDBACK.patrolHit.shakeSeconds) {
            const spec = FEEDBACK.patrolHit, t = patrolAge / spec.shakeSeconds;
            return spec.pixels * (1 - t) * Math.cos(t * Math.PI * 2 * spec.cycles);
        }
        if (this.heroHits.has(seq)) return 0;
        const end = this.flashes.get(seq);
        if (end === undefined) return 0;
        const spec = FEEDBACK.hitShake, age = this.clock - (end - FEEDBACK.flashSeconds);
        const t = Math.max(0, Math.min(1, age / spec.seconds));
        return spec.pixels * (1 - t) * (1 - t) * Math.cos(t * Math.PI * 2 * spec.cycles);
    }
    /** 超出原弹道装饰上限时直接开始死亡过渡，不伪造红闪，也不留下等不到致死弹体的快照。 */
    discard(shot: Shot) {
        for (const death of this.deaths.values()) if (death.fatal === shot && death.started === null) this.startDefeat(death);
        this.revealOkraSlow(shot);
        this.revealPopcorn(shot);
        this.shots.delete(shot);
    }
    private revealPopcorn(shot: Shot, contact?: number) {
        for (const burst of this.popcornBursts) {
            if (burst.trigger !== shot || contact !== undefined && contact !== burst.source.seq) continue;
            if (this.kernels.get(burst.source.seq)?.until === burst.source.popcorn?.until) this.kernels.delete(burst.source.seq);
            burst.trigger = undefined;
            burst.start = this.clock;
            const live = this.battle?.enemies.find(e => e.seq === burst.source.seq);
            if (live) burst.source = { ...live };
        }
        for (const e of this.shots.get(shot)?.hurt ?? []) {
            if (!e.popcorn || contact !== undefined && contact !== e.seq) continue;
            const { until, hits } = e.popcorn;
            if (!this.battle?.enemies.some(other => other.seq === e.seq && other.popcorn?.until === until)) continue;
            const mark = this.kernels.get(e.seq);
            if (mark?.until === until) mark.hot ||= hits > 0;
            else this.kernels.set(e.seq, { until, since: this.clock, hot: hits > 0 });
        }
    }
    popcornMark(enemy: Enemy) {
        const mark = this.kernels.get(enemy.seq);
        if (mark) return { age: this.clock - mark.since, hot: mark.hot };
    }
    /** 秋葵弹抵达后标记实际减速目标。弹道被表现上限省略时仍显示生效的状态。 */
    private revealOkraSlow(shot: Shot) {
        const targets = this.shots.get(shot)?.slowed;
        if (!targets || !this.battle) return;
        for (const enemy of this.battle.enemies)
            if (enemy.hp > 0 && enemy.slowTicks > 0 && targets.includes(enemy.seq)) this.visibleOkraSlow.add(enemy.seq);
    }
    private startDefeat(death: { started: number | null }, at = this.clock) {
        death.started = at;
        this.defeatCue = true;
    }
    /** 同一渲染帧内的多杀合成一次播放请求；暂停消耗请求，不堆积待播声音。 */
    takeDefeatCue() {
        const cue = this.defeatCue;
        this.defeatCue = false;
        return cue;
    }
}
