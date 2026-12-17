import { SIBEIER } from "../../config/SibeierHeroConfig";
import { HERO_CARD_ROSTER } from "../../config/HeroCardConfig";
import { ZHOUBO_TRANSFORM_TRIAL_CHANCE } from "../../config/ZhouboHeroConfig";
import { BOSS_INTERVAL_NIGHTS, enemyPreview } from "../../config/EnemyConfig";
import type { GameState, HeroChoice } from "../../game/GameState";
import { TEST_BOSS_TRIALS, TEST_COIN_AMOUNTS, TEST_SYSTEM_WAVE, TEST_WAVES, type TestAction } from "../../game/TestTools";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount } from "../ViewText";
import type { Panel, PanelContext } from "./PanelContext";

/** 720 逻辑宽度下双列排布，短屏沿用面板内滚动，不移动关闭按钮。 */
const LAYOUT = { width: 620, top: 142, row: 68, gap: 12, heading: 42, bottom: 26 } as const;
type Entry = { title: string; action: TestAction | { type: "laohuJackpot" } | { type: "bbqTest" } | { type: "clinicTest" }
    | { type: "photoTest"; target: "opening" | HeroChoice }; id: string; icon?: string };

export function drawTestToolsPanel(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    const { game, ui } = ctx;
    const daytime = s.phase === "DAY";
    const canAct = game.canUseTestTools;
    const sections: { title: string; items: Entry[] }[] = [{
        title: "城门",
        items: [
            { title: game.heroTrialActive ? "试战中城门无敌" : game.testGateInvulnerable ? "无敌已开 · 点击关闭" : "开启城门无敌",
                action: { type: "gate" }, id: "TestGateToggle" },
            { title: "修满城门", action: { type: "repair" }, id: "TestGateRepair" }
        ]
    }];
    if (daytime) sections.push({
        title: "小游戏与剧情",
        items: [{ title: "521 大奖测试", action: { type: "laohuJackpot" }, id: "TestLaohuJackpot" },
            { title: "吃腰子测试", action: { type: "bbqTest" }, id: "TestBarbecue" },
            { title: "诊所测试", action: { type: "clinicTest" }, id: "TestClinic" },
            { title: "重播开场剧情", action: { type: "photoTest", target: "opening" }, id: "TestOpening" }]
    }, {
        title: "合照解锁 · 仅预览",
        items: HERO_CARD_ROSTER.map(hero => ({
            title: hero.name, action: { type: "photoTest", target: hero.actorId } as const, id: `TestPhoto:${hero.actorId}`
        }))
    });
    if (daytime && !game.temporaryTestActive) sections.push({
        title: "首领试战",
        items: TEST_BOSS_TRIALS.map(({ kind, wave }) => ({
            title: `${enemyPreview(kind, true).name} · ${wave} 波`, action: { type: "boss", kind }, id: `TestBoss:${kind}`
        }))
    });
    if (daytime && !game.bossTrialActive) sections.push({
        title: "波次",
        items: TEST_WAVES.map(wave => ({
            title: wave === BOSS_INTERVAL_NIGHTS ? `第 ${wave} 波首领` : `跳到第 ${wave} 波`,
            action: { type: "wave", wave }, id: `TestWave:${wave}`
        }))
    });
    if (daytime) sections.push({
        title: "资源与解锁",
        items: [
            ...TEST_COIN_AMOUNTS.map(value => ({
                title: `+${amount(value)}`, action: { type: "coins", amount: value } as const,
                id: `TestCoins:${value}`, icon: "icon_coin"
            })),
            { title: "解锁所有技能", action: { type: "skills" }, id: "TestUnlockSkills" },
            { title: "解锁所有英雄", action: { type: "heroes" }, id: "TestUnlockHeroes" },
            { title: s.day < TEST_SYSTEM_WAVE ? `全系统 · 进入第 ${TEST_SYSTEM_WAVE} 波` : "解锁所有系统",
                action: { type: "systems" }, id: "TestUnlockSystems" },
            { title: "完成开局准备", action: { type: "prepare" }, id: "TestPrepareOpening" }
        ]
    });
    if (daytime && !game.bossTrialActive) sections.push({
        title: "单英雄试战",
        items: [
            ...HERO_CARD_ROSTER.map(hero => ({
                title: hero.actorId === SIBEIER.actorId ? `${hero.givenName}＋宋磊` : hero.name, action: { type: "hero", hero: hero.actorId } as const, id: `TestHero:${hero.actorId}`
            })),
            { title: `周博变身测试 · ${ZHOUBO_TRANSFORM_TRIAL_CHANCE}%`, action: { type: "zhouboTransform" }, id: "TestZhouboTransform" }
        ]
    });
    if (game.temporaryTestActive) {
        const exit: typeof sections[number] = {
            title: "临时测试场景",
            items: [{ title: "返回原测试村庄", action: { type: "return" }, id: "TestReturnVillage" }]
        };
        if (game.bossTrialActive) sections.unshift(exit);
        else sections.push(exit);
    }
    const { width, top, row, gap, heading, bottom } = LAYOUT;
    const bodyWidth = width - 2 * UI.inset;
    const contentWidth = bodyWidth - UI.scrollGutter;
    const contentHeight = sections.reduce((sum, section) => sum + heading + Math.ceil(section.items.length / 2) * (row + gap), 0);
    const height = Math.min(available - 28, top + contentHeight + bottom, UI.panelHeight);
    const scene = game.bossTrialActive ? "首领试战" : game.heroTrialActive ? "英雄试战" :
        game.temporaryTestActive ? "临时场景" : "测试村庄";
    const box = ctx.modal("测试工具", `第 ${s.day} 波 · ${scene}`, true, { width, height });
    if (p.back) ui.backButton(box, () => ctx.open(p.back!, true));
    const rows = new ScrollList(bodyWidth, height - top - bottom, contentHeight, p.scroll, offset => p.scroll = offset);
    box.addChild(rows).pos(UI.inset, top);
    const column = (contentWidth - gap) / 2;
    let y = 0;
    for (const section of sections) {
        ui.label(rows.content, section.title, 8, y, contentWidth - 16, 28, C.ink, true, heading);
        y += heading;
        section.items.forEach(({ title, action, id, icon }, i) => {
            const gateLocked = action.type === "gate" && game.heroTrialActive;
            const preview = action.type === "laohuJackpot" || action.type === "bbqTest" || action.type === "clinicTest" || action.type === "photoTest";
            const button = ui.button(rows.content, title, i % 2 * (column + gap), y + Math.floor(i / 2) * (row + gap),
                column, () => {
                    if (ctx.current !== p) return;
                    if (action.type === "photoTest") {
                        if (!game.canUseTestTools || game.state?.phase !== "DAY" || game.pauses.has("USER")) return;
                        p.photoTest = action.target;
                        ctx.refresh();
                        return;
                    }
                    if (action.type === "clinicTest") { ctx.open({ type: "clinic", clinicTest: true }); return; }
                    if (action.type === "bbqTest") { ctx.open({ type: "bbq", bbqTest: true }); return; }
                    if (action.type === "laohuJackpot") { ctx.open({ type: "laohu521", laohuJackpotTest: true }); return; }
                    const before = game.state, wasTemporary = game.temporaryTestActive;
                    if (action.type === "coins" && !game.saves.pending) {
                        const face = button.getChildByName("buttonFace") as Laya.Sprite;
                        ctx.prepareCoinClaim?.(face.getChildByName("buttonIcon") as Laya.Sprite, action.amount);
                    }
                    game.runTestAction(action);
                    if ((action.type === "boss" || action.type === "hero" || action.type === "zhouboTransform") && game.state !== before &&
                        !game.error && !game.saves.pending) ctx.open({ type: "start" });
                    if (action.type === "wave" && !wasTemporary && game.temporaryTestActive)
                        ctx.open({ type: "testTools", scroll: p.scroll });
                    if (action.type === "return" && !game.temporaryTestActive) ctx.close();
                }, action.type === "gate" && game.testGateInvulnerable ? C.red : C.gold, row,
                canAct && !gateLocked && (!preview || !game.pauses.has("USER")));
            button.name = id;
            if (icon) ui.buttonIcon(button, icon, 28);
        });
        y += Math.ceil(section.items.length / 2) * (row + gap);
    }
}
