import { FEATURE_WINS } from "../../config/DailyTaskConfig";
import type { nightVictoryReward } from "../../game/VillageQueries";
import { C, UI } from "../UiTheme";
import { SIDE_FEATURES } from "../config/TacticUiConfig";
import { PanelContext } from "./PanelContext";
import { TacticDefinition } from "../../config/TacticConfig";

export type NightResult = ReturnType<typeof nightVictoryReward> & {
    night: number;
    /** 村民收益只显示在战斗明细外，不能并入飞币金额和星级倍率。 */
    labor?: number;
    /** 胜利才入账的当铺正收益。只加到显示合计，守村评级和奖励倍率沿用原值。 */
    pawnIncome?: number;
    patrol?: { deployments: number; kills: number };
};

/** 实际表现秒。落星完成后单独展示加成，延续预览中的先评级、再跳币节奏。 */
const REVEAL = { dropStart: .29, drop: .16, gap: .23, bounce: .27, score: .14, count: .46, sparks: .44 } as const;
/** 放大星星与底槽，预留落星回弹和底部评价牌的空间，单位为面板逻辑像素。 */
const VICTORY_LAYOUT = {
    regular: {
        top: 151, footerGap: 15, collectHeight: 74, bottom: 30,
        board: { height: 216, center: 90, spread: 151, middle: 140, side: 124, badgeY: 174, badgeH: 32, drop: 33 },
        rewardGap: 16, totalCenter: 41, totalFont: 40, divider: 73, baseCenter: 100,
        rowStart: 124, rowHeight: 37, bonusHeight: 61, patrolHeight: 50
    },
    compact: {
        top: 147, footerGap: 12, collectHeight: 58, bottom: 22,
        board: { height: 162, center: 65, spread: 144, middle: 114, side: 102, badgeY: 131, badgeH: 26, drop: 22 },
        rewardGap: 12, totalCenter: 24, totalFont: 34, divider: 46, baseCenter: 62,
        rowStart: 78, rowHeight: 26, bonusHeight: 44, patrolHeight: 34
    }
} as const;
const easeOut = (progress: number) => 1 - (1 - Math.max(0, Math.min(1, progress))) ** 3;

export function drawNightResult(ctx: PanelContext, result: NightResult, flying: boolean, collect: () => void, safeHeight: number) {
    const patrol = result.patrol && (result.patrol.deployments || result.patrol.kills) ? result.patrol : undefined;
    const rows: [string, number][] = [
        ["守村基础奖励", result.base]
    ];
    if (result.special !== undefined) rows.push([result.moneyBags ? "钱袋实收" : "特殊守村追加", result.special]);
    if (result.boss) rows.push(["击败首领", result.boss]);
    if (result.pawnIncome) rows.push(["明波当铺收入", result.pawnIncome]);
    const regular = VICTORY_LAYOUT.regular, margin = 24;
    const regularHeight = regular.top + regular.board.height + regular.rewardGap + regular.rowStart +
        rows.length * regular.rowHeight + 6 + regular.bonusHeight + (patrol ? 8 + regular.patrolHeight : 0) +
        regular.footerGap + regular.collectHeight + regular.bottom;
    const compact = regularHeight > safeHeight - margin;
    const layout = compact ? VICTORY_LAYOUT.compact : regular;
    const { top, footerGap, collectHeight, bottom, board, rowHeight, rowStart, totalCenter, baseCenter } = layout;
    const cardY = board.height + layout.rewardGap;
    const bonusY = rowStart + rows.length * rowHeight + 6, cardH = bonusY + layout.bonusHeight;
    const width = UI.contentWidth - 2 * UI.scrollGutter;
    const patrolY = cardY + cardH + 8, content = patrol ? patrolY + layout.patrolHeight : cardY + cardH;
    const fixed = top + footerGap + collectHeight + bottom;
    // 紧凑布局仍需容纳多项奖励和巡防明细时，按可用高度等比收整正文。
    const bodyScale = Math.min(1, Math.max(1, safeHeight - margin - fixed) / content);
    const bodyHeight = content * bodyScale;
    const challenge = result.special !== undefined;
    const subtitle = challenge ? `接下来守第 ${result.night} 波 · 连胜不变` : result.labor === undefined ? `第 ${result.night} 波结算` : "";
    const box = ctx.modal(challenge ? "附加关挑战成功" : "守村成功", subtitle, false, { width: UI.panelWidth, height: fixed + bodyHeight });

    const centerLine = (text: Laya.Text, center: number, align: "left" | "center" | "right" = "center") => {
        text.align = align; text.wordWrap = false; text.overflow = Laya.Text.SHRINK;
        text.y = center - ctx.ui.glyphInk(text).center;
        return text;
    };
    if (result.labor !== undefined) {
        const label = centerLine(ctx.ui.label(box, `第 ${result.night} 波 · 村民待领`, 0, 0, 320, 26, C.muted, false, 42), 124, "right");
        const icon = ctx.ui.iconValue(box, "icon_coin", `+${result.labor}`, 0, 0, 223, 42, C.green, 27, "left");
        const group = icon.parent as Laya.Sprite;
        const value = group.getChildByName("readoutText") as Laya.Text;
        const width = Math.min(label.width, Math.ceil(label.textWidth));
        const start = (box.width - width - 12 - value.x - value.width) / 2;
        label.x = start + width - label.width;
        group.pos(start + width + 12, 124 - ctx.ui.glyphInk(value).center);
    }
    const centerButtonInk = (button: Laya.Sprite) => {
        const text = (button.getChildByName("buttonFace") as Laya.Sprite).getChildByName("buttonText") as Laya.Text;
        centerLine(text, button.height / 2);
    };
    // 关闭键和共用标题栏中线一致，保留在外框内。关闭与回村走同一胜利演出出口。
    const close = ctx.ui.button(box, "×", UI.panelWidth - 28 - 52, 32, 52, collect, C.red, 52, !flying);
    centerButtonInk(close);

    const body = new Laya.Sprite().size(width, content).scale(bodyScale, bodyScale);
    body.name = "NightVictoryBody";
    body.pos((UI.panelWidth - width * bodyScale) / 2, top); box.addChild(body);

    const starBoard = new Laya.Sprite().size(width, board.height);
    starBoard.name = "NightVictoryStars";
    ctx.art.panel(starBoard, "panel_header_night", width, starBoard.height); body.addChild(starBoard);
    const stars = [width / 2 - board.spread, width / 2, width / 2 + board.spread].map((x, i) => {
        const size = i === 1 ? board.middle : board.side, y = board.center;
        ctx.ui.image(starBoard, "icon_victory_star_slot", x - size / 2, y - size / 2, size);
        const sparks = new Laya.Sprite().pos(x, y); starBoard.addChild(sparks);
        const star = ctx.ui.image(starBoard, "icon_victory_star", x, y, size);
        star.name = `NightVictoryStar${i + 1}`; star.pivot(size / 2, size / 2);
        return { star, sparks, y };
    });
    const badge = new Laya.Sprite().pos((width - 144) / 2, board.badgeY).size(144, board.badgeH);
    badge.graphics.drawRoundRect(0, 0, 144, board.badgeH, 11, 11, 11, 11, C.petal); starBoard.addChild(badge);
    const badgeCenter = board.badgeH / 2;
    const grade = centerLine(ctx.ui.label(badge, "守村评价", 5, 0, 134, 24, C.ink, true, board.badgeH), badgeCenter);
    grade.name = "NightVictoryGrade";
    const rank = ctx.ui.starRank(badge, result.stars, 5, 0, 134, board.badgeH).parent as Laya.Sprite;
    rank.visible = false;

    const card = new Laya.Sprite().pos(0, cardY).size(width, cardH);
    card.name = "NightVictoryReward";
    ctx.art.panel(card, "panel_card", width, cardH); body.addChild(card);
    const inset = 28, valueX = 340, valueWidth = width - valueX - inset;
    const totalHeight = compact ? 40 : 54;
    centerLine(ctx.ui.label(card, "本场获得", inset, 0, 242, compact ? 29 : 34, C.ink, true, totalHeight), totalCenter, "left");
    const coinSize = compact ? 34 : 40;
    const coins = ctx.ui.image(card, "icon_coin", valueX - 42, totalCenter - coinSize / 2, coinSize);
    const reward = centerLine(ctx.ui.label(card, `+${result.ordinaryTotal}`, valueX, 0, valueWidth, layout.totalFont,
        C.green, true, totalHeight), totalCenter, "right");
    reward.name = "NightVictoryTotal";
    card.graphics.drawLine(inset, layout.divider, width - inset, layout.divider, C.trim, 1);
    const baseHeight = compact ? 28 : 38;
    centerLine(ctx.ui.label(card, "奖励明细", inset, 0, 280, compact ? 24 : 26, C.ink, true, baseHeight), baseCenter, "left");
    rows.forEach(([label, amountEarned], i) => {
        const y = rowStart + i * rowHeight;
        centerLine(ctx.ui.label(card, label, inset + 14, y, valueX - inset - 26, 24, C.muted, false, rowHeight), y + rowHeight / 2, "left");
        centerLine(ctx.ui.label(card, String(amountEarned), valueX, y, valueWidth, 25, C.muted, false, rowHeight), y + rowHeight / 2, "right");
    });
    card.graphics.drawLine(inset, bonusY, width - inset, bonusY, C.trim, 1);
    const bonusCenter = bonusY + (compact ? 22 : 28), chipHeight = compact ? 28 : 34;
    centerLine(ctx.ui.label(card, "星级加成", inset, 0, 170, compact ? 24 : 26, C.ink, true, chipHeight), bonusCenter, "left");
    const chip = new Laya.Sprite().pos(206, bonusCenter - chipHeight / 2).size(110, chipHeight);
    chip.graphics.drawRoundRect(0, 0, chip.width, chip.height, 10, 10, 10, 10, result.bonus ? C.fernArt : C.paper); card.addChild(chip);
    centerLine(ctx.ui.label(chip, `×${result.multiplier.toFixed(2)}`, 6, 0, chip.width - 12, 24, C.green, true, chipHeight), chipHeight / 2);
    const bonus = centerLine(ctx.ui.label(card, `+${result.bonus}`, valueX, 0, valueWidth, compact ? 24 : 28,
        result.bonus ? C.green : C.muted, true, chipHeight), bonusCenter, "right");
    bonus.name = "NightVictoryBonus";
    const streakCoins = result.bonus && !flying
        ? Array.from({ length: 4 }, () => ctx.ui.image(card, "icon_coin", 0, 0, 22)) : [];

    if (patrol) centerLine(ctx.ui.label(body, `淡紫儿出征 ${patrol.deployments} 人次 · 击败 ${patrol.kills} 名来敌`,
        10, patrolY, width - 20, 25, C.muted, true, layout.patrolHeight), patrolY + layout.patrolHeight / 2);
    centerButtonInk(ctx.ui.centerButton(box, flying ? "正在回村…" : "回村", top + bodyHeight + footerGap, collect,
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
            star.y = y - board.drop * (1 - fall); star.scale(scale, scale); star.alpha = fall;
            if (!sparks.visible) return;
            const progress = age / REVEAL.sparks, radius = star.width / 2 - 5 + 17 * easeOut(progress);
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
        grade.visible = !revealed;
        rank.visible = revealed;
        chip.visible = bonus.visible = revealed;
        const increment = Math.round(result.bonus * easeOut((time - bonusStart) / REVEAL.count));
        const bonusText = `+${increment}`, totalText = `+${result.ordinaryTotal + increment}`;
        if (bonus.text !== bonusText) { bonus.text = bonusText; centerLine(bonus, bonusCenter, "right"); }
        if (reward.text !== totalText) { reward.text = totalText; centerLine(reward, totalCenter, "right"); }
        // 金币贴着数字的可见左侧，右端保持同一条金额对齐线。
        coins.x = Math.max(valueX - coins.width - 8, valueX + valueWidth - Math.ceil(reward.textWidth) - coins.width - 9);
        streakCoins.forEach((coin, i) => {
            const progress = (time - bonusStart - i * .063) / .32;
            coin.visible = progress > 0 && progress < 1;
            if (!coin.visible) return;
            coin.pos(246 + (coins.x + 9 - 246) * progress + i * 9 * (1 - progress),
                bonusY * (1 - progress) + (coins.y + 6) * progress - (compact ? 24 : 36) * Math.sin(Math.PI * progress));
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
