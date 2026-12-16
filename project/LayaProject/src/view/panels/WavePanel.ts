import { CAODAZHUANG } from "../../config/CaodazhuangHeroConfig";
import { SPECIAL_NIGHTS, specialPercent } from "../../config/SpecialNightConfig";
import { drawSpecialCard, specialCardHeight } from "../SpecialNightView";
import { HERO_CARD_ROSTER, heroFullPortrait } from "../../config/HeroCardConfig";
import { HERO_TEAM } from "../../config/HeroTeamConfig";
import { selectedHeroes } from "../../game/HeroTeam";
import { PATROL, PATROL_MODE } from "../../config/PatrolConfig";
import { patrolSkillStars } from "../../game/PatrolSkills";
import { patrolSpinStats } from "../../game/PatrolRules";
import { patrolActionHints } from "../PatrolActionHints";
import { unknownCardArt } from "./PanelCards";
import { featureUnlocked } from "../../config/DailyTaskConfig";
import { tacticDefinition } from "../../config/TacticConfig";
import { ENEMIES } from "../../game/GameConfig";
import { waveCopter } from "../../game/EnemySeed";
import { BAMBOO_COPTER, enemyPreview, FLOATFACE_BOSS, SNAIL_TAUNT, TRACTOR_BOSS, type EnemyKind } from "../../config/EnemyConfig";
import { PAID_AMMO, STARTER_AMMO, TOWER_AMMO, WAVE_RHYTHM } from "../../config/DefenseConfig";
import { ammoRemaining, depletedTowerAmmo } from "../../game/AmmoSupply";
import { NIGHT_PACE, WIN_REWARD } from "../../config/RuleConfig";
import { GameState } from "../../game/GameState";
import { gateRepairQuote, repairCost } from "../../game/Growth";
import { confirmGateRepair } from "./BuildingPanels";
import { economy } from "../../game/VillageQueries";
import { populationCounts } from "../../game/Population";
import { equippedTactics } from "../../game/Tactics";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount } from "../ViewText";
import { Panel, PanelContext } from "./PanelContext";
import { ResourceProgress } from "../ResourceProgress";
import { actionHintsBlocked } from "../ActionHints";
import { tacticActionReady } from "./TacticLoadoutPanels";
import { cardArt } from "./PanelCards";
import { backpackInventory } from "./ItemPanels";
import { SHOP_AMMO_TAB, SHOP_BATTLE_TAB } from "./CardDrawNavigation";
import { ITEMS, PAGER } from "../../config/ShopConfig";
import { AIRDROP } from "../../config/AirdropConfig";

/** 词缀沿用战斗配置，在备战首页和敌情窗显示。 */
const AFFIX_NAME = { NONE: "常规来敌", FAST: "疾行来袭", STURDY: "坚韧来袭", GROUP: "结队来袭" } as const;
// 新夜 FAST 只减血，沿用原枚举保留种子、词缀分布与已保存的队列。
const affixName = (s: GameState) => s.wave!.special ? SPECIAL_NIGHTS[s.wave!.special.id].name : s.wave!.affix === "FAST" && (!s.night || s.night.paceRules === NIGHT_PACE.rules)
    ? "轻装来袭" : AFFIX_NAME[s.wave!.affix];
/** 备战视觉尺寸。短屏缩小内容窗口，启动操作和分包进度始终放在窗口下方。 */
const PREPARATION = { top: 115, overview: 150, supplies: 150, tactics: 138, patrol: 112, hero: 112, item: 110, gap: 13, progress: 72, warning: 36 } as const;

function drawNightDetails(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    const wave = s.wave!, balance = economy(s);
    const counts = new Map<string, number>();
    for (const entry of wave.entries) counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
    const enemies = Object.entries(ENEMIES).filter(([kind]) => counts.has(kind)).sort(([, a], [, b]) => Number(b.boss) - Number(a.boss));
    const listTop = 201, rowHeight = 148, balancesHeight = 158 + (Number(!!balance.boss) + Number(!!wave.special)) * 45, footerGap = 18;
    const fixed = listTop + balancesHeight + footerGap + UI.action.bottom;
    const height = Math.min(available - UI.action.bottom, fixed + enemies.length * rowHeight);
    const listHeight = height - fixed;
    const box = ctx.modal("敌情与收支", "", true, { width: UI.panelWidth, height });
    if (p.back) ctx.ui.backButton(box, () => ctx.open(p.back!, true));
    const headline = new Laya.Sprite(); headline.pos(UI.inset, 111); box.addChild(headline);
    ctx.art.panel(headline, "panel_card", UI.contentWidth, 76);
    ctx.ui.image(headline, "icon_night_shield", 20, 8, 60);
    const split = wave.special?.id === "SPLIT" || wave.special?.id === "GIANT";
    const heading = ctx.ui.label(headline, `${affixName(s)} · ${split ? "首批" : "来敌"} ${amount(wave.entries.length, true)} 名`, 96, 8, 464, 31, C.ink, true, 60);
    heading.name = "WaveBannerHeading";
    heading.wordWrap = false;
    heading.overflow = Laya.Text.SHRINK;
    heading.y += heading.height / 2 - ctx.ui.glyphInk(heading).center;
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
        const brief = ctx.ui.label(row, split ? SPECIAL_NIGHTS[wave.special!.id].brief : view.brief, 154, 87, 385, 25, C.muted, false, 38);
        brief.wordWrap = false; brief.overflow = Laya.Text.SHRINK;
        ctx.ui.label(row, `${enemy.boss ? "首领 " : ""}×${amount(counts.get(kind)!, true)}`, 154, 10, 385, 24, enemy.boss ? C.red : C.green, true, 31);
    });
    const balances = new Laya.Sprite(), balancesTop = listTop + listHeight + footerGap;
    balances.pos(UI.inset, balancesTop); box.addChild(balances);
    ctx.art.panel(balances, "panel_card", UI.contentWidth, balancesHeight);
    const expected: [string, number][] = [["守村基础奖励", balance.base]];
    if (balance.boss) expected.push(["首领奖励", balance.boss]);
    const extra = wave.special ? Math.floor((WIN_REWARD.base + WIN_REWARD.perWave * s.completed) * specialPercent(wave.special.id) / 100) : 0;
    const bags = wave.special?.id === "RICH";
    if (wave.special) expected.push([bags ? "钱袋上限" : "特殊守村追加", extra]);
    expected.push([bags ? "含钱袋最高合计" : "基础结算合计", balance.total + extra]);
    expected.push(["村民净得（待领）", populationCounts(s).net]);
    expected.forEach(([name, coins], i) => {
        const y = 12 + i * 45;
        ctx.ui.label(balances, name, 22, y, 236, 25, C.ink, false, 40);
        ctx.ui.iconValue(balances, "icon_coin", `+${amount(coins, true)}`, 281, y, 278, 40, C.green, 26, "left");
    });
}

export function drawWavePanel(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    if (p.type === "nightDetails") return drawNightDetails(ctx, s, p, available);
    const day = s.phase === "DAY", balance = economy(s), wave = s.wave!;
    const built = s.towers.filter(t => t.kind);
    const emptyAmmo = day ? depletedTowerAmmo(s) : [];
    if (p.type === "ammoShortage") {
        const width = 608, box = ctx.modal("弹药已用完", "", true, { width, height: 350 });
        if (p.back) ctx.ui.backButton(box, () => ctx.open(p.back!, true));
        const names = emptyAmmo.map(kind => TOWER_AMMO[kind].name).join("、");
        const cherry = TOWER_AMMO[STARTER_AMMO[0]].name;
        const copy = ctx.ui.label(box, `${names}已用完。\n可去商城补给，或让这些炮塔本场使用${cherry}。\n补给后，炮塔会继续使用原装弹药。`,
            UI.inset, 129, width - 2 * UI.inset, 26, C.ink, false, 112);
        copy.align = "center"; copy.leading = 7; copy.overflow = Laya.Text.SHRINK;
        ctx.ui.button(box, "去补给", 57, 255, 210,
            () => ctx.open({ type: "shop", tab: SHOP_AMMO_TAB, back: p.back }), C.green, 64);
        ctx.ui.button(box, `本场用${cherry}`, 288, 255, 266,
            () => ctx.send({ type: "NIGHT", useCherryForEmpty: true, battleItem: p.back?.battleItem }, false), C.gold, 64);
        return;
    }
    const rank = patrolSkillStars(s, PATROL_MODE.spin);
    const equipped = day ? PAID_AMMO.filter(kind => built.some(tower => tower.kind === kind)) : [];
    const status = equipped.map(kind => {
        const remaining = ammoRemaining(s, kind);
        return { message: TOWER_AMMO[kind].name + (remaining ? ` · 剩余 ${remaining} 场` : " · 已用完"), color: remaining ? C.green : C.red };
    });
    if (day && s.day >= BAMBOO_COPTER.firstWave && !wave.special) {
        const count = wave.entries.filter((e, slot) => waveCopter(e.kind, s.rng.world, s.day, slot)).length;
        if (count) status.push({ message: `竹蜻蜓 ×${count} · 半血击落，停步 ${BAMBOO_COPTER.stopSeconds} 秒`, color: C.green });
    }
    const loading = ctx.resources.states.night, preparing = !ctx.resources.ready("night"), failed = loading.phase === "FAILED";
    const v = PREPARATION, baseHeight = wave.special ? specialCardHeight : v.overview;
    const team = selectedHeroes(s);
    const hasCao = team.includes(CAODAZHUANG.actorId);
    const overviewHeight = baseHeight + (status.length + (hasCao ? 1 : 0)) * v.warning;
    const showItem = day && s.completed >= AIRDROP.unlockWaves && !ctx.game.heroTrialActive && !ctx.game.bossTrialActive;
    const inventory = showItem ? backpackInventory(ctx.game) : undefined;
    const stock = inventory?.[PAGER.id] ?? 0;
    const canEquip = !!team.length && stock > 0;
    if (!canEquip) delete p.battleItem;
    const itemSpace = showItem ? v.item + v.gap : 0;
    const fullHeight = overviewHeight + v.supplies + v.tactics + v.patrol + v.hero + 4 * v.gap + itemSpace;
    const controlsHeight = UI.action.bottom + UI.action.pairHeight + 20 + (preparing ? v.progress : 0);
    const bodyHeight = Math.min(fullHeight, available - UI.action.bottom - controlsHeight - v.top);
    const height = v.top + bodyHeight + controlsHeight;
    const box = ctx.modal(ctx.game.bossTrialActive ? "首领试战" : wave.special ? "特殊守村" : "守村准备", "", true, { width: UI.panelWidth, height });
    const body = new ScrollList(UI.contentWidth, bodyHeight, fullHeight, p.scroll, offset => p.scroll = offset);
    const cardWidth = UI.contentWidth - UI.scrollGutter;
    body.pos(UI.inset, v.top); box.addChild(body);

    const threat = new Laya.Sprite(); body.content.addChild(threat);
    ctx.art.panel(threat, "panel_card", cardWidth, overviewHeight);
    if (wave.special) drawSpecialCard(ctx, threat, s, cardWidth, built.length);
    else {
        ctx.ui.image(threat, "icon_night_shield", 20, 17, 112);
        ctx.ui.label(threat, `第 ${s.day} 波 · ${affixName(s)}`, 151, 12, 405, 26, C.muted, false, 34);
        ctx.ui.label(threat, `来敌 ${amount(wave.entries.length, true)} 名`, 151, 46, 410, 40, C.ink, true, 54);
        if (ctx.game.heroTrialActive)
            ctx.ui.iconValue(threat, "icon_tactic_shield", "英雄试战 · 无塔 · 城门无敌", 151, 103, 402, 36, C.ink, 26, "left");
        else
            ctx.ui.iconValue(threat, "icon_build", `已建炮塔 ${built.length} 座`, 151, 103, 402, 36, C.ink, 26, "left");
    }
    status.forEach(({ message, color }, i) => {
        const warning = ctx.ui.label(threat, message, 23, baseHeight - 3 + i * v.warning, cardWidth - 46, 24, color, true, v.warning);
        warning.overflow = Laya.Text.SHRINK;
    });
    if (hasCao) {
        const { maximum, shotsPerCoin } = CAODAZHUANG.burst;
        const warning = s.coins ? `大壮连发每 ${shotsPerCoin} 发扣 1，单次最多扣 ${maximum / shotsPerCoin}` : "余额为 0，大壮本场只普攻";
        ctx.ui.iconValue(threat, "icon_coin", warning, 23, overviewHeight - v.warning - 3, cardWidth - 46,
            v.warning, C.red, 24, "left", s.coins > 0);
    }

    const patrol = new Laya.Sprite().size(cardWidth, v.patrol).pos(0, overviewHeight + v.gap);
    body.content.addChild(patrol);
    ctx.art.panel(patrol, "panel_card", cardWidth, v.patrol);
    if (rank) {
        ctx.ui.patrolPair(patrol, 10, 9, 102);
        ctx.ui.label(patrol, PATROL.spin.name, 124, 13, 216, 29, C.ink, true, 41);
        ctx.ui.starRank(patrol, rank, 337, 14, 84, 39, C.timber, 25);
        const stats = patrolSpinStats(s.patrol.level, s.wave?.rhythm, rank);
        ctx.ui.label(patrol, `训练 ${amount(s.patrol.level)} 级 · 伤害 ${amount(stats.damage)}`, 124, 58, 305, 24, C.muted, true, 36).overflow = Laya.Text.SHRINK;
    } else {
        unknownCardArt(ctx, patrol, 30, 15, 68, 81);
        ctx.ui.label(patrol, "尚未学会技能", 124, 33, 300, 29, C.muted, true, 46);
    }
    const detail = ctx.ui.button(patrol, "详情", 445, 28, 116, () => ctx.open({ type: "patrol", back: p }), C.green, 56);
    detail.name = "PatrolDetails";
    const hints = patrolActionHints(s, actionHintsBlocked(ctx.game));
    if (hints.upgrade || hints.skillUpgrade) ctx.ui.cellActionBadge(patrol, "PatrolActionDot");

    const strip = new Laya.Sprite().size(cardWidth, v.tactics); strip.y = patrol.y + v.patrol + v.gap; body.content.addChild(strip);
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
    const portraits = HERO_CARD_ROSTER;
    const heroRow = new Laya.Sprite();
    heroRow.y = strip.y + v.tactics + v.gap; body.content.addChild(heroRow);
    ctx.art.panel(heroRow, "panel_card", cardWidth, v.hero);
    const teamCount = ctx.ui.label(heroRow, `出战英雄 ${team.length}/${HERO_TEAM.limit}`, 16, 40, 154, 22, C.ink, true, 33);
    teamCount.wordWrap = false; teamCount.overflow = Laya.Text.SHRINK;
    for (let index = 0; index < HERO_TEAM.limit; index++) {
        const hero = portraits.find(entry => entry.actorId === team[index]);
        const x = 172 + index * 84;
        if (hero) {
            ctx.ui.image(heroRow, heroFullPortrait(hero), x + 9, 10, 53);
            const name = ctx.ui.label(heroRow, hero.name.slice(hero.name.lastIndexOf("·") + 1), x - 1, 66, 78, 23, C.muted, true, 29);
            name.align = "center"; name.wordWrap = false; name.overflow = Laya.Text.SHRINK;
        } else {
            ctx.ui.label(heroRow, "空位", x + 13, 43, 60, 21, C.muted, false, 27);
        }
    }
    if (!ctx.game.heroTrialActive)
        ctx.ui.button(heroRow, team.length ? "更换" : "选英雄", 445, 28, 116, () => ctx.open({ type: "heroCommittee", back: p }), C.green, 56, day);

    const itemTop = heroRow.y + v.hero + v.gap;
    if (showItem) {
        const row = body.content.addChild(new Laya.Sprite()).pos(0, itemTop).size(cardWidth, v.item);
        row.name = "BattleItemPreparation";
        const selected = p.battleItem === PAGER.id;
        ctx.art.panel(row, selected ? "panel_card_fern" : "panel_card", cardWidth, v.item);
        ctx.ui.image(row, ITEMS[PAGER.id].icon, 17, 14, 78);
        const caption = inventory ? `BP 机 · 持有 ${stock}` : "背包读取失败";
        ctx.ui.label(row, caption, 112, 12, 308, 28, C.ink, true, 39).overflow = Laya.Text.SHRINK;
        const note = !team.length ? "需先选择出战英雄" : selected ? "点竹匾呼叫，漏接也消耗" : "本波可额外呼叫一次金伞";
        ctx.ui.label(row, note, 112, 53, 316, 24, C.muted, false, 39).overflow = Laya.Text.SHRINK;
        const button = ctx.ui.button(row, !stock ? "去购买" : selected ? "卸下" : "携带", 435, 24, 126, () => {
            if (ctx.current !== p) return;
            if (!stock) return ctx.open({ type: "shop", tab: SHOP_BATTLE_TAB, back: p });
            if (selected) delete p.battleItem;
            else p.battleItem = PAGER.id;
            ctx.refresh();
        }, selected ? C.muted : C.green, 62, !preparing && !actionHintsBlocked(ctx.game) && !!inventory && (!stock || canEquip));
        button.name = "BattleItemSelect";
    }
    const supplies = new Laya.Sprite(); supplies.y = itemTop + itemSpace; body.content.addChild(supplies);
    ctx.art.panel(supplies, "panel_card", cardWidth, v.supplies);
    const entries = ["胜利基础结算", "村民净得（待领）", "城门耐久"];
    entries.forEach((name, i) => {
        const label = ctx.ui.label(supplies, name, 22, 10 + 44 * i, i === 2 ? 120 : 300, 26, C.ink, true, 40);
        label.wordWrap = false; label.overflow = Laya.Text.SHRINK;
    });
    // 两笔收入共用一个币标列，金额和耐久按同一右边缘排列，位数变化不挤动图标。
    const right = cardWidth - 26;
    const values = [balance.total, populationCounts(s).net].map((value, i) =>
        ctx.ui.label(supplies, `+${amount(value, true)}`, 0, 10 + i * 44, 188, 27, C.green, true, 40));
    const column = Math.min(188, Math.ceil(Math.max(...values.map(t => t.textWidth))) + 4);
    for (const text of values) {
        text.width = column; text.x = right - column;
        text.align = "right"; text.wordWrap = false; text.overflow = Laya.Text.SHRINK;
        ctx.ui.image(supplies, "icon_coin", text.x - 34, text.y + ctx.ui.glyphInk(text).center - 12, 24);
    }
    const repair = gateRepairQuote(s);
    const gate = ctx.ui.label(supplies, `${amount(s.gate, true)}/${amount(repair.maximum, true)}`, right - 208, 98, 208, 27,
        repair.count ? C.red : C.ink, true, 40);
    gate.align = "right"; gate.wordWrap = false; gate.overflow = Laya.Text.SHRINK;
    if (day && repair.count && !preparing && !ctx.game.heroTrialActive && !ctx.game.bossTrialActive) {
        const ready = !actionHintsBlocked(ctx.game);
        ctx.ui.button(supplies, "修复", 147, 97, 90, () => confirmGateRepair(ctx, s, false),
            C.green, 42, ready && s.coins >= repairCost(s));
        if (repair.count > 1) ctx.ui.button(supplies, "修满", 243, 97, 90, () => confirmGateRepair(ctx, s, true),
            C.gold, 42, ready && s.coins >= repair.fullCost);
    }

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
        else if (emptyAmmo.length) ctx.open({ type: "ammoShortage", back: p });
        else ctx.send({ type: "NIGHT", battleItem: p.battleItem }, false);
    }, C.gold, UI.action.pairHeight, day && (!preparing || failed));
}
