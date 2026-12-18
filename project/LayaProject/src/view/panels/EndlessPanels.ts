import { PATROL_SPIN_ACTOR_FRAME } from "../../config/PatrolConfig";
import { supplyText } from "../../game/Endless";
import { GOLDEN_SUPPLY as GOLD } from "../../config/EndlessConfig";
import { C } from "../UiTheme";
import { ScrollList } from "../ScrollList";
import type { PanelContext } from "./PanelContext";
import { cardArt, confirmLine } from "./PanelCards";
import { drawDefeat } from "./DefeatPanel";

export function drawEndless(ctx: PanelContext, height: number) {
    const { game, ui } = ctx, r = game.endless!;
    if (r.step === "result" && !game.endlessReview) {
        drawDefeat(ctx, { wave: r.won, kills: r.kills, notices: [], total: r.kills, remaining: 0 }, again => game.leaveEndless(again), height, r);
    } else if (game.endlessReview) {
        const entries = game.endlessUpgrades, h = Math.min(height - 40, 740, Math.max(420, entries.length * 92 + 230));
        const box = ctx.modal("本局强化", "", false, { width: 610, height: h });
        const list = new ScrollList(548, h - 230, entries.length * 92);
        box.addChild(list).pos(32, 114);
        if (!entries.length) confirmLine(ctx, box, r.step === "result" ? "本局未获得持续强化" : "击杀怪物，点击空投选择强化", 30, 198, 550, 27, C.muted);
        entries.forEach((a, i) => {
            const line = list.content.addChild(new Laya.Sprite()).pos(0, i * 92);
            ctx.art.panel(line, "panel_card", 526, 86);
            if (a.icon === PATROL_SPIN_ACTOR_FRAME) ui.patrolPair(line, 14, 12, 68);
            else cardArt(ctx, line, a.icon, 14, 9, 68);
            const level = r.levels?.[a.id];
            const spent = a.id === GOLD.rescue && (r.rescued || game.battle?.endlessRescued);
            confirmLine(ctx, line, a.name, 82, level ? 28 : 43, 183, 25);
            if (level) confirmLine(ctx, line, a.golden ? "金色专属" : "Lv." + level, 82, 59, 183, 20, a.golden ? "#b66b16" : C.muted);
            confirmLine(ctx, line, spent ? "已触发" : supplyText(a, r.boosts[a.id]), 265, 43, 244, 25, spent ? C.muted : C.green);
        });
        ui.centerButton(box, r.step === "result" ? "返回战报" : "继续守村", h - 102, () => { game.endlessReview = false; game.changed(); }, C.green, true, 306, 70);
    } else if (game.endlessPicker) {
        const choices = game.endlessOptions, gold = game.endlessGold;
        const box = ctx.modal(gold ? "金色空投 · 选择强化" : "选择强化", "", false, { width: 668, height: 574 });
        choices.forEach((a, i) => {
            // 以 405 宽设计稿的三列和独立属性行排版，整卡仍是唯一热区。
            const x = 334 + (i - (choices.length - 1) / 2) * 208 - 101;
            const card = ui.button(box, "", x, 110, 202, () => game.chooseEndless(a.id), C.green, 424, true, true);
            card.name = "Supply:" + a.id;
            const face = card.getChildByName("buttonFace") as Laya.Sprite;
            const shade = gold ? "gold" : ["green", "blue", "gold"][i];
            ui.image(face, "ui_ray_" + shade, 12, 14, 178);
            if (a.icon === PATROL_SPIN_ACTOR_FRAME) ui.patrolPair(face, 21, 26, 160);
            else ui.image(face, a.icon, 38, 33, 126);
            const level = r.levels?.[a.id] || 0;
            const tag = a.golden ? "金色专属" : a.id === "repair" || a.id.startsWith("ammo:") ? "立即生效" :
                r.levels ? (level ? "Lv." + level + " → " : "") + "Lv." + (level + 1) : "";
            if (tag) {
                ui.image(face, "ui_rank_" + shade, 5, 141, 192, 53, false);
                confirmLine(ctx, face, tag, 35, 164, 132, 23, "#ffffff");
            }
            confirmLine(ctx, face, a.name, 10, 216, 182, 29);
            const rule = face.addChild(new Laya.Sprite()).pos(101, 248);
            rule.graphics.drawLine(-70, 0, -10, 0, "#dfbe7c", 2);
            rule.graphics.drawLine(10, 0, 70, 0, "#dfbe7c", 2);
            rule.graphics.drawPoly(0, 0, [0, -6, 6, 0, 0, 6, -6, 0], "#ffd47b", C.trim, 1.5);
            confirmLine(ctx, face, a.stat, 10, 278, 182, 24);
            confirmLine(ctx, face, supplyText(a).slice(a.stat.length).trim(), 10, 314, 182, 37, "#106438");
            const pick = face.addChild(new Laya.Sprite()).pos(17, 344);
            ctx.art.panel(pick, gold ? "panel_button_gold" : "panel_button_fern", 168, 60);
            confirmLine(ctx, pick, "选择", 10, 28, 148, 28, C.ink);
        });
    }
}
