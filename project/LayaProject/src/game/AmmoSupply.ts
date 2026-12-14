import { AMMO_SUPPLY, PAID_AMMO, type PaidAmmo } from "../config/DefenseConfig";
import { type GameState, ownsTowerAmmo } from "./GameState";

/** 旧档保留买断凭据，首次补给或开新一场时一起写入额度。 */
export function ammoRemaining(state: GameState, kind: PaidAmmo): number {
    return state.ammoSupply?.[kind] ?? (kind !== "STARFRUIT" && kind !== "POPCORN" && ownsTowerAmmo(state, kind) ? AMMO_SUPPLY.legacy : 0);
}

export function initialAmmoSupply(state: GameState): NonNullable<GameState["ammoSupply"]> {
    return { PEA: ammoRemaining(state, "PEA"), SLOW: ammoRemaining(state, "SLOW"), PIERCE: ammoRemaining(state, "PIERCE"),
        ...(state.ammoSupply?.POPCORN !== undefined ? { POPCORN: state.ammoSupply.POPCORN } : {}),
        ...(state.ammoSupply?.STARFRUIT !== undefined ? { STARFRUIT: state.ammoSupply.STARFRUIT } : {}) };
}

export function depletedTowerAmmo(state: GameState): PaidAmmo[] {
    return PAID_AMMO.filter(ammo => ammoRemaining(state, ammo) === 0 &&
        state.towers.some(tower => tower.kind === ammo));
}
