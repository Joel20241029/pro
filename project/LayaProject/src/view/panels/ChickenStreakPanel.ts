import { CHICKEN_STREAK as EVENT } from "../../config/ChickenStreakConfig";
import type { GameState } from "../../game/GameState";
import { actionHintsBlocked } from "../ActionHints";
import { attachPanelHelp, type PanelHelpText } from "../PanelHelp";
import { C } from "../UiTheme";
import type { Panel, PanelContext } from "./PanelContext";

const SIZE = { width: 674, height: 907, map: 614, mapTop: 152 } as const;
/** 宝箱左侧的田埂留给奖励木牌。牌面和支脚避开路径点与宝箱的点击区。 */
const REWARD_SIGN = { x: 234, y: 62, width: 204, height: 79 } as const;
// 农庄底图上的道路中心线。按路程等距取点，7–12 波使用同一个终点。
const ROUTE = [
    [.152, .863], [.162, .765], [.225, .698], [.324, .648], [.477, .615], [.623, .581], [.69, .539], [.706, .49],
    [.658, .452], [.543, .425], [.414, .404], [.316, .37], [.295, .322], [.365, .271], [.477, .242], [.63, .219],
    [.777, .202], [.838, .169]
] as const;
const DISTANCES = ROUTE.reduce<number[]>((distance, [x, y], i) => {
    if (!i) return [0];
    const [px, py] = ROUTE[i - 1];
    distance.push(distance[i - 1] + Math.hypot(x - px, y - py));
    return distance;
}, []);
const MOTION = { hop: 550, settle: 240, fail: 1230, open: 480, shower: 1400 } as const;
const HELP: PanelHelpText = [
    { title: "从哪一波开始？", body: `本村守住第 ${EVENT.unlockWaves} 波后即可免费报名，每次会抽到 ${EVENT.minimumTarget}–${EVENT.maximumTarget} 波的连胜目标。` },
    { title: "怎么走到终点？", body: "每守住一波，孟昭易就向前跳一步。同一波重来或继续读档会保留进度。中途退出到村庄会中断，城门失守后新村需要重新解锁。" },
    { title: "宝箱奖励", body: `到达终点后点宝箱或领取按钮。目标每多一波，奖励增加 ${EVENT.coinsPerWave}。每个宝箱另有 ${EVENT.bonus.chance}% 概率获得 ${EVENT.bonus.count} 张孟昭易卡。`,
        rewards: [`最少 ${EVENT.minimumTarget * EVENT.coinsPerWave}`, `最多 ${EVENT.maximumTarget * EVENT.coinsPerWave}`] }
];

function routePoint(progress: number) {
    const length = DISTANCES[DISTANCES.length - 1] * progress;
    const end = DISTANCES.findIndex(d => d >= length);
    const to = end <= 0 ? (end === 0 ? 1 : ROUTE.length - 1) : end;
    const [x, y] = ROUTE[to - 1], [nx, ny] = ROUTE[to];
    const u = (length - DISTANCES[to - 1]) / (DISTANCES[to] - DISTANCES[to - 1]);
    return [(x + (nx - x) * u) * SIZE.map, (y + (ny - y) * u) * SIZE.map] as const;
}

export function drawChickenStreakPanel(ctx: PanelContext, state: GameState, panel: Panel, availableHeight: number,
    onCollect?: (icon: Laya.Sprite, coins: number, jackpot: boolean) => void) {
    const streak = state.chickenStreak;
    // 保存重试时暂不播放开箱。成功提交后才消除当前轮次并开始演出。
    if (streak && panel.chickenChest && !ctx.game.saves.pending) delete panel.chickenChest;
    const chest = panel.chickenChest;
    const bonus = EVENT.bonus;
    if (chest && !streak && chest.cards === undefined)
        chest.cards = (state.heroCards?.cards[bonus.hero] ?? 0) - chest.beforeCards;
    const failed = streak?.failed === true;
    const moving = !!streak && !failed && streak.shown < streak.wins;
    const ready = !!streak && streak.wins === streak.target && !moving;
    const busy = failed || moving || !!chest && chest.elapsed < MOTION.shower;
    const scale = Math.min(1, (availableHeight - 18) / SIZE.height);
    const box = ctx.modal(EVENT.title, "", false, { width: SIZE.width * scale, height: SIZE.height * scale, hideHeading: true });
    const root = box.addChild(new Laya.Sprite().size(SIZE.width, SIZE.height).scale(scale, scale));
    root.name = "ChickenStreakPanel";
    root.mouseEnabled = true;
    const center = (parent: Laya.Sprite, text: string, x: number, y: number, width: number, height: number, size: number, color: string) => {
        const label = ctx.ui.label(parent, text, x, y, width, size, color, true, height);
        label.align = "center"; label.valign = "middle"; label.wordWrap = false; label.overflow = Laya.Text.SHRINK;
        return label;
    };
    const g = root.graphics;
    g.drawRoundRect(24, 18, 626, 114, 24, 24, 18, 18, "#744a2d", "#50301f", 3);
    g.drawRoundRect(30, 22, 614, 100, 17, 17, 16, 16, "#a26738", "#dbac66", 3);
    g.drawLine(49, 38, 622, 38, "#b97d4a", 2);
    g.drawLine(49, 109, 622, 109, "#80502e", 2);
    g.drawCircle(82, 73, 40, "#573722", "#edbd69", 3);
    ctx.ui.image(root, EVENT.head, 46, 32, 72, 76);
    const title = center(root, EVENT.title, 139, 33, 395, 72, 52, "#fff4ce");
    title.stroke = 3; title.strokeColor = "#63371f";

    const mapLeft = (SIZE.width - SIZE.map) / 2;
    g.drawRoundRect(mapLeft - 7, SIZE.mapTop - 7, SIZE.map + 14, SIZE.map + 14, 14, 14, 14, 14, "#55633a", "#c59b56", 3);
    const map = root.addChild(new Laya.Sprite().size(SIZE.map, SIZE.map).pos(mapLeft, SIZE.mapTop));
    map.name = "ChickenStreakMap";
    ctx.ui.image(map, EVENT.map, 0, 0, SIZE.map, SIZE.map, false);
    const shade = map.addChild(new Laya.Sprite());
    shade.graphics.drawRect(0, 0, SIZE.map, SIZE.map, "#584937");
    shade.alpha = 0;

    const sign = map.addChild(new Laya.Sprite().pos(REWARD_SIGN.x, REWARD_SIGN.y).size(REWARD_SIGN.width, REWARD_SIGN.height));
    sign.name = "ChickenStreakHeroCardReward";
    sign.mouseEnabled = false;
    const wood = sign.graphics;
    wood.drawEllipse(107, 76, 91, 8, "rgba(62,72,30,.26)", null, 0);
    for (const x of [20, 172]) {
        wood.drawRoundRect(x, 47, 12, 31, 3, 3, 2, 2, "#987044", "#694829", 2);
        wood.drawLine(x + 3, 64, x + 3, 74, "#be9458", 1.5);
    }
    wood.drawPoly(0, 0, [4, 9, 201, 3, 204, 67, 3, 72], "#946436", "#654629", 2);
    wood.drawPoly(0, 0, [2, 5, 199, 0, 201, 61, 2, 67], "#e9bc78", "#835632", 2);
    wood.drawLines(0, 0, [9, 10, 74, 8, 126, 6, 191, 4], "#fae0a0", 2);
    wood.drawLine(62, 38, 185, 35, "#c08a4a", 1);
    for (const [x, y] of [[11, 17], [190, 10], [190, 53]])
        wood.drawCircle(x, y, 2.4, "#9b7249", "#684622", 1);
    wood.drawRoundRect(16, 15, 37, 42, 7, 7, 6, 6, "#f8e4a9", "#945c36", 2);
    ctx.ui.image(sign, EVENT.head, 19, 20, 31, 32);
    center(sign, `孟昭易卡 ×${bonus.count}`, 60, 9, 124, 27, 23, "#593b24");
    const cardOffer = `${bonus.chance}% 概率`;
    const cardLabel = center(sign, cardOffer, 60, 36, 123, 24, 20, "#425532");

    const target = streak?.target ?? EVENT.maximumTarget;
    const shown = streak?.shown ?? 0;
    const steps = Array.from({ length: target }, (_, i) => ({ node: map.addChild(new Laya.Sprite()), point: routePoint(i / target) }));
    for (const { node, point: [x, y] } of steps) node.pos(x, y);
    const marker = map.addChild(new Laya.Sprite().size(78, 84).pivot(39, 73));
    marker.name = "ChickenStreakMarker";
    marker.graphics.drawCircle(39, 39, 36, "#f6e9b9", "#4b6235", 4);
    marker.graphics.drawPoly(39, 73, [-12, -9, 0, 3, 12, -9], "#4b6235");
    ctx.ui.image(marker, EVENT.head, 10, 5, 58, 59);
    marker.visible = !!streak;
    const [goalX, goalY] = routePoint(1);
    const chestArt = map.addChild(new Laya.Sprite().size(138, 132).pivot(69, 110).pos(goalX, goalY + 8));
    chestArt.name = "ChickenStreakChest";
    chestArt.graphics.drawEllipse(69, 115, 49, 13, "#8b633d", "#f6d477", 3);
    const closedArt = ctx.ui.image(chestArt, EVENT.closedChest, 6, -1, 126, 126, false);
    const openArt = ctx.ui.image(chestArt, EVENT.openChest, 6, -1, 126, 126, false);
    openArt.visible = false;
    const glints = map.addChild(new Laya.Sprite().pos(goalX, goalY - 42));
    glints.name = "ChickenStreakSparks";

    const status = root.addChild(new Laya.Sprite().pos(48, 169).size(252, 42));
    status.graphics.drawRoundRect(0, 0, 252, 42, 19, 19, 19, 19, "#fff3cc", "#aa8241", 2);
    center(status, failed ? "连胜中断" : chest ? "宝箱已领取" : streak ? `连胜  ${streak.wins} / ${streak.target}` : "报名后抽取目标",
        4, 0, 244, 42, 23, failed ? "#925145" : "#4d6235");

    const footer = root.addChild(new Laya.Sprite().pos(32, 789));
    footer.graphics.drawRoundRect(0, 0, 610, 86, 18, 18, 18, 18, "#f4e5bc", "#c5a263", 2);
    const line = failed ? "本轮连胜结束" : chest ? "宝箱已开启" : ready ? "终点宝箱" : moving ? "又守住了一波！" :
        streak ? "守住下一波，再前进一步" : `挑战连续守住 ${EVENT.minimumTarget}–${EVENT.maximumTarget} 波`;
    const reward = chest?.coins ?? (streak && streak.target * EVENT.coinsPerWave);
    const hasReward = reward !== undefined && !failed;
    if (hasReward) {
        center(footer, line, 13, 3, 324, 38, 23, "#604328");
        ctx.ui.iconValue(footer, "icon_coin", (chest ? "+" : "") + reward, 18, 42, 314, 37, "#5b6538", 29);
    } else center(footer, line, 13, 6, 324, 74, 24, failed ? "#975244" : "#604328");

    if (!busy) {
        const buttonY = 47 * scale, buttonSize = 52;
        attachPanelHelp(box, null, HELP, ctx.art, ctx.ui).pos(517 * scale, buttonY).scale(scale, scale);
        const close = ctx.ui.button(box, "×", 578 * scale, buttonY, buttonSize, () => ctx.close(), C.red, buttonSize);
        close.scale(scale, scale);
        close.zOrder = 1;
    }
    if (!busy && !streak && !chest) {
        ctx.ui.button(footer, "立即参与", 345, 9, 252, () => ctx.game.joinChickenStreak(), C.green, 68).name = "ChickenStreakJoin";
    } else if (!busy && streak && ready) {
        const claim = () => {
            if (ctx.current !== panel || panel.chickenChest || actionHintsBlocked(ctx.game)) return;
            panel.chickenChest = { coins: streak.target * EVENT.coinsPerWave,
                beforeCards: state.heroCards?.cards[bonus.hero] ?? 0, elapsed: 0, flying: false };
            ctx.game.claimChickenStreak(streak);
        };
        ctx.ui.button(footer, "领取宝箱", 345, 9, 252, claim, C.gold, 68).name = "ChickenStreakClaim";
        ctx.ui.bindClick(chestArt, claim);
    } else if (!busy) {
        ctx.ui.button(footer, chest ? "完成" : "返回备战", 345, 9, 252, () => ctx.close(), C.green, 68);
    } else {
        center(footer, failed ? "连胜路线已重置" : chest ? "奖励飞向资源栏" : "孟昭易前进 1 步",
            340, 6, 260, 74, 23, failed ? "#975244" : "#73603c");
    }

    let elapsed = 0, painted = -1, acknowledged = false;
    const render = () => {
        if (!map.displayedInStage || ctx.current !== panel || actionHintsBlocked(ctx.game)) return;
        elapsed += Math.min(40, Math.max(0, Laya.timer.delta));
        if (chest) chest.elapsed = Math.min(MOTION.shower, chest.elapsed + Math.min(40, Math.max(0, Laya.timer.delta)));
        const hopping = moving ? Math.max(0, Math.min(1, (elapsed - 65) / MOTION.hop)) : 0;
        const retreat = failed ? Math.max(0, Math.min(1, (elapsed - 390) / 620)) : 0;
        const step = failed ? shown * (1 - retreat) : shown + (moving ? (streak.wins - shown) * hopping : 0);
        if (streak) {
            const [x, y] = routePoint(step / target);
            const hop = Math.sin(Math.PI * hopping);
            marker.pos(x + (failed ? Math.sin(elapsed / 32) * 8 * (1 - retreat) : 0), y - 42 * hop - 7);
            marker.scale(1 + .12 * hop, 1 + .12 * hop);
            marker.alpha = failed ? 1 - .68 * retreat : 1;
        }
        shade.alpha = failed ? .31 * Math.sin(Math.PI * elapsed / (2 * MOTION.fail)) : 0;
        const opened = !!chest && chest.elapsed >= MOTION.open;
        const cardText = opened ? chest.cards ? "已获得" : "本次未掉卡" : cardOffer;
        if (cardLabel.text !== cardText) cardLabel.text = cardText;
        closedArt.visible = !opened; openArt.visible = opened;
        const shaking = !!chest && !opened;
        chestArt.rotation = shaking ? 9 * Math.sin(chest.elapsed / 34) : ready ? 3 * Math.sin(elapsed / 280) : 0;
        chestArt.y = goalY + 8 - (ready || opened ? 2 + 3 * Math.sin(elapsed / 360) : 0);
        const visited = chest ? target : Math.floor(step + .001);
        if (painted !== visited) {
            painted = visited;
            steps.forEach(({ node }, i) => {
                const done = i < visited, current = i === visited && !!streak || i === 0 && !chest;
                const ink = done ? "#854a26" : "#5f533b";
                const stone = done ? "#f2bd59" : current ? "#f9efcb" : "#e5dbb8";
                const p = node.graphics;
                p.clear();
                p.drawEllipse(0, 5, 18, 12, "#9c8151", null, 0);
                p.drawEllipse(0, 0, 18, 12, stone, current ? "#638044" : ink, current ? 3 : 2);
                if (done) p.drawLines(0, 0, [-5, 0, -1, 4, 6, -4], ink, 2.5);
                else p.drawEllipse(0, -1, 5, 3, current ? "#638044" : "#b3a581", null, 0);
            });
        }
        glints.graphics.clear();
        if (ready || opened) {
            const burst = opened ? (chest.elapsed - MOTION.open) / (MOTION.shower - MOTION.open) : 0;
            const sparkCount = opened ? 14 : 5;
            for (let i = 0; i < sparkCount; i++) {
                const angle = i * Math.PI * 2 / sparkCount;
                const distance = (42 + 13 * (i % 3)) * (1 + burst);
                const x = Math.cos(angle) * distance, y = Math.sin(angle) * distance * .68;
                const r = (2 + 4 * (1 + Math.sin(elapsed / 120 + i)) / 2) * (1 - burst);
                if (r > .4) glints.graphics.drawPoly(x, y, [0, -r, r * .64, 0, 0, r, -r * .64, 0], "#fff1a2", "#dba34c", 1);
            }
        }
        if (opened && !chest.flying) {
            chest.flying = true;
            onCollect?.(openArt, chest.coins, true);
        }
        if (chest && chest.elapsed >= MOTION.shower && busy) ctx.refresh();
        if (streak && !acknowledged && (failed && elapsed >= MOTION.fail || moving && elapsed >= MOTION.hop + MOTION.settle)) {
            acknowledged = true;
            ctx.game.acknowledgeChickenStreak(streak);
        }
    };
    render();
    Laya.timer.frameLoop(1, root, render);
    root.once(Laya.Event.UNDISPLAY, root, () => Laya.timer.clear(root, render));
}
