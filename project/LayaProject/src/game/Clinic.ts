import { CLINIC } from "../config/ClinicConfig";
import type { GameState } from "./GameState";

export type Pulse = "low" | "hit" | "hot";
interface Patient { female: boolean; line: number; starts: number[]; shots: Pulse[] }
type ClinicPatient = Patient | { female: boolean; illness: typeof CLINIC.lines[number] };
export interface ClinicDay { date: string; issued: number; remaining: number; patient?: ClinicPatient }

/** 只清未用号和发号计数，跨日已接诊者已扣号。旧村无此字段，不补发历史场次。 */
export function clinicDay(s: GameState, date: string): ClinicDay {
    const old = s.clinic;
    if (old && old.date >= date) return old;
    const day: ClinicDay = { date, issued: 0, remaining: 0 };
    if (old?.patient) day.patient = old.patient;
    return day;
}

/** 仅由正式战果候选调用，故重试同一份保存不会重复计数。 */
export function issueClinicTicket(s: GameState, date: string) {
    if (s.completed < CLINIC.unlockWaves) return;
    const day = clinicDay(s, date);
    if (day.date !== date || day.issued >= CLINIC.dailyLimit) return;
    s.clinic = { ...day, issued: day.issued + 1, remaining: day.remaining + 1 };
}

export function validPatient(p: ClinicPatient) {
    if (!p || typeof p.female !== "boolean") return false;
    if ("illness" in p) return !("shots" in p || "starts" in p || "line" in p) && CLINIC.lines.includes(p.illness);
    return Number.isInteger(p.line) && p.line >= 0 && p.line < CLINIC.lines.length &&
        Array.isArray(p.starts) && p.starts.length === CLINIC.pulses.length && p.starts.every((v, i) =>
            Number.isInteger(v) && v >= CLINIC.pulses[i].min && v <= CLINIC.pulses[i].max) &&
        Array.isArray(p.shots) && p.shots.length < CLINIC.pulses.length &&
        p.shots.every(v => v === "low" || v === "hit" || v === "hot");
}

/** 只用活动随机源。开诊时锁定整局绿区和开场白，重进不换题。 */
export function createClinicPatient(female = Math.random() < .5, line = Math.floor(Math.random() * CLINIC.lines.length)): Patient {
    return { female, line, starts: CLINIC.pulses.map(p => p.min + Math.floor(Math.random() * (p.max - p.min + 1))), shots: [] };
}

/** 一次按压只产生一个候选，绝不原地修改村庄。下一次按压使用已提交的患者重新构造。 */
export class ClinicRound {
    readonly current: Patient;
    elapsed = 0;
    holding = false;
    next?: Patient;
    constructor(readonly patient: ClinicPatient) {
        this.current = "illness" in patient ? createClinicPatient(patient.female, CLINIC.lines.indexOf(patient.illness)) : patient;
    }
    get index() { return this.current.shots.length; }
    get pulse() { return CLINIC.pulses[this.index]; }
    get start() { return this.current.starts[this.index] / 100; }
    get power() { return Math.pow(this.elapsed / this.pulse.seconds, this.pulse.exponent); }
    get result() {
        const shots = this.next?.shots;
        if (!shots || shots.length !== CLINIC.pulses.length) return;
        const hits = shots.filter(v => v === "hit").length, perfect = hits === shots.length;
        const weak = shots.filter(v => v === "low").length > shots.length / 2;
        const fees = CLINIC.fees;
        return { hits, perfect, fee: perfect ? fees.perfect : hits ? fees.normal : weak ? fees.low : fees.hot };
    }
    press() { if (!this.next) this.holding = true; }
    cancel() {
        if (!this.holding) return;
        this.elapsed = 0;
        this.holding = false;
    }
    advance(seconds: number) {
        if (!this.holding) return;
        this.elapsed = Math.min(this.pulse.seconds, this.elapsed + seconds);
        if (this.elapsed === this.pulse.seconds) return this.release();
    }
    release() {
        if (!this.holding) return;
        this.holding = false;
        const shot: Pulse = this.power < this.start ? "low" : this.power <= this.start + this.pulse.width ? "hit" : "hot";
        this.next = { ...this.current, shots: [...this.current.shots, shot] };
        return shot;
    }
}
