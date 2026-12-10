import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import { heroInfoUnlocked } from "../game/HeroCollection";
import type { GameState, Person } from "../game/GameState";
import { C } from "./UiTheme";
/** 同一姓名格式用于名册、家庭、详情与驻塔；只给名字上色，说明文字保持自身层级。 */
import { VILLAGER_QUALITY } from "../config/VillagerQuality";
const QUALITY_COLORS = { ELITE: C.green, HERO: C.heroName, LEGENDARY: C.legendaryName };
export function coloredName(p: Person, enabled = true) { return `${p.quality !== "COMMON" ? `<font color="${enabled ? QUALITY_COLORS[p.quality] : C.muted}">${VILLAGER_QUALITY[p.quality].label}·</font>` : ""}<font color="${!enabled ? C.muted : p.sex === "MALE" ? C.maleName : C.femaleName}" stroke="1" strokecolor="${C.lightEdge}">${p.name.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</font>`; }
/** 顶部窄栏用千进制缩写并向下截断，避免显示出尚未拥有的资源；其他说明沿用万/亿。只改变显示。 */
export function amount(value: number, compact = false) {
    if (compact) {
        for (const [unit, suffix] of [[1e15, "q"], [1e12, "t"], [1e9, "b"], [1e6, "m"], [1e3, "k"]] as const) {
            if (value >= unit)
                return `${Math.floor(value / unit * 10) / 10}${suffix}`;
        }
        return String(value);
    }
    return value >= 100000000 ? `${(value / 100000000).toFixed(1).replace(/\.0$/, "")}亿` : value >= 10000 ? `${(value / 10000).toFixed(1).replace(/\.0$/, "")}万` : String(value);
}
/** 紧凑显示将相邻等级舍入成相同数值时，改列实际增量，避免显示成“升级没收益”。 */
export function growthPreview(current: number, next: number) {
    const before = amount(current), after = amount(next);
    return before === after ? `${before}（+${amount(next - current)}）` : `${before} → ${after}`;
}
/** 业务错误在界面上沿用原意，货币名称由调用处的圆币图标提供。 */
export function coinReason(reason: string) {
    if (reason === "尔币不足") return "余额不足";
    if (reason === "尔币已达安全范围") return "余额已达上限";
    const match = /^(还缺|需要至少|修门至少需要) (\d+) 尔币(.*)$/.exec(reason);
    if (match) return `${match[1]} ${match[2]}${match[3]}`;
    return reason.includes("尔币") ? reason.replace(/尔币/g, "") : null;
}
/** 费用行用红字标出尔币不足。保留其余资格和时段限制。 */
export function reasonBesideCost(reason: string | null) {
    return reason?.startsWith("还缺 ") || reason === "尔币不足" ? null : reason;
}

/** 旧存档简报沿用已保存的文字，仅展示时统一防守用语、寿命单位和未解锁奖卡名称。 */
export function displayVillageSummary(state: GameState) {
    let text = state.summary
        .replace(/^守夜成功！/, "守村成功！")
        .replace(/^守住 (\d+) 夜，/, "守住 $1 波，")
        .replace(/还剩 (\d+) [年夜]寿命/g, "还剩 $1 天寿命");
    for (const hero of HERO_CARD_ROSTER) {
        if (!heroInfoUnlocked(state, hero.actorId)) text = text.replace(`获得 ${hero.name}卡 ×1。`, "获得英雄卡 ×1。");
    }
    return text;
}

/** 明波的旧简报仍按原格式入档，显示时把两笔金额提到同一行的两个币读数。 */
export function splitCoinRecap(summary: string): { text: string; amounts?: readonly [string, string] } {
    const ledger = /明波当铺结算，获得 (\d+) 尔币，扣除 (\d+) 尔币。/.exec(summary);
    return ledger ? { text: summary.replace(ledger[0], "明波当铺结算。"), amounts: [`获得 ${ledger[1]}`, `扣除 ${ledger[2]}`] }
        : { text: summary };
}
