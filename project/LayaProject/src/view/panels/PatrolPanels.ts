import { PATROL, PATROL_CARD_ART, PATROL_MODE } from "../../config/PatrolConfig";
import { nightPace, secondsAtBattlePace } from "../../config/RuleConfig";
import { GameState } from "../../game/GameState";
import { patrolUpgradeReason, patrolCaptain, patrolCost, patrolSkillUpgradeReason, patrolSpinStats } from "../../game/PatrolRules";
import { patrolSkillStars, patrolStarCardCost, selectedPatrolMode } from "../../game/PatrolSkills";
import { PatrolSpin } from "../../game/PatrolSpin";
import { patrolRapidCapacity, patrolRapidDamage, patrolRapidNumbers, patrolReloadSeconds } from "../../game/PatrolRapid";
import { C, UI } from "../UiTheme";
import { PATROL_BOOTH_FRAME } from "../BuildingLayout";
import { amount } from "../ViewText";
import { Panel, PanelContext } from "./PanelContext";
import { actionHintsBlocked } from "../ActionHints";
import { patrolActionHints } from "../PatrolActionHints";
import { openCardShop } from "./CardDrawNavigation";
import { unknownCardArt } from "./PanelCards";

export function drawPatrolPanel(ctx: PanelContext, s: GameState, panel: Panel, availableHeight: number = UI.panelHeight) {
    const day = s.phase === "DAY", level = s.patrol.level, rhythm = s.wave?.rhythm;
    const captain = s.night ? patrolCaptain(s) : undefined;
    const selectedMode = s.night ? s.night.patrolMode : selectedPatrolMode(s);
    const canManage = day && !actionHintsBlocked(ctx.game);
    const hints = patrolActionHints(s, !canManage);
    const ration = !!(s.patrol.rationReady || s.night?.patrolRation);
    const wide = !!(s.patrol.radiusReady || s.night?.patrolWideImpact);
    const choices = [PATROL_MODE.spin, PATROL_MODE.rapid] as const;
    const top = 109, cardTop = 114, cardHeight = day ? 244 : 166, cardGap = 14;
    const cardsEnd = cardTop + cardHeight * choices.length + cardGap;
    const shopY = cardsEnd + 16, shopHeight = 54;
    const bodyHeight = day ? shopY + shopHeight : cardsEnd;
    const height = Math.min(top + bodyHeight + 22, availableHeight - 24);
    const box = ctx.modal(PATROL.building, "", true, { width: UI.panelWidth, height }, [
        { title: "技能与同名卡", body: "在商城用彩蛋券抽取技能。守村前选择一种出战。同名卡可用于升星。" },
        ...(patrolSkillStars(s, PATROL_MODE.spin) ? [{
            title: PATROL_CARD_ART.spin.name, body: "两人就位后，按住任一人下拉，松手砸地。落点圈内的敌人受到相同伤害。"
        }] : []),
        ...(patrolSkillStars(s, PATROL_MODE.rapid) ? [{
            title: PATROL_CARD_ART.rapid.name, body: "轻点下方空白处开一炮，按住后拉可瞄准连发。松手保留余弹，打空后补满。"
        }] : [])
    ]);
    if (panel.back) ctx.ui.backButton(box, () => ctx.open(panel.back!, true), "PatrolDetailBack");

    // 短屏等比收紧整块内容，保留两张卡的按钮和升星引导目标在同一视口内。
    const scale = Math.min(1, (height - top - 22) / bodyHeight);
    const body = box.addChild(new Laya.Sprite()).size(UI.contentWidth, bodyHeight);
    body.pos((box.width - UI.contentWidth * scale) / 2, top).scale(scale, scale);
    const house = body.addChild(new Laya.Sprite()).size(UI.contentWidth, 98);
    ctx.art.panel(house, "panel_card", house.width, house.height);
    ctx.ui.image(house, PATROL_BOOTH_FRAME, 12, 4, 110, 90);
    ctx.ui.label(house, `房屋 ${amount(level)} 级`, 131, 10, 233, 30, C.ink, true, 39);
    if (day) {
        const reason = patrolUpgradeReason(s), cost = patrolCost(s);
        ctx.ui.iconValue(house, "icon_coin", amount(cost.coins), 131, 52, 273, 32, reason ? C.muted : C.ink, 24, "left");
        const upgrade = ctx.ui.button(house, "升级房屋", 420, 22, 154, () => {
            if (ctx.current !== panel || ctx.game.state !== s || actionHintsBlocked(ctx.game)) return;
            ctx.confirmSpend({
                title: `升级${PATROL.building}`, actionText: "确认升级", image: PATROL_BOOTH_FRAME, coins: cost.coins,
                detail: `${amount(level)} 级 → ${amount(level + 1)} 级\n旋甩伤害提升、补员更快，连发弹仓 +${patrolRapidNumbers(rhythm).roundsPerLevel} 发`
            }, () => ctx.send({ type: "PATROL_UPGRADE" }));
        }, C.gold, 54, canManage && !reason);
        if (reason) ctx.ui.label(house, reason, 252, 52, 151, 21, C.muted, false, 32).overflow = Laya.Text.SHRINK;
        if (hints.upgrade) ctx.ui.actionBadge(upgrade, "PatrolUpgradeActionHint");
    } else {
        ctx.ui.label(house, "守村结束后可切换或升级", 131, 51, 423, 23, C.muted, false, 33);
    }

    for (const [i, choice] of choices.entries()) {
        const rank = patrolSkillStars(s, choice), selected = selectedMode === choice;
        const card = body.addChild(new Laya.Sprite()).pos(0, cardTop + i * (cardHeight + cardGap)).size(UI.contentWidth, cardHeight);
        card.name = rank ? `PatrolMode:${choice}` : `PatrolMode:unknown:${i}`;
        ctx.art.panel(card, "panel_card", card.width, card.height);
        ctx.ui.choiceState(card, selected);
        if (!rank) {
            const artY = (cardHeight - 120) / 2;
            unknownCardArt(ctx, card, 26, artY, 104, 120);
            ctx.ui.label(card, "尚未发现", 151, artY + 22, 421, 32, C.muted, true, 43);
            ctx.ui.label(card, "可在商城抽取淡紫儿技能", 151, artY + 65, 421, 24, C.muted, false, 35);
            continue;
        }

        const gun = choice === PATROL_MODE.rapid, cards = s.patrol.skillCards?.skills[choice]?.cards ?? 0;
        const picture = PATROL_CARD_ART[choice];
        ctx.ui.image(card, picture.icon, 17, 50, 112, 108);
        ctx.ui.label(card, picture.name, 21, 9, 340, 30, C.ink, true, 39);
        ctx.ui.label(card, `${rank} 星${selected && !day ? " · 已选用" : ""}`, 386, 10, 163, 24, C.timber, true, 38).align = "right";

        const stats = patrolSpinStats(level, captain, !gun && ration, rhythm, rank);
        const damage = gun ? patrolRapidDamage(stats.damage, rhythm) : stats.damage;
        const values = gun ? [
            ["单发伤害", amount(damage)],
            ["弹仓", `${amount(patrolRapidCapacity(level, rhythm))} 发`],
            ["射速", `${patrolRapidNumbers(rhythm).shotsPerSecond} 发/秒`],
            ["补弹", `${patrolReloadSeconds(captain, rhythm)} 秒`]
        ] : [
            ["砸地伤害", amount(damage)],
            ["就绪间隔", `${secondsAtBattlePace(stats.seconds, nightPace(s.night))} 秒`],
            ["砸地半径", amount(new PatrolSpin(stats, wide ? true : undefined, rhythm, true).radius)]
        ];
        const statX = 146, statY = 55, statWidth = 432, statHeight = 73, column = statWidth / values.length;
        card.graphics.drawRoundRect(statX, statY, statWidth, statHeight, 10, 10, 10, 10, C.lightEdge, C.trim, 1.5);
        values.forEach(([name, value], index) => {
            const x = statX + column * index;
            if (index > 0) card.graphics.drawLine(x, statY + 12, x, statY + statHeight - 12, C.trim, 1);
            ctx.ui.label(card, name, x + 5, statY + 7, column - 10, 19, C.muted, false, 26).align = "center";
            const number = ctx.ui.label(card, value, x + 5, statY + 35, column - 10, 24, C.ink, true, 29);
            number.align = "center"; number.overflow = Laya.Text.SHRINK;
        });

        if (!gun && (ration || wide)) {
            const effect = ration && wide ? "伤害与范围加成" : ration ? "伤害加成" : "范围加成";
            const applied = s.night?.patrolRation || s.night?.patrolWideImpact;
            card.graphics.drawRoundRect(statX, 133, statWidth, 27, 8, 8, 8, 8, C.fernArt);
            ctx.ui.label(card, `${effect} · ${applied ? "本场生效" : "下次旋甩生效"}`, statX + 8, 133, statWidth - 16, 19, C.green, true, 27).align = "center";
        }
        if (!day) continue;

        const next = patrolSpinStats(level, captain, !gun && ration, rhythm, rank + 1);
        const nextDamage = gun ? patrolRapidDamage(next.damage, rhythm) : next.damage;
        const actionY = 168, sectionHeight = 61, buttonY = actionY + 5, buttonHeight = 51;
        card.graphics.drawRoundRect(21, actionY, 312, sectionHeight, 9, 9, 9, 9, C.paper, C.trim, 1);
        card.graphics.drawLine(145, actionY + 8, 145, actionY + sectionHeight - 8, C.trim, 1);
        ctx.ui.label(card, "同名卡", 27, actionY + 5, 110, 19, C.muted, false, 24).align = "center";
        ctx.ui.label(card, `${amount(cards)} / ${amount(patrolStarCardCost(rank))}`, 27, actionY + 32, 110, 21, C.ink, true, 24)
            .align = "center";
        ctx.ui.label(card, "升星伤害", 153, actionY + 5, 171, 19, C.muted, false, 24).align = "center";
        const upgradeDamage = ctx.ui.label(card, `${amount(damage)} → ${amount(nextDamage)}`, 153, actionY + 32, 171, 21, C.green, true, 24);
        upgradeDamage.align = "center"; upgradeDamage.overflow = Laya.Text.SHRINK;
        const equip = ctx.ui.button(card, selected ? "已选用" : "选用", 353, buttonY, 108, () => {
            if (ctx.current === panel && ctx.game.state === s && !actionHintsBlocked(ctx.game))
                ctx.send({ type: "PATROL_MODE", mode: choice });
        }, C.green, buttonHeight, canManage && !selected);
        equip.name = `PatrolSkillEquip:${choice}`;
        const upgradeReady = patrolSkillUpgradeReason(s, choice) === null;
        const star = ctx.ui.button(card, "升星", 471, buttonY, 107, () => {
            if (ctx.current === panel && ctx.game.state === s && !actionHintsBlocked(ctx.game))
                ctx.send({ type: "PATROL_SKILL_UPGRADE", mode: choice, stars: rank });
        }, C.gold, buttonHeight, upgradeReady && canManage);
        star.name = `PatrolSkillUpgrade:${choice}`;
        if (choice === PATROL_MODE.spin && hints.activateBuff) ctx.ui.cellActionBadge(card, "PatrolBuffActionHint");
        else if (upgradeReady && canManage) ctx.ui.cellActionBadge(card, "PatrolSkillActionHint");
    }

    if (day) {
        const link = ctx.ui.centerButton(body, "去商城抽卡 ›", shopY, () => openCardShop(ctx, panel, "patrol"), C.green, canManage, 240, shopHeight);
        link.name = "PatrolHomeShopLink";
        if (hints.openingDraw) ctx.ui.actionBadge(link, "PatrolDrawActionHint");
    }
}
