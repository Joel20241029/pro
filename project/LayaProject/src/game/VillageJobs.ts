import { GameState, isAvailableAdult, Job } from "./GameState";
import { factoryContribution, sewingSlots } from "./Growth";
import { person } from "./VillageQueries";
import { requireRule } from "./VillageStateOps";
export const JOB_NAMES: Record<Job, string> = { WAITING: "待安排", SEWING: "电子厂" };
/** 只补空岗，已有安排优先；同等效率沿用在村顺序。驻塔是独立的夜间岗位。 */
export function autoAssignJobs(s: GameState) {
    for (const p of s.people)
        if (p.job === "SEWING" && !isAvailableAdult(s, p)) p.job = "WAITING";
    const free = sewingSlots(s.factory.level) - s.people.filter(p => p.job === "SEWING").length - (s.factory.heldVacancies ?? 0);
    if (free <= 0) return;
    const candidates = s.people.filter(p => isAvailableAdult(s, p) && p.job === "WAITING");
    candidates.sort((a, b) => factoryContribution(s, b) - factoryContribution(s, a));
    for (const p of candidates.slice(0, free)) p.job = "SEWING";
}
/** 已建塔有成年村民就补满；沿用在村顺序与塔位顺序，不换已有驻守、不占白天岗位、不消耗随机数。 */
export function autoAssignOperators(s: GameState) {
    const assigned = new Set(s.towers.map(t => t.operator).filter(id => id !== null));
    const available = s.people.filter(p => isAvailableAdult(s, p) && !assigned.has(p.id) && p.id !== s.patrol.captain);
    for (const tower of s.towers)
        if (tower.kind && !tower.operator && !tower.heldVacant && available.length)
            tower.operator = available.shift()!.id;
}
/** 白天与清晨释放旧任队长，再用原有顺序补塔位。旧夜快照在结算前保留原岗位。 */
export function autoAssignNightDuties(s: GameState) {
    s.patrol.captain = null;
    autoAssignOperators(s);
}
/** 所有在村、未荣休的成年人都可以调整到这座塔。本塔现任单独在面板顶部展示。 */
export function replacementOperators(s: GameState, index: number) {
    const current = s.towers[index].operator;
    return s.people.filter(p => isAvailableAdult(s, p) && p.id !== current);
}
export function assignOperator(s: GameState, index: number, id: string | null) {
    const t = s.towers[index];
    requireRule(t && t.kind !== null, "此处尚未建塔");
    if (id === null) {
        requireRule(t.operator !== null, "此塔无人驻守");
        t.operator = null;
        t.heldVacant = true;
        return;
    }
    requireRule(typeof id === "string" && id.length > 0, "请选择驻守村民");
    requireRule(isAvailableAdult(s, person(s, id)), "驻塔需要在村、成年且未退休的村民");
    const previous = s.towers.find(tower => tower !== t && tower.operator === id);
    if (previous)
        previous.operator = t.operator;
    t.operator = id;
    delete t.heldVacant;
    if (s.night && !s.night.patrolUnstaffed) {
        // 旧夜换防沿用当时的队长补位。新村只安排塔手。
        if (s.patrol.captain === id) {
            const assigned = new Set(s.towers.map(tower => tower.operator));
            const reserve = s.people.find(candidate => isAvailableAdult(s, candidate) && !assigned.has(candidate.id));
            const staffed = s.towers.filter(tower => tower.operator !== null);
            const last = !reserve && staffed.length > 1 ? staffed.reverse().find(tower => tower.operator !== id) : undefined;
            s.patrol.captain = reserve?.id ?? last?.operator ?? null;
            if (last) last.operator = null;
        }
        autoAssignOperators(s);
    } else autoAssignNightDuties(s);
}
