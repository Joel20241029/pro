import type { EndlessRun } from "../../game/Endless";
import { BATTLE_LOOT, battleLootItem } from "../../config/BattleLootConfig";
import { HERO_CARDS, HERO_CARD_ROSTER, heroFullPortrait } from "../../config/HeroCardConfig";
import { itemDefinition } from "../../config/ShopConfig";
import type { BattleSimulation } from "../../game/BattleSimulation";
import type { GameState } from "../../game/GameState";
import { GATE_CLOSED_FRAME } from "../BuildingLayout";
import { C, UI } from "../UiTheme";
import type { PanelContext } from "./PanelContext";
import { confirmLine, villageGateStage } from "./PanelCards";

/** 落盘后只留下本场战报，不让面板持有已释放的整场战斗，也不把展示操作写回村庄。 */
export function defeatReport(battle: BattleSimulation, state: GameState) {
    const retired: string[] = [], warning: string[] = [];
    const before = battle.base.heroCards!.living, after = state.heroCards!.living;
    for (const { actorId, name } of HERO_CARD_ROSTER) {
        if (!before[actorId]) continue;
        const short = name.split("·").pop()!;
        if (!after[actorId]) retired.push(short);
        else if (after[actorId].years === HERO_CARDS.warningYears) warning.push(short);
    }
    const notices: string[] = [];
    // 每行最多四个名字，极端同日寿终时扩展面板，保留完整名单。
    for (const [title, names] of [["寿终", retired], [`余寿 ${HERO_CARDS.warningYears} 天`, warning]] as const) {
        for (let i = 0; i < names.length; i += 4) notices.push(title + " · " + names.slice(i, i + 4).join("、"));
    }
    const item = battle.battleItemUsed ? battle.base.night!.battleItem : undefined;
    if (item) notices.push("已消耗 " + itemDefinition(item.id)!.name + " ×1");
    return {
        wave: state.day, notices,
        kills: battle.loot!.killCount, remaining: battle.enemies.length + battle.pendingCount, total: battle.totalEnemies
    };
}

/** 失守插画按备战页的村口尺寸排版。短屏优先缩景，保留实际战绩、名单和两个按钮。 */
export function drawDefeat(ctx: PanelContext, report: ReturnType<typeof defeatReport>, leave: (retry: boolean) => void, safeHeight: number, endless?: EndlessRun) {
    const { wave, kills, remaining, total, notices } = report;
    const { inset, contentWidth: width, action } = UI;
    const top = 115, scene = 316, lineHeight = 36, bottom = 42;
    const footer = 77 + (endless ? 350 : 0) + notices.length * lineHeight + action.pairHeight + bottom;
    const sceneHeight = Math.min(scene, Math.max(0, safeHeight - 24 - top - footer));
    const height = top + sceneHeight + footer;
    const title = endless?.flow ? `无尽守村 · 击杀 ${kills} 只` : endless ? `无尽守村 · 守住 ${wave} 波` : `第 ${wave} 波 · 守村失败`;
    const box = ctx.modal(title, "", false, { width: UI.panelWidth, height });
    box.name = "panel:守村失败";

    const scale = sceneHeight / scene;
    const { outside, lawn } = villageGateStage(ctx, box, (box.width - width * scale) / 2, top, scene);
    outside.name = "DefeatScene";
    outside.scale(scale, scale);
    const { ui } = ctx;
    ui.image(lawn, "building_palisade_stone", -114, 37, 338, 120);
    ui.image(lawn, "building_palisade_stone", 719, 37, 338, 120).scaleX = -1;
    ui.image(lawn, "building_palisade_stone", 590, 37, 338, 120).scaleX = -1;
    const gate = ui.image(lawn, GATE_CLOSED_FRAME, 104, 1, 219, 167);
    const crack = gate.addChild(new Laya.Sprite());
    crack.graphics.drawLines(108, 54, [1, -5, -5, 12, 1, 16, -16, 32, -11, 42, -16, 50, -11, 63, -2, 69, 1, 86], "#402822", 2.9);
    crack.graphics.drawLines(108, 54, [-16, 32, -21, 27, -35, 36, -31, 44], "#402822", 2);
    ui.image(lawn, "deco_gate_west_flowers", 51, 122, 96, 59);
    ui.image(lawn, "deco_gate_east_flowers", 293, 124, 80, 50);
    ui.image(lawn, "yard_daisies", -9, 126, 87, 50);
    ui.image(lawn, "yard_wheat", 516, 110, 81, 60);
    ui.image(lawn, "yard_branch", -30, -17, 195, 119);
    ui.image(lawn, "yard_sunflowers", -39, 221, 134, 118);
    ui.image(lawn, "yard_gold_blooms", 492, 249, 119, 73);
    ui.image(lawn, "yard_daisies", 521, 220, 95, 54);

    const shadows = lawn.addChild(new Laya.Sprite());
    for (const [x, y, radius] of [[188, 212, 44], [93, 221, 33], [398, 252, 96]]) {
        shadows.graphics.drawEllipse(x, y, radius, .23 * radius, "rgba(63,37,13,.36)", null, 0);
    }
    ui.image(lawn, "enemy_slime_walk_00", 142, 135, 92, 86);
    ui.image(lawn, "enemy_slime_walk_00", 54, 155, 78, 70);
    ui.image(lawn, "defeat_zhizhuo", 286, 35, 225, 246, false);
    const sweat = lawn.addChild(new Laya.Sprite()).pos(474, 89);
    for (let i = 0; i < 3; i++) sweat.graphics.drawLine(i * 7, 0, i * 7 + 1, 17 - i * 4, "#523b30", 3);

    const badge = lawn.addChild(new Laya.Sprite()).pos(47, 239);
    badge.graphics.drawRoundRect(0, 0, 274, 52, 26, 26, 26, 26, "#543528", "#ffe0a4", 2);
    ui.image(badge, "gate_stone_closed", -5, -3, 51, 58);
    confirmLine(ctx, badge, endless?.record ? "刷新最高纪录" : "村庄进度已保留", 43, 26, 218, 27, C.lightEdge);

    const scoreY = top + sceneHeight + 37;
    if (endless) {
        confirmLine(ctx, box, `${endless.flow ? "最高击杀 " + (ctx.game.state!.legacy.endlessKillBest?.kills ?? 0) + " 只" : "击败 " + kills + " 只"}   ·   坚守 ${Math.floor(endless.seconds / 60)} 分 ${endless.seconds % 60} 秒`, inset, scoreY, width, 28);
        const loot = box.addChild(new Laya.Sprite()).pos(inset, scoreY + 34);
        ctx.art.panel(loot, "panel_card", width, 165);
        const n = Object.values(endless.loot).reduce((a, b) => a + b, 0);
        confirmLine(ctx, loot, `杂物已入库 · ${n} 件`, 8, 39, 320, 27);
        ui.iconValue(loot, "icon_coin", "可售 " + n * BATTLE_LOOT.saleCoins, 324, 13, 242, 52, C.green, 26, "center");
        const icons = [...new Set(Object.keys(endless.loot).map(id => battleLootItem(id)!.icon))].slice(0, 6);
        icons.forEach((icon, i) => ui.image(loot, icon, width / 2 + (i - (icons.length - 1) / 2) * 90 - 37, 71, 74));
        if (!n) confirmLine(ctx, loot, "本次没有带回杂物", 0, 110, width, 25, C.muted);
        const summary = box.addChild(new Laya.Sprite()).pos(inset, scoreY + 210).size(width, 151);
        summary.name = "EndlessReportUpgrades";
        ctx.art.panel(summary, "panel_card", width, 151);
        confirmLine(ctx, summary, "出战英雄", 9, 34, 198, 24);
        endless.team.forEach((id, i) => {
            const hero = HERO_CARD_ROSTER.find(h => h.actorId === id)!;
            ui.image(summary, heroFullPortrait(hero), 78 + (i - (endless.team.length - 1) / 2) * 59, 54, 58, 82);
        });
        summary.graphics.drawLine(215, 25, 215, 125, "#dab683", 2);
        const topUpgrades = ctx.game.endlessUpgrades.sort((a, b) =>
            (endless.levels?.[b.id] || 0) - (endless.levels?.[a.id] || 0) || Number(!!b.golden) - Number(!!a.golden)).slice(0, 3);
        confirmLine(ctx, summary, "本局强化", 225, 34, 160, 24);
        if (topUpgrades.length) {
            confirmLine(ctx, summary, "查看全部 ›", 414, 34, 158, 22, C.green);
            topUpgrades.forEach((a, i) => {
                const x = 237 + i * 114;
                ui.image(summary, a.icon, x + 27, 53, 52);
                confirmLine(ctx, summary, a.stat + (endless.levels ? " " + endless.levels[a.id] + "级" : ""), x, 118, 108, 19);
            });
            ui.bindClick(summary, () => { ctx.game.endlessReview = true; ctx.game.changed(); });
        } else confirmLine(ctx, summary, "暂无持续强化", 225, 92, 348, 24, C.muted);
    } else {
    const rate = Math.floor(100 * kills / total);
    confirmLine(ctx, box, `击败 ${kills} 只  ·  剩余 ${remaining} 只  ·  击败率 ${rate}%`, inset, scoreY, width, 29);
    notices.forEach((line, i) => {
        confirmLine(ctx, box, line, inset, scoreY + 40 + i * lineHeight, width, 25, C.muted);
    });
    }
    const half = (width - 20) / 2, buttonY = height - action.pairHeight - bottom;
    ctx.ui.button(box, "回村调整", inset, buttonY, half, () => leave(false), C.green, action.pairHeight);
    ctx.ui.button(box, endless ? "再来一局" : "再战本波", inset + half + 20, buttonY, half, () => leave(true), C.gold, action.pairHeight);
}
