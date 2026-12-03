import { isElder, Person } from "../game/GameState";

/** 顺序与离线角色转台一致。从镜头前方开始，按 90 度轮换四个独立方向。 */
const DIRECTIONS = ["DOWN", "RIGHT", "UP", "LEFT"] as const;
export type WalkDirection = typeof DIRECTIONS[number];
const SECTOR = 2 * Math.PI / DIRECTIONS.length;
/** 转向时留出 5 度滞回，吸收同一扇区交界处的寻路线段扰动。 */
const TURN_MARGIN = 5 * Math.PI / 180;

export function walkDirection(dx: number, dy: number, previous: WalkDirection): WalkDirection {
    if (dx === 0 && dy === 0) return previous;
    const angle = Math.atan2(dx, dy), last = DIRECTIONS.indexOf(previous) * SECTOR;
    const delta = Math.atan2(Math.sin(angle - last), Math.cos(angle - last));
    if (Math.abs(delta) <= SECTOR / 2 + TURN_MARGIN) return previous;
    return DIRECTIONS[(Math.round(angle / SECTOR) + DIRECTIONS.length) % DIRECTIONS.length];
}

/** 地图与头像共用两套成年外观。成长进度只用于计算剩余守夜次数。 */
export function villagerModel(person: Person, historical = false) {
    if (historical || isElder(person)) return "elder";
    if (!person.adult) return "baby";
    if (person.quality !== "COMMON") return person.sex === "MALE" ? "elite_male" : "elite_female";
    return person.sex === "MALE" ? "blue" : "red";
}
