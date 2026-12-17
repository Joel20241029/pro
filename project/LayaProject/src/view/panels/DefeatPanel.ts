import { HERO_CARDS, HERO_CARD_ROSTER } from "../../config/HeroCardConfig";
import { itemDefinition } from "../../config/ShopConfig";
import type { BattleSimulation } from "../../game/BattleSimulation";
import type { GameState } from "../../game/GameState";
import { GATE_CLOSED_FRAME } from "../BuildingLayout";
import { C, UI } from "../UiTheme";
import type { PanelContext } from "./PanelContext";
import { confirmLine, villageGateStage, waveTitleTrim } from "./PanelCards";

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
export function drawDefeat(ctx: PanelContext, report: ReturnType<typeof defeatReport>, leave: (retry: boolean) => void, safeHeight: number) {
    const { wave, kills, remaining, total, notices } = report;
    const { inset, contentWidth: width, action } = UI;
    const top = 115, scene = 316, lineHeight = 36, bottom = 42;
    const footer = 77 + notices.length * lineHeight + action.pairHeight + bottom;
    const sceneHeight = Math.min(scene, Math.max(0, safeHeight - 24 - top - footer));
    const height = top + sceneHeight + footer;
    const box = ctx.modal("守村失败", "", false, { width: UI.panelWidth, height });
    const heading = box.getChildByName("PanelHeaderTitle") as Laya.Text;
    heading.text = `第 ${wave} 波 · 守村失败`;
    heading.y = 58 - ctx.ui.glyphInk(heading).center;
    waveTitleTrim(box, Math.max(210, Math.min(240, heading.textWidth / 2 + 28)));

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
    ui.image(badge, "icon_night_shield", -5, -3, 51, 58);
    confirmLine(ctx, badge, "村庄进度已保留", 43, 26, 218, 27, C.lightEdge);

    const scoreY = top + sceneHeight + 37;
    const rate = Math.floor(100 * kills / total);
    confirmLine(ctx, box, `击败 ${kills} 只  ·  剩余 ${remaining} 只  ·  击败率 ${rate}%`, inset, scoreY, width, 29);
    notices.forEach((line, i) => {
        confirmLine(ctx, box, line, inset, scoreY + 40 + i * lineHeight, width, 25, C.muted);
    });
    const half = (width - 20) / 2, buttonY = height - action.pairHeight - bottom;
    ctx.ui.button(box, "回村调整", inset, buttonY, half, () => leave(false), C.green, action.pairHeight);
    ctx.ui.button(box, "再战本波", inset + half + 20, buttonY, half, () => leave(true), C.gold, action.pairHeight);
}
