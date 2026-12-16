import { TOWER_AMMO, TOWER_BUILD_COINS } from "../config/DefenseConfig";
import { SHOP_PRODUCTS } from "../config/ShopConfig";
import { GameSession, Pause } from "../game/GameSession";
import { GameState, ownsTowerAmmo } from "../game/GameState";
import { gateCapacity, repairCost, residentialUpgradeReason, upgradeCost, upgradeUnavailableReason } from "../game/Growth";
import type { TowerKind } from "../config/DefenseConfig";
import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import { CARD_DRAW } from "../config/CardDrawConfig";
import { cardDrawQuote } from "../game/CardDraw";
import { heroCardSpendReady } from "../game/HeroCollection";

/** 这些状态暂时不能提交村务。普通面板的 CHOICE 暂停不遮掉红点，关闭面板也不会当成“已处理”。 */
const BLOCKING_PAUSES: readonly Pause[] = ["BACKGROUND", "WAIT_RESUME", "DAILY_RATION", "SAVE_PENDING", "ASSETS", "DISABLED"];
export function actionHintsBlocked(game: GameSession): boolean {
    return !!game.saves.pending || game.dailyRationDate !== null || BLOCKING_PAUSES.some(p => game.pauses.has(p));
}

/** 各入口共用命令预检，开得起但已经完好的城门无需修复。 */
export function constructionHints(s: GameState, blocked: boolean) {
    const ready = !blocked && s.phase === "DAY";
    return {
        REPAIR: ready && s.gate < gateCapacity(s) && s.coins >= repairCost(s),
        HOUSE: ready && residentialUpgradeReason(s) === null,
        GATE: ready && upgradeUnavailableReason(s, upgradeCost("GATE", s.gateLevel)) === null
    };
}

export function villageBuildingActionHints(s: GameState, blocked: boolean) {
    const construction = constructionHints(s, blocked), cards = s.heroCards;
    const committee = !blocked && s.phase === "DAY" && !!cards &&
        (cardDrawQuote(s, CARD_DRAW.single, true).ready || cards.tickets > 0 && cardDrawQuote(s, CARD_DRAW.single, false).ready ||
            HERO_CARD_ROSTER.some(hero => heroCardSpendReady(s, hero.actorId)));
    return { house: construction.HOUSE, committee };
}

/** 塔内只提示已解锁弹药的升级和首次装配。购买提醒由商城计算。 */
export function towerAmmoActionHints(s: GameState, kind: TowerKind, blocked: boolean) {
    const owned = ownsTowerAmmo(s, kind), active = !blocked && s.phase === "DAY";
    const offer = SHOP_PRODUCTS.find(product => product.ammo === kind);
    return {
        upgrade: active && owned && upgradeUnavailableReason(s, upgradeCost("AMMO", s.ammoLevels[kind])) === null,
        equip: active && owned && !!offer && !s.towers.some(tower => tower.kind === kind)
    };
}

/** 塔详情及弹药库共用可办事项。 */
export function towerActionHints(s: GameState, index: number, blocked: boolean) {
    const hints = { build: false, upgrade: false, ammo: false };
    const tower = s.towers[index];
    if (!tower || blocked || s.phase !== "DAY") return hints;
    if (!tower.kind) {
        hints.build = upgradeUnavailableReason(s, { coins: TOWER_BUILD_COINS }) === null;
        return hints;
    }
    hints.upgrade = upgradeUnavailableReason(s, upgradeCost("TOWER", tower.level)) === null;
    hints.ammo = (Object.keys(TOWER_AMMO) as TowerKind[]).some(kind =>
        Object.values(towerAmmoActionHints(s, kind, blocked)).some(Boolean));
    return hints;
}

export function actionHints(s: GameState, blocked: boolean) {
    const building = constructionHints(s, blocked);
    return {
        people: !blocked && s.phase === "DAY" && s.population.pending > 0 || building.HOUSE,
        gate: building.GATE || building.REPAIR
    };
}
