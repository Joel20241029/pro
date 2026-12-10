import { ZHAIYI } from "../../config/ZhaiyiHeroConfig";
import { HERO_CARD_ROSTER, heroFullPortrait } from "../../config/HeroCardConfig";
import { HERO_TEAM } from "../../config/HeroTeamConfig";
import { selectedHeroes } from "../../game/HeroTeam";
import { ERNAN } from "../../config/ErnanHeroConfig";
import { ZHAO } from "../../config/ZhaoHeroConfig";
import { nightRewardMultiplier } from "../../config/ShopConfig";
import { PATROL, PATROL_CARD_ART, PATROL_MODE } from "../../config/PatrolConfig";
import { HERO, SONGLEI } from "../../config/HeroConfig";
import { DELIVERY_HERO } from "../../config/DeliveryHeroConfig";
import { selectedPatrolMode } from "../../game/PatrolSkills";
import { openCardShop } from "./CardDrawNavigation";
import { unknownCardArt } from "./PanelCards";
import { featureUnlocked } from "../../config/DailyTaskConfig";
import { tacticDefinition } from "../../config/TacticConfig";
import { ENEMIES } from "../../game/GameConfig";
import { enemyPreview, FLOATFACE_BOSS, SNAIL_TAUNT, TRACTOR_BOSS, type EnemyKind } from "../../config/EnemyConfig";
import { WAVE_RHYTHM } from "../../config/DefenseConfig";
import { NIGHT_PACE } from "../../config/RuleConfig";
import { GameState } from "../../game/GameState";
import { gateCapacity } from "../../game/Growth";
import { economy } from "../../game/VillageRules";
import { equippedTactics } from "../../game/Tactics";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount } from "../ViewText";
import { Panel, PanelContext } from "./PanelContext";
import { ResourceProgress } from "../ResourceProgress";
import { actionHintsBlocked } from "../ActionHints";
import { tacticActionReady } from "./TacticLoadoutPanels";
import { cardArt } from "./PanelCards";

/** 词缀沿用战斗配置，在备战首页和敌情窗显示。 */
const AFFIX_NAME = { NONE: "常规来敌", FAST: "疾行来袭", STURDY: "坚韧来袭", GROUP: "结队来袭" } as const;
// 新夜 FAST 只减血，沿用原枚举保留种子、词缀分布与已保存的队列。
const affixName = (s: GameState) => s.wave!.affix === "FAST" && (!s.night || s.night.paceRules === NIGHT_PACE.rules)
    ? "轻装来袭" : AFFIX_NAME[s.wave!.affix];
/** 备战视觉尺寸。短屏缩小内容窗口，启动操作和分包进度始终放在窗口下方。 */
const PREPARATION = { top: 115, overview: 150, supplies: 150, tactics: 138, patrol: 112, hero: 112, gap: 13, progress: 72, warning: 36 } as const;

function patrolPicture(ctx: PanelContext, parent: Laya.Sprite, rapid: boolean, x: number, y: number, size: number) {
    if (rapid) ctx.ui.image(parent, "patrol_rapid_gun", x, y, size, size);
    else ctx.ui.image(parent, PATROL_CARD_ART.spin.icon, x, y, size, size);
}

function drawNightDetails(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    const wave = s.wave!, balance = economy(s);
    const counts = new Map<string, number>();
    for (const entry of wave.entries) counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
    const enemies = Object.entries(ENEMIES).filter(([kind]) => counts.has(kind)).sort(([, a], [, b]) => Number(b.boss) - Number(a.boss));
    const listTop = 201, rowHeight = 148, balancesHeight = balance.boss ? 204 : 158, footerGap = 18;
    const fixed = listTop + balancesHeight + footerGap + UI.action.bottom;
    const height = Math.min(available - UI.action.bottom, fixed + enemies.length * rowHeight);
    const listHeight = height - fixed;
    const box = ctx.modal("敌情与收支", "", true, { width: UI.panelWidth, height });
    if (p.back) ctx.ui.backButton(box, () => ctx.open(p.back!, true));
    const headline = new Laya.Sprite(); headline.pos(UI.inset, 111); box.addChild(headline);
    ctx.art.panel(headline, "panel_card", UI.contentWidth, 76);
    ctx.ui.image(headline, "icon_night_shield", 20, 8, 60);
    const heading = ctx.ui.label(headline, `${affixName(s)} · 来敌 ${amount(wave.entries.length, true)} 名`, 96, 8, 464, 31, C.ink, true, 60);
    heading.overflow = Laya.Text.SHRINK;
    const rows = new ScrollList(UI.contentWidth, listHeight, enemies.length * rowHeight, p.scroll, offset => p.scroll = offset);
    rows.pos(UI.inset, listTop); box.addChild(rows);
    rows.setVirtualRows(enemies.length, rowHeight, (i, row) => {
        const [kind, enemy] = enemies[i], width = UI.contentWidth - UI.scrollGutter;
        const currentWave = s.phase === "DAY" && wave.rhythm === WAVE_RHYTHM.cardTuned;
        const view = enemyPreview(kind as EnemyKind, currentWave || s.night?.floatfaceBossRules === FLOATFACE_BOSS.rule,
            currentWave || s.night?.tractorBossRules === TRACTOR_BOSS.rule,
            s.phase === "DAY" || s.night?.snailTauntRules === SNAIL_TAUNT.rule);
        ctx.art.panel(row, "panel_card", width, rowHeight - 9);
        if (ctx.resources.ready("night")) cardArt(ctx, row, ctx.art.frameId(`${view.art}_walk`, 0, false), 12, 7, 126, 126, enemy.boss ? C.petal : C.paper);
        const label = ctx.ui.label(row, view.name, 154, 40, 393, 31, C.ink, true, 46);
        label.wordWrap = false; label.overflow = Laya.Text.SHRINK;
        const brief = ctx.ui.label(row, view.brief, 154, 87, 385, 25, C.muted, false, 38);
        brief.wordWrap = false; brief.overflow = Laya.Text.SHRINK;
        ctx.ui.label(row, `${enemy.boss ? "首领 " : ""}×${amount(counts.get(kind)!, true)}`, 154, 10, 385, 24, enemy.boss ? C.red : C.green, true, 31);
    });
    const balances = new Laya.Sprite(), balancesTop = listTop + listHeight + footerGap;
    balances.pos(UI.inset, balancesTop); box.addChild(balances);
    ctx.art.panel(balances, "panel_card", UI.contentWidth, balancesHeight);
    const expected: [string, number][] = [
        ["守村基础奖励", balance.base], ["工厂追加", balance.sewing]
    ];
    if (balance.boss) expected.push(["首领奖励", balance.boss]);
    expected.push(["守村奖励合计", balance.total]);
    expected.forEach(([name, coins], i) => {
        const y = 12 + i * 45;
        ctx.ui.label(balances, name, 22, y, 236, 25, C.ink, false, 40);
        ctx.ui.iconValue(balances, "icon_coin", `+${amount(coins, true)}`, 281, y, 278, 40, C.green, 26, "left");
    });
}

export function drawWavePanel(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    if (p.type === "nightDetails") return drawNightDetails(ctx, s, p, available);
    const day = s.phase === "DAY", balance = economy(s), wave = s.wave!;
    const built = s.towers.filter(t => t.kind), staffed = built.filter(t => t.operator).length;
    const mode = selectedPatrolMode(s), rapid = mode === PATROL_MODE.rapid;
    const controls = rapid ? "轻点下方空白处开一炮，按住后拉可瞄准连射。" : "两人就位后，按住任一人下拉，松手砸地。";
    if (p.type === "nightPatrolHelp") {
        if (!mode) {
            const box = ctx.modal("淡紫儿技能", "", true, { width: 540, height: 345 });
            if (p.back) ctx.ui.backButton(box, () => ctx.open(p.back!, true));
            unknownCardArt(ctx, box, 207, 118, 126, 120);
            if (day) ctx.ui.centerButton(box, "去商城抽卡 ›", 254, () => openCardShop(ctx, p), C.green, true, 235, 61);
            return;
        }
        const box = ctx.modal(rapid ? PATROL.rapid.name : PATROL.spin.name, "", true, { width: 540, height: 345 });
        if (p.back) ctx.ui.backButton(box, () => ctx.open(p.back!, true));
        patrolPicture(ctx, box, rapid, (box.width - 144) / 2, 109, 144);
        const text = ctx.ui.label(box, controls, UI.inset, 261, box.width - 2 * UI.inset, 29, C.ink, true, 50);
        text.align = "center"; text.valign = "middle"; text.overflow = Laya.Text.SHRINK;
        return;
    }
    const warnings = [
        staffed < built.length ? `还有 ${built.length - staffed} 座塔无人驻守` : ""
    ].filter(Boolean);
    const loading = ctx.resources.states.night, preparing = !ctx.resources.ready("night"), failed = loading.phase === "FAILED";
    const v = PREPARATION, overviewHeight = v.overview + warnings.length * v.warning;
    const fullHeight = overviewHeight + v.supplies + v.tactics + v.patrol + v.hero + 4 * v.gap;
    const controlsHeight = UI.action.bottom + UI.action.pairHeight + 20 + (preparing ? v.progress : 0);
    const bodyHeight = Math.min(fullHeight, available - UI.action.bottom - controlsHeight - v.top);
    const height = v.top + bodyHeight + controlsHeight;
    const box = ctx.modal(ctx.game.bossTrialActive ? "首领试战" : "守村准备", "", true, { width: UI.panelWidth, height });
    const body = new ScrollList(UI.contentWidth, bodyHeight, fullHeight, p.scroll, offset => p.scroll = offset);
    const cardWidth = UI.contentWidth - UI.scrollGutter;
    body.pos(UI.inset, v.top); box.addChild(body);

    const threat = new Laya.Sprite(); body.content.addChild(threat);
    ctx.art.panel(threat, "panel_card", cardWidth, overviewHeight);
    ctx.ui.image(threat, "icon_night_shield", 20, 17, 112);
    ctx.ui.label(threat, `第 ${s.day} 波 · ${affixName(s)}`, 151, 12, 405, 26, C.muted, false, 34);
    ctx.ui.label(threat, `来敌 ${amount(wave.entries.length, true)} 名`, 151, 46, 410, 40, C.ink, true, 54);
    if (ctx.game.heroTrialActive)
        ctx.ui.iconValue(threat, "icon_tactic_shield", "英雄试战 · 无塔 · 城门无敌", 151, 103, 402, 36, C.ink, 26, "left");
    else
        ctx.ui.iconValue(threat, "icon_build", `${staffed}/${built.length} 已驻守`, 151, 103, 402, 36, C.ink, 26, "left");
    warnings.forEach((message, i) => {
        const warning = ctx.ui.label(threat, message, 23, v.overview - 3 + i * v.warning, cardWidth - 46, 24, C.red, true, v.warning);
        warning.overflow = Laya.Text.SHRINK;
    });

    const supplies = new Laya.Sprite(); supplies.y = overviewHeight + v.gap; body.content.addChild(supplies);
    ctx.art.panel(supplies, "panel_card", cardWidth, v.supplies);
    const entries = ["守住后可得", s.rewardDie === undefined ? "其中工厂追加" : "骰子影响基础奖励", "城门耐久"];
    entries.forEach((name, i) => ctx.ui.label(supplies, name, 22, 10 + 44 * i, 205, 26, C.ink, true, 40));
    ctx.ui.iconValue(supplies, "icon_coin", `+${amount(balance.total, true)}`, 361, 10, 193, 40, C.green, 27);
    if (s.rewardDie === undefined) ctx.ui.iconValue(supplies, "icon_coin", `+${amount(balance.sewing, true)}`, 361, 54, 193, 40, C.green, 27);
    else ctx.ui.label(supplies, `×${nightRewardMultiplier(s.rewardDie)}`, 362, 54, 192, 27, C.timber, true, 40).align = "center";
    const gate = ctx.ui.label(supplies, `${amount(s.gate, true)}/${amount(gateCapacity(s), true)}`, 262, 98, 294, 27, C.ink, true, 40);
    gate.align = "right"; gate.wordWrap = false; gate.overflow = Laya.Text.SHRINK;

    const strip = new Laya.Sprite().size(cardWidth, v.tactics); strip.y = supplies.y + v.supplies + v.gap; body.content.addChild(strip);
    ctx.art.panel(strip, "panel_card", cardWidth, v.tactics);
    ctx.ui.label(strip, "出战战技", 22, 12, 420, 25, C.muted, true, 30);
    const selected = equippedTactics(s).filter(id => id !== null).map(id => tacticDefinition(id, s.wave?.rhythm)), cell = 134;
    if (!selected.length) ctx.ui.label(strip, "未携带战技", 22, 49, 400, 31, C.ink, true, 52);
    for (const [i, tactic] of selected.entries()) {
        const x = 22 + i * cell, artSize = 56;
        ctx.ui.image(strip, tactic.icon, x + (cell - artSize) / 2, 43, artSize - 4);
        const name = ctx.ui.label(strip, tactic.name, x + 5, 96, cell - 10, 25, C.ink, true, 33);
        name.align = "center";
        name.wordWrap = false; name.overflow = Laya.Text.SHRINK;
    }
    if (featureUnlocked(s.legacy.bestNight, "tactics")) {
        const blocked = actionHintsBlocked(ctx.game);
        ctx.ui.button(strip, "更换", 445, 41, 116, () => ctx.open({ type: "tactics", back: p }), C.green, 56, day && !blocked);
        if (day && !blocked && tacticActionReady(s)) ctx.ui.cellActionBadge(strip, "TacticActionHint");
    }
    const patrol = new Laya.Sprite(); patrol.y = strip.y + v.tactics + v.gap; body.content.addChild(patrol);
    ctx.art.panel(patrol, "panel_card", cardWidth, v.patrol);
    if (mode) patrolPicture(ctx, patrol, rapid, 14, 7, 98);
    else unknownCardArt(ctx, patrol, 30, 15, 68, 81);
    ctx.ui.label(patrol, "淡紫儿打法", 132, 17, 240, 25, C.muted, false, 31);
    const patrolName = ctx.ui.label(patrol, !mode ? "尚未学会技能" : rapid ? PATROL.rapid.name : PATROL.spin.name,
        132, 49, 240, 32, mode ? C.ink : C.muted, true, 49);
    patrolName.overflow = Laya.Text.SHRINK;
    if (mode) {
        ctx.ui.button(patrol, "设置", 381, 29, 114, () => ctx.open({ type: "patrol", back: p }), C.green, 56, day);
        ctx.ui.button(patrol, "?", 505, 29, 56, () => ctx.open({ type: "nightPatrolHelp", back: p }), C.muted, 56);
    } else if (day) {
        const link = ctx.ui.button(patrol, "去商城抽卡 ›", 365, 29, 196,
            () => openCardShop(ctx, p), C.green, 56);
        link.name = "WavePatrolShopLink";
    }
    const portraits = HERO_CARD_ROSTER;
    const team = selectedHeroes(s);
    const heroRow = new Laya.Sprite();
    heroRow.y = patrol.y + v.patrol + v.gap; body.content.addChild(heroRow);
    ctx.art.panel(heroRow, "panel_card", cardWidth, v.hero);
    const teamCount = ctx.ui.label(heroRow, `出战英雄 ${team.length}/${HERO_TEAM.limit}`, 16, 40, 154, 22, C.ink, true, 33);
    teamCount.wordWrap = false; teamCount.overflow = Laya.Text.SHRINK;
    for (let index = 0; index < HERO_TEAM.limit; index++) {
        const hero = portraits.find(entry => entry.actorId === team[index]);
        const x = 172 + index * 84;
        if (hero) {
            ctx.ui.image(heroRow, heroFullPortrait(hero), x + 9, 10, 53);
            const name = ctx.ui.label(heroRow, hero.name, x - 1, 66, 78, 18, C.muted, true, 29);
            name.align = "center"; name.wordWrap = false; name.overflow = Laya.Text.SHRINK;
        } else {
            ctx.ui.label(heroRow, "空位", x + 13, 43, 60, 21, C.muted, false, 27);
        }
    }
    if (!ctx.game.heroTrialActive)
        ctx.ui.button(heroRow, team.length ? "更换" : "选英雄", 445, 28, 116, () => ctx.open({ type: "heroCommittee", back: p }), C.green, 56, day);

    const buttonTop = height - UI.action.bottom - UI.action.pairHeight;
    if (preparing) {
        const progressCard = new Laya.Sprite(); progressCard.pos(UI.inset, buttonTop - v.progress); box.addChild(progressCard);
        progressCard.graphics.drawRoundRect(0, 0, cardWidth, 62, 13, 13, 13, 13, C.paper, C.trim, 2);
        const progress = new ResourceProgress("panel");
        progress.setWidth(cardWidth - 24);
        progress.pos(12, 0);
        progressCard.addChild(progress);
        progress.watch("正在准备守村", loading);
    }
    ctx.ui.button(box, "敌情与收支", UI.inset + 20, buttonTop, 236,
        () => ctx.open({ type: "nightDetails", back: p }), C.muted, UI.action.pairHeight);
    ctx.ui.button(box, preparing && failed ? "重试准备守村" : "开始守村", UI.inset + 288, buttonTop, 290, () => {
        if (preparing) void ctx.resources.ensure("night");
        else ctx.send({ type: "NIGHT" }, false);
    }, C.gold, UI.action.pairHeight, day && (!preparing || failed));
}
