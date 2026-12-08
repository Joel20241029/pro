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

function modePicture(ctx: PanelContext, parent: Laya.Sprite, rapid: boolean, x: number, y: number) {
    if (rapid) ctx.ui.image(parent, "patrol_rapid_gun", x, y, 185, 132);
    else ctx.ui.image(parent, PATROL_CARD_ART.spin.icon, x, y, 185, 132);
}

export function drawPatrolPanel(ctx: PanelContext, s: GameState, panel: Panel, availableHeight: number = UI.panelHeight) {
    const current = s.night ? patrolCaptain(s) : undefined, level = s.patrol.level;
    const day = s.phase === "DAY";
    const selectedMode = s.night ? s.night.patrolMode : selectedPatrolMode(s);
    const mode = selectedMode ?? PATROL_MODE.spin;
    const rapid = mode === PATROL_MODE.rapid;
    const canManage = day && !actionHintsBlocked(ctx.game);
    const hints = patrolActionHints(s, !canManage);
    const back = () => ctx.open(panel.back ?? { type: "patrol" }, true);
    const ration = !!(s.patrol.rationReady || s.night?.patrolRation);
    const wide = !!(s.patrol.radiusReady || s.night?.patrolWideImpact);
    const spinRank = patrolSkillStars(s, PATROL_MODE.spin), rapidRank = patrolSkillStars(s, PATROL_MODE.rapid);
    const spinStats = patrolSpinStats(level, current, ration, s.wave?.rhythm, spinRank);
    const rapidStats = patrolSpinStats(level, current, false, s.wave?.rhythm, rapidRank);
    const spinName = PATROL.spin.name, rapidName = PATROL_CARD_ART.rapid.name;
    const details = [];
    if (spinRank) details.push({
        title: "旋甩", body: `每次 ${amount(spinStats.damage)} 伤害，每 ${secondsAtBattlePace(spinStats.seconds, nightPace(s.night))} 秒就绪。松手后投出一人。落点圈内所有敌人受到相同伤害。`
    });
    if (rapidRank) details.push({
        title: "连发", body: `点下方空白处开一炮，后拉瞄准连射。每发 ${amount(patrolRapidDamage(rapidStats.damage, s.wave?.rhythm))} 伤害，${amount(patrolRapidCapacity(level, s.wave?.rhythm))} 发/仓，每秒 ${patrolRapidNumbers(s.wave?.rhythm).shotsPerSecond} 发。松手保留余弹，打空后 ${patrolReloadSeconds(current, s.wave?.rhythm)} 秒补满。`
    });
    if (!details.length) details.push({ title: "出战条件", body: "抽到技能并选用后即可出征。" });
    if (panel.type === "patrolSkillInfo" && (panel.id === PATROL_MODE.spin || panel.id === PATROL_MODE.rapid)) {
        const choice = panel.id, gun = choice === PATROL_MODE.rapid;
        const rank = patrolSkillStars(s, choice);
        if (!rank) { ctx.open(panel.back!, true); return; }
        const rhythm = s.wave?.rhythm;
        const stats = (stars: number) => {
            const attack = patrolSpinStats(level, current, !gun && ration, rhythm, stars);
            return gun ? [
                ["每发伤害", amount(patrolRapidDamage(attack.damage, rhythm))],
                ["弹仓", `${patrolRapidCapacity(level, rhythm)} 发`],
                ["射速", `${patrolRapidNumbers(rhythm).shotsPerSecond} 发/秒`],
                ["补弹", `${patrolReloadSeconds(current, rhythm)} 秒`]
            ] : [
                ["砸地伤害", amount(attack.damage)],
                ["就绪间隔", `${secondsAtBattlePace(attack.seconds, nightPace(s.night))} 秒`],
                ["砸地半径", amount(new PatrolSpin(attack, wide ? true : undefined, rhythm, true).radius)]
            ];
        };
        const before = stats(rank), after = stats(rank + 1);
        const height = Math.min(605, availableHeight - 28);
        const box = ctx.modal(PATROL_CARD_ART[choice].name, "", true, { width: UI.panelWidth, height });
        ctx.ui.backButton(box, back, "PatrolSkillInfoBack");
        const table = new Laya.Sprite().pos(UI.inset, 121).size(UI.contentWidth, 72 + before.length * 66);
        box.addChild(table);
        ctx.art.panel(table, "panel_card", table.width, table.height);
        ctx.ui.label(table, `当前 ${rank} 星`, 214, 20, 150, 28, C.timber, true, 40).align = "center";
        ctx.ui.label(table, `下一级 ${rank + 1} 星`, 400, 20, 175, 28, C.timber, true, 40).align = "center";
        before.forEach(([label, value], i) => {
            const y = 72 + i * 66;
            table.graphics.drawLine(25, y - 9, table.width - 25, y - 9, C.trim, 2);
            ctx.ui.label(table, label, 27, y, 172, 27, C.ink, true, 43);
            ctx.ui.label(table, value, 214, y, 150, 27, C.ink, false, 43).align = "center";
            const next = after[i][1];
            ctx.ui.label(table, next, 400, y, 175, 27, next !== value ? C.green : C.muted, true, 43).align = "center";
        });
        const cards = s.patrol.skillCards?.skills[choice]?.cards ?? 0;
        ctx.ui.label(box, `当前房屋 ${level} 级 · 同名卡 ${amount(cards)} / ${amount(patrolStarCardCost(rank))}`,
            UI.inset, table.y + table.height + 22, UI.contentWidth, 24, C.ink, false, 42).align = "center";
        return;
    }
    if (panel.type === "patrolModes") {
        const showShop = day && Object.values(PATROL_MODE).every(choice => patrolSkillStars(s, choice) > 0);
        const height = showShop ? 649 : 554;
        const box = ctx.modal("淡紫儿技能", "", true, { width: UI.panelWidth, height }, details);
        ctx.ui.backButton(box, back, "PatrolModesBack");
        for (const [i, choice] of [PATROL_MODE.spin, PATROL_MODE.rapid].entries()) {
            const gun = choice === PATROL_MODE.rapid, selected = selectedMode === choice;
            const rank = patrolSkillStars(s, choice), cards = s.patrol.skillCards?.skills[choice]?.cards ?? 0;
            const card = new Laya.Sprite(); card.pos(UI.inset, 120 + i * 192); card.size(UI.contentWidth, 174); box.addChild(card);
            card.name = rank ? `PatrolMode:${choice}` : `PatrolMode:unknown:${i}`;
            ctx.art.panel(card, "panel_card", card.width, card.height);
            ctx.ui.choiceState(card, selected);
            if (!rank) {
                unknownCardArt(ctx, card, 34, 20, 144, 132);
                ctx.ui.label(card, "尚未发现", 213, 30, 352, 32, C.muted, true, 47);
                if (day) {
                    const link = ctx.ui.button(card, "去商城抽卡 ›", 213, 103, 233, () => openCardShop(ctx, panel), C.green, 60, canManage);
                    link.name = "PatrolSkillShopLink";
                }
                continue;
            }
            modePicture(ctx, card, gun, 15, 20);
            ctx.ui.label(card, PATROL_CARD_ART[choice].name, 213, 10, 352, 32, C.ink, true, 47);
            const summary = `${rank} 星 · 同名卡 ${amount(cards)} / ${amount(patrolStarCardCost(rank))}`;
            ctx.ui.label(card, summary, 213, 58, 355, 25, C.muted, false, 41).overflow = Laya.Text.SHRINK;
            const info = ctx.ui.button(card, "资料", 205, 104, 109,
                () => ctx.open({ type: "patrolSkillInfo", id: choice, back: panel }), C.muted, 52);
            info.name = `PatrolSkillInfo:${choice}`;
            if (day) {
                const select = ctx.ui.button(card, selected ? "已选用" : "选用", 324, 104, 109, () => {
                    if (ctx.current !== panel || panel.id || actionHintsBlocked(ctx.game)) return;
                    panel.id = choice;
                    ctx.send({ type: "PATROL_MODE", mode: choice });
                }, C.green, 52, !selected && canManage);
                select.name = `PatrolSkillEquip:${choice}`;
                const upgradeReady = patrolSkillUpgradeReason(s, choice) === null;
                const star = ctx.ui.button(card, "升星", 443, 104, 109, () => {
                    if (ctx.current === panel && !actionHintsBlocked(ctx.game))
                        ctx.send({ type: "PATROL_SKILL_UPGRADE", mode: choice, stars: rank });
                }, C.gold, 52, upgradeReady && canManage);
                star.name = `PatrolSkillUpgrade:${choice}`;
                if (choice === PATROL_MODE.spin && hints.activateBuff) ctx.ui.cellActionBadge(card, "PatrolBuffActionHint");
                else if (upgradeReady && canManage) ctx.ui.cellActionBadge(card, "PatrolSkillActionHint");
            }
        }
        if (showShop) {
            const link = ctx.ui.centerButton(box, "去商城抽卡 ›", 518, () => openCardShop(ctx, panel),
                C.green, canManage, 250, 70);
            link.name = "PatrolSkillsShopLink";
        }
        return;
    }
    if (panel.type === "patrolUpgrade") {
        const reason = patrolUpgradeReason(s);
        const box = ctx.modal(`升级${PATROL.building}`, "", true, { width: UI.panelWidth, height: reason ? 644 : 596 });
        ctx.ui.backButton(box, back, "PatrolUpgradeBack");
        ctx.ui.image(box, PATROL_BOOTH_FRAME, 103, 112, 145, 137);
        ctx.ui.label(box, `${amount(level)} 级 → ${amount(level + 1)} 级`, 268, 148, 342, 39, C.ink, true, 60);
        const gains = new Laya.Sprite(); gains.pos(UI.inset, 263); box.addChild(gains);
        ctx.art.panel(gains, "panel_card", UI.contentWidth, 135);
        if (spinRank) ctx.ui.image(gains, PATROL_CARD_ART.spin.icon, 20, 6, 49, 54);
        else unknownCardArt(ctx, gains, 20, 7, 48, 50);
        ctx.ui.label(gains, spinRank ? "旋甩　伤害提升、补员更快" : "发现这张卡后可查看升级效果", 89, 9, 490, 28, C.ink, true, 52);
        if (rapidRank) ctx.ui.image(gains, "patrol_rapid_gun", 12, 74, 65, 47);
        else unknownCardArt(ctx, gains, 20, 74, 48, 50);
        ctx.ui.label(gains, rapidRank ? `连发　弹仓增加 ${patrolRapidNumbers(s.wave?.rhythm).roundsPerLevel} 发`
            : "发现这张卡后可查看升级效果", 89, 74, 490, 28, C.ink, true, 50);
        ctx.ui.coinCost(box, s, patrolCost(s), 121, 415, 425, 54);
        if (reason) ctx.ui.costReason(box, reason, UI.inset, 472, UI.contentWidth, 42, 25);
        const confirm = ctx.ui.centerButton(box, "确认升级", reason ? 532 : 484, () => {
            if (ctx.current !== panel || panel.pendingPatrolLevel !== undefined || s.patrol.level !== level) return;
            panel.pendingPatrolLevel = level + 1;
            ctx.send({ type: "PATROL_UPGRADE" });
        }, C.gold, canManage && !reason, 258, 68);
        if (canManage && !reason) ctx.ui.actionBadge(confirm, "PatrolUpgradeActionHint");
        return;
    }

    const buff = ration || wide;
    const box = ctx.modal(PATROL.building, "", true, { width: UI.panelWidth, height: buff ? 622 : 571 },
        [{ title: "出战设置", body: "可在商城用彩蛋券抽卡。白天可以选用已学会的技能；同名卡可用于升星。" },
            ...details, ...(spinRank ? [{ title: "村中传闻", body: "他本想把衣服甩远，没想到衣服还在，自己先飞了。" }] : [])]);
    if (panel.back) ctx.ui.backButton(box, back, "PatrolDetailBack");
    ctx.ui.image(box, PATROL_BOOTH_FRAME, 82, 113, 213, 193);
    ctx.ui.label(box, `${amount(level)} 级`, 338, 136, 237, 44, C.ink, true, 65);
    const upgrade = ctx.ui.button(box, "升级", 331, 216, 202, () => ctx.open({ type: "patrolUpgrade", back: panel }), C.gold, 65);
    if (hints.upgrade) ctx.ui.actionBadge(upgrade, "PatrolUpgradeActionHint");

    const active = new Laya.Sprite().size(UI.contentWidth, buff ? 250 : 200); active.pos(UI.inset, 325); box.addChild(active);
    ctx.art.panel(active, "panel_card", active.width, active.height);
    if (selectedMode) modePicture(ctx, active, rapid, 16, 32);
    else unknownCardArt(ctx, active, 60, 46, 99, 108);
    ctx.ui.label(active, "守夜打法", 221, 15, 350, 25, C.muted, false, 40);
    ctx.ui.label(active, selectedMode ? rapid ? rapidName : spinName : "尚未学会技能", 221, 58, 354, 32, C.ink, true, 50);
    ctx.ui.button(active, "管理技能", 221, 121, selectedMode ? 226 : 132, () => ctx.open({ type: "patrolModes", back: panel }), C.gold, 60);
    if (!selectedMode && day) {
        const label = "去商城抽卡 ›";
        const link = ctx.ui.button(active, label, 365, 121, 207, () => openCardShop(ctx, panel), C.green, 60, canManage);
        link.name = "PatrolHomeShopLink";
    }
    if (hints.activateBuff || hints.openingDraw || hints.skillUpgrade) ctx.ui.cellActionBadge(active, "PatrolBuffActionHint");
    if (buff) {
        const effect = ration && wide ? "伤害、范围提升" : ration ? "伤害提升" : "范围提升";
        const applied = s.night?.patrolRation || s.night?.patrolWideImpact;
        const when = !spinRank ? "待发现对应技能" : applied ? "本夜旋甩生效" : "下次旋甩生效";
        ctx.ui.label(active, `${effect} · ${when}`, 17, 194, 566, 25, C.timber, true, 40).align = "center";
    }
}
