import { GameState, isWorkingAdult, Person, Tower } from "../game/GameState";


export const RESIDENT_DISPLAY = {
    // 保留共用演员池大小，孩子、退休老人和驻塔站位仍使用这个容量。
    limit: 20,
    // 村庄地图同时露面的未退休成年人上限。进厂途中也计入，儿童和老人另算。
    outdoorAdults: 5
} as const;

/** 稳定选取地图演员，不复制或改写村民数据。 */
export class VisibleResidents {
    private run: number | null = null;
    private village: string[] = [];
    private villageAdults: string[] = [];
    private battle: string[] = [];

    select(state: GameState, towers: Tower[], workers: readonly string[], focus?: string, backHome?: string): Person[] {
        if (this.run !== state.run) { this.village = []; this.villageAdults = []; this.battle = []; this.run = state.run; }
        const night = state.phase === "NIGHT", previous = night ? this.battle : this.village;
        const byId = new Map(state.people.map(p => [p.id, p]));
        const operators = new Set(night ? towers.map(t => t.operator) : []);
        const target = byId.get(focus);
        const focused = target && (night || !isWorkingAdult(target)) ? [target.id] : [];
        // 清晨长大的孩子排在原本已在场的成年人之后，避免挤掉一名还在待工的村民。
        const priority = [...workers, ...focused, ...operators, ...(night ? previous : this.villageAdults), ...byId.keys()];
        const chosen = new Set<string>(), dependents = new Set<string>();
        let adults = 0;
        for (const id of priority) {
            const person = byId.get(id);
            if (!person || chosen.has(id)) continue;
            if (!isWorkingAdult(person)) { dependents.add(id); continue; }
            if (id === backHome) continue;
            if (!night && person.job === "SEWING" && !workers.includes(id)) continue;
            if (!operators.has(id)) {
                if (adults >= RESIDENT_DISPLAY.outdoorAdults) continue;
                adults++;
            }
            chosen.add(id);
        }
        if (!night) this.villageAdults = [...chosen];
        for (const id of [...focused, ...previous, ...dependents]) {
            if (chosen.size >= RESIDENT_DISPLAY.limit) break;
            if (dependents.has(id)) chosen.add(id);
        }
        // 保留已有演员的池顺序，避免无关状态刷新导致人物交换节点、点击目标变化。
        const selected = [...previous.filter(id => chosen.delete(id)), ...chosen];
        if (night) this.battle = selected;
        else this.village = selected;
        return selected.map(id => byId.get(id)!);
    }
}
