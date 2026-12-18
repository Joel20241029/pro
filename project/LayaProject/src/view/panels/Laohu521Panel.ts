import { LAOHU521, type LaohuSymbol } from "../../config/Laohu521Config";
import { RULE } from "../../config/RuleConfig";
import type { GameState } from "../../game/GameState";
import type { GameSession } from "../../game/GameSession";
import { isLaohuJackpot, laohuCoins, newLaohuReceipt, type LaohuReels } from "../../game/Laohu521";
import { actionHintsBlocked } from "../ActionHints";
import type { PanelHelpText } from "../PanelHelp";
import { Tip } from "../Tip";
import { C } from "../UiTheme";
import type { Panel, PanelContext } from "./PanelContext";

/** 机身、CRT开口和鼠标对应母图中的位置。全板等比缩放以适配短屏。 */
const L = {
    width: 622, height: 924, machine: { x: 17, y: 52, w: 588, h: 735 },
    cabinetTop: 145, titleY: 18, cost: { y: 105, w: 224, h: 62 },
    screen: { x: 70, y: 242, w: 338, h: 287, gutter: 6, corner: 49 },
    mouse: { x: 429, y: 642, w: 152, h: 126 }, signboard: { x: 53, y: 762, w: 516, h: 141 }
} as const;
/** 三滚轮匀加速进入巡转，再逐只制动。 */
const MOTION = { click: 135, accelerate: 245, stop: [1790, 2180, 2640], brake: [670, 790, 1000], encore: 420, jackpot: 980 } as const;
/** 允许普通帧抖动。切回前台或重绘丢了开始帧时，过期的音效随动画跳过。 */
const CUE_TOLERANCE_MS = 160;
const ART: Record<LaohuSymbol, string> = {
    bra: "laohu521_bra", socks: "laohu521_socks", shorts: "laohu521_shorts",
    slippers: "laohu521_slippers", erbai: "laohu521_erbai"
};
const IDLE: LaohuReels = ["bra", "socks", "slippers"];
const HELP: PanelHelpText = [
    { title: "点桌面的鼠标开机", body: "三轮一起转，停稳后只看中间一排。余额够可继续。",
        coinAmounts: [`每局 ${LAOHU521.price}`] },
    { title: "恰好两个图案相同", body: "首尾相同也算。三个相同只领三连奖励。",
        coinAmounts: [`返还 ${LAOHU521.reward.pair}`] },
    { title: "三个图案相同", body: `奖励自动到账。二百三连另有 ${LAOHU521.bonus.chance}% 概率获得 ${LAOHU521.bonus.count} 张二百卡。`,
        rewards: [`普通三连 ${LAOHU521.reward.triple}`, `二百三连 ${LAOHU521.reward.jackpot}`] }
];

function center(ctx: PanelContext, parent: Laya.Sprite, value: string, x: number, y: number, w: number, h: number,
    size = 25, color = C.ink) {
    const node = ctx.ui.label(parent, value, x, y, w, size, color, true, h);
    node.align = "center"; node.wordWrap = false; node.overflow = Laya.Text.SHRINK;
    return node;
}

function reelTravel(time: number, distance: number, stop: number, brake: number) {
    if (time <= 0) return 0;
    const steadyEnd = stop - brake, ramp = MOTION.accelerate;
    const pace = distance / (steadyEnd - ramp / 2 + brake / 2);
    if (time < ramp) return pace * time * time / (2 * ramp);
    if (time < steadyEnd) return pace * (time - ramp / 2);
    if (time < stop) return distance - pace * (stop - time) ** 2 / (2 * brake);
    const tail = (time - stop) / 1000;
    return distance + .028 * Math.exp(-18 * tail) * Math.sin(tail * 43);
}

class Reel extends Laya.Sprite {
    private readonly pieces: { tile: Laya.Sprite; warmth: Laya.Sprite; icons: Record<LaohuSymbol, Laya.Sprite> }[] = [];
    private readonly border = new Laya.Sprite();
    private readonly row: number;
    constructor(ctx: PanelContext, width: number, height: number) {
        super();
        this.size(width, height);
        this.row = height / 3;
        this.scrollRect = new Laya.Rectangle(0, 0, width, height);
        for (let i = 0; i < LAOHU521.symbols.length; i++) {
            const tile = new Laya.Sprite().size(width, this.row);
            tile.mouseEnabled = false; this.addChild(tile);
            tile.graphics.drawRoundRect(1, 1, width - 2, this.row - 2, 11, 11, 11, 11, "#f4e6bb", "#b9a579", 2);
            const warmth = tile.addChild(new Laya.Sprite());
            warmth.mouseEnabled = false;
            warmth.graphics.drawRoundRect(3, 3, width - 6, this.row - 6, 9, 9, 9, 9, "#ffe3a2");
            const iconW = width - 15, iconH = this.row - 15;
            const icons = {} as Record<LaohuSymbol, Laya.Sprite>;
            for (const symbol of LAOHU521.symbols)
                icons[symbol] = ctx.ui.image(tile, ART[symbol], (width - iconW) / 2, (this.row - iconH) / 2, iconW, iconH);
            this.pieces.push({ tile, warmth, icons });
        }
        this.border.mouseEnabled = false; this.addChild(this.border);
    }
    roll(cursor: number, matched: boolean, glow = 0) {
        const base = Math.floor(cursor), count = LAOHU521.symbols.length;
        for (let i = 0; i < this.pieces.length; i++) {
            const { tile, warmth, icons } = this.pieces[i], slot = base + i - 2;
            tile.y = this.row * (slot - cursor + 1);
            const symbol = LAOHU521.symbols[((slot % count) + count) % count];
            for (const id of LAOHU521.symbols) icons[id].visible = symbol === id;
            tile.alpha = .73 + .27 * Math.max(0, 1 - Math.abs(slot - cursor));
            warmth.visible = matched && Math.abs(slot - cursor) < .5;
            warmth.alpha = .42 + .50 * glow;
        }
        const g = this.border.graphics;
        g.clear();
        if (matched) {
            // 细角标避开图案中心；高亮仅落在参与配对的格子上。
            for (const dx of [1, -1]) for (const dy of [1, -1]) {
                const x = dx > 0 ? 8 : this.width - 8, y = dy > 0 ? this.row + 8 : this.row * 2 - 8;
                g.drawLines(x, y, [0, dy * 12, 0, dy * 4, dx * 4, 0, dx * 13, 0], "#ae6c2d", 3);
                g.drawLines(x + dx, y + dy, [0, dy * 9, 0, dy * 3, dx * 3, 0, dx * 11, 0],
                    glow > .3 ? "#fff5c7" : "#f5c674", 1.5 + glow);
            }
        }
    }
}

class MaskedLayer extends Laya.Sprite {
    destroy(destroyChild = true) {
        const mask = this.mask;
        super.destroy(destroyChild);
        mask?.destroy();
    }
}

/** 先挂起表现，等同一笔存档回执提交再起转和飞币。普通鼠标与测试工具共用。 */
export function startLaohuRound(game: GameSession, panel: Panel, testJackpot = false) {
    const before = game.state?.laohu521;
    delete panel.laohuTipElapsed;
    panel.laohuMotion = { before, from: before?.reels ?? IDLE };
    panel.laohuPayout = { before };
    game.useLaohu521(testJackpot);
}

export function drawLaohu521Panel(ctx: PanelContext, state: GameState, panel: Panel, availableHeight: number,
    onCollect?: (icon: Laya.Sprite, coins: number, jackpot: boolean) => void) {
    const receipt = state.laohu521;
    const motion = panel.laohuMotion;
    if (motion && newLaohuReceipt(motion.before, receipt))
        motion.started ??= Date.now();
    const rolling = !!motion && motion.started !== undefined;
    const blocked = actionHintsBlocked(ctx.game) || state.phase !== "DAY";
    const payout = panel.laohuPayout;
    const current = receipt?.reels ?? IDLE;
    const reward = receipt ? laohuCoins(receipt.reels, receipt.rewardRule) : 0;
    const confirmed = !!payout && newLaohuReceipt(payout.before, receipt);
    const collecting = confirmed && reward > 0;
    if (confirmed && !rolling && reward === 0) delete panel.laohuPayout;
    const jackpot = !!receipt && isLaohuJackpot(receipt.reels);
    const matched = current.map((symbol, i) => reward > 0 && current.some((other, j) => i !== j && symbol === other));
    const pair = reward > 0 && !matched.every(Boolean);
    const scale = Math.min(1, (availableHeight - 18) / L.height);
    const box = ctx.modal(LAOHU521.title, "", true, { width: L.width * scale, height: L.height * scale, hideHeading: true,
        headerControls: { centerY: 37 * scale, buttonSize: 48 * scale, right: 22 * scale } }, HELP);
    const root = new Laya.Sprite().size(L.width, L.height).scale(scale, scale);
    root.mouseEnabled = true; box.addChild(root);
    const { machine, screen, mouse } = L;
    const display = root.addChild(new MaskedLayer().pos(screen.x, screen.y).size(screen.w, screen.h));
    display.name = "LaohuDisplay";
    display.mouseEnabled = false;
    display.graphics.drawRect(0, 0, screen.w, screen.h, "#173c3b");
    const glass = new Laya.Sprite().size(screen.w, screen.h);
    const r = screen.corner;
    glass.graphics.drawRoundRect(0, 0, screen.w, screen.h, r, r, r, r, "#ffffff");
    display.mask = glass;
    const reelWidth = (screen.w - screen.gutter * 2) / 3;
    const reels = current.map((_symbol, i) => {
        const reel = new Reel(ctx, reelWidth, screen.h);
        reel.name = `LaohuReel${i + 1}`;
        display.addChild(reel.pos(i * (reelWidth + screen.gutter), 0));
        return reel;
    });
    const indicator = display.addChild(new Laya.Sprite());
    indicator.name = "LaohuWinLights";
    indicator.mouseEnabled = false;

    // 外壳位于玻璃和滚轮前方，窗口在机身蒙版中留空。滚轮和光效共用圆角玻璃限制。
    const casing = root.addChild(new MaskedLayer().pos(machine.x, machine.y).size(machine.w, machine.h));
    casing.name = "LaohuCasing";
    casing.mouseEnabled = false;
    ctx.ui.image(casing, "laohu521_machine", 0, L.cabinetTop, machine.w, machine.h - L.cabinetTop, false);
    const shell = new Laya.Sprite().size(machine.w, machine.h);
    const leftEdge = screen.x - machine.x, topEdge = screen.y - machine.y;
    const rightEdge = leftEdge + screen.w, bottomEdge = topEdge + screen.h;
    shell.graphics.drawRect(0, 0, machine.w, topEdge, "#ffffff");
    shell.graphics.drawRect(0, bottomEdge, machine.w, machine.h - bottomEdge, "#ffffff");
    shell.graphics.drawRect(0, topEdge, leftEdge, screen.h, "#ffffff");
    shell.graphics.drawRect(rightEdge, topEdge, machine.w - rightEdge, screen.h, "#ffffff");
    // 机壳蒙版保留开口的四个弧角，和滚轮的圆角蒙版拼成同一条玻璃边缘。
    for (const dx of [1, -1]) for (const dy of [1, -1]) {
        const x = dx > 0 ? leftEdge : rightEdge, y = dy > 0 ? topEdge : bottomEdge;
        shell.graphics.drawPath(x, y, [
            ["moveTo", 0, 0], ["lineTo", dx * r, 0],
            ["arcTo", 0, 0, 0, dy * r, r], ["closePath"]
        ], { fillStyle: "#ffffff" });
    }
    casing.mask = shell;
    ctx.ui.ribbon(root, LAOHU521.title, L.titleY, "laohu521_mouse", false, 126).name = "ActivityHeaderTitle";
    const marquee = root.addChild(new Laya.Sprite());
    marquee.name = "LaohuMarqueeLights";
    marquee.mouseEnabled = false;

    // 标题横跨纸张上缘。价格占用横幅与 CRT 之间的独立一行，不随中奖灯光移动。
    const cost = L.cost;
    const counter = new Laya.Sprite().pos((L.width - cost.w) / 2, cost.y).size(cost.w, cost.h);
    counter.name = "LaohuCost";
    root.addChild(counter);
    ctx.art.panel(counter, "panel_card", cost.w, cost.h);
    const affordable = state.coins >= LAOHU521.price;
    center(ctx, counter, "开机", 15, 6, 80, 48, 28, C.ink);
    ctx.ui.iconValue(counter, "icon_coin", String(LAOHU521.price), 95, 6, cost.w - 114, 48, affordable ? C.ink : C.red, 29);
    const mouseHit = root.addChild(new Laya.Sprite().pos(mouse.x, mouse.y).size(mouse.w, mouse.h));
    mouseHit.name = "LaohuMouse";
    const mouseFace = mouseHit.addChild(new Laya.Sprite().size(mouse.w, mouse.h));
    const startReady = !panel.laohuJackpotTest && !rolling && !collecting && !blocked && affordable;
    mouseFace.graphics.drawEllipse(mouse.w / 2, 69, 64, 23, startReady ? "#77e8d4" : "#c8a473", null, 0);
    ctx.ui.image(mouseFace, "laohu521_mouse", 0, 2, mouse.w, 97);
    mouseFace.graphics.drawRoundRect(10, 95, mouse.w - 20, 31, 15, 15, 15, 15,
        startReady ? "#e9fff2" : "#fff2cf", startReady ? "#64bdaf" : "#d1aa69", 2);
    const mouseStatus = center(ctx, mouseFace, rolling ? "转动中" : collecting ? "待结算" : !affordable ? "余额不足"
        : panel.laohuJackpotTest ? "大奖测试" : "点击开转",
        0, 94, mouse.w, 32, 22);
    const tip = rolling || panel.laohuTipElapsed !== undefined
        ? box.addChild(new Tip(ctx.art, ctx.ui).pos(box.width / 2, box.height / 2)) : undefined;
    if (tip) tip.name = "LaohuResultTip";
    if (startReady) ctx.ui.bindClick(mouseHit, () => {
        if (tip) tip.visible = false;
        startLaohuRound(ctx.game, panel);
    }, mouseFace);

    const received = !rolling && !!receipt;
    const bonus = LAOHU521.bonus;
    const cardCount = receipt?.cardCount;
    const cardResult = received && jackpot && cardCount !== undefined;
    const signboard = L.signboard;
    const board = root.addChild(new Laya.Sprite().pos(signboard.x, signboard.y).size(signboard.w, signboard.h));
    board.name = "LaohuHeroCardReward";
    board.mouseEnabled = false;
    const enamel = board.graphics;
    // 挂钩接在键盘托板的木沿上，招牌下半部垂在机身前。
    for (const mount of [47, 469]) {
        enamel.drawRoundRect(mount - 10, 0, 20, 32, 5, 5, 3, 3, "#be8b53", "#754a32", 2);
        enamel.drawLine(mount - 4, 5, mount - 4, 17, "#e7ba75", 2);
    }
    enamel.drawRoundRect(3, 23, 510, 116, 19, 19, 19, 19, "#966137", null, 0);
    enamel.drawRoundRect(0, 17, 516, 116, 19, 19, 19, 19, "#e5a756", "#80522d", 2);
    enamel.drawRoundRect(7, 24, 502, 102, 14, 14, 14, 14, "#28746a", "#205047", 2);
    enamel.drawLine(28, 31, 485, 31, "#438e7d", 1);
    for (const x of [16, 500]) for (const y of [34, 116]) {
        enamel.drawCircle(x, y, 2.6, "#f7d288", "#775736", 1);
        enamel.drawLine(x - 1, y + 1, x + 1, y - 1, "#775736", 1);
    }
    enamel.drawCircle(71, 75, 37, "#e8c174", "#d79746", 3);
    enamel.drawCircle(71, 75, 31, "#fff1c4");
    ctx.ui.image(board, ART.erbai, 40, 44, 62, 62);
    center(ctx, board, "二百三连", 122, 35, 225, 43, 34, "#fff2cc").align = "left";
    center(ctx, board, `二百卡 ×${bonus.count}`, 123, 81, 122, 32, 22, "#fff2cc").align = "left";
    const chanceX = 249, chanceY = 81, chanceWidth = 104;
    enamel.drawRoundRect(chanceX, chanceY, chanceWidth, 32, 10, 10, 10, 10,
        cardResult && cardCount ? "#ffde87" : "#c5e2cd");
    center(ctx, board, cardResult ? (cardCount ? "已获得" : "未掉卡") : `${bonus.chance}% 概率`,
        chanceX + 3, chanceY, chanceWidth - 6, 32, 19, "#234d41");
    enamel.drawLine(371, 44, 371, 107, "#93b7a0", 1);
    const resultLabel = jackpot ? "大奖已到账" : pair ? "本局返还" : "本局三连";
    center(ctx, board, received && reward > 0 ? resultLabel : "三连大奖",
        379, 39, 110, 31, 21, "#f3d792");
    const coin = ctx.ui.iconValue(board, "icon_coin", received && reward > 0 ? `+${reward}` : String(LAOHU521.reward.jackpot),
        378, 71, 116, 42, "#fff2cc", 27);
    if (received && collecting && onCollect) {
        const launch = () => {
            if (!coin.displayedInStage || ctx.current !== panel || panel.laohuPayout !== payout) {
                Laya.timer.clear(coin, launch);
                return;
            }
            // 保存重试关闭提示后会重新弹入面板，等回执图标移到终点再取起飞位置。
            if (!box.mouseEnabled || ctx.game.saves.pending) return;
            Laya.timer.clear(coin, launch);
            delete panel.laohuPayout;
            onCollect(coin, reward, jackpot);
        };
        Laya.timer.frameLoop(1, coin, launch);
        root.once(Laya.Event.UNDISPLAY, root, () => Laya.timer.clear(coin, launch));
    }

    if (!rolling) {
        reels.forEach((reel, i) => reel.roll(LAOHU521.symbols.indexOf(current[i]), matched[i]));
        if (!tip) return;
    }
    const last = Math.max(...MOTION.stop);
    const frame = () => {
        if (tip && panel.laohuTipElapsed !== undefined && !ctx.game.pauses.has("BACKGROUND") && !ctx.game.pauses.has("DISABLED")) {
            if (!tip.visible) {
                tip.show(jackpot ? cardCount ? `二百三连！二百卡 +${cardCount}` : "二百三连！中大奖" :
                    pair ? `两个相同，返还 ${reward} 尔币` : reward > 0 ? "普通三连！" : "本局未中奖");
                tip.advance(panel.laohuTipElapsed);
            }
            const seconds = Math.min(RULE.frameCap, Math.max(0, Laya.timer.unscaledDelta / 1000));
            tip.advance(seconds);
            panel.laohuTipElapsed += seconds;
            if (!tip.visible) delete panel.laohuTipElapsed;
        }
        if (!rolling) {
            if (panel.laohuTipElapsed === undefined) Laya.timer.clear(root, frame);
            return;
        }
        const t = Date.now() - motion.started!;
        const press = 1 - Math.min(1, t / MOTION.click);
        mouseFace.scale(1 + press * .044, 1 - press * .085);
        const spinTime = t - MOTION.click;
        const time = spinTime - last;
        const final = time >= 0;
        const audible = ctx.current === panel && !ctx.game.saves.pending && !ctx.game.pauses.has("BACKGROUND") &&
            !ctx.game.pauses.has("DISABLED") && !ctx.game.pauses.has("WAIT_RESUME");
        if (!motion.audioStage && spinTime >= 0 && !final) {
            motion.audioStage = "spin";
            if (audible && spinTime <= CUE_TOLERANCE_MS) ctx.laohuSound?.("spin");
        }
        if (final && motion.audioStage !== "settled") {
            motion.audioStage = "settled";
            ctx.laohuSound?.(null);
            if (audible && time <= CUE_TOLERANCE_MS) {
                if (jackpot) ctx.laohuSound?.("jackpot");
                else if (reward === 0) ctx.laohuSound?.("miss");
            }
        }
        if (final && mouseStatus.text === "转动中") {
            mouseStatus.text = "已停轮";
            panel.laohuTipElapsed ??= 0;
        }
        const encore = jackpot ? MOTION.jackpot : MOTION.encore;
        // 大奖两拍暖光，每拍自然亮起再退下，局限在机器和玻璃上。
        const progress = Math.max(0, Math.min(1, time / encore));
        const pulse = final ? (jackpot ? Math.sin(2 * Math.PI * progress) ** 2 : Math.sin(Math.PI * progress)) : 0;
        for (const [i, reel] of reels.entries()) {
            const from = LAOHU521.symbols.indexOf(motion.from[i]), to = LAOHU521.symbols.indexOf(current[i]);
            const count = LAOHU521.symbols.length;
            const distance = (4 + i * 2) * count + (to - from + count) % count;
            const cursor = from + reelTravel(spinTime, distance, MOTION.stop[i], MOTION.brake[i]);
            reel.roll(cursor, final && matched[i], pulse);
        }
        indicator.graphics.clear();
        marquee.graphics.clear();
        if (jackpot && final) {
            const ray = indicator.graphics;
            indicator.alpha = .22 + .66 * pulse;
            const arc = r - 3;
            ray.drawRoundRect(3, 3, screen.w - 6, screen.h - 6, arc, arc, arc, arc, null, "#ffd388", 3 + 3 * pulse);
            const sparks = 12, height = screen.h / 2;
            for (let i = 0; i < sparks; i++) {
                const angle = i * 2.39996, size = (2 + 3 * (i % 2)) * (1 - .45 * progress);
                const x = screen.w / 2 + Math.cos(angle) * (57 + 96 * progress);
                const y = height + Math.sin(angle) * (36 + 81 * progress);
                if (Math.abs(y - height) > 42)
                    ray.drawPoly(x, y, [-size, 0, 0, -size * 2, size, 0, 0, size * 2], "#fff1bb");
            }
            marquee.alpha = pulse;
            for (const [x, y] of [[94, 72], [157, 110], [118, 143], [466, 110], [503, 143], [529, 72]]) {
                const w = 3 + 5 * pulse;
                marquee.graphics.drawPoly(x, y, [-w, 0, 0, -w * 1.6, w, 0, 0, w * 1.6], "#ffe6a5");
            }
        }
        if (time < encore) return;
        Laya.timer.clear(root, frame);
        if (ctx.current === panel) {
            delete panel.laohuMotion;
            ctx.refresh();
        }
    };
    root.once(Laya.Event.UNDISPLAY, root, () => {
        Laya.timer.clear(root, frame);
        if (tip) tip.visible = false;
    });
    Laya.timer.frameLoop(1, root, frame);
}
