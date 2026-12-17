import { PATROL, PATROL_MODE, PATROL_SPIN_ACTOR_FRAME } from "../../config/PatrolConfig";
import { nightPace, secondsAtBattlePace } from "../../config/RuleConfig";
import { GameState } from "../../game/GameState";
import { patrolCost, patrolSpinStats, patrolUpgradeReason } from "../../game/PatrolRules";
import { patrolSkillStars, patrolStarCardCost } from "../../game/PatrolSkills";
import { PatrolSpin } from "../../game/PatrolSpin";
import { C, UI } from "../UiTheme";
import { amount, growthPreview } from "../ViewText";
import { Panel, PanelContext } from "./PanelContext";
import { actionHintsBlocked } from "../ActionHints";
import { patrolActionHints } from "../PatrolActionHints";
import { openCardShop } from "./CardDrawNavigation";
import { unknownCardArt } from "./PanelCards";
import { cardProgress, rosterText } from "./HeroRosterArt";

/** 庭院按村民页的草坪和花树布景。两人的脚点在同一条草线上，预览只跟随面板时钟。 */
function trainingYard(ctx: PanelContext, body: Laya.Sprite, panel: Panel) {
    const { ui } = ctx;
    const frame = body.addChild(new Laya.Sprite()).size(600, 306);
    frame.name = "PatrolTrainingYard";
    frame.graphics.drawRoundRect(0, 0, 600, 306, 22, 22, 22, 22, "#ac8a50");
    const lawn = ui.image(frame, "resident_panel_lawn", 3, 3, 594, 298, false);
    const yard = lawn.addChild(new Laya.Sprite()).size(594, 298);
    const mask = new Laya.Sprite();
    mask.graphics.drawRoundRect(0, 0, 594, 298, 18, 18, 18, 18, "#fff");
    yard.mask = mask;
    for (const [x, w] of [[-36, 170], [116, 155], [356, 158], [495, 169]])
        ui.image(yard, "building_palisade_stone", x, 88, w, 56);
    ui.image(yard, "yard_peach", -43, -29, 147, 294);
    ui.image(yard, "yard_peach", 646, -36, 152, 306).scaleX = -1;
    ui.image(yard, "yard_sunflowers", -10, 184, 116, 114);
    ui.image(yard, "yard_gold_blooms", 470, 218, 143, 80);
    ui.image(yard, "yard_daisies", 446, 193, 92, 66);
    for (const [x, y] of [[151, 60], [456, 114], [122, 197], [376, 264], [481, 36], [287, 36], [436, 184]])
        ui.image(yard, "yard_petal", x, y, 16, 14);
    const shadows = [217, 370].map(x => {
        const shadow = ui.image(yard, "shadow_actor", x - 74, 181, 148);
        shadow.scaleY = .32;
        shadow.alpha = .5;
        return shadow;
    });
    yard.graphics.drawCurves(0, 0, [135, 151, 211, 38, 316, 68, 403, 88, 452, 151], "#fbf3ad", 9);
    const anchor = ui.image(yard, PATROL_SPIN_ACTOR_FRAME, 134, 36, 170, 181);
    anchor.pivot(85, 180).pos(219, 216);
    const flyer = ui.image(yard, PATROL_SPIN_ACTOR_FRAME, 284, 33, 170, 181);
    flyer.pivot(85, 90).pos(370, 125);
    flyer.name = "PatrolPreviewFlyer";
    const sweep = yard.addChild(new Laya.Sprite()).pos(296, 145).pivot(296, 145);
    sweep.graphics.drawCurves(0, 0, [132, 161, 169, 220, 301, 184, 410, 159, 449, 112], "#d68e26", 9);
    sweep.graphics.drawCurves(0, 0, [132, 156, 169, 215, 301, 179, 410, 154, 449, 107], "#fff6ae", 6);
    for (const [x, y] of [[130, 139], [449, 87], [361, 170], [231, 24]]) ui.image(sweep, "yard_glint", x, y, 32);
    const ring = yard.addChild(new Laya.Sprite()).pos(370, 206);
    ring.graphics.drawEllipse(0, 0, 93, 21, null, "#fff6ae", 5);
    ring.alpha = 0;
    ui.image(yard, "resident_panel_tag", 182, 220, 232, 64, false);
    rosterText(ctx, yard, "飞速旋转", 182, 251, 232, 30);

    // 原 3.6 秒预览循环。下拉蓄力、抛起两周、落地回弹，弧顶缩小以留出树梢空间。
    let elapsed = 0;
    panel.patrolPreview = seconds => {
        elapsed = (elapsed + seconds) % 3.6;
        const t = Math.min(1, Math.max(0, (elapsed - 1.2) / .68));
        const pull = Math.min(1, Math.max(0, (elapsed - .88) / .32)) * (1 - t);
        const land = Math.min(1, Math.max(0, (elapsed - 1.88) / .3));
        const lift = 4 * t * (1 - t), squash = .15 * Math.sin(Math.PI * land);
        const size = 1 - .38 * lift;
        anchor.scale(1 + .06 * pull, 1 - .08 * pull + .014 * Math.sin(elapsed * Math.PI / .9));
        flyer.rotation = 720 * t - 14 * pull;
        flyer.pos(370 + 65 * lift - 20 * pull, 125 + 12 * pull - 43 * lift + 90 * squash);
        flyer.scale(size + squash, size - squash - .09 * pull);
        shadows[1].alpha = .5 - lift * .35;
        sweep.rotation = -8 * pull + 11 * lift;
        sweep.alpha = .72 + .28 * lift;
        ring.alpha = land > 0 ? 1 - land : 0;
        ring.scale(.6 + .7 * land, .6 + .7 * land);
    };
}

export function drawPatrolPanel(ctx: PanelContext, s: GameState, panel: Panel, availableHeight: number = UI.panelHeight) {
    const day = s.phase === "DAY", level = s.patrol.level, rhythm = s.wave?.rhythm;
    const rank = patrolSkillStars(s, PATROL_MODE.spin), blocked = actionHintsBlocked(ctx.game);
    const hints = patrolActionHints(s, blocked), canManage = day && !blocked;
    const top = 116, bodyHeight = !rank ? 244 : day ? 760 : 524;
    const height = Math.min(top + bodyHeight + 26, availableHeight - 24);
    const box = ctx.modal(PATROL.actor, "", true, { width: UI.panelWidth, height }, [
        { title: "如何发射", body: "首抽学会后自动启用，不占战技槽。两人就位时，按住任一人向下拉，瞄准后松手。落点圈内的敌人受到相同伤害。" },
        { title: "训练与升星", body: "用尔币训练可提高伤害、加快就绪。同名卡升星只提高伤害。间隔从砸地后开始计算。" }
    ]);
    if (panel.back) ctx.ui.backButton(box, () => ctx.open(panel.back!, true), "PatrolDetailBack");
    ctx.ui.image(box, "resident_panel_grain", 178, 28, 82, 55, false);
    ctx.ui.image(box, "resident_panel_grain", 490, 28, 82, 55, false).scaleX = -1;
    const scale = Math.min(1, (height - top - 26) / bodyHeight);
    const body = box.addChild(new Laya.Sprite()).size(UI.contentWidth, bodyHeight);
    body.pos((box.width - UI.contentWidth * scale) / 2, top).scale(scale, scale);
    const { ui } = ctx;
    if (day) {
        const shop = ui.button(body, "去抽卡", rank ? 430 : 195, rank ? 321 : 179, rank ? 170 : 210,
            () => openCardShop(ctx, panel, "patrol"), C.muted, 55, canManage);
        ui.buttonIcon(shop, "icon_shop", 35);
        shop.name = "PatrolHomeShopLink";
    }
    if (!rank) {
        unknownCardArt(ctx, body, 248, 2, 104, 104);
        rosterText(ctx, body, "首抽后自动学会", 0, 142, body.width, 29);
        return;
    }
    trainingYard(ctx, body, panel);
    rosterText(ctx, body, `训练 ${amount(level)} 级`, 2, 349, 175, 29, C.ink, "left");
    ui.iconValue(body, "icon_victory_star", String(rank), 186, 325, 202, 48, C.timber, 30, "left");
    const current = patrolSpinStats(level, rhythm, rank);
    const radius = new PatrolSpin(current, rhythm, true).radius;
    const interval = secondsAtBattlePace(current.seconds, nightPace(s.night));
    const stats = body.addChild(new Laya.Sprite()).pos(0, 396).size(600, 120);
    ctx.art.panel(stats, "panel_card_fern", 600, 120);
    ui.image(stats, "resident_panel_leaves", 0, 0, 238, 119, false);
    ui.image(stats, "resident_panel_leaves", 600, 0, 238, 119, false).scaleX = -1;
    const values = [amount(current.damage), `${interval} 秒`, amount(Number(radius.toFixed(2)))];
    ["伤害", "间隔", "半径"].forEach((label, i) => {
        const x = 10 + i * 194;
        rosterText(ctx, stats, label, x, 33, 194, 25, C.muted);
        rosterText(ctx, stats, values[i], x, 79, 194, 36, C.green);
        if (i) stats.graphics.drawLine(x, 31, x, 89, "#b3bf85", 2);
    });
    if (!day) return;

    const cost = patrolCost(s), reason = patrolUpgradeReason(s);
    const next = patrolSpinStats(level + 1, rhythm, rank);
    const nextInterval = secondsAtBattlePace(next.seconds, nightPace(s.night));
    const faster = nextInterval < interval;
    rosterText(ctx, body, `伤害 +${amount(next.damage - current.damage)}`, 2, 568, faster ? 160 : 330, 29, C.green, "left");
    if (faster) rosterText(ctx, body, `间隔 −${Number((interval - nextInterval).toFixed(2))} 秒`, 164, 568, 180, 26, C.green);
    const upgrade = ui.button(body, "升级", 352, 529, 248, () => {
        if (ctx.current !== panel || ctx.game.state !== s || actionHintsBlocked(ctx.game)) return;
        const dmgText = `伤害 ${growthPreview(current.damage, next.damage)}`;
        const intervalText = interval === nextInterval ? `就绪间隔 ${interval} 秒` : `就绪间隔 ${interval} → ${nextInterval} 秒`;
        ctx.confirmSpend({
            title: "淡紫儿训练", actionText: "确认升级", coins: cost.coins,
            icon: PATROL_SPIN_ACTOR_FRAME, benefit: `${amount(level)}级 → ${amount(level + 1)}级`, detail: dmgText + "\n" + intervalText
        }, () => ctx.send({ type: "PATROL_UPGRADE" }));
    }, C.green, 82, hints.upgrade);
    const face = upgrade.getChildByName("buttonFace") as Laya.Sprite;
    const verb = face.getChildByName("buttonText") as Laya.Text;
    if (reason && s.coins >= cost.coins) {
        verb.pos(8, 0).size(232, 39);
        ui.costReason(face, reason, 8, 36, 232, 39, 22);
    } else {
        const stacked = cost.coins >= 1000;
        verb.pos(8, stacked ? 0 : 9).size(stacked ? 232 : 90, stacked ? 38 : 60);
        if (!stacked) face.graphics.drawLine(102, 16, 102, 60, "#709144", 2);
        ui.iconValue(face, "icon_coin", String(cost.coins), stacked ? 8 : 108, stacked ? 36 : 17,
            stacked ? 232 : 132, stacked ? 39 : 44, reason ? C.red : C.ink, stacked ? 25 : 29);
    }
    if (hints.upgrade) ui.actionBadge(upgrade, "PatrolUpgradeActionHint");

    body.graphics.drawLine(1, 630, 599, 630, "#d7b576", 2);
    const cards = s.patrol.skillCards!.skills.spin!.cards;
    const after = patrolSpinStats(level, rhythm, rank + 1);
    rosterText(ctx, body, `伤害 +${amount(after.damage - current.damage)}`, 2, 694, 182, 29, C.green, "left");
    rosterText(ctx, body, "同名卡", 158, 667, 167, 23, C.muted);
    cardProgress(ctx, body, 165, 688, 153, 36, cards, patrolStarCardCost(rank));
    const star = ui.button(body, "升星", 352, 654, 248, () => {
        if (ctx.current === panel && ctx.game.state === s && !actionHintsBlocked(ctx.game))
            ctx.send({ type: "PATROL_SKILL_UPGRADE", mode: PATROL_MODE.spin, stars: rank });
    }, C.gold, 82, hints.skillUpgrade);
    star.name = `PatrolSkillUpgrade:${PATROL_MODE.spin}`;
    if (hints.skillUpgrade) ui.actionBadge(star, "PatrolSkillActionHint");
}
