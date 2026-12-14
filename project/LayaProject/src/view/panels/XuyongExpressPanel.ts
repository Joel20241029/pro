import { DELIVERY_HERO } from "../../config/DeliveryHeroConfig";
import { XUYONG_EXPRESS as EVENT } from "../../config/XuyongExpressConfig";
import type { GameState } from "../../game/GameState";
import { actionHintsBlocked } from "../ActionHints";
import type { PanelHelpText } from "../PanelHelp";
import { C } from "../UiTheme";
import type { Panel, PanelContext } from "./PanelContext";

/** 已确认分镜的字幕节奏。路上循环快板，送达与开箱段释放给领奖反馈。 */
const LINES = [
    [0, "我叫外卖王，干嘛嘛都黄，"],
    [2.74, "起早贪黑送外卖，"],
    [4.89, "我挣点辛苦钱，"],
    [7.04, "介就是老百姓啊，"],
    [8.85, "介辈子就这命，"],
    [10.70, "无论生活有多苦啊"],
    [12.92, "还得把钱挣"]
] as const;
const MOTION = { arrive: 15, finish: 16.2, open: .44, bonusEnd: 1.75 } as const;
/** 放宽奖励区，短屏仍按整板等比收缩。卡片与页脚分别保留自己的文字高度。 */
const SIZE = { w: 674, h: 868, sceneW: 614, sceneH: 334 } as const;
const LEDGER = { top: 472, height: 264,
    chest: { x: 20, y: 143, w: 254, h: 98 },
    hero: { x: 288, y: 143, w: 306, h: 98 },
    stampCenter: 72, stampStep: 117.5 } as const;
const ORDER_ACTION = { width: 320, top: 750, height: 62, tipTop: 817, tipHeight: 29 } as const;
const HELP: PanelHelpText = [
    { title: "外卖从哪来？", body: `本村守住第 ${EVENT.unlockWaves} 波后，守村时每次击杀都有机会掉青绿餐盒。餐盒会自动收集，守住这一波就能入库。` },
    { title: "怎么接单？", body: "点「送一单」用掉一份外卖。送达会收到小费。", coinAmounts: [`+${EVENT.tipCoins}`] },
    { title: "终极提成", body: `送满 ${EVENT.ordersPerBonus} 单后点宝箱领取。每箱另有 ${EVENT.bonus.percent}% 概率掉 1 张旭勇英雄卡，领取后开始新一轮。`, coinAmounts: [`+${EVENT.bonusCoins}`] }
];

export function expressMotionCommitted(state: GameState, motion: NonNullable<Panel["expressMotion"]>) {
    const delivered = state.xuyongExpress?.delivered;
    return delivered === (motion.kind === "send" ? motion.beforeDelivered + 1 : 0);
}

export function drawXuyongExpressPanel(ctx: PanelContext, s: GameState, panel: Panel, availableHeight: number,
    collect?: (icon: Laya.Sprite, coins: number, jackpot: boolean) => void) {
    const progress = s.xuyongExpress;
    const boxReady = progress?.delivered === EVENT.ordersPerBonus;
    let motion = panel.expressMotion;
    const committed = !!motion && expressMotionCommitted(s, motion);
    if (motion && !committed && !ctx.game.saves.pending) {
        delete panel.expressMotion;
        motion = undefined;
    }
    const delivery = committed && motion?.kind === "send", bonus = committed && motion?.kind === "bonus";
    const before = motion?.beforeDelivered ?? progress?.delivered ?? 0;
    const scale = Math.min(1, (availableHeight - 20) / SIZE.h);
    const box = ctx.modal(EVENT.title, "", true, { width: SIZE.w * scale, height: SIZE.h * scale, hideHeading: true,
        headerControls: { centerY: 58.5 * scale, buttonSize: 52 * scale, right: 34 * scale } }, HELP);
    const root = box.addChild(new Laya.Sprite().scale(scale, scale).size(SIZE.w, SIZE.h));
    root.name = "XuyongExpressPanel";
    root.mouseEnabled = root.mouseThrough = true;
    const { w, sceneW, sceneH } = SIZE;
    const g = root.graphics;
    const singleLine = (parent: Laya.Sprite, value: string, x: number, y: number, width: number, height: number, font: number, ink: string) => {
        const label = ctx.ui.label(parent, value, x, y, width, font, ink, true, height);
        label.wordWrap = false;
        label.overflow = Laya.Text.SHRINK;
        label.valign = "middle";
        return label;
    };
    g.drawRoundRect(24, 20, w - 48, 77, 18, 18, 18, 18, "#4f785e", "#2e5140", 3);
    g.drawLine(40, 29, w - 40, 29, "#8eb28a", 2);
    const titleWidth = 330;
    const title = singleLine(root, EVENT.title, (w - titleWidth) / 2, 30.5, titleWidth, 56, 44, "#fff5d4");
    title.name = "ActivityHeaderTitle";
    title.align = "center";
    title.y += title.height / 2 - ctx.ui.glyphInk(title).center;
    ctx.ui.image(root, EVENT.meal, 42, 28, 61);

    const scene = root.addChild(new Laya.Sprite().pos(30, 116).size(sceneW, sceneH));
    scene.scrollRect = new Laya.Rectangle(0, 0, sceneW, sceneH);
    g.drawRoundRect(24, 110, sceneW + 12, sceneH + 12, 13, 13, 13, 13, "#ba8a51", "#744b35", 2);
    const road = ctx.ui.image(scene, "express_road", 0, 0, sceneW, sceneH, false);
    const weather = scene.addChild(new Laya.Sprite());
    const actor = scene.addChild(new Laya.Sprite());
    const handoff = ctx.ui.image(actor, "express_handoff", 20, 24, 252, 304);
    const ride = ["express_ride_0", "express_ride_1", "express_ride_2"].map(id => ctx.ui.image(actor, id, 0, 0, 162));
    for (const frame of ride) frame.visible = false;
    const sign = scene.addChild(new Laya.Sprite().pos(sceneW - 230, 32));
    sign.graphics.drawLine(32, -34, 32, 7, "#704f30", 3);
    sign.graphics.drawLine(178, -34, 178, 7, "#704f30", 3);
    sign.graphics.drawRoundRect(0, 0, 202, 100, 11, 11, 11, 11, "#ffedbd", "#96653b", 3);
    singleLine(sign, "待送外卖", 8, 7, 186, 34, 27, C.green).align = "center";
    ctx.ui.iconValue(sign, EVENT.meal, `× ${progress?.orders ?? 0}`, 0, 49, 202, 38, C.ink, 33);
    const sceneLabel = ctx.ui.label(scene, "", 16, 12, 380, 28, "#fff9e0", true, 42);
    sceneLabel.stroke = 3;
    const speech = scene.addChild(new Laya.Sprite().pos(20, sceneH - 73));
    speech.graphics.drawRoundRect(0, 0, sceneW - 40, 57, 10, 10, 10, 10, "rgba(41,59,44,.94)", "#c7d39d", 2);
    const subtitle = singleLine(speech, "", 10, 1, sceneW - 60, 55, 29, "#fff7db");
    subtitle.align = "center";
    const tip = ctx.ui.iconValue(scene, "icon_coin", `+${EVENT.tipCoins}`, 340, 222, 205, 51, "#fff7cb", 37);
    (tip.parent as Laya.Sprite).visible = false;
    sceneLabel.visible = speech.visible = false;

    const ledger = root.addChild(new Laya.Sprite().pos(30, LEDGER.top).size(sceneW, LEDGER.height));
    ledger.name = "ExpressLedger";
    const ledgerGraphic = ledger.graphics;
    ledgerGraphic.drawRoundRect(0, 0, sceneW, LEDGER.height, 16, 16, 16, 16, "#faedcc", "#c59b64", 2);
    singleLine(ledger, "本轮送达", 24, 12, 192, 40, 28, C.ink);
    const total = singleLine(ledger, "", sceneW - 180, 12, 155, 40, 28, C.green);
    total.align = "right";
    const stamps = Array.from({ length: EVENT.ordersPerBonus }, (_, index) =>
        ledger.addChild(new Laya.Sprite().pos(LEDGER.stampCenter + LEDGER.stampStep * index, 84)));
    const paintProgress = (delivered: number) => {
        total.text = `${delivered} / ${EVENT.ordersPerBonus}`;
        for (const [i, stamp] of stamps.entries()) {
            const inked = i < delivered, bg = stamp.graphics;
            bg.clear();
            bg.drawRoundRect(-47, -23, 94, 46, 9, 9, 9, 9, inked ? "#e0ebbe" : "#f6deb3", inked ? "#628450" : "#bf996b", 2);
            if (inked) bg.drawLines(0, 0, [-12, 0, -3, 8, 13, -9], "#568041", 4);
            else bg.drawCircle(0, 1, 6, i === EVENT.ordersPerBonus - 1 ? "#bf8747" : "#d1ad76");
        }
    };
    paintProgress(delivery || bonus ? before : progress?.delivered ?? 0);

    ledgerGraphic.drawLine(22, 124, sceneW - 22, 124, "#d8ba8b", 2);
    const chest = ledger.addChild(new Laya.Sprite().pos(LEDGER.chest.x, LEDGER.chest.y).size(LEDGER.chest.w, LEDGER.chest.h));
    chest.name = "ExpressCoinReward";
    chest.graphics.drawRoundRect(0, 0, chest.width, chest.height, 12, 12, 12, 12, "#f4dca7", "#b98952", 2);
    const closed = ctx.ui.image(chest, "chicken_streak_chest_closed", 13, 13, 75, 72);
    const opened = ctx.ui.image(chest, "chicken_streak_chest_open", 13, 13, 75, 72);
    opened.visible = false;
    singleLine(chest, "终极提成", 98, 13, 143, 34, 27, C.ink).name = "ExpressCoinRewardTitle";
    const bonusIcon = ctx.ui.iconValue(chest, "icon_coin", `+${EVENT.bonusCoins}`, 98, 50, 141, 34, C.timber, 30, "left");
    const particles = chest.addChild(new Laya.Sprite()).pos(50, 53);

    const hero = ledger.addChild(new Laya.Sprite().pos(LEDGER.hero.x, LEDGER.hero.y).size(LEDGER.hero.w, LEDGER.hero.h));
    hero.name = "ExpressHeroReward";
    hero.graphics.drawRoundRect(0, 0, hero.width, hero.height, 12, 12, 12, 12, "#f1e2b8", "#bd995e", 2);
    hero.graphics.drawRoundRect(12, 13, 64, 72, 8, 8, 8, 8, "#d8e3b6", "#a6ad7d", 1);
    ctx.ui.image(hero, DELIVERY_HERO.portrait, 18, 21, 52, 55);
    singleLine(hero, "旭勇英雄卡", 88, 13, 204, 34, 27, C.ink).name = "ExpressHeroRewardTitle";
    const card = singleLine(hero, `${EVENT.bonus.percent}% 概率获得 1 张`, 88, 50, 204, 34, 24, C.green);
    card.name = "ExpressHeroRewardChance";

    if (!motion) {
        const enabled = !actionHintsBlocked(ctx.game) && (boxReady || !!progress?.orders);
        const button = ctx.ui.button(root, boxReady ? "领取终极提成" : "送一单", (w - ORDER_ACTION.width) / 2, ORDER_ACTION.top, ORDER_ACTION.width, () => {
            if (panel.expressMotion) return;
            const candidate: NonNullable<Panel["expressMotion"]> = {
                kind: boxReady ? "bonus" : "send", beforeDelivered: progress?.delivered ?? 0,
                beforeCards: s.heroCards?.cards[EVENT.bonus.hero] ?? 0, elapsed: 0, flying: false
            };
            panel.expressMotion = candidate;
            const accepted = boxReady ? ctx.game.claimExpressBonus() : ctx.game.sendExpressOrder();
            if (!accepted) delete panel.expressMotion;
        }, boxReady ? C.gold : C.green, ORDER_ACTION.height, enabled);
        button.name = boxReady ? "ExpressClaimButton" : "ExpressSendButton";
        if (!boxReady) {
            ctx.ui.buttonIcon(button, EVENT.meal, 33);
            if (progress?.orders) {
                const tipWidth = 320;
                const icon = ctx.ui.iconValue(root, "icon_coin", `小费 +${EVENT.tipCoins}`, (w - tipWidth) / 2,
                    ORDER_ACTION.tipTop, tipWidth, ORDER_ACTION.tipHeight, C.green, 24);
                icon.parent.name = "ExpressOrderTip";
            } else singleLine(root, "守村掉落的青绿餐盒会自动收集", 80, ORDER_ACTION.tipTop, w - 160,
                ORDER_ACTION.tipHeight, 24, C.green).align = "center";
        }
    }
    if (!motion || !committed) return;
    const playback = motion;
    const status = singleLine(root, delivery ? "派送中" : "正在开启提成宝箱", (w - 440) / 2, 769, 440, 47, 28, C.green);
    status.align = "center";
    let seenProgress = before;
    const render = () => {
        if (!root.displayedInStage || ctx.current !== panel || actionHintsBlocked(ctx.game)) return;
        playback.elapsed += Math.min(40, Math.max(0, Laya.timer.delta)) / 1000;
        const t = playback.elapsed;
        const done = t >= (delivery ? MOTION.finish : MOTION.bonusEnd);
        if (delivery) {
            const usingBoard = t < MOTION.arrive;
            ctx.expressSound?.(usingBoard);
            const part = t < LINES[3][0] ? 0 : t < LINES[5][0] ? 1 : 2;
            road.pos(-18 * Math.min(1, t / MOTION.arrive), 0).size(sceneW + 20, sceneH);
            sceneLabel.visible = true;
            sceneLabel.text = !usingBoard ? "已送到村口" : ["起早出门", "雨中赶路", "送到村口"][part];
            sign.visible = false;
            weather.graphics.clear();
            if (part === 1 && usingBoard) {
                weather.graphics.drawRect(0, 0, sceneW, sceneH, "rgba(39,68,84,.33)");
                for (let i = 0; i < 40; i++) {
                    const x = (i * 113 + sceneW - (t * 90) % sceneW) % sceneW, y = (i * 71 + t * 400) % sceneH;
                    weather.graphics.drawLine(x, y, x - 9, y + 21, "rgba(226,250,255,.65)", 1.8);
                }
            }
            const frame = Math.floor(t * 8) % ride.length;
            for (const [i, art] of ride.entries()) art.visible = usingBoard && part < 2 && i === frame;
            handoff.visible = part === 2;
            actor.pos(part === 2 ? 32 + 14 * Math.min(1, (t - LINES[5][0]) / 3) : 320 - 10 * t,
                part === 2 ? -17 : 82 + 3.5 * t + 2 * Math.sin(t * 21));
            speech.visible = usingBoard;
            if (usingBoard) subtitle.text = LINES.reduce((line, [start, text]) => t >= start ? text : line, "" as string);
            else { (tip.parent as Laya.Sprite).visible = true; status.text = "本单已送达"; }
        } else {
            const open = t >= MOTION.open;
            closed.visible = !open; opened.visible = open;
            closed.rotation = open ? 0 : Math.sin(t * 46) * 7;
            if (open) {
                const gotCard = (s.heroCards?.cards[EVENT.bonus.hero] ?? 0) > playback.beforeCards;
                card.text = gotCard ? "已获得 × 1" : "本次未掉卡";
                status.text = "终极提成已到账";
                particles.graphics.clear();
                const fade = Math.min(1, (t - MOTION.open) / .85);
                for (let i = 0; i < 11; i++) {
                    const angle = 2 * Math.PI * i / 11;
                    particles.graphics.drawCircle(Math.cos(angle) * (28 + 54 * fade), Math.sin(angle) * (23 + 39 * fade),
                        6 * (1 - fade), "#f9d671");
                }
            }
        }
        if (!playback.flying && t >= (delivery ? MOTION.arrive : MOTION.open)) {
            playback.flying = true;
            collect?.(delivery ? tip : bonusIcon, delivery ? EVENT.tipCoins : EVENT.bonusCoins, !!bonus);
        }
        const shown = playback.flying ? progress?.delivered ?? 0 : before;
        if (shown !== seenProgress) { seenProgress = shown; paintProgress(shown); }
        if (done) {
            delete panel.expressMotion;
            ctx.expressSound?.(false);
            ctx.refresh();
        }
    };
    render();
    Laya.timer.frameLoop(1, root, render);
    root.once(Laya.Event.UNDISPLAY, root, () => Laya.timer.clear(root, render));
}
