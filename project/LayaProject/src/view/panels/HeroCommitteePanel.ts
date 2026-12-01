import { ZHAIYI } from "../../config/ZhaiyiHeroConfig";
import { zhaiyiDamage, zhaiyiRecruitmentReason } from "../../game/ZhaiyiSortie";
import { HERO_TEAM } from "../../config/HeroTeamConfig";
import { selectedHeroes } from "../../game/HeroTeam";
import { ERNAN } from "../../config/ErnanHeroConfig";
import { ernanDamage, ernanRecruitmentReason } from "../../game/ErnanSortie";
import { ZHAO } from "../../config/ZhaoHeroConfig";
import { DELIVERY_HERO as DELIVERY } from "../../config/DeliveryHeroConfig";
import { HERO, SONGLEI } from "../../config/HeroConfig";
import type { GameState, HeroChoice } from "../../game/GameState";
import { deliveryDamage, deliveryRecruitmentReason, zhaoDamage, zhaoRecruitmentReason } from "../../game/DeliverySortie";
import { heroStrikeDamage, songLeiRecruitmentReason } from "../../game/HeroSortie";
import { RULE } from "../../config/RuleConfig";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount } from "../ViewText";
import { actionHintsBlocked } from "../ActionHints";
import { HERO_COMMITTEE_FRAME } from "../config/VillageSceneConfig";
import { cardArt } from "./PanelCards";
import type { Panel, PanelContext } from "./PanelContext";

type RosterEntry = {
    id: HeroChoice; name: string; frame: string;
    skill: string; describe: (state: GameState) => string; lore: string;
    recruitment?: {
        unlocked: (state: GameState) => boolean;
        reason: (state: GameState) => string | null;
        cost: { coins: number };
        command: "RECRUIT_DELIVERY" | "RECRUIT_SONGLEI" | "RECRUIT_ZHAO" | "RECRUIT_ERNAN" | "RECRUIT_ZHAIYI";
    };
};

const ROSTER: readonly RosterEntry[] = [
    { id: HERO.actorId, name: HERO.name, frame: `${HERO.spritePrefix}_down_idle`,
        skill: "双瓶连挥",
        describe: s => {
            const damage = heroStrikeDamage(s.day, s.wave?.rhythm);
            return [
                `每 ${HERO.duel.interval} 秒连打两瓶，瞄准同一敌人`,
                `单瓶伤害 ${amount(damage)}，对首领 ${amount(Math.floor(damage * HERO.duel.bossMultiplier))}`,
                `单人出战 ${HERO.extendedSortieSeconds / RULE.battleSpeed} 秒，回村休息 ${Math.round(HERO.restSeconds / RULE.battleSpeed * 10) / 10} 秒`
            ].join("\n");
        },
        lore: "文明里村首任村长。相传他提着两只旧酒瓶守过村口，碰响一只，就知道另一只也该出手了。" },
    { id: DELIVERY.actorId, name: DELIVERY.name, frame: `${DELIVERY.spritePrefix}_down_idle`,
        skill: DELIVERY.attackName,
        describe: s => [
            `每 ${DELIVERY.solo.intervalSeconds} 秒一投，直击 ${amount(deliveryDamage(s.day, s.wave?.rhythm))}`,
            `最多溅射 ${DELIVERY.solo.splashTargets} 只，各受 ${Math.round(DELIVERY.solo.splashRatio * 100)}% 伤害`,
            `命中减速 ${Math.round(DELIVERY.patrol.slow * 100)}%，持续 ${DELIVERY.patrol.slowSeconds} 秒`,
            `单人下车出战 ${Math.round(DELIVERY.solo.fightSeconds / RULE.battleSpeed * 10) / 10} 秒，回村休息 ${Math.round(DELIVERY.solo.restSeconds / RULE.battleSpeed * 10) / 10} 秒`
        ].join("\n"),
        lore: DELIVERY.lore,
        recruitment: { unlocked: s => s.deliveryUnlocked === true, reason: deliveryRecruitmentReason,
            cost: DELIVERY.recruitment, command: "RECRUIT_DELIVERY" } },
    { id: SONGLEI.actorId, name: SONGLEI.name, frame: `${SONGLEI.spritePrefix}_down_idle`,
        skill: SONGLEI.attackName,
        describe: s => [
            `先打最靠近城门的怪物，麻痹后换目标`,
            `单棍伤害 ${amount(heroStrikeDamage(s.day, s.wave?.rhythm, true, true))}，每棍 ${SONGLEI.paralysis.chancePercent}% 概率麻痹`,
            `普通怪停步 ${SONGLEI.paralysis.seconds / RULE.battleSpeed} 秒，首领 ${SONGLEI.paralysis.bossSeconds / RULE.battleSpeed} 秒`
        ].join("\n"),
        lore: SONGLEI.lore,
        recruitment: { unlocked: s => s.songLeiUnlocked === true, reason: songLeiRecruitmentReason,
            cost: SONGLEI.recruitment, command: "RECRUIT_SONGLEI" } },
    { id: ZHAO.actorId, name: ZHAO.name, frame: `${ZHAO.spritePrefix}_down_idle`, skill: ZHAO.attackName,
        describe: s => [
            `远程单体伤害 ${amount(zhaoDamage(s.day, s.wave?.rhythm))}`,
            `${ZHAO.lift.chancePercent}% 概率升空停步，落地追加 ${Math.round(ZHAO.lift.fallRatio * 100)}% 摔落伤害`,
            "抬高后送回统一刷怪入口，落地再受伤"
        ].join("\n"),
        lore: ZHAO.lore,
        recruitment: { unlocked: s => s.zhaoUnlocked === true, reason: zhaoRecruitmentReason,
            cost: ZHAO.recruitment, command: "RECRUIT_ZHAO" } },
    { id: ERNAN.actorId, name: ERNAN.name, frame: `${ERNAN.spritePrefix}_down_idle`, skill: ERNAN.attackName,
        describe: s => [
            `中距离横扫，主目标伤害 ${amount(ernanDamage(s.day, s.wave?.rhythm))}`,
            `每次命中有 ${ERNAN.spice.chancePercent}% 几率加辣，二楠与塔对其伤害 +${Math.round((ERNAN.spice.multiplier - 1) * 100)}%`,
            `加辣持续 ${ERNAN.spice.displaySeconds} 秒，重复触发刷新。二楠整夜在外作战`
        ].join("\n"),
        lore: ERNAN.lore,
        recruitment: { unlocked: s => s.ernanUnlocked === true, reason: ernanRecruitmentReason,
            cost: ERNAN.recruitment, command: "RECRUIT_ERNAN" } },
    { id: ZHAIYI.actorId, name: ZHAIYI.name, frame: `${ZHAIYI.spritePrefix}_down_idle`, skill: ZHAIYI.auraName,
        describe: s => [
            `贴身下砸，单次伤害 ${amount(zhaiyiDamage(s.day, s.wave?.rhythm))}`,
            `光环每秒扣圈内怪物原始最大生命的 ${ZHAIYI.aura.percent}%`,
            `普攻有 ${ZHAIYI.weakness.chancePercent}% 概率压低上限 ${ZHAIYI.weakness.percent}%，首领 ${ZHAIYI.weakness.bossPercent}%`,
            `持续 ${ZHAIYI.weakness.displaySeconds} 秒，可刷新，到期不回血`
        ].join("\n"),
        lore: ZHAIYI.lore,
        recruitment: { unlocked: s => s.zhaiyiUnlocked === true, reason: zhaiyiRecruitmentReason,
            cost: ZHAIYI.recruitment, command: "RECRUIT_ZHAIYI" } }
];

// 只让卡片内容滚动。名单、详情和阵容顶部使用同一面板尺寸。
const LAYOUT = { width: 668, inset: 25, lineupTop: 104, lineupHeight: 86,
    listTop: 202, viewport: 520, screenRatio: .56, bottom: 20, footer: 75,
    rowHeight: 242, detailHeight: 320, gap: 10 } as const;
const contentWidth = LAYOUT.width - LAYOUT.inset * 2;

export function drawHeroCommittee(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    const equipped = selectedHeroes(s);
    const detail = ROSTER.find(hero => hero.id === (p.heroPreview ?? p.id));
    const listHeight = Math.min(LAYOUT.viewport, Math.floor(available * LAYOUT.screenRatio),
        available - LAYOUT.listTop - LAYOUT.footer - LAYOUT.bottom);
    const box = ctx.modal(HERO.committeeName, "", true,
        { width: LAYOUT.width, height: LAYOUT.listTop + listHeight + LAYOUT.footer });
    const back = () => {
        if (detail) { p.heroPreview = undefined; p.id = undefined; ctx.refresh(); }
        else if (p.back) ctx.open(p.back, true);
        else ctx.close();
    };
    if (detail || p.back) ctx.ui.backButton(box, back, "heroCommittee:back");
    else ctx.ui.image(box, HERO_COMMITTEE_FRAME, 36, 29, 65, 60);

    const slotWidth = (contentWidth - (HERO_TEAM.limit - 1) * LAYOUT.gap) / HERO_TEAM.limit;
    for (let index = 0; index < HERO_TEAM.limit; index++) {
        const hero = ROSTER.find(entry => entry.id === equipped[index]);
        const slot = new Laya.Sprite();
        slot.name = `HeroTeamSlot:${index + 1}`;
        box.addChild(slot);
        slot.pos(LAYOUT.inset + index * (slotWidth + LAYOUT.gap), LAYOUT.lineupTop).size(slotWidth, LAYOUT.lineupHeight);
        ctx.art.panel(slot, "panel_card", slotWidth, LAYOUT.lineupHeight);
        if (hero) cardArt(ctx, slot, hero.frame, 7, 7, 62, 70);
        const label = ctx.ui.label(slot, hero?.name ?? "空位", hero ? 71 : 22, 38,
            slotWidth - (hero ? 77 : 26), 24, hero ? C.ink : C.muted, true, 34);
        label.wordWrap = false; label.overflow = Laya.Text.SHRINK;
        ctx.ui.label(slot, `出场 ${index + 1}`, hero ? 71 : 22, 12, slotWidth - 78, 18, C.muted, false, 24);
    }
    const contentHeight = detail ? LAYOUT.detailHeight : ROSTER.length * (LAYOUT.rowHeight + LAYOUT.gap) - LAYOUT.gap;
    const list = new ScrollList(contentWidth, listHeight, contentHeight, detail ? 0 : p.scroll,
        offset => { if (!detail) p.scroll = offset; });
    list.pos(LAYOUT.inset, LAYOUT.listTop);
    box.addChild(list);
    const rowWidth = contentWidth - UI.scrollGutter;
    const canAct = () => ctx.current === p && !actionHintsBlocked(ctx.game);
    for (const [index, hero] of (detail ? [detail] : ROSTER).entries()) {
        const selected = equipped.includes(hero.id);
        const recruit = hero.recruitment && !hero.recruitment.unlocked(s) ? hero.recruitment : undefined;
        const reason = recruit?.reason(s) ?? null;
        const card = new Laya.Sprite();
        card.name = `heroCommittee:${hero.id}`;
        const height = detail ? LAYOUT.detailHeight : LAYOUT.rowHeight;
        card.pos(0, index * (LAYOUT.rowHeight + LAYOUT.gap)).size(rowWidth, height);
        list.content.addChild(card);
        ctx.art.panel(card, "panel_card", rowWidth, height);
        if (detail) cardArt(ctx, card, hero.frame, 12, 7, 76, 72);
        else cardArt(ctx, card, hero.frame, 16, 16, 180, 210);
        const textX = detail ? 100 : 216;
        const textWidth = detail ? 252 : rowWidth - textX - 16;
        const name = ctx.ui.label(card, hero.name, textX, detail ? 9 : 35,
            textWidth, detail ? 32 : 39, C.ink, true, detail ? 37 : 48);
        name.wordWrap = false; name.overflow = Laya.Text.SHRINK;
        ctx.ui.label(card, reason ?? hero.skill, textX, detail ? 45 : 91,
            textWidth, detail ? 23 : 27, C.muted, false, detail ? 30 : 55);
        if (!detail) ctx.ui.button(card, "资料", textX, 157, 100, () => {
            p.heroPreview = hero.id; ctx.refresh();
        }, C.muted, 51);
        const enabled = canAct() && !reason && (recruit || (selected ? equipped.length > 1 : equipped.length < HERO_TEAM.limit));
        ctx.ui.button(card, recruit ? "招募" : selected ? "移出" : "选入", detail ? rowWidth - 124 : textX + 114,
            detail ? 18 : 157, 112, () => {
            if (!canAct() || !enabled) return;
            if (recruit) {
                ctx.confirmSpend({ title: `招募${hero.name}`, actionText: "确认招募", image: hero.frame,
                    detail: "招募后可安排出战。", coins: recruit.cost.coins, showBadge: true },
                () => ctx.send({ type: recruit.command }));
            } else {
                const ids = selected ? equipped.filter(id => id !== hero.id) : [...equipped, hero.id];
                ctx.send({ type: "SET_HERO_TEAM", ids });
            }
        }, selected ? C.muted : C.gold, 51, !!enabled);
        if (recruit && enabled) ctx.ui.cellActionBadge(card, "HeroRecruitHint");
        if (detail) {
            card.graphics.drawLine(20, 86, rowWidth - 20, 86, C.trim, 2);
            const skill = ctx.ui.label(card, hero.describe(s), 24, 93, rowWidth - 48, 24, C.muted, false, 96);
            skill.leading = 2;
            skill.wordWrap = true;
            skill.overflow = Laya.Text.SHRINK;
            const teamProfile = HERO_TEAM.profiles[hero.id as keyof typeof HERO_TEAM.profiles];
            const seconds = (value: number) => Math.round(value / RULE.battleSpeed * 10) / 10;
            const teamTiming = teamProfile
                ? `组队驻场约 ${seconds(teamProfile.fightSeconds)} 秒 · 休息 ${seconds(teamProfile.restSeconds)} 秒`
                : "组队时也整夜留在城外";
            ctx.ui.label(card, teamTiming, 24, 191, rowWidth - 48, 23, C.green, true, 25);
            ctx.ui.label(card, "村中传闻", 24, 219, rowWidth - 48, 25, C.ink, true, 26);
            const lore = ctx.ui.label(card, hero.lore, 24, 248, rowWidth - 48, 24, C.muted, false, 64);
            lore.leading = 2;
            lore.wordWrap = true; lore.overflow = Laya.Text.SHRINK;
        }
    }
    const buttonWidth = 150;
    const full = equipped.length === HERO_TEAM.limit;
    ctx.ui.label(box, full ? "阵容已满，可先移出一位" : `今晚已选 ${equipped.length} / ${HERO_TEAM.limit} 位`,
        LAYOUT.inset + 6, LAYOUT.listTop + listHeight + 15, 406, 22, C.muted, false, 45);
    ctx.ui.button(box, detail ? "返回名单" : "完成", LAYOUT.width - LAYOUT.inset - buttonWidth,
        LAYOUT.listTop + listHeight + 10, buttonWidth, back, C.green, 52);
}
