import { PATROL, PATROL_MODE } from "../../config/PatrolConfig";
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

export function drawPatrolPanel(ctx: PanelContext, s: GameState, panel: Panel, availableHeight: number = UI.panelHeight) {
    const day = s.phase === "DAY", level = s.patrol.level, rhythm = s.wave?.rhythm;
    const rank = patrolSkillStars(s, PATROL_MODE.spin), blocked = actionHintsBlocked(ctx.game);
    const hints = patrolActionHints(s, blocked), canManage = day && !blocked;
    const top = 109, bodyHeight = !rank ? 244 : day ? 684 : 300;
    const height = Math.min(top + bodyHeight + 26, availableHeight - 24);
    const box = ctx.modal(PATROL.actor, "", true, { width: UI.panelWidth, height }, [
        { title: "如何发射", body: "首抽学会后自动启用，不占战技槽。两人就位时，按住任一人向下拉，瞄准后松手。落点圈内的敌人受到相同伤害。" },
        { title: "训练与升星", body: "用尔币训练可提高伤害、加快就绪。同名卡升星只提高伤害。间隔从砸地后开始计算。" }
    ]);
    if (panel.back) ctx.ui.backButton(box, () => ctx.open(panel.back!, true), "PatrolDetailBack");
    const scale = Math.min(1, (height - top - 26) / bodyHeight);
    const body = box.addChild(new Laya.Sprite()).size(UI.contentWidth, bodyHeight);
    body.pos((box.width - UI.contentWidth * scale) / 2, top).scale(scale, scale);
    if (day) {
        const link = ctx.ui.centerButton(body, "去商城抽卡 ›", bodyHeight - 56, () => openCardShop(ctx, panel, "patrol"), C.green, canManage, 266, 56);
        link.name = "PatrolHomeShopLink";
    }
    if (!rank) {
        unknownCardArt(ctx, body, 248, 2, 104, 104);
        ctx.ui.label(body, "完成商城首抽，自动学会技能", 0, 119, body.width, 29, C.ink, true, 44).align = "center";
        return;
    }
    const ration = !!(s.patrol.rationReady || s.night?.patrolRation), wide = !!(s.patrol.radiusReady || s.night?.patrolWideImpact);
    const current = patrolSpinStats(level, undefined, ration, rhythm, rank);
    const radius = new PatrolSpin(current, wide ? true : undefined, rhythm, true).radius;
    const interval = secondsAtBattlePace(current.seconds, nightPace(s.night));
    const info = body.addChild(new Laya.Sprite()).size(body.width, 300);
    ctx.art.panel(info, "panel_card", info.width, info.height);
    const pair = ctx.ui.patrolPair(info, 20, 14, 148);
    ctx.ui.label(info, PATROL.spin.name, 187, 24, 271, 35, C.ink, true, 46);
    ctx.ui.starRank(info, rank, 455, 26, 113, 42, C.timber, 29, "right");
    ctx.ui.label(info, "按住任一人向下拉，松手砸地", 187, 81, 396, 25, C.muted, false, 41);
    // 仅在详情页用同一对人物示范后拉、旋转和落地。随面板帧时钟暂停，绝不推进战斗。
    const flyer = pair.getChildAt(1) as Laya.Sprite;
    flyer.pivot(20, 22.5).pos(51, 36.5);
    let elapsed = 0;
    panel.patrolPreview = seconds => {
        elapsed = (elapsed + seconds) % 3.6;
        const t = Math.min(1, Math.max(0, (elapsed - 1.2) / .68));
        const pull = Math.min(1, Math.max(0, (elapsed - .88) / .32)) * (1 - t);
        const land = Math.min(1, Math.max(0, (elapsed - 1.88) / .24));
        flyer.rotation = 720 * t;
        flyer.pos(51 + 17 * Math.sin(t * Math.PI), 36.5 + 9 * pull - 19 * Math.sin(t * Math.PI));
        const squash = Math.sin(land * Math.PI) * .18;
        flyer.scale(1 + squash, 1 - squash);
    };
    const stats = [
        { name: "砸地伤害", value: amount(current.damage), boosted: ration },
        { name: "就绪间隔", value: `${interval} 秒`, boosted: false },
        { name: "砸地半径", value: amount(Number(radius.toFixed(2))), boosted: wide }
    ];
    stats.forEach(({ name, value, boosted }, i) => {
        const x = 15 + i * 190;
        ctx.ui.label(info, name, x, 153, 190, 25, C.muted, false, 36).align = "center";
        const number = ctx.ui.label(info, value, x, 190, 190, 35, boosted ? C.green : C.ink, true, 48);
        number.align = "center"; number.overflow = Laya.Text.SHRINK;
    });
    const buff = ration && wide ? "伤害和范围" : ration ? "伤害" : wide ? "范围" : "";
    ctx.ui.label(info, buff ? `${s.night ? "本场" : "下一场"}${buff}加成已计入` : "自动出战 · 不占战技槽",
        14, 244, body.width - 28, 24, buff ? C.green : C.muted, true, 37).align = "center";
    if (!day) return;

    const training = body.addChild(new Laya.Sprite()).pos(0, 312).size(body.width, 148);
    ctx.art.panel(training, "panel_card", training.width, training.height);
    const cost = patrolCost(s), reason = patrolUpgradeReason(s);
    const next = patrolSpinStats(level + 1, undefined, ration, rhythm, rank);
    const nextInterval = secondsAtBattlePace(next.seconds, nightPace(s.night));
    const dmgText = `伤害 ${growthPreview(current.damage, next.damage)}`;
    const intervalText = interval === nextInterval ? `就绪间隔 ${interval} 秒` : `就绪间隔 ${interval} → ${nextInterval} 秒`;
    ctx.ui.label(training, `训练 ${amount(level)} 级 → ${amount(level + 1)} 级`, 24, 13, 361, 29, C.ink, true, 40).overflow = Laya.Text.SHRINK;
    ctx.ui.label(training, dmgText, 24, 54, 360, 24, C.green, true, 36).overflow = Laya.Text.SHRINK;
    ctx.ui.label(training, intervalText, 24, 91, 360, 24, nextInterval < interval ? C.green : C.muted, true, 36).overflow = Laya.Text.SHRINK;
    if (reason && s.coins >= cost.coins) ctx.ui.costReason(training, reason, 369, 12, 220, 41, 22);
    else ctx.ui.iconValue(training, "icon_coin", amount(cost.coins), 385, 12, 190, 41, reason ? C.red : C.timber, 25);
    const upgrade = ctx.ui.button(training, "升级", 393, 61, 175, () => {
        if (ctx.current !== panel || ctx.game.state !== s || actionHintsBlocked(ctx.game)) return;
        ctx.confirmSpend({
            title: "淡紫儿训练", actionText: "确认升级", coins: cost.coins, detail: dmgText + "\n" + intervalText
        }, () => ctx.send({ type: "PATROL_UPGRADE" }));
    }, C.gold, 62, hints.upgrade);
    if (hints.upgrade) ctx.ui.actionBadge(upgrade, "PatrolUpgradeActionHint");

    const starCard = body.addChild(new Laya.Sprite()).pos(0, 472).size(body.width, 140);
    ctx.art.panel(starCard, "panel_card", starCard.width, starCard.height);
    const cards = s.patrol.skillCards!.skills.spin!.cards;
    const after = patrolSpinStats(level, undefined, ration, rhythm, rank + 1);
    ctx.ui.label(starCard, "升星", 24, 22, 84, 29, C.ink, true, 42);
    ctx.ui.starRank(starCard, rank, 102, 22, 88, 42, C.timber, 27);
    ctx.ui.label(starCard, "→", 193, 22, 48, 28, C.timber, true, 42).align = "center";
    ctx.ui.starRank(starCard, rank + 1, 242, 22, 95, 42, C.timber, 27);
    ctx.ui.label(starCard, `伤害 ${growthPreview(current.damage, after.damage)}`, 24, 74, 358, 25, C.green, true, 40).overflow = Laya.Text.SHRINK;
    ctx.ui.label(starCard, `同名卡 ${amount(cards)} / ${amount(patrolStarCardCost(rank))}`, 369, 12, 220, 24, hints.skillUpgrade ? C.green : C.muted, true, 37).align = "center";
    const star = ctx.ui.button(starCard, "升星", 393, 55, 175, () => {
        if (ctx.current === panel && ctx.game.state === s && !actionHintsBlocked(ctx.game))
            ctx.send({ type: "PATROL_SKILL_UPGRADE", mode: PATROL_MODE.spin, stars: rank });
    }, C.gold, 62, hints.skillUpgrade);
    star.name = `PatrolSkillUpgrade:${PATROL_MODE.spin}`;
    if (hints.skillUpgrade) ctx.ui.actionBadge(star, "PatrolSkillActionHint");
}
