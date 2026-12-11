import { FEATURE_WINS } from "../../config/DailyTaskConfig";
import { nightRewardMultiplier } from "../../config/ShopConfig";
import type { nightVictoryReward } from "../../game/VillageQueries";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { SIDE_FEATURES } from "../config/TacticUiConfig";
import { PanelContext } from "./PanelContext";
import { TacticDefinition } from "../../config/TacticConfig";

export type NightResult = ReturnType<typeof nightVictoryReward> & {
    night: number;
    rewardDie?: number;
    patrol?: { deployments: number; kills: number };
};

/** 实际表现秒。落星完成后单独展示加成，延续预览中的先评级、再跳币节奏。 */
const REVEAL = { dropStart: .29, drop: .16, gap: .23, bounce: .27, score: .14, count: .46, sparks: .44 } as const;
const easeOut = (progress: number) => 1 - (1 - Math.max(0, Math.min(1, progress))) ** 3;

export function drawNightResult(ctx: PanelContext, result: NightResult, flying: boolean, collect: () => void, safeHeight: number) {
    const patrol = result.patrol && (result.patrol.deployments || result.patrol.kills) ? result.patrol : undefined;
    const rows: [string, number][] = [
        [result.rewardDie === undefined ? "守村基础奖励" : `守村基础（骰子 ×${nightRewardMultiplier(result.rewardDie)}）`, result.base]
    ];
    if (result.sewing) rows.push(["工厂追加", result.sewing]);
    if (result.boss) rows.push(["击败首领", result.boss]);
    const top = 151, cardY = 244, rowHeight = 37, rowStart = 124;
    const bonusY = rowStart + rows.length * rowHeight + 6, cardH = bonusY + 61;
    const width = UI.contentWidth - 2 * UI.scrollGutter;
    const patrolY = cardY + cardH + 8, content = patrol ? patrolY + 50 : cardY + cardH;
    const collectHeight = 74, footerGap = 15, bottom = 30;
    const fixed = top + footerGap + collectHeight + bottom;
    const viewport = Math.max(1, Math.min(content, safeHeight - 32 - fixed));
    const box = ctx.modal("守村成功", `第 ${result.night} 波结算`, false, { width: UI.panelWidth, height: fixed + viewport });

    const centerLine = (text: Laya.Text, center: number, align: "left" | "center" | "right" = "center") => {
        text.align = align; text.wordWrap = false; text.overflow = Laya.Text.SHRINK;
        text.y = center - ctx.ui.glyphInk(text).center;
        return text;
    };
    const centerButtonInk = (button: Laya.Sprite) => {
        const text = (button.getChildByName("buttonFace") as Laya.Sprite).getChildByName("buttonText") as Laya.Text;
        centerLine(text, button.height / 2);
    };
    // 关闭键和共用标题栏中线一致，保留在外框内。关闭与收下走同一胜利演出出口。
    const close = ctx.ui.button(box, "×", UI.panelWidth - 28 - 52, 32, 52, collect, C.red, 52, !flying);
    centerButtonInk(close);

    // 超短屏限定滚动区域，标题和操作固定。普通、滚动两种状态使用同一条面板中线。
    const body = new Laya.Sprite().size(width, content);
    body.name = "NightVictoryBody";
    if (viewport < content) {
        const scroll = new ScrollList(UI.contentWidth + UI.scrollGutter, viewport, content);
        scroll.pos((UI.panelWidth - UI.contentWidth) / 2, top); box.addChild(scroll);
        body.pos((UI.contentWidth - width) / 2, 0); scroll.content.addChild(body);
        if (flying && viewport < cardY + 70) scroll.revealRow(cardY, 70);
    } else {
        body.pos((UI.panelWidth - width) / 2, top); box.addChild(body);
    }

    const starBoard = new Laya.Sprite().size(width, 178);
    starBoard.name = "NightVictoryStars";
    ctx.art.panel(starBoard, "panel_header_night", width, starBoard.height); body.addChild(starBoard);
    const stars = [width / 2 - 134, width / 2, width / 2 + 134].map((x, i) => {
        const size = i === 1 ? 102 : 91, y = 78;
        ctx.ui.image(starBoard, "icon_victory_star_slot", x - size / 2, y - size / 2, size);
        const sparks = new Laya.Sprite().pos(x, y); starBoard.addChild(sparks);
        const star = ctx.ui.image(starBoard, "icon_victory_star", x, y, size);
        star.name = `NightVictoryStar${i + 1}`; star.pivot(size / 2, size / 2);
        return { star, sparks, y };
    });
    const badge = new Laya.Sprite().pos((width - 144) / 2, 133).size(144, 32);
    badge.graphics.drawRoundRect(0, 0, 144, 32, 11, 11, 11, 11, C.petal); starBoard.addChild(badge);
    const grade = centerLine(ctx.ui.label(badge, "守村评价", 5, 0, 134, 24, C.ink, true, 32), 16);
    grade.name = "NightVictoryGrade";

    ctx.ui.image(body, "icon_night_shield", 16, 190, 36);
    centerLine(ctx.ui.label(body, "城门耐久", 61, 186, 125, 26, C.ink, true, 44), 208, "left");
    const barX = 196, barW = width - barX - 108;
    body.graphics.drawRoundRect(barX, 198, barW, 20, 8, 8, 8, 8, C.trim);
    if (result.gatePercent > 0) {
        const fill = (barW - 4) * result.gatePercent / 100, radius = Math.min(6, fill / 2);
        body.graphics.drawRoundRect(barX + 2, 200, fill, 16, radius, radius, radius, radius,
            result.stars === 3 ? C.selection : C.actionLip);
    }
    centerLine(ctx.ui.label(body, `${result.gatePercent}%`, width - 97, 186, 77, 28, C.green, true, 44), 208, "right");

    const card = new Laya.Sprite().pos(0, cardY).size(width, cardH);
    card.name = "NightVictoryReward";
    ctx.art.panel(card, "panel_card", width, cardH); body.addChild(card);
    const inset = 28, valueX = 340, valueWidth = width - valueX - inset;
    centerLine(ctx.ui.label(card, "本场获得", inset, 15, 242, 34, C.ink, true, 52), 41, "left");
    const coins = ctx.ui.image(card, "icon_coin", valueX - 42, 21, 40);
    const reward = centerLine(ctx.ui.label(card, `+${result.ordinaryTotal}`, valueX, 14, valueWidth, 40, C.green, true, 54), 41, "right");
    reward.name = "NightVictoryTotal";
    card.graphics.drawLine(inset, 73, width - inset, 73, C.trim, 1);
    centerLine(ctx.ui.label(card, "基础结算", inset, 81, 280, 26, C.ink, true, 38), 100, "left");
    centerLine(ctx.ui.label(card, String(result.ordinaryTotal), valueX, 81, valueWidth, 28, C.ink, true, 38), 100, "right");
    rows.forEach(([label, amountEarned], i) => {
        const y = rowStart + i * rowHeight;
        centerLine(ctx.ui.label(card, label, inset + 14, y, valueX - inset - 26, 24, C.muted, false, rowHeight), y + rowHeight / 2, "left");
        centerLine(ctx.ui.label(card, String(amountEarned), valueX, y, valueWidth, 25, C.muted, false, rowHeight), y + rowHeight / 2, "right");
    });
    card.graphics.drawLine(inset, bonusY, width - inset, bonusY, C.trim, 1);
    centerLine(ctx.ui.label(card, "星级加成", inset, bonusY + 10, 170, 26, C.ink, true, 37), bonusY + 28, "left");
    const chip = new Laya.Sprite().pos(206, bonusY + 11).size(110, 34);
    chip.graphics.drawRoundRect(0, 0, chip.width, chip.height, 10, 10, 10, 10, result.bonus ? C.fernArt : C.paper); card.addChild(chip);
    centerLine(ctx.ui.label(chip, `×${result.multiplier.toFixed(2)}`, 6, 0, chip.width - 12, 24, C.green, true, 34), 17);
    const bonus = centerLine(ctx.ui.label(card, `+${result.bonus}`, valueX, bonusY + 9, valueWidth, 28,
        result.bonus ? C.green : C.muted, true, 38), bonusY + 28, "right");
    bonus.name = "NightVictoryBonus";
    const streakCoins = result.bonus && !flying
        ? Array.from({ length: 4 }, () => ctx.ui.image(card, "icon_coin", 0, 0, 22)) : [];

    if (patrol) centerLine(ctx.ui.label(body, `淡紫儿出征 ${patrol.deployments} 人次 · 击败 ${patrol.kills} 名来敌`,
        10, patrolY, width - 20, 25, C.muted, true, 44), patrolY + 22);
    centerButtonInk(ctx.ui.centerButton(box, flying ? "正在收下…" : "收下", top + viewport + footerGap, collect,
        C.gold, !flying, UI.action.width, collectHeight));

    const lastStamp = REVEAL.dropStart + REVEAL.drop + (result.stars - 1) * REVEAL.gap;
    const bonusStart = lastStamp + REVEAL.score;
    const end = bonusStart + REVEAL.count + .14;
    const animate = (elapsed: number) => {
        const time = flying ? end : Math.min(elapsed, end);
        stars.forEach(({ star, sparks, y }, i) => {
            const age = time - REVEAL.dropStart - REVEAL.drop - i * REVEAL.gap;
            star.visible = i < result.stars && age >= -REVEAL.drop;
            sparks.visible = star.visible && age >= 0 && age < REVEAL.sparks;
            if (!star.visible) return;
            const fall = easeOut((age + REVEAL.drop) / REVEAL.drop), settle = Math.max(0, age) / REVEAL.bounce;
            const scale = age < 0 ? .76 + .24 * fall : 1 + .17 * Math.sin(settle * 8) * Math.max(0, 1 - settle);
            star.y = y - 33 * (1 - fall); star.scale(scale, scale); star.alpha = fall;
            if (!sparks.visible) return;
            const progress = age / REVEAL.sparks, radius = 46 + 21 * easeOut(progress);
            sparks.alpha = (1 - progress) ** 2;
            sparks.graphics.clear();
            sparks.graphics.drawCircle(0, 0, radius, null, C.petal, 2);
            for (let j = 0; j < 7; j++) {
                const angle = j * Math.PI * 2 / 7 + i * .42;
                const x = Math.cos(angle) * (radius + 8), y = Math.sin(angle) * (radius - 13);
                sparks.graphics.drawCircle(x, y, j % 2 ? 3 : 4, C.petal);
            }
        });
        const revealed = time >= bonusStart;
        const gradeText = revealed ? `${result.stars} 星` : "守村评价";
        if (grade.text !== gradeText) { grade.text = gradeText; centerLine(grade, 16); }
        chip.visible = bonus.visible = revealed;
        const increment = Math.round(result.bonus * easeOut((time - bonusStart) / REVEAL.count));
        const bonusText = `+${increment}`, totalText = `+${result.ordinaryTotal + increment}`;
        if (bonus.text !== bonusText) { bonus.text = bonusText; centerLine(bonus, bonusY + 28, "right"); }
        if (reward.text !== totalText) { reward.text = totalText; centerLine(reward, 41, "right"); }
        // 金币贴着数字的可见左侧，右端保持同一条金额对齐线。
        coins.x = Math.max(valueX - coins.width - 8, valueX + valueWidth - Math.ceil(reward.textWidth) - coins.width - 9);
        streakCoins.forEach((coin, i) => {
            const progress = (time - bonusStart - i * .063) / .32;
            coin.visible = progress > 0 && progress < 1;
            if (!coin.visible) return;
            coin.pos(246 + (coins.x + 9 - 246) * progress + i * 9 * (1 - progress),
                bonusY * (1 - progress) + 27 * progress - 36 * Math.sin(Math.PI * progress));
            coin.alpha = Math.sin(Math.PI * progress) ** .45;
        });
        return time < end;
    };

    return { box, sources: [coins], animate };
}

export function drawFeatureUnlock(ctx: PanelContext, index: number) {
    const entry = SIDE_FEATURES[index], width = 570, iconSize = 92;
    const box = ctx.modal("功能解锁", `首次守住 ${FEATURE_WINS[entry.panel]} 波`, false, { width, height: 340 });
    const icon = ctx.ui.image(box, entry.icon, (width - iconSize) / 2, 166, iconSize);
    ctx.ui.label(box, entry.unlock, UI.inset, 270, width - 2 * UI.inset, 28, C.cream, true, 40).align = "center";
    return { box, sources: [icon] };
}

export function drawTacticUnlock(ctx: PanelContext, tactic: TacticDefinition) {
    // 居中展示的 403 逻辑像素动态图标由 NightFlights 渲染。标题和名称留在其上下。
    const width = 528, height = 614, size = 122;
    const box = ctx.modal("新战技揭晓", "", false, { width, height });
    const icon = ctx.ui.image(box, tactic.icon, (width - size) / 2, (height - size) / 2, size);
    ctx.ui.label(box, tactic.name, 34, 527, width - 68, 36, C.cream, true, 52).align = "center";
    return { box, sources: [icon] };
}
