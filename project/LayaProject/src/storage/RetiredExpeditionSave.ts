import { GameState, isWorkingAdult } from "../game/GameState";
import { requireRule } from "../game/VillageStateOps";

/** 退役前的存档取值范围。只用于确认已落盘的路线、已发途中收益和待领收获，不能生成新收益。 */
const ROUTES = {
    lobby: { nights: 3, item: "gate_kit", mid: [4, 8], final: [20, 30],
        materials: [[4, 6, 3, 4], [5, 7, 3, 4], [5, 7, 4, 6]] },
    overnight: { nights: 5, item: "patrol_ration", mid: [6, 12], final: [40, 55],
        materials: [[5, 7, 3, 4], [5, 7, 3, 4], [5, 7, 4, 5], [5, 6, 4, 5], [6, 7, 4, 6]] }
} as const;
const EVENTS = new Set(["keyboard", "reconnect", "snacks", "match", "storage", "seat", "finals", "headphones", "nightshift"]);
const MIN_DEPARTURE_WINS = 8;
const REWARD_VERSION = "EXPEDITION_REWARDS_V1";
const INVALID = "旧出行存档无效";
type Route = keyof typeof ROUTES;
type Reward = typeof ROUTES[Route]["item"] | { coins: number };
type Report = { event: string; coins?: number };
type Materials = { wood: number; food: number };
type Trip = {
    route: Route; personId: string; name: string; departedAfter: number; reports: Report[];
    remaining?: true; reportPending?: true; noticed?: true; rewardConverted?: true;
    rewardRules?: typeof REWARD_VERSION; reward?: Reward;
};
type MaterialTrip = Omit<Trip, "remaining" | "reports"> & { reports: (Report & Materials)[]; remaining?: Materials };
export type LegacyExpeditionState = GameState & { expedition?: unknown };
export type RetiredExpedition = { reward?: Reward };

function inRange(value: number, min: number, max: number) {
    return Number.isSafeInteger(value) && value >= min && value <= max;
}

/** 两种旧钱包共用出发人、路线和战报序号校验。 */
function readTrip<T extends Trip | MaterialTrip>(raw: unknown, completed: number): T {
    const trip = raw as T;
    requireRule(trip && Object.prototype.hasOwnProperty.call(ROUTES, trip.route), INVALID);
    const route = ROUTES[trip.route];
    requireRule(typeof trip.personId === "string" && typeof trip.name === "string" && trip.name.length > 0 &&
        Array.isArray(trip.reports) && trip.reports.length <= route.nights &&
        inRange(trip.departedAfter, MIN_DEPARTURE_WINS, completed - trip.reports.length) &&
        (trip.reportPending === undefined || trip.reportPending === true && trip.reports.length > 0 &&
            trip.departedAfter + trip.reports.length === completed && trip.noticed === undefined) &&
        (trip.noticed === undefined || trip.noticed === true && trip.remaining !== undefined) &&
        trip.reports.every(report => report && EVENTS.has(report.event)) &&
        new Set(trip.reports.map(report => report.event)).size === trip.reports.length, INVALID);
    return trip;
}

/** V22 旧粮木只折算已归村的待领余量，折算率沿用该版迁移规则。 */
export function convertLegacyExpedition(raw: unknown, completed: number): { trip?: Trip; coins: number } {
    if (raw === undefined) return { coins: 0 };
    const old = readTrip<MaterialTrip>(raw, completed), route = ROUTES[old.route];
    requireRule(old.rewardConverted === undefined && old.rewardRules === undefined && old.reward === undefined &&
        old.reports.every((report, index) => {
            const [woodMin, woodMax, foodMin, foodMax] = route.materials[index];
            return inRange(report.wood, woodMin, woodMax) && inRange(report.food, foodMin, foodMax);
        }), INVALID);
    const { reports, remaining, ...fields } = old;
    const trip: Trip = { ...fields, reports: reports.map(({ event }) => ({ event })) };
    if (remaining === undefined) return { trip, coins: 0 };
    const earned = reports.reduce((sum, report) => ({ food: sum.food + report.food, wood: sum.wood + report.wood }), { food: 0, wood: 0 });
    requireRule(reports.length === route.nights && remaining && inRange(remaining.food, 0, earned.food) &&
        inRange(remaining.wood, 0, earned.wood) && (remaining.food || remaining.wood), INVALID);
    return { trip: { ...trip, remaining: true, rewardConverted: true }, coins: remaining.wood + Math.floor(remaining.food / 2) };
}

/** 封套核对后移除旧字段。待领奖励交给正常保存事务，逐夜报表早已计入钱包。 */
export function retireExpeditionSave(stored: LegacyExpeditionState, materialWallet: boolean): { state: GameState; retirement?: RetiredExpedition } {
    if (stored?.expedition === undefined) return { state: stored };
    const { expedition, ...state } = stored;
    const trip = readTrip<Trip>(expedition, state.completed), route = ROUTES[trip.route];
    const member = state.people.find(person => person.id === trip.personId);
    requireRule((trip.remaining === undefined || trip.remaining === true) &&
        (trip.rewardConverted === undefined || trip.rewardConverted === true && trip.remaining &&
            (materialWallet || trip.reportPending) && trip.rewardRules === undefined) &&
        (!trip.reportPending || !!member && member.name === trip.name && (state.phase === "DAY" || state.phase === "DAWN")), INVALID);
    if (trip.rewardRules === undefined) {
        requireRule(trip.reward === undefined && trip.reports.every(report => report.coins === undefined), INVALID);
    } else {
        requireRule(trip.rewardRules === REWARD_VERSION && trip.reports.every((report, index) => report.coins === undefined ||
            index < route.nights - 1 && inRange(report.coins, route.mid[0], route.mid[1])), INVALID);
        const reward = trip.reward;
        requireRule(trip.remaining ? reward === "gate_kit" || reward === "patrol_ration" ||
            !!reward && typeof reward === "object" && inRange(reward.coins, route.final[0], route.final[1]) : reward === undefined, INVALID);
    }
    if (trip.remaining) {
        requireRule(trip.reports.length === route.nights, INVALID);
        const reward = trip.rewardConverted ? undefined : trip.reward ?? route.item;
        return { state, retirement: { reward } };
    }
    requireRule(trip.reports.length < route.nights && trip.departedAfter + trip.reports.length === state.completed &&
        member && member.name === trip.name && isWorkingAdult(member) && member.job === "WAITING" &&
        state.towers.every(tower => tower.operator !== member.id), INVALID);
    if (state.night) {
        requireRule(state.night.legacyAbsentAdult === undefined, INVALID);
        state.night = { ...state.night, legacyAbsentAdult: member.id };
    }
    return { state, retirement: {} };
}
