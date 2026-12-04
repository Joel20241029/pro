import { TOWER_BUILD_COINS } from "../config/DefenseConfig";
import { SIX_TOWER_PADS, SPREAD_STRAIGHT_PADS, STRAIGHT_ROAD_V6 } from "../config/StraightRoadConfig";
import { GROWTH } from "./GameConfig";
import type { GameState, Tower } from "./GameState";
import { earnCoins } from "./VillageStateOps";

/** 保留前三排的物理左右位置，末排有空位先搬。退款和布局标记同笔保存，只转换一次。 */
export function migrateTowerLayout(s: GameState) {
    if (s.towerLayout) return;
    // 旧第三排从右至左编号。新号码统一按每排从左至右，保留原塔及驻守记录。
    const towers = [s.towers[0], s.towers[1], s.towers[2], s.towers[3], s.towers[5], s.towers[4]];
    const remaining: Tower[] = [];
    for (let i = SIX_TOWER_PADS.length; i < s.towers.length; i++) {
        const tower = s.towers[i];
        if (!tower.kind) continue;
        const sameSide = towers.findIndex((t, slot) => !t.kind && SIX_TOWER_PADS[slot].x === SPREAD_STRAIGHT_PADS[i].x);
        if (sameSide >= 0) towers[sameSide] = tower;
        else remaining.push(tower);
    }
    for (const tower of remaining) {
        const vacancy = towers.findIndex(t => !t.kind);
        if (vacancy >= 0) towers[vacancy] = tower;
        else {
            // 原建造价加上 1 至当前阶之前的全部升阶现价。先约分再乘，避免合法大余额的中间舍入。
            const levels = tower.level - 1, [base, linear, quadratic] = GROWTH.costs.TOWER;
            let price = TOWER_BUILD_COINS;
            if (levels > 0) {
                const pairs = levels % 2 === 0 ? levels / 2 * (levels - 1) : levels * ((levels - 1) / 2);
                const squares = [levels, levels - 1, 2 * levels - 1];
                squares[squares.findIndex(n => n % 2 === 0)] /= 2;
                squares[squares.findIndex(n => n % 3 === 0)] /= 3;
                price += base * levels + linear * pairs + quadratic * squares[0] * squares[1] * squares[2];
            }
            earnCoins(s, Math.min(price, Number.MAX_SAFE_INTEGER - s.coins));
        }
    }
    s.towers = towers;
    s.towerLayout = STRAIGHT_ROAD_V6;
}
