import { CLINIC } from "../../config/ClinicConfig";
import { clinicDay, ClinicRound, createClinicPatient } from "../../game/Clinic";
import type { GameState } from "../../game/GameState";
import { actionHintsBlocked } from "../ActionHints";
import type { GamePanels } from "../GamePanels";
import { drawTintedFrame } from "../SpriteFrames";
import type { Panel } from "./PanelContext";

export interface ClinicScene {
    time: number;
    age: number;
    flying: boolean;
    help?: boolean;
    round?: ClinicRound;
    pending?: ClinicRound;
    last?: ClinicRound;
    advance?: (seconds: number) => void;
}
const ink = "#623423", teal = "#31674e", cream = "#fff6d7", gold = "#ffd475";
const { sin, cos, PI } = Math;
// 预演时间轴使用前台秒数。先触电，再回针，第三次等诊金牌出现才飞币。
const flash = .4, reset = .99, pay = 1.25;
const colors = { low: "#ffcc3f", hit: "#80ef43", hot: "#ff6143" };

export function drawClinic(ctx: GamePanels, s: GameState, panel: Panel,
    collect?: (icon: Laya.Sprite, coins: number, jackpot: boolean) => void) {
    const { game, art, layout } = ctx, test = !!panel.clinicTest;
    const scene: ClinicScene = panel.clinicScene ??= { time: 0, age: reset, flying: false };
    const box = new Laya.Sprite(), stage = new Laya.Sprite(), front = new Laya.Sprite(), origin = new Laya.Sprite();
    const scale = Math.min(680 / 941, (layout.safeBottom - layout.safeTop - 20) / 1672);
    box.name = "clinic";
    box.size(941 * scale, 1672 * scale);
    ctx.overlay.addChild(box);
    box.addChild(stage);
    stage.size(941, 1672).scale(scale, scale);
    stage.addChild(front);
    stage.addChild(origin);
    origin.size(80, 80);
    stage.mouseEnabled = false;
    let g = stage.graphics;
    function rect(x: number, y: number, w: number, h: number, r: number, color: string, stroke?: string, line = 3) {
        g.drawRoundRect(x, y, w, h, r, r, r, r, color, stroke, line);
    }
    function dot(x: number, y: number, r: number, fill: string, border?: string, width = 3) {
        g.drawCircle(x, y, r, fill, border, width);
    }
    function text(label: string, x: number, y: number, size: number, fill = ink, outline = 0) {
        g.fillBorderText(label, x, y - size / 2, "bold " + size + "px sans-serif", fill, "center", outline, ink);
    }
    function image(id: string, x: number, y: number, w: number, h: number) {
        drawTintedFrame(g, art.get(id), x, y, w, h, "#ffffff");
    }
    function star(x: number, y: number, r: number) {
        const d = r * .25;
        g.drawPoly(x, y, [0, -r, d, -d, r, 0, d, d, 0, r, -d, d, -r, 0, -d, -d], "#ffffac", "#ffac1e", 2);
    }
    rect(24, 156, 893, 1392, 43, "#b86b31", ink, 6);
    rect(26, 148, 889, 1388, 42, cream, "#ad6e3a", 5);
    image("ui_crown_blue", 39, 106, 863, 185);
    text(CLINIC.title, 470, 206, 55, "#ffffff", 5);
    for (const x of [267, 633]) image("ui_pin_star", x, 185, 40, 39);
    for (const x of [85, 855]) {
        dot(x, 218, 36, x === 85 ? gold : "#ffbf9c", ink, 4);
        text(x === 85 ? "?" : "×", x, 216, 51);
    }
    image("clinic_room", 51, 297, 840, 1106);
    rect(50, 296, 842, 1108, 18, "#00000000", "#a76834", 4);
    g = front.graphics;

    // 表盘使用与判定相同的归一化位置，按半径绘制三段弧面。
    function meter(u: number, r: number) {
        const a = (u - .5) * 1.52;
        return [454 + sin(a) * r, 1245 - cos(a) * r];
    }
    function band(lo: number, hi: number, color: string) {
        const points: number[] = [];
        for (let i = 0; i <= 20; i++) points.push(...meter(lo + (hi - lo) * i / 20, 305));
        for (let i = 20; i >= 0; i--) points.push(...meter(lo + (hi - lo) * i / 20, 217));
        g.drawPoly(0, 0, points, color);
    }
    function gauge(r: ClinicRound) {
        const prev = scene.age < reset ? scene.last : undefined;
        const active = prev ?? r, lo = active.start, hi = lo + active.pulse.width;
        const power = prev ? prev.power * Math.min(1, (reset - scene.age) / .37) : r.power;
        const green = r.holding && power >= lo && power <= hi;
        band(0, lo, "#ffdc58"); band(lo, hi, green ? "#afff63" : "#66da39"); band(hi, 1, "#fc6939");
        for (let i = 0; i <= 16; i++) {
            const [x, y] = meter(i / 16, 298), [u, v] = meter(i / 16, i % 2 ? 283 : 269);
            g.drawLine(x, y, u, v, ink, i % 2 ? 3 : 5);
        }
        const [x, y] = meter(power, 288), a = Math.atan2(x - 454, 1101 - y), dx = 13 * cos(a), dy = 13 * sin(a);
        g.drawPoly(454, 1101, [-dx, -dy, x - 454, y - 1101, dx, dy], "#ff4323", "#911f12", 3);
        dot(454, 1098, 23, "#df3621", ink, 4); dot(447, 1090, 7, cream);
        const shots = r.next?.shots ?? r.current.shots;
        for (let i = 0; i < CLINIC.pulses.length; i++) {
            const mark = shots[i], cx = 367 + i * 87;
            if (mark) {
                dot(cx, 1145, 23, colors[mark], ink);
                text(mark === "hit" ? "✓" : "×", cx, 1146, 34);
                if (i === shots.length - 1 && scene.age < flash) star(cx, 1145, 40 * (1 - scene.age / flash));
            } else if (i === r.index) dot(cx, 1145, 28 + 3 * sin(scene.time * 7), "#00000000", "#fffbb3", 5);
        }
        if (scene.age >= reset) {
            const pulse = r.holding ? 0 : 9 * sin(scene.time * 6), ring: number[] = [];
            for (let i = 0; i <= 36; i++) ring.push(451 + (130 + pulse) * cos(i * PI / 18), 1253 + (85 + pulse) * sin(i * PI / 18));
            g.drawLines(0, 0, ring, green ? "#84ff4c" : "#fff3a2", r.holding ? 10 : 5);
        }
    }
    function arc(hot: boolean) {
        const path = [[127, 652], [84, 565], [178, 477], [293, 443], [467, 461], [570, 405], [757, 447], [849, 540], [847, 638], [807, 745]];
        const points: number[] = [];
        for (let i = 1; i < path.length; i++) {
            const [x, y] = path[i - 1], [u, v] = path[i];
            for (let j = 0; j < 6; j++) {
                const offset = j ? 18 * sin(i * 31 + j * 17 + scene.time * 86) : 0;
                points.push(x + (u - x) * j / 6 + offset, y + (v - y) * j / 6 - offset);
            }
        }
        points.push(807, 745);
        g.drawLines(0, 0, points, hot ? "#fc6d1c" : "#39aff4", hot ? 24 : 16);
        g.drawLines(0, 0, points, "#ffffce", 7);
        star(128, 652, 50);
        for (let i = 0; i < 4; i++) {
            const a = i * 2 * PI / 4, d = 60 + scene.age * 240;
            star(793 + d * cos(a), 739 + d * sin(a), 28 * (1 - scene.age / flash));
        }
    }
    function bill(result: NonNullable<ClinicRound["result"]>) {
        rect(141, 924, 652, 422, 37, "#ae693e", ink, 6);
        rect(145, 912, 644, 420, 36, cream, ink, 4);
        rect(161, 928, 612, 389, 27, "#fff1c9", "#daac5b", 4);
        rect(277, 880, 378, 100, 36, teal, ink, 5);
        text("本次诊金", 467, 929, 48, cream);
        text("命中绿区  " + result.hits + " / " + CLINIC.pulses.length, 467, 1033, 38);
        const coinX = result.fee >= 10 ? 347 : 367;
        origin.pos(coinX, 1087);
        image("icon_coin", coinX, 1087, 80, 80);
        text("+" + result.fee, 518, 1127, 76, gold, 8);
        text(result.perfect ? "三次全中" : result.hits ? "治疗完成" : result.fee === CLINIC.fees.hot ? "电过头啦" : "电量不足", 455, 1240, 53, teal);
        if (result.perfect) {
            rect(637, 1166, 122, 123, 8, "#ffebc3", "#cc3824", 6);
            text("妙手", 698, 1205, 44, "#cc3824"); text("淫心", 698, 1252, 44, "#cc3824");
        }
    }
    function paint() {
        g.clear();
        const r = scene.round, day = clinicDay(s, game.taskDate);
        const result = r?.result, ready = result && scene.age >= reset;
        const shots = r?.next?.shots ?? r?.current.shots ?? [], mark = shots[shots.length - 1];
        const shock = scene.age < flash && !!scene.last;
        rect(690, 314, 186, 72, 27, cream, "#ba7a32", 4);
        text(test ? "独立试玩" : "余号 " + day.remaining, 783, 350, 35, teal);
        let hint = day.remaining ? "接诊用 1 号" : "正式守村结算可得号";
        if (r) {
            const female = r.current.female;
            const state = shock ? "zap" : result?.perfect ? "happy" : mark === "hot" ? "hot" : "idle";
            const extra = female ? state === "hot" : state === "happy";
            const k = female ? .885 : .957, h = (female ? 505 : 496) * k;
            const center = female ? { idle: 270, zap: 247, happy: 232, hot: 256 } : { idle: 260, zap: 230, hot: 227, happy: 256 };
            const w = extra ? h * (female ? 762 / 848 : 650 / 834) : 512 * k;
            image("clinic_" + (female ? "female_" : "male_") + state, 670 - center[state] * w / 512, 898 - h, w, h);
            const size = [144, 115, 91, 0][shots.length];
            if (size) image("clinic_bump", 806 - size / 2, 821 - size + 4 * sin(scene.time * 6), size, size);
            if (shock) arc(mark === "hot");
            if (scene.age < reset) {
                const combo = shots.every(m => m === "hit") && shots.length > 1;
                text(mark === "hot" ? "电过头啦！" : mark === "low" ? "劲儿小了！" : combo ? shots.length + " 连电！" : "正合适！", 445, 365, 55, gold, 9);
            } else {
                const line = result ? (mark === "hot" ? "我的头发呢？！" : result.perfect ? "这回真不痒了！" : "居然还挺管用！") :
                    r.holding ? ["我就试试有没有电。", "这次早点松！", "最后一下！"][r.index] :
                        shots.length ? (mark === "hot" ? "我的头发！" : mark === "low" ? "您倒是使点劲啊！" : "哎哟，就这儿！") : CLINIC.lines[r.current.line];
                rect(208, 315, 462, 85, 32, cream, ink, 4);
                g.drawPoly(r.holding ? 306 : 586, 395, [-18, 0, 16, 0, r.holding ? -23 : 23, 24], cream);
                text(line, 439, 358, 37);
            }
            if (ready) bill(result); else gauge(r);
            hint = ready ? (test ? "再接一位 · 试玩不入账" : day.remaining ? "再接一位 · 消耗 1 号" : "诊金已收 · 返回村庄") :
                scene.age < reset ? "第 " + shots.length + " 次放电" : r.holding ? "指针进绿区就松手" : "按住红钮，指针进绿区就松手";
        } else {
            rect(266, 432, 548, 177, 34, cream, ink, 5);
            text("今日已发 " + day.issued + " / " + CLINIC.dailyLimit + " 号", 540, 488, 46, teal);
            text(day.issued >= CLINIC.dailyLimit ? "今日号已发完，明天再来" : "正式守村，胜负都有号", 540, 557, 36);
            if (!day.remaining && day.issued >= CLINIC.dailyLimit) hint = "今日号已用完";
        }
        const button = !r || ready;
        rect(54, 1421, 833, 89, 21, button && (day.remaining || ready) ? teal : "#f4efcc", "#c39558", 3);
        text(hint, 470, 1466, 41, button && (day.remaining || ready) ? cream : teal);
        if (scene.help) {
            rect(77, 390, 787, 841, 40, cream, ink, 6);
            text("电疗须知", 470, 486, 58, teal);
            const f = CLINIC.fees;
            text("按住红钮蓄电，指针进入绿区时松手。", 470, 573, 34);
            text("每位村民电三次，满格会自动放电。", 470, 631, 34);
            const labels = ["三次全中", "中一两次", "零中偏低", "零中过载"];
            [f.perfect, f.normal, f.low, f.hot].forEach((fee, i) => {
                const x = 129 + 351 * (i % 2), y = 677 + 83 * Math.floor(i / 2);
                rect(x, y, 332, 73, 20, "#ffedb9", "#dfb570");
                text(labels[i], x + 93, y + 37, 35);
                image("icon_coin", x + 191, y + 13, 47, 47);
                text("+" + fee, x + 277, y + 37, 36, teal);
            });
            text("守住第 " + CLINIC.unlockWaves + " 波起，正式守村胜负都发 1 号。", 470, 888, 34);
            text("每天最多发 " + CLINIC.dailyLimit + " 号，未用号次日清零。", 470, 953, 34);
            text("开诊扣 1 号，续诊不扣号。试玩不计收益。", 470, 1018, 34);
            rect(291, 1085, 360, 97, 34, teal); text("知道了", 471, 1133, 44, cream);
        }
    }

    function begin(round?: ClinicRound) {
        scene.round = round; scene.last = undefined; scene.pending = undefined;
        scene.age = reset; scene.flying = false;
    }
    // 正式放电在存档成功后才演出，重绘或重试不会多响一声。第三次保留结算牌直到离开。
    function committed() {
        const r = scene.pending;
        if (!r?.next) return;
        const shots = r.next.shots;
        scene.pending = undefined;
        scene.last = r;
        scene.round = r.result ? r : new ClinicRound(r.next);
        scene.age = 0;
        ctx.clinicSound?.(shots[shots.length - 1]);
    }
    const saved = s.clinic?.patient;
    if (test && !scene.round) begin(new ClinicRound(createClinicPatient()));
    if (!test) {
        if (scene.pending && (scene.pending.result ? !saved : saved === scene.pending.next)) committed();
        if (saved && saved !== scene.round?.patient) begin(new ClinicRound(saved));
    }
    scene.round?.cancel();
    let down: { id: number; x: number; y: number };
    function cancel() { down = undefined; scene.round?.cancel(); }
    function shock(r: ClinicRound) {
        scene.pending = r;
        if (test) committed();
        else game.dischargeClinic(r);
        if (!box.destroyed) paint();
    }
    function red(x: number, y: number) { return Math.hypot((x - 451) / 170, (y - 1253) / 119) <= 1; }
    box.on(Laya.Event.MOUSE_OUT, cancel);
    box.on(Laya.Event.MOUSE_DOWN, (e: Laya.Event) => {
        if (down || ctx.current !== panel || actionHintsBlocked(game) || scene.pending) return;
        const x = stage.mouseX, y = stage.mouseY;
        down = { id: e.touchId, x, y };
        if (!scene.help && scene.age >= reset && red(x, y)) scene.round?.press();
    });
    box.on(Laya.Event.MOUSE_UP, (e: Laya.Event) => {
        if (!down || e.touchId !== down.id) return;
        const { x, y } = down; down = undefined;
        if (ctx.current !== panel || actionHintsBlocked(game)) return cancel();
        const r = scene.round;
        if (r?.release()) return shock(r);
        if (Math.hypot(stage.mouseX - x, stage.mouseY - y) > 50 || scene.pending) return;
        if (scene.help) { scene.help = false; paint(); return; }
        if (y < 286 && x > 782) return ctx.close();
        if (y < 286 && x < 161) { scene.help = true; paint(); return; }
        const footer = y >= 1408 && y <= 1528;
        if (r ? (!r.result || !scene.flying || !footer) : (!footer && !red(x, y))) return;
        if (test) begin(new ClinicRound(createClinicPatient()));
        else if (clinicDay(s, game.taskDate).remaining) game.startClinic();
        else if (r) ctx.close();
    });
    let last = 0;
    scene.advance = seconds => {
        if (box.destroyed || ctx.current !== panel || actionHintsBlocked(game)) return cancel();
        if (scene.help) return;
        scene.time += seconds;
        if (!scene.pending) scene.age += seconds;
        const r = scene.round;
        if (r?.advance(seconds)) { down = undefined; return shock(r); }
        if (r?.result && !scene.pending && !scene.flying && scene.age >= pay) {
            scene.flying = true;
            if (!test) collect?.(origin, r.result.fee, false);
        }
        if (!box.destroyed && scene.time - last >= 1 / 30) { paint(); last = scene.time; }
    };
    paint();
}
