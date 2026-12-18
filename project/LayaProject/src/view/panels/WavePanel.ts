import { ENDLESS } from "../../config/EndlessConfig";
import { CAODAZHUANG } from "../../config/CaodazhuangHeroConfig";
import { SPECIAL_NIGHTS, specialPercent } from "../../config/SpecialNightConfig";
import { drawSpecialCard, specialCardHeight } from "../SpecialNightView";
import { HERO_CARD_ROSTER, heroFullPortrait } from "../../config/HeroCardConfig";
import { HERO_TEAM } from "../../config/HeroTeamConfig";
import { selectedHeroes } from "../../game/HeroTeam";
import { BambooCopter } from "../BambooCopter";
import { cardArt, residentCardText, villageGateStage } from "./PanelCards";
import { featureUnlocked } from "../../config/DailyTaskConfig";
import { tacticDefinition } from "../../config/TacticConfig";
import { ENEMIES } from "../../game/GameConfig";
import { waveCopter } from "../../game/EnemySeed";
import { drawSteamer, STEAMER } from "../GoubuliVisuals";
import { GOUBULI, BAMBOO_COPTER, enemyPreview, FLOATFACE_BOSS, SNAIL_TAUNT, TRACTOR_BOSS, type EnemyKind } from "../../config/EnemyConfig";
import { PAID_AMMO, STARTER_AMMO, TOWER_AMMO, WAVE_RHYTHM } from "../../config/DefenseConfig";
import { ammoRemaining, depletedTowerAmmo } from "../../game/AmmoSupply";
import { NIGHT_PACE, WIN_REWARD } from "../../config/RuleConfig";
import { GameState } from "../../game/GameState";
import { gateRepairQuote, repairCost } from "../../game/Growth";
import { confirmGateRepair } from "./BuildingPanels";
import { economy } from "../../game/VillageQueries";
import { populationCounts } from "../../game/Population";
import { equippedTactics, hasPermitPair } from "../../game/Tactics";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount } from "../ViewText";
import { Panel, PanelContext } from "./PanelContext";
import { ResourceProgress } from "../ResourceProgress";
import { actionHintsBlocked } from "../ActionHints";
import { BATTLE_ITEM_PICKER, battleItemOptions, drawBattleItemPicker } from "./BattleItemPicker";
import { backpackInventory } from "./ItemPanels";
import { SHOP_AMMO_TAB } from "./CardDrawNavigation";
import { AIRDROP } from "../../config/AirdropConfig";

/** 词缀沿用战斗配置，在备战首页和敌情窗显示。 */
const AFFIX_NAME = { NONE: "常规来敌", FAST: "疾行来袭", STURDY: "坚韧来袭", GROUP: "结队来袭" } as const;
// 新夜 FAST 只减血，沿用原枚举保留种子、词缀分布与已保存的队列。
const affixName = (s: GameState) => s.wave!.special ? SPECIAL_NIGHTS[s.wave!.special.id].name : s.wave!.affix === "FAST" && (!s.night || s.night.paceRules === NIGHT_PACE.rules)
    ? "轻装来袭" : AFFIX_NAME[s.wave!.affix];
/** 定稿按 600 逻辑像素排版。备战内容自然撑高，短屏等比适配，不滚动。 */
const PREPARATION = {
    top: 115, scene: 316, threat: 93, slots: 157, repair: 70, gap: 12, progress: 72, warning: 38, start: 83,
    // 共用全身立绘，按石台间距限宽，留出上方城门血条和换人按钮。
    portraitWidth: 150, portraitHeight: 164
} as const;

function waveView(s: GameState, kind: EnemyKind) {
    const currentWave = s.phase === "DAY" && s.wave!.rhythm === WAVE_RHYTHM.cardTuned;
    return enemyPreview(kind, currentWave || s.night?.floatfaceBossRules === FLOATFACE_BOSS.rule,
        currentWave || s.night?.tractorBossRules === TRACTOR_BOSS.rule,
        s.phase === "DAY" || s.night?.snailTauntRules === SNAIL_TAUNT.rule);
}

function copterCount(s: GameState) {
    if (s.phase !== "DAY" || s.day < BAMBOO_COPTER.firstWave || s.wave!.special) return 0;
    return s.wave!.entries.filter((e, slot) => waveCopter(e.kind, s.rng.world, s.day, slot)).length;
}

/** 战技、道具和英雄空位共用的加号，不单独覆盖整块卡片的点击区。 */
function emptySlot(node: Laya.Sprite, x: number, y: number, radius: number) {
    node.graphics.drawCircle(x, y, radius, "#ffffe6", "#8f5a29", 3);
    node.graphics.drawLine(x - radius * .55, y, x + radius * .55, y, "#628f38", radius * .33);
    node.graphics.drawLine(x, y - radius * .55, x, y + radius * .55, "#628f38", radius * .33);
}

function preparationText(ctx: PanelContext, node: Laya.Sprite, text: string, x: number, y: number, w: number, h: number, size: number, color = C.ink) {
    const label = residentCardText(ctx, node, text, x, y, w, h, size, color, true);
    label.fontSize = size;
    label.align = "center";
    label.y += h / 2 - ctx.ui.glyphInk(label).center;
    return label;
}

/** 村门列阵直接展示静态立绘。只有花瓣使用场景时间。 */
function drawLineup(ctx: PanelContext, s: GameState, p: Panel, parent: Laya.Sprite, y: number, run: ((time: number) => void)[]) {
    const { ui, art } = ctx, v = PREPARATION, team = selectedHeroes(s);
    const { outside, lawn } = villageGateStage(ctx, parent, 0, y, v.scene);
    outside.name = "PreparationLineup";
    const mw = lawn.width, mh = lawn.height, mid = mw / 2;
    ui.image(lawn, "building_palisade_stone", -50, 21, 318, 113);
    const rightWall = ui.image(lawn, "building_palisade_stone", mw + 50, 21, 318, 113);
    rightWall.scaleX = -1;
    ui.image(lawn, "gate_stone_closed", mid - 80, 7, 160, 123);
    ui.image(lawn, "deco_gate_west_flowers", mid - 142, 97, 80, 52);
    ui.image(lawn, "deco_gate_east_flowers", mid + 65, 96, 85, 47);
    ui.image(lawn, "yard_daisies", -9, 100, 87, 50);
    ui.image(lawn, "yard_wheat", mw - 68, 84, 81, 60);
    ui.image(lawn, "yard_branch", -20, -12, 191, 112);
    ui.image(lawn, "yard_sunflowers", -39, mh - 80, 119, 107);
    ui.image(lawn, "yard_gold_blooms", mw - 83, mh - 55, 119, 73);
    ui.image(lawn, "yard_daisies", mw - 79, mh - 81, 86, 48);
    const gate = gateRepairQuote(s), fill = 166 * s.gate / gate.maximum, radius = Math.min(fill / 2, 15);
    const bar = lawn.addChild(new Laya.Sprite()).pos(mid - 87, 11);
    bar.graphics.drawRoundRect(0, 0, 174, 41, 19, 19, 19, 19, "#543528", "#ffe0a4", 2);
    if (fill > 0) bar.graphics.drawRoundRect(4, 4, fill, 32, radius, radius, radius, radius, gate.count ? "#d8812b" : "#77ad40");
    const hp = preparationText(ctx, bar, `城门 ${amount(s.gate, true)}/${amount(gate.maximum, true)}`, 4, 1, 166, 37, 22, "#fffae9");
    hp.stroke = 3; hp.strokeColor = gate.count ? "#804321" : "#3d6025";


    const places = ctx.game.heroTrialActive ? team.length : HERO_TEAM.limit;
    for (let i = 0; i < places; i++) {
        const x = mid + (i - (places - 1) / 2) * 162, foot = x === mid ? 263 : 251;
        const hero = HERO_CARD_ROSTER.find(entry => entry.actorId === team[i]);
        ui.image(lawn, "ground_tower_paving", x - 76, foot - 18, 152, 42);
        if (!hero) {
            const empty = lawn.addChild(new Laya.Sprite()).pos(x, foot - 55);
            empty.name = "LineupVacancy";
            empty.graphics.drawCircle(0, 0, 38, "rgba(90,57,20,.32)");
            emptySlot(empty, 0, -4, 29);
            continue;
        }
        const portrait = heroFullPortrait(hero), { rect } = art.contentBounds(portrait);
        const fit = Math.min(v.portraitWidth / rect.w, v.portraitHeight / rect.h);
        const width = rect.w * fit, height = rect.h * fit;
        const shadow = lawn.addChild(new Laya.Sprite()).pos(x, foot + 2);
        shadow.graphics.drawEllipse(0, 0, 44, 9, "rgba(73,37,14,.34)", null, 0);
        ui.image(lawn, portrait, x - width / 2, foot - height, width, height).name = "Lineup:" + hero.actorId;
    }
    const petals = [21, 152, 341, 484, 565];
    petals.forEach((x, i) => {
        const leaf = ui.image(lawn, "yard_petal", 0, 0, 14 + i % 3 * 3, 12);
        run.push(time => {
            const q = (time / 4 + i / petals.length) % 1;
            leaf.pos(x + Math.sin(2 * Math.PI * q + i) * 25, -16 + q * (mh + 34));
            leaf.rotation = 360 * q + i * 57;
            leaf.alpha = .92 * Math.min(1, q * 8, (1 - q) * 8);
        });
    });
    if (!ctx.game.heroTrialActive) {
        const choose = () => ctx.open({ type: "heroCommittee", back: p });
        ui.button(lawn, team.length ? "换人" : "选英雄", mw - 128, 12, 113, choose, C.green, 55, s.phase === "DAY");
        if (s.phase === "DAY") {
            const target = lawn.addChild(new Laya.Sprite()).size(mw, mh - 76).pos(0, 76);
            target.name = "LineupSelect";
            ui.bindClick(target, choose);
        }
    }
}

/** 首页仅抽取本波至多三种形象，优先展示首领，数量仍按完整的首批或整波计。 */
function drawThreat(ctx: PanelContext, s: GameState, p: Panel, parent: Laya.Sprite, y: number, run: ((time: number) => void)[]) {
    const { ui, art } = ctx, wave = s.wave!, width = UI.contentWidth, h = PREPARATION.threat;
    const open = ui.button(parent, "", 0, y, width, () => ctx.open({ type: "nightDetails", back: p }), C.muted, h, true, true);
    open.name = "button:敌情与收支";
    const face = open.getChildByName("buttonFace") as Laya.Sprite;
    const split = wave.special?.id === "SPLIT" || wave.special?.id === "GIANT";
    const count = copterCount(s);
    preparationText(ctx, face, "敌情", 14, 0, 82, h - 4, 27);
    // 下载期间不可查询守夜分包中的动画。此时保留敌情数量和详情入口。
    const kinds = ctx.resources.ready("night") ? [...new Set(wave.entries.map(e => e.kind))]
        .sort((a, b) => Number(ENEMIES[b].boss) - Number(ENEMIES[a].boss)).slice(0, 3) : [];
    const center = count ? 188 : 239;
    kinds.forEach((kind, i) => {
        const x = center + (i - (kinds.length - 1) / 2) * (count ? 66 : 80);
        const unit = face.addChild(new Laya.Sprite()).pos(x, 70);
        unit.name = "WaveEnemy:" + kind;
        face.graphics.drawEllipse(x, 70, 24, 5, "#e4cfaa", null, 0);
        if (kind === GOUBULI.kind) {
            let previous = -1;
            run.push(time => {
                const step = Math.floor(time * STEAMER.fps) % STEAMER.cycle;
                if (previous === step) return;
                unit.graphics.clear();
                drawSteamer(unit.graphics, art, { step, fired: 0 }, 0, 0, 50 / 586);
                previous = step;
            });
            return;
        }
        const clip = waveView(s, kind).art + "_walk", rest = art.animation(clip).restFrame;
        const bounds = art.contentBounds(rest);
        const size = Math.min(art.widthForVisibleHeight(rest, ENEMIES[kind].boss ? 64 : 50), 65 * bounds.sourceSize.w / bounds.rect.w);
        let current = "";
        run.push(time => {
            const frame = art.frameId(clip, time + i * .24);
            if (current !== frame) { art.applyFrame(unit, frame, size); current = frame; }
        });
    });
    const total = (split ? "首批 " : "") + "×" + amount(wave.entries.length, true);
    const numberX = count ? 292 : 363, numberWidth = count ? 84 : 165;
    preparationText(ctx, face, total, kinds.length ? numberX : 111, 0, kinds.length ? numberWidth : 240, h - 3, 28);
    if (count) {
        face.graphics.drawLine(381, 18, 381, h - 20, C.trim, 2);
        const spinner = new BambooCopter(face);
        const pose = { unit: .71, stem: 39, k: .98, angle: 0, drop: 0, mountX: 438, mountY: 63, lift: 0, degrees: 0 } satisfies Parameters<BambooCopter["draw"]>[0];
        run.push(time => { pose.angle = time * Math.PI * 2; spinner.draw(pose); });
        preparationText(ctx, face, "×" + count, 482, 0, 70, h - 3, 25, C.timber);
    }
    face.graphics.drawLines(width - 29, 44, [-5, -10, 5, 0, -5, 10], "#a07949", 4);
}

function drawNightDetails(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    const wave = s.wave!, balance = economy(s);
    const counts = new Map<string, number>();
    for (const entry of wave.entries) counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
    const enemies = Object.entries(ENEMIES).filter(([kind]) => counts.has(kind)).sort(([, a], [, b]) => Number(b.boss) - Number(a.boss));
    const towers = s.towers.filter(t => t.kind), copters = copterCount(s);
    const supply = s.phase === "DAY" ? PAID_AMMO.filter(kind => towers.some(t => t.kind === kind)) : [];
    // 装配的弹种可能多于两种，余量放进可滚动列表，避免挤占小屏敌情窗口。
    const ammoHeight = supply.length ? 18 + 40 * Math.ceil(supply.length / 2) : 0;
    const notesHeight = copters ? 40 : 0;
    const listTop = 201 + notesHeight, rowHeight = 148, balancesHeight = 158 + Number(!!balance.boss) * 45, footerGap = 18;
    const fixed = listTop + balancesHeight + footerGap + UI.action.bottom;
    const contentHeight = enemies.length * rowHeight + ammoHeight;
    const height = Math.min(available - UI.action.bottom, fixed + contentHeight);
    const listHeight = height - fixed;
    const box = ctx.modal("敌情与收支", "", true, { width: UI.panelWidth, height });
    if (p.back) ctx.ui.backButton(box, () => ctx.open(p.back!, true));
    const headline = new Laya.Sprite(); headline.pos(UI.inset, 111); box.addChild(headline);
    ctx.art.panel(headline, "panel_card", UI.contentWidth, 76 + notesHeight);
    ctx.ui.image(headline, "gate_stone_closed", 20, 8, 60);
    const split = wave.special?.id === "SPLIT" || wave.special?.id === "GIANT";
    const title = `${affixName(s)} · ${split ? "首批" : "来敌"} ${amount(wave.entries.length, true)} 名`;
    const heading = ctx.ui.label(headline, ctx.game.heroTrialActive ? title : `${title} · 炮塔 ${towers.length} 座`,
        96, 8, 478, 28, C.ink, true, 60);
    heading.name = "WaveBannerHeading";
    heading.wordWrap = false;
    heading.overflow = Laya.Text.SHRINK;
    heading.y += heading.height / 2 - ctx.ui.glyphInk(heading).center;
    if (copters) {
        const note = `竹蜻蜓 ×${copters} · 半血击落，停步 ${BAMBOO_COPTER.stopSeconds} 秒`;
        residentCardText(ctx, headline, note, 12, 65, UI.contentWidth - 24, notesHeight, 23, C.green).align = "center";
    }
    const rows = new ScrollList(UI.contentWidth, listHeight, contentHeight, p.scroll, offset => p.scroll = offset);
    rows.pos(UI.inset, listTop); box.addChild(rows);
    if (supply.length) {
        const ammo = rows.content.addChild(new Laya.Sprite()).pos(0, enemies.length * rowHeight);
        const width = UI.contentWidth - UI.scrollGutter;
        ctx.art.panel(ammo, "panel_card", width, ammoHeight);
        supply.forEach((kind, i) => {
            const remaining = ammoRemaining(s, kind);
            const note = TOWER_AMMO[kind].name + (remaining ? ` · 剩余 ${remaining} 场` : " · 已用完");
            const cell = supply.length === 1 ? width : width / 2;
            preparationText(ctx, ammo, note, i % 2 * cell + 8, 7 + Math.floor(i / 2) * 40,
                cell - 16, 40, 23, remaining ? C.green : C.red);
        });
    }
    rows.setVirtualRows(enemies.length, rowHeight, (i, row) => {
        const [kind, enemy] = enemies[i], width = UI.contentWidth - UI.scrollGutter;
        const view = waveView(s, kind as EnemyKind);
        ctx.art.panel(row, "panel_card", width, rowHeight - 9);
        if (ctx.resources.ready("night") && kind === GOUBULI.kind) {
            row.graphics.drawRoundRect(15,10,120,120,30,30,30,30,C.paper,C.trim,1.5);
            drawSteamer(row.graphics,ctx.art,{ step: 0, fired: 0 },75,119,97 / 586);
        } else if (ctx.resources.ready("night")) cardArt(ctx, row, ctx.art.frameId(`${view.art}_walk`, 0, false), 12, 7, 126, 126, enemy.boss ? C.petal : C.paper);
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
    if (!wave.special) expected.push(["村民净得（待领）", populationCounts(s).net]);
    expected.forEach(([name, coins], i) => {
        const y = 12 + i * 45;
        ctx.ui.label(balances, name, 22, y, 236, 25, C.ink, false, 40);
        ctx.ui.iconValue(balances, "icon_coin", `+${amount(coins, true)}`, 281, y, 278, 40, C.green, 26, "left");
    });
}

export function drawWavePanel(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    if (p.type === "nightDetails") return drawNightDetails(ctx, s, p, available);
    const day = s.phase === "DAY", wave = s.wave!;
    const modes = p.type === "start" && day && !ctx.game.temporaryTestActive;
    const unlockedEndless = s.legacy.bestNight >= ENDLESS.unlock;
    const endless = modes && !!p.endless;
    const ordinary = () => { ctx.game.endlessDraft = null; ctx.open({ type: "start" }); };
    const tabs = (box: Laya.Sprite, width: number) => {
        const w = (width - 2 * UI.inset - 12) / 2;
        ["闯关模式", "无尽模式"].forEach((name, i) => {
            const active = !!i === endless;
            const t = ctx.ui.tabButton(box, name, UI.inset + i * (w + 12), 114, w, 65, active, () => {
                if (active) return;
                if (!i) return ordinary();
                if (unlockedEndless) {
                    ctx.game.prepareEndless();
                    ctx.finishGuide("endless");
                }
                ctx.open({ type: "start", endless: true });
            });
            const face = t.getChildByName("buttonFace") as Laya.Sprite;
            const label = face.getChildByName("buttonText") as Laya.Text;
            label.x += 21; label.fontSize = 28;
            if (!i) ctx.ui.image(face, "gate_stone_closed", w / 2 - 87, 12, 46, 38);
            else preparationText(ctx, face, "∞", w / 2 - 96, 3, 54, 53, 41, active ? C.green : C.ink);
        });
    };
    if (endless && !unlockedEndless) {
        const box = ctx.modal("无尽守村", "", true, { width: 668, height: 666 });
        tabs(box, 668);
        ctx.ui.image(box, "gate_stone_closed", 224, 214, 220, 170);
        preparationText(ctx, box, `守住第 ${ENDLESS.unlock} 波后开启`, 34, 397, 600, 60, 31);
        box.graphics.drawRoundRect(123, 477, 422, 34, 17, 17, 17, 17, "#714e33");
        const w = 414 * s.legacy.bestNight / ENDLESS.unlock;
        if (w) box.graphics.drawRoundRect(127, 481, w, 26, 12, 12, 12, 12, C.green);
        preparationText(ctx, box, `${s.legacy.bestNight} / ${ENDLESS.unlock}`, 120, 474, 428, 40, 23, "#fff9dd");
        ctx.ui.centerButton(box, "继续闯关", 552, ordinary, C.gold, true, 368, 78);
        return;
    }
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
    const status: { message: string; color: string }[] = [];
    if (ctx.game.heroTrialActive) status.push({ message: "英雄试战 · 无塔 · 城门无敌", color: C.green });
    if (emptyAmmo.length) status.push({ message: emptyAmmo.map(kind => TOWER_AMMO[kind].name).join("、") + (endless ? ` · 本局改用${TOWER_AMMO[STARTER_AMMO[0]].name}` : " · 已用完"), color: C.red });
    const loading = ctx.resources.states.night, preparing = !ctx.resources.ready("night"), failed = loading.phase === "FAILED";
    const team = selectedHeroes(s);
    const showItem = !endless && day && s.completed >= AIRDROP.unlockWaves && !ctx.game.heroTrialActive && !ctx.game.bossTrialActive;
    const inventory = showItem ? backpackInventory(ctx.game) : undefined;
    const choices = inventory ? battleItemOptions(s.completed, inventory, !!team.length, hasPermitPair(s)) : [];
    const blocked = actionHintsBlocked(ctx.game);
    const canChoose = !!inventory && !preparing && !blocked;
    if (p.type === BATTLE_ITEM_PICKER) return drawBattleItemPicker(ctx, p, available, choices, canChoose);
    const chosen = choices.find(item => item.id === p.battleItem && item.ready);
    if (!chosen) delete p.battleItem;

    const repair = gateRepairQuote(s);
    const canRepair = !endless && day && repair.count && !preparing && !ctx.game.heroTrialActive && !ctx.game.bossTrialActive;
    const hasCao = team.includes(CAODAZHUANG.actorId);
    const v = PREPARATION, cardWidth = UI.contentWidth;
    if (showItem && !inventory) status.push({ message: "背包读取失败", color: C.red });
    if (endless) status.push({ message: team.length ? "开战后不可更换英雄" : "请先选择出战英雄", color: team.length ? C.green : C.red });
    const top = v.top + (modes ? 80 : 0);
    const extra = (status.length + Number(hasCao)) * v.warning + (canRepair ? v.repair : 0);
    const sceneTop = wave.special ? specialCardHeight + v.gap : 0;
    const threatTop = sceneTop + v.scene + v.gap + (extra ? extra + v.gap : 0);
    const slotsTop = threatTop + v.threat + v.gap, fullHeight = slotsTop + v.slots;
    const controlsHeight = UI.action.bottom + v.start + 18 + (preparing ? v.progress : 0);
    // 复用道具页的短屏缩放方式。保留标题和开战热区，仅在整页超出安全区时等比收小中间内容。
    const height = Math.min(top + fullHeight + controlsHeight, available - UI.action.bottom);
    const scale = (height - top - controlsHeight) / fullHeight;
    const width = Math.max(492, cardWidth * scale + 2 * UI.inset);
    const title = endless ? `无尽守村 · 最高击杀 ${s.legacy.endlessKillBest?.kills ?? 0} 只` : ctx.game.bossTrialActive ? "首领试战" : wave.special ? "特殊守村" : `第 ${s.day} 波 · ${affixName(s)}`;
    const box = ctx.modal(title, "", true, { width, height });
    if (modes) tabs(box, width);
    const body = box.addChild(new Laya.Sprite()).size(cardWidth, fullHeight);
    body.name = "PreparationContent";
    body.pos((width - cardWidth * scale) / 2, top).scale(scale, scale);
    if (wave.special) {
        const special = body.addChild(new Laya.Sprite()).size(cardWidth, specialCardHeight);
        ctx.art.panel(special, "panel_card", cardWidth, specialCardHeight);
        drawSpecialCard(ctx, special, s, cardWidth, built.length);
    }
    const run: ((time: number) => void)[] = [];
    drawLineup(ctx, s, p, body, sceneTop, run);
    if (extra) {
        const warningCard = body.addChild(new Laya.Sprite()).pos(0, sceneTop + v.scene + v.gap);
        ctx.art.panel(warningCard, "panel_card", cardWidth, extra);
        status.forEach(({ message, color }, i) => {
            preparationText(ctx, warningCard, message, 20, i * v.warning - 2, cardWidth - 40, v.warning, 23, color);
        });
        if (hasCao) {
            const { maximum, shotsPerCoin } = CAODAZHUANG.burst;
            const warning = s.coins ? `大壮连发每 ${shotsPerCoin} 发扣 1，单次最多扣 ${maximum / shotsPerCoin}` : "余额为 0，大壮本场只普攻";
            ctx.ui.iconValue(warningCard, "icon_coin", warning, 23, status.length * v.warning, cardWidth - 46,
                v.warning, C.red, 24, "center", s.coins > 0);
        }
        if (canRepair) {
            const y = extra - v.repair + 6;
            residentCardText(ctx, warningCard, "城门受损", 22, y, 245, 53, 27, C.red, true);
            ctx.ui.button(warningCard, "修复", cardWidth - (repair.count > 1 ? 310 : 161), y, 136, () => confirmGateRepair(ctx, s, false),
                C.green, 53, !blocked && s.coins >= repairCost(s));
            if (repair.count > 1) ctx.ui.button(warningCard, "修满", cardWidth - 161, y, 136, () => confirmGateRepair(ctx, s, true),
                C.gold, 53, !blocked && s.coins >= repair.fullCost);
        }
    }
    if (endless) {
        const info = body.addChild(new Laya.Sprite()).pos(0, threatTop);
        ctx.art.panel(info, "panel_card", cardWidth, v.threat);
        [[preparing ? "gate_stone_closed" : "enemy_nanlou_walk_00", `每${ENDLESS.boss * ENDLESS.killsPerTier}杀首领`], ["chicken_streak_chest_closed", "空投强化"], ["icon_backpack", "杂物入库"]].forEach(([icon, text], i) => {
            const x = i * cardWidth / 3;
            ctx.ui.image(info, icon, x + 12, 17, 58, 58);
            preparationText(ctx, info, text, x + 70, 14, 121, 65, 24);
        });
    } else drawThreat(ctx, s, p, body, threatTop, run);
    p.preparationPreview = seconds => {
        p.preparationTime = (p.preparationTime ?? 0) + seconds;
        for (const draw of run) draw(p.preparationTime);
    };
    p.preparationPreview(0);

    // 战技和道具共用标题中线。道具未开放或试战不带道具时，战技独占整行。
    const strip = body.addChild(new Laya.Sprite()).size(cardWidth, v.slots).pos(0, slotsTop);
    const side = 216, main = showItem || endless ? cardWidth - side - v.gap : cardWidth;
    const slot = (parent: Laya.Sprite, x: number, w: number, title: string, name: string, action: () => void, enabled: boolean, selected = false) => {
        const button = ctx.ui.button(parent, "", x, 0, w, action, C.green, v.slots, enabled, selected ? "panel_card_fern" : true);
        button.name = name;
        const face = button.getChildByName("buttonFace") as Laya.Sprite;
        preparationText(ctx, face, title, 0, 7, w, 42, 26, selected ? C.green : C.ink);
        if (enabled) face.graphics.drawLines(w - 22, 30, [-4, -7, 4, 0, -4, 7], "#a07949", 4);
        return face;
    };
    const slots = equippedTactics(s), unlocked = featureUnlocked(s.legacy.bestNight, "tactics");
    const tactics = slot(strip, 0, main, "战技", "button:更换", () => ctx.open({ type: "tactics", back: p }), unlocked && day && !blocked);
    if (unlocked) {
        slots.forEach((id, i) => {
            const x = main / 2 + (i - (slots.length - 1) / 2) * Math.min(100, (main - 24) / slots.length);
            tactics.graphics.drawCircle(x, 95, 37, "#f3deb2", "#d6b47b", 2);
            if (id) ctx.ui.image(tactics, tacticDefinition(id, wave.rhythm).icon, x - 32, 62, 64);
            else emptySlot(tactics, x, 95, 22);
        });
    } else ctx.ui.image(tactics, "icon_slot_lock", main / 2 - 33, 60, 66);

    if (endless) {
        const rank = slot(strip, cardWidth - side, side, "无尽排行", "EndlessRanking", () => ctx.open({ type: "ranking", endless: true, back: p }), !blocked);
        ctx.ui.image(rank, "icon_trophy", 66, 50, 84);
    }
    if (showItem) {
        const item = strip.addChild(new Laya.Sprite()).size(side, v.slots).pos(cardWidth - side, 0);
        item.name = "BattleItemPreparation";
        const pick = slot(item, 0, side, "道具", "BattleItemSelect", () => {
            if (ctx.current === p) ctx.open({ type: BATTLE_ITEM_PICKER, back: p, preview: p.battleItem });
        }, canChoose, !!chosen);
        if (chosen) {
            ctx.ui.image(pick, chosen.icon, (side - 89) / 2, 50, 89);
            const check = pick.addChild(new Laya.Sprite()).pos(side / 2 + 42, 119);
            check.name = "BattleItemEquipped";
            check.graphics.drawCircle(0, 0, 17, C.green, C.lightEdge, 2);
            check.graphics.drawLines(0, 0, [-9, 0, -3, 7, 9, -8], C.lightEdge, 4);
        } else {
            ctx.ui.image(pick, "icon_backpack", (side - 85) / 2, 50, 85);
            if (canChoose) emptySlot(pick.addChild(new Laya.Sprite()), side / 2 + 40, 121, 18);
        }
    }

    const buttonTop = height - UI.action.bottom - v.start, inner = width - UI.inset * 2;
    const startWidth = Math.min(cardWidth - 128, inner);
    if (preparing) {
        const progressCard = new Laya.Sprite(); progressCard.pos(UI.inset, buttonTop - v.progress); box.addChild(progressCard);
        progressCard.graphics.drawRoundRect(0, 0, inner, 62, 13, 13, 13, 13, C.paper, C.trim, 2);
        const progress = new ResourceProgress("panel");
        progress.setWidth(inner - 24);
        progress.pos(12, 0);
        progressCard.addChild(progress);
        progress.watch("正在准备守村", loading);
    }
    const start = ctx.ui.button(box, preparing && failed ? "重试准备守村" : endless ? "挑战无尽" : "开始守村", (width - startWidth) / 2, buttonTop, startWidth, () => {
        if (preparing) void ctx.resources.ensure("night");
        else if (endless) {
            ctx.game.startEndless();
            if (!ctx.game.endlessDraft) { ctx.current = null; ctx.refresh(); }
        }
        else if (emptyAmmo.length) ctx.open({ type: "ammoShortage", back: p });
        else ctx.send({ type: "NIGHT", battleItem: p.battleItem }, false);
    }, C.gold, v.start, day && (preparing ? failed : !endless || !!team.length));
    const face = start.getChildByName("buttonFace") as Laya.Sprite;
    (face.getChildByName("buttonText") as Laya.Text).fontSize = 34;
    if (!preparing) for (const x of [start.width / 2 - 120, start.width / 2 + 120])
        face.graphics.drawPoly(x, 39, [0, -10, 3, -3, 9, 0, 3, 3, 0, 10, -3, 3, -9, 0, -3, -3], "#fff2bf");
}
