import { GameState, isElder, isWorkingAdult, Person, Tower } from "../game/GameState";
import { SeededRandom } from "../game/SeededRandom";
import { RULE } from "../game/GameConfig";
import { distance, GroundPoint, MOTION, VillageNavigation, VILLAGE_STOPS, WEDDING } from "./VillageScene";
import { VisibleResidents } from "./VisibleResidents";
import { FACTORY_YARD, VILLAGE_GATE } from "./config/VillageSceneConfig";
import { villagerModel, walkDirection, WalkDirection } from "./VillagerAppearance";

interface Visit { at: GroundPoint; seconds: number; insideTower: boolean; insideFactory?: boolean; }
export { walkDirection, WalkDirection } from "./VillagerAppearance";
export interface VillagerPose extends GroundPoint {
    id: string; direction: WalkDirection; walking: boolean; insideTower: boolean; insideFactory: boolean; clip: string; animated: boolean; elapsed: number;
    heartElapsed: number | null;
    walkingToWork: boolean;
    /** 纯视觉累计路程；逐寻路段累计，停止、调岗和换屏都不重置，不写入存档。 */
    walkDistance: number;

}
interface MovingPerson extends VillagerPose {
    signature: string; destination: Visit; routine: Visit; wedding: boolean; route: GroundPoint[]; remaining: number; person: Person;
}
interface Wedding { family: string; partners: string[]; elapsed: number | null; }

/** 自主行为只描述画面：不写 GameState、不消费业务随机数、不因走路增减生产/伤害。 */
export class VillagerMotion {
    private people = new Map<string, MovingPerson>();
    private run: number | null = null;
    private knownFamilies = new Set<string>();
    private weddings: Wedding[] = [];
    private wedding: Wedding | null = null;
    private campSlots = new Map<string, number>();
    private waitingSlots = new Map<string, number>();
    private waitingOpen: number[] = [];
    private strollRandom = new SeededRandom(0);
    private night = false;
    private patrolNight = false;
    private doorwayDelay = 0;
    private selection = new VisibleResidents();
    visiblePeople: readonly Person[] = [];
    constructor(public navigation = new VillageNavigation(), private stops = VILLAGE_STOPS) {}
    /** 只迁移显示坐标和路线，保留日程游标、驻足/动画计时、营火席位与已播放的成家记录。 */
    relayout(navigation: VillageNavigation, stops: typeof VILLAGE_STOPS, project: (p: GroundPoint) => GroundPoint) {
        const positions = new Map<GroundPoint, GroundPoint>();
        for (const key of Object.keys(this.stops) as (keyof typeof VILLAGE_STOPS)[]) {
            this.stops[key].forEach((p, i) => positions.set(p, stops[key][i]));
        }
        const visits = new Set<Visit>();
        for (const m of this.people.values()) { visits.add(m.destination); visits.add(m.routine); }
        for (const v of visits) {
            const at = positions.get(v.at) ?? project(v.at);
            v.at = navigation.walkable(at) ? at : navigation.relocate(at);
        }
        this.navigation = navigation; this.stops = stops;
        for (const m of this.people.values()) {
            const goal = m.destination.at, at = m.walking ? navigation.relocate(project(m)) : goal;
            m.x = at.x; m.y = at.y;
            m.route = m.walking ? navigation.route(m, goal) : [];
        }
    }
    get count() { return this.people.size; }
    get(id: string): Readonly<VillagerPose> { const p = this.people.get(id); if (!p) throw new Error(`未同步村民表现：${id}`); return p; }
    /** 中央门洞是城墙唯一通路。只为近门且目的地在城墙另一侧的行人开门。 */
    crossingGate(gateY: number) {
        for (const m of this.people.values()) {
            if (m.walking && Math.abs(m.x - VILLAGE_GATE.x) <= MOTION.gateApproachWidth &&
                Math.abs(m.y - gateY) <= MOTION.gateApproachDepth &&
                (m.y - gateY) * (m.destination.at.y - gateY) <= 0) return true;
        }
        return false;
    }
    sync(state: GameState, towers: Tower[], focus?: string) {
        const newRun = this.run !== state.run;
        if (newRun) {
            this.people.clear(); this.campSlots.clear(); this.waitingSlots.clear();
            this.run = state.run; this.weddings = []; this.wedding = null; this.doorwayDelay = 0;
            this.strollRandom = new SeededRandom(state.rng.world);
        }
        const returning = state.phase === "DAWN" || this.night && state.phase === "DAY";
        this.night = state.phase === "NIGHT";
        const arriveImmediately = this.night || returning;
        this.patrolNight = this.night && state.night?.patrolSpin === true;
        // 只有白天原本已经露面的成人，才需要画出入厂过程。读档、清晨和名单外入职直接在厂内。
        const entering = arriveImmediately ? [] : state.people.filter(p => {
            const pose = this.people.get(p.id);
            return p.job === "SEWING" && isWorkingAdult(p) && pose && !pose.insideFactory && !pose.insideTower &&
                pose.clip !== "villager_baby_idle" && pose.clip !== "villager_elder_rock";
        }).map(p => p.id);
        this.visiblePeople = this.selection.select(state, towers, entering, focus);
        const present = new Set(this.visiblePeople.map(p => p.id));
        for (const id of this.people.keys()) if (!present.has(id)) this.people.delete(id);
        // 成家由已提交的村庄进度决定。只有双方都在外面待工时才排队播放地图演出。
        const families = new Set(state.families.map(f => f.id));
        const outdoors = new Set(this.visiblePeople.filter(p => isWorkingAdult(p) && p.job === "WAITING").map(p => p.id));
        const canCelebrate = (partners: readonly string[]) => state.phase === "DAY" && partners.every(id => outdoors.has(id));
        this.weddings = this.weddings.filter(w => families.has(w.family) && canCelebrate(w.partners));
        if (!newRun) for (const f of state.families) {
            if (!this.knownFamilies.has(f.id) && canCelebrate(f.partners))
                this.weddings.push({ family: f.id, partners: f.partners.slice(), elapsed: null });
        }
        this.knownFamilies = families;
        for (const id of this.campSlots.keys()) if (!present.has(id)) this.campSlots.delete(id);
        const sorted = this.visiblePeople.slice().sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
        for (const p of sorted) if (!this.campSlots.has(p.id)) {
            const used = new Set(this.campSlots.values()), slot = this.stops.rest.findIndex((_, i) => !used.has(i));
            if (slot < 0) throw new Error("村中休息站点少于在村人数");
            this.campSlots.set(p.id, slot);
        }
        const camp = this.patrolNight ? this.stops.nightRest : this.stops.rest;
        if (!this.night) this.placeWaitingResidents(sorted);
        for (const p of sorted) {
            const slot = this.campSlots.get(p.id)!, tower = this.night ? towers.findIndex(t => t.operator === p.id) : -1;
            const signature = `${this.night}:${this.patrolNight}:${p.adult}:${isElder(p)}:${p.appearance}:${p.job}:${tower}:${slot}`;
            const waitingPoint = !this.night && isWorkingAdult(p) && p.job === "WAITING"
                ? this.stops.waiting[this.waitingSlots.get(p.id)!] : undefined;
            let m = this.people.get(p.id);
            const changed = !m || m.signature !== signature || (waitingPoint && m.routine.at !== waitingPoint);
            if (changed) {
                const routine = this.itinerary(p, tower);
                if (!m) {
                    const home = waitingPoint && !newRun && !returning ? this.navigation.relocate(this.stops.residenceDoor[0])
                        : !p.adult ? camp[slot] : this.stops.homes[slot];
                    m = { ...home, id: p.id, direction: "DOWN", walking: false, insideTower: false, insideFactory: false, clip: "", animated: false, elapsed: 0, heartElapsed: null, walkingToWork: false, walkDistance: 0, signature, destination: routine, routine, wedding: false, route: [], remaining: 0, person: p };
                    this.people.set(p.id, m);
                }
                m.person = p;
                m.signature = signature;
                m.routine = routine;
                if (!m.wedding) {
                    const grewAtDawn = returning && p.adult && m.clip === "villager_baby_idle";
                    this.setDestination(m, routine, arriveImmediately && !grewAtDawn);
                }
            } else m.person = p;
        }
        if (this.wedding && (!families.has(this.wedding.family) || !canCelebrate(this.wedding.partners)))
            this.endWedding(arriveImmediately);
        this.startWedding();
    }
    private placeWaitingResidents(people: readonly Person[]) {
        const waiting = people.filter(p => isWorkingAdult(p) && p.job === "WAITING");
        const claimed = new Set(waiting.map(p => p.id));
        const reserved = [...this.stops.residenceDoor, ...this.stops.factoryDoor, ...this.stops.wedding];
        for (const p of people) if (!claimed.has(p.id)) {
            const slot = this.campSlots.get(p.id)!;
            reserved.push(this.stops.rest[slot]);
            if (isWorkingAdult(p)) reserved.push(this.stops.homes[slot]);
        }
        const open = this.stops.waiting.map((at, i) => ({ at, i })).filter(({ at }) =>
            this.navigation.walkable(at) && reserved.every(point => distance(point, at) >= MOTION.waitingClearance)).map(({ i }) => i);
        this.waitingOpen = open.slice();
        const old = this.waitingSlots, next = new Map<string, number>();
        for (const p of waiting) {
            const index = old.get(p.id);
            const slot = index === undefined ? -1 : open.indexOf(index);
            if (slot >= 0) next.set(p.id, open.splice(slot, 1)[0]);
        }
        for (const p of waiting) if (!next.has(p.id)) {
            const index = open.shift();
            if (index === undefined) throw new Error("村中待命站位不足");
            next.set(p.id, index);
        }
        this.waitingSlots = next;
    }
    /** 白天日常从当前足底寻路。昼夜切换和夜间换防直接进入目标站位。 */
    private setDestination(m: MovingPerson, visit: Visit, arriveImmediately = false) {
        m.destination = visit;
        const { at, seconds } = visit;
        if (arriveImmediately || !m.person.adult || isElder(m.person)) { m.x = at.x; m.y = at.y; }
        const walking = distance(m, at) > .01;
        m.route = walking ? this.navigation.route(m, at) : [];
        m.remaining = walking ? 0 : seconds;
        this.chooseAction(m, walking);
    }
    private startWedding() {
        if (this.wedding || !this.weddings.length) return;
        if (!this.weddings[0].partners.every(id => this.people.has(id))) return;
        const w = this.weddings.shift()!; this.wedding = w;
        w.partners.forEach((id, i) => {
            const m = this.people.get(id)!; m.wedding = true; m.heartElapsed = null;
            this.setDestination(m, { at: this.stops.wedding[i], seconds: Infinity, insideTower: false });
        });
    }
    private endWedding(arriveImmediately = false) {
        if (!this.wedding) return;
        for (const id of this.wedding.partners) {
            const m = this.people.get(id); if (!m) continue;
            m.wedding = false; m.heartElapsed = null;
            this.setDestination(m, m.routine, arriveImmediately);
        }
        this.wedding = null;
    }
    private itinerary(p: Person, tower: number): Visit {
        const visit = (at: GroundPoint, seconds: number): Visit => ({ at, seconds, insideTower: false });
        const camp = (this.patrolNight ? this.stops.nightRest : this.stops.rest)[this.campSlots.get(p.id)!];
        if (isElder(p) || !p.adult) return visit(camp, Infinity);
        if (this.night) return { ...visit(tower >= 0 ? this.stops.towers[tower] : camp, Infinity), insideTower: tower >= 0 };
        if (p.job === "SEWING") return { ...visit(this.stops.factoryDoor[0], Infinity), insideFactory: true };
        return visit(this.stops.waiting[this.waitingSlots.get(p.id)!], this.waitingRest());
    }
    private waitingRest() {
        return MOTION.waitingRest.minimum + this.strollRandom.next() / 0x100000000 * MOTION.waitingRest.spread;
    }
    private continueStroll(m: MovingPerson) {
        const taken = new Set(this.waitingSlots.values());
        const available = this.waitingOpen.filter(slot => !taken.has(slot));
        if (!available.length) { m.remaining = this.waitingRest(); return; }
        const slot = available[this.strollRandom.range(available.length)];
        this.waitingSlots.set(m.id, slot);
        m.routine = { at: this.stops.waiting[slot], seconds: this.waitingRest(), insideTower: false };
        this.setDestination(m, m.routine);
    }
    private chooseAction(m: MovingPerson, walking: boolean, arrived = !walking) {
        const p = m.person;
        const model = villagerModel(p);
        const clip = model === "baby" ? "villager_baby_idle" : model === "elder" ? "villager_elder_rock" : `villager_${model}_walk`;
        const animated = walking || model === "baby" || model === "elder";
        if (m.clip !== clip || m.animated !== animated) m.elapsed = 0;
        m.clip = clip; m.animated = animated; m.walking = walking;
        m.walkingToWork = walking && m.destination.insideFactory === true;
        if (!walking && !this.night && !m.wedding && isWorkingAdult(p) && p.job === "WAITING")
            m.direction = "DOWN";
        // 夜间驻塔到达后视为进入塔内；仍保留位置与日程，调任/天亮会自然重新显示。
        m.insideTower = arrived && m.destination.insideTower;
        m.insideFactory = arrived && m.destination.insideFactory === true;
    }
    /** 暂停时保持动作。进厂时要求重选演员，让空位补上下一位待工村民。 */
    update(delta: number): boolean {
        const dt = Math.min(RULE.frameCap * RULE.battleSpeed, Math.max(0, delta));
        if (!dt) return false;
        this.doorwayDelay = Math.max(0, this.doorwayDelay - dt);
        let enteredFactory = false;
        for (const m of this.people.values()) {
            if (m.insideFactory) { enteredFactory = true; continue; }
            if (m.animated) m.elapsed += dt;
            if (!m.walking) {
                m.remaining -= dt;
                if (m.remaining <= 0 && !this.night && !m.wedding && isWorkingAdult(m.person) && m.person.job === "WAITING")
                    this.continueStroll(m);
                continue;
            }
            let travel = MOTION.adultSpeed * dt;
            while (m.route.length && travel > 0) {
                const next = m.route[0], d = distance(m, next), dx = next.x - m.x, dy = next.y - m.y;
                if (m.route.length === 1 && m.destination.insideFactory && d <= travel) {
                    if (this.doorwayDelay > 0) break;
                    this.doorwayDelay = FACTORY_YARD.doorwayGap;
                }
                m.walkDistance += Math.min(d, travel);
                if (d > .01) m.direction = walkDirection(dx, dy, m.direction);
                if (d <= travel) { m.x = next.x; m.y = next.y; travel -= d; m.route.shift(); }
                else { m.x += dx / d * travel; m.y += (next.y - m.y) / d * travel; travel = 0; }
            }
            if (!m.route.length) {
                m.remaining = m.destination.seconds; this.chooseAction(m, false);
                enteredFactory ||= m.insideFactory;
            }
        }
        const w = this.wedding;
        if (w && w.partners.every(id => !this.people.get(id)!.walking)) {
            w.elapsed = w.elapsed === null ? 0 : w.elapsed + dt;
            if (w.elapsed >= WEDDING.heartSeconds) { this.endWedding(); this.startWedding(); return true; }
            else w.partners.forEach((id, i) => {
                const m = this.people.get(id)!; m.heartElapsed = w.elapsed; m.direction = i === 0 ? "RIGHT" : "LEFT";
            });
        }
        return enteredFactory;
    }
}
