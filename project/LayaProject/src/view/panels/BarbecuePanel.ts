import { BBQ, BBQ_TIMING, BarbecueRound, Skewer } from "../../game/Barbecue";
import type { GameState } from "../../game/GameState";
import { actionHintsBlocked } from "../ActionHints";
import type { GamePanels } from "../GamePanels";
import { drawTintedFrame } from "../SpriteFrames";
import type { Panel } from "./PanelContext";

// 与 360 × 640 定稿共用 20 fps 时间轴。按钮按下 3 帧、展开 10 帧、倒计时每字 8 帧。
const expand = 13, countdown = 24, leave = 8, celebrate = 48;
// 横向滑动超过逻辑宽度的 1/15 才扔，纵向拖动不当成吃串。
const swipe = 24;
// 与倒数数字每 8 帧跳动、奖励卡第 6 帧起跳同步。末 3 秒提醒仅在倒计时跨过整秒时触发。
const beat = 8, revealFrame = 6, warningSeconds = 3;
type Phase = "invite" | "expand" | "countdown" | "play" | "won" | "lost" | "leave";
export interface BarbecueScene {
    phase: Phase;
    frame: number;
    clock: number;
    help: boolean;
    retry: boolean;
    bites: number;
    exitFrom?: Phase;
    round?: BarbecueRound;
    advance?: (seconds: number) => void;
}

const { sin, cos, PI } = Math;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;
// 按母图的发顶中心和围裙下沿对齐，伸手、转身时不按整张透明边框重新缩放。
const centers = [211.5,208,206,211,208,206.5,212,208.5,206.5];
const widths = [255,256,256,256,256,257,256,257,257];
const bottoms = [398,397,398,397,398,397,396,397,397];

export function drawBarbecue(ctx: GamePanels, s: GameState, panel: Panel) {
    const scene: BarbecueScene = panel.bbq ??= {
        phase: "invite", frame: 0, clock: panel.bbqTest ? 0 : -6, help: false, bites: 0, retry: !!s.bbq?.retry
    };
    const { game, art, layout } = ctx;
    const box = new Laya.Sprite();
    box.name = "bbq";
    box.size(720, layout.height);
    ctx.overlay.addChild(box);
    const stage = new Laya.Sprite(), scale = Math.min(2, (layout.safeBottom - layout.safeTop) / 580);
    box.addChild(stage);
    stage.size(360, 640).pivot(180, 320).pos(360, layout.height / 2).scale(scale, scale);
    // Laya 3.4 的 Graphics.clipRect 已失效。桌沿、盘子和甩出的串分别裁剪，转场复用同一组显示对象。
    const layers = Array.from({ length: 7 }, () => {
        const layer = new Laya.Sprite();
        stage.addChild(layer);
        return layer;
    });
    let g = stage.graphics;
    function layer(index: number, x = 0, y = 0, w = 0, h = 0) {
        const node = layers[index];
        node.pos(x,y);
        const clip = node.scrollRect;
        if (w && (!clip || clip.x !== x || clip.y !== y || clip.width !== w || clip.height !== h))
            node.scrollRect = new Laya.Rectangle(x,y,w,h);
        else if (!w && clip) node.scrollRect = null;
        g = node.graphics;
    }
    function enter(phase: Phase) {
        scene.phase = phase;
        scene.frame = 0;
        if (phase === "countdown") ctx.bbqSound?.("wood");
    }
    function settle(round: BarbecueRound | null) {
        if (!panel.bbqTest) game.resolveBarbecue(s.bbq, round);
    }
    function skip() {
        ctx.bbqSound?.(null);
        if (scene.phase === "lost") ctx.laohuSound?.(null);
        scene.exitFrom = scene.phase;
        enter("leave");
        settle(null);
    }
    let down: { x: number; y: number; id: number; phase: Phase; index?: number };
    box.on(Laya.Event.MOUSE_DOWN, (e: Laya.Event) => {
        if (!down && !actionHintsBlocked(game))
            down = { x: stage.mouseX, y: stage.mouseY, id: e.touchId, phase: scene.phase, index: scene.round?.index };
    });
    box.on(Laya.Event.MOUSE_OUT, () => { down = undefined; });
    box.on(Laya.Event.MOUSE_UP, (e: Laya.Event) => {
        if (!down || e.touchId !== down.id) return;
        const { x, y, phase, index } = down;
        down = undefined;
        if (actionHintsBlocked(game) || ctx.current !== panel || phase !== scene.phase) return;
        const dx = stage.mouseX - x, dy = stage.mouseY - y;
        const tap = Math.max(Math.abs(dx), Math.abs(dy)) < swipe;
        if (scene.help) {
            if (tap) scene.help = false;
        } else if (phase === "invite" || phase === "lost") {
            if (!tap || y < 448 || y > 495 || scene.frame < 6) return;
            if (phase === "lost" && scene.retry) {
                if (Math.abs(x - 180) < 70) ctx.close();
            } else if (Math.abs(x - 110) <= 63) skip();
            else if (Math.abs(x - 249) <= 63) {
                if (phase === "lost") ctx.laohuSound?.(null);
                scene.retry = phase === "lost" || scene.retry;
                scene.round = new BarbecueRound();
                enter(phase === "lost" ? "countdown" : "expand");
            }
        } else if (phase === "play" || phase === "countdown") {
            if (tap && y >= 60 && y <= 110) {
                if (x < 53) { scene.help = true; ctx.bbqSound?.(null); }
                else if (x > 307) skip();
            } else if (phase === "play" && index === scene.round.index && x >= 18 && x <= 342 && y >= 115 && y <= 581) {
                if (tap) scene.round.input(0);
                else if (scene.round.action < 0 && Math.abs(dx) >= swipe && Math.abs(dx) > Math.abs(dy)) {
                    scene.round.input(dx > 0 ? 1 : -1);
                    if (scene.round.direction) ctx.bbqSound?.("flick");
                }
            }
        }
        if (!box.destroyed) paint();
    });

    scene.advance = seconds => {
        if (box.destroyed || scene.help || ctx.current !== panel) return;
        const frames = seconds * BBQ_TIMING.fps;
        const previous = Math.floor(scene.frame);
        if (scene.clock < 0) { scene.clock = Math.min(0, scene.clock + frames); return; }
        scene.clock += frames;
        scene.frame += frames;
        switch (scene.phase) {
            case "expand":
                if (scene.frame >= expand) {
                    scene.frame -= expand;
                    scene.phase = "countdown";
                    ctx.bbqSound?.("wood");
                }
                break;
            case "countdown":
                if (scene.frame >= countdown) { scene.frame -= countdown; scene.phase = "play"; }
                else if (Math.floor(previous / beat) !== Math.floor(scene.frame / beat)) ctx.bbqSound?.("wood");
                break;
            case "play": {
                // 在推进前读取当前串，低帧率跨过计分帧或切换到下一串时也只响一次。
                const { remaining, action, direction, points } = scene.round;
                scene.round.advance(frames);
                if (!direction && action >= 0 && action < BBQ_TIMING.credit && action + frames >= BBQ_TIMING.credit) {
                    if (!points) ctx.bbqSound?.("oops");
                    else {
                        ctx.bbqSound?.(scene.bites++ % 2 ? "chew" : "bite");
                        if (points === BBQ.gold) ctx.bbqSound?.("gold");
                    }
                }
                const secondsLeft = Math.ceil(scene.round.remaining / BBQ_TIMING.fps);
                if (secondsLeft > 0 && secondsLeft <= warningSeconds && secondsLeft < Math.ceil(remaining / BBQ_TIMING.fps))
                    ctx.bbqSound?.("wood");
                if (scene.round.finished) {
                    enter(scene.round.won ? "won" : "lost");
                    settle(scene.round);
                    if (!scene.round.won) ctx.laohuSound?.("miss");
                    if (box.destroyed) return;
                }
                break;
            }
            case "leave":
            case "won":
                if (scene.phase === "won" && previous < revealFrame && scene.frame >= revealFrame)
                    ctx.heroDrawSound?.("reveal");
                if (scene.frame >= (scene.phase === "leave" ? leave : celebrate)) { ctx.close(); return; }
                break;
        }
        if (previous !== Math.floor(scene.frame)) paint();
    };

    function local(x: number, y: number, size: number, angle: number, draw: () => void, opacity = 1) {
        if (opacity <= 0 || !size) return;
        g.save();
        g.translate(x, y);
        if (angle) g.rotate(angle);
        if (size !== 1) g.scale(size, size);
        if (opacity < 1) g.alpha(opacity);
        draw();
        g.restore();
    }
    function skin(id: string, x: number, y: number, w: number, h: number, corner: number) {
        if (id === "card" || id === "parchment") rect(x + 1, y + 1, w - 2, h - 2, corner, "#fffaf0", "#fffaf0");
        const grid = art.contentBounds("panel_" + id).nineSlice;
        const k = corner / grid.left;
        g.save();
        g.scale(k,k);
        g.draw9Grid(art.get("panel_" + id), x/k, y/k, w/k, h/k, [grid.top,grid.right,grid.bottom,grid.left,grid.repeat]);
        g.restore();
    }
    function label(text: string, x: number, y: number, size = 15, color = "#5b3a24", border = 0) {
        g.save();
        g.scale(.5, .5);
        g.fillBorderText(text, x * 2, y * 2 - size, "bold " + Math.round(size * 2) + "px sans-serif", color, "center", border, "#603221");
        g.restore();
    }
    function feedback(text: string, x: number, y: number, color = "#fff3ab", size = 20) {
        label(text, x, y + 1, size, color, 8);
    }
    function rect(x: number, y: number, w: number, h: number, r: number, fill: string, stroke: string, b = 1) {
        g.drawRoundRect(x, y, w, h, r, r, r, r, fill, stroke, b);
    }
    function oval(x: number, y: number, w: number, h: number, color: string) {
        g.save(); g.translate(x, y); g.scale(1, h / w); g.drawCircle(0, 0, w, color); g.restore();
    }
    function aura(x: number, y: number, r: number, opacity: number) {
        for (let i = 1; i <= 8; i++) g.drawCircle(x, y, r * i / 8, "rgba(255,231,128," + opacity / 8 + ")");
    }
    function sparkle(x: number, y: number, r: number) {
        const d = r * .2;
        g.drawPoly(x, y, [0,-r,d,-d,r,0,d,d,0,r,-d,d,-r,0,-d,-d], "#fffbc3");
    }
    function actor(n: number, x: number, y: number, w: number, mirror = false) {
        local(x, y, w / widths[n], 0, () => {
            if (mirror) g.scale(-1, 1);
            g.drawImage(art.get("bbq_ernan_" + n), -centers[n], -bottoms[n], 418, 418);
        });
    }
    function hand(x: number, y: number, press: number, alpha: number, angle = -.05) {
        local(x, y, 1 - .15 * press, angle, () =>
            drawTintedFrame(g, art.get("fx_airdrop_finger"), -12, -8, 50, 50, "#ffffff"), alpha);
    }
    function info(text?: string) {
        if (!text) {
            skin("card_fern",20,545,156,34,7);
            skin("card",184,545,156,34,7);
            drawTintedFrame(g, art.get("fx_airdrop_finger"), 44,550,24,24,"#ffffff");
            label("点击吃掉",110,562,16,"#365d31");
            label("↔",217,561,20);
            label("滑动扔掉",274,562,16);
        } else {
            const bad = text.includes("误吃");
            skin(bad ? "card" : "card_fern",20,545,320,34,7);
            label(text,180,562,16,bad ? "#a23e1c" : "#3a6331");
        }
    }
    function buttons(retry: boolean) {
        const last = retry && scene.retry;
        const x = last ? 180 : 110;
        skin("card",x-63,452,126,38,8);
        label(retry ? "回村" : "跳过回村",x,470,17,"#6e533b");
        if (!last) {
            const push = scene.phase === "expand" ? clamp(1-scene.frame/3) : 0;
            local(249,471+2*push,1-.04*push,0,() => {
                skin("button_gold",-63,-19,126,38,8);
                label(retry || scene.retry ? "再试一次" : "玩一局",0,-1,17,"#61341b");
            });
        }
    }
    function invitation(f: number, q: number) {
        local(223,277,.86+.14*ease((f-51)/6),0,() => {
            rect(-70,-40,151,80,14,"#fff8de","#844f2c",1.6);
            g.drawPoly(0,0,[-69,-1,-80,10,-69,12],"#fff8de");
            g.drawLines(0,0,[-69,-1,-80,10,-69,12],"#844f2c",1.5);
            label(panel.bbqTest ? "吃腰子测试" : "守住 " + s.completed + " 波啦！",6,-15,16,"#6a4228");
            label("来轻松一下？",6,13,19,"#407440");
        },ease((f-49)/6)*(1-q*2));
        local(0,0,1,0,() => {
            label(BBQ.seconds + " 秒小游戏",101,388,16,"#46743d");
            g.drawLine(162,380,162,396,"#ccaa72",1);
            label("吃够 " + BBQ.target + " 串就赢",239,388,16);
            skin("card",60,405,240,37,7);
            label("赢取",95,423,15,"#775333");
            skin("portrait_frame",119,408,30,31,5);

            label("二楠英雄卡 ×" + BBQ.reward,218,423,16,"#356536");
            buttons(false);
        },1-q*2.3);
        layer(4,121,409,26,27);
        local(0,0,1,0,() => actor(0,134,442,21),1-q*2.3);
        layer(5);
    }
    function hud(round?: BarbecueRound) {
        skin("button_gold",17,71,25,26,9); skin("button_red",318,71,25,26,9);
        label("?",29.5,83.5,17); label("×",330.5,83,18);
        for (const x of [67,288]) {
            for (const dx of [-21,21]) g.drawLine(x+dx,110,x+dx,124,"#704f30",1.5);
            rect(x-37,121,74,30,6,"#ffedbd","#96653b",1.5);
        }
        const sec = round ? Math.ceil(round.remaining / BBQ_TIMING.fps) : BBQ.seconds;
        const c = sec <= 4 ? "#bf3a1e" : "#5e422d";
        if (scene.phase === "play" && sec > 0 && sec <= warningSeconds) {
            const pulse = sec - round.remaining / BBQ_TIMING.fps;
            local(46,136,1,0,() => g.drawCircle(0,0,9+5*pulse,null,"#ef752c",1.5),clamp(1-2*pulse));
        }
        g.drawCircle(46,136,7.5,null,c,1.6);
        g.drawLines(46,136,[0,-5,0,0,4,2],c,1.5);
        label(sec+" 秒",76,136,15,c);
        const pulse = round && round.flash < 4 ? sin(round.flash*PI/4)*round.lastPoints/BBQ.gold : 0;
        label((round ? round.score : 0)+" / "+BBQ.target+" 串",288,136,14*(1+pulse*.05),"#3d6835");
    }
    function cook(f: number, edge: number, q: number) {
        const { frame, round } = scene;
        const phase = scene.exitFrom ?? scene.phase;
        let n = 0, dx = 0, dy = 0;
        if (q < 1) {
            const show = f - 45;
            n = show < 10 ? 8 : show < 24 ? 0 : show < 29 ? 1 : show < 36 ? 2 : show < 44 ? 3 : 0;
            dy = 1.4*sin(f*.35);
        } else if (phase === "won") {
            n = 8;
            dy = 3*(1+sin(frame*.4));
        } else if (phase === "lost") n = 6;
        else if (phase === "play" && round.action >= 0) {
            const t = round.action;
            if (round.direction) {
                n = t < 2 ? 4 : 5;
                dx = round.direction * (t < 2 ? -3 : 6);
            } else if (round.delay && t >= 5) {
                n = t < 14 ? 6 : t < 23 ? 7 : 4;
                dx = t < 14 ? sin(t*2)*2 : 0;
                dy = t >= 14 && t < 22 ? -3*sin((t-14)*PI/8) : 0;
            } else {
                n = t < 3 ? 1 : t < 5 ? 2 : 3;
                dy = n === 1 ? 4 : n === 2 ? 2 : 0;
            }
        } else dy = 1+1.5*sin(f*.37);
        layer(1,0,115,360,edge-115);
        actor(n,101+79*q+dx,edge+3+dy,phase === "won" ? 123 : 89+33*q,round?.direction === -1);
    }
    function skewer(m: Skewer, x: number, y: number, h: number, angle: number) {
        local(x,y,h/458,angle,() => g.drawImage(art.get("bbq_food_"+m),-166,-257,332,512));
    }
    function play(f: number, r: BarbecueRound) {
        const t = r.action, dir = r.direction, y = 431+1.4*sin(f*.35);
        const m = r.food === Skewer.Worm && Math.floor(r.age/5)%2 ? Skewer.Wriggle : r.food;
        layer(4,21,111,318,424);
        if (t < 0) {
            const intro = r.index === 0 ? 1 : ease((r.age+1)/3);
            if (m === Skewer.Gold) aura(180,404,125,1);
            oval(180,442,45,37,"rgba(136,52,3,.21)");
            skewer(m,180,y+19*(1-intro),177*(.72+.28*intro),.58);
            if (m === Skewer.Gold)
                for (let j=0;j<8;j++) sparkle(180+75*cos(j*.79),402+85*sin(j*.79),5+3*sin(f*.56+j));
            if (r.teachingSwipe) {
                const u = clamp((r.age%24-5)/9);
                g.drawLine(180,460,180+u*128,460,"#fff8bc",8);
                hand(172+u*128,460,1-u,clamp((r.age%24)/4)*clamp((22-r.age%24)/5),.12);
            } else if (!r.index) {
                const u = r.age%20;
                hand(179,458+10*clamp(Math.abs(u-13)/5),clamp(1-Math.abs(u-13)/2),Math.min(1,(u-6)/3,(20-u)/3));
            }
        } else if (dir) {
            const u = clamp(t/6);
            // 风线沿竹签的实际抛物线拖出，在盘面裁剪区内淡出。
            for (let j=-1; j<=1; j++) {
                const back = clamp(u-.32+.055*j);
                const shift = j*13;
                local(0,0,1,0,() => {
                    g.drawLine(180+dir*back*back*279+shift,y-back*130-45*sin(back*PI)+shift,
                        180+dir*u*u*279+shift,y-u*130-45*sin(u*PI)+shift,"#fff6c0",j ? 2 : 4);
                },sin(u*PI));
            }
            skewer(m,180+dir*u*u*279,y-u*130-45*sin(u*PI),177*(1-.25*u),.58+dir*u*5.2);
            if (t >= 2) feedback("扔掉！",180,424-(t-2)*4,"#e4ffb4",23);
            const hx = 180+dir*(clamp((t+3)/7)*128-8);
            g.drawLine(180,460,hx,460,"#fff8bc",8);
            hand(hx,460,t < 1 ? 1 : 0,clamp((6-t)/3),dir*.12);
        } else if (t < 3) {
            const u = (t+.75)/3;
            skewer(m,180+16*sin(u*PI),y+(266-y)*u,177-113*u,.58-2.07*u);
            g.drawCircle(179,458,10+6*t,null,"#fffcdd",2);
            hand(179,458,1-clamp(t/2),clamp((4-t)/3));
        } else if (r.delay && t >= 5) {
            // 绿泡从脸颊两侧上冒，避开表情和吐出的虫子。
            for (let j=0; j<7; j++) {
                const u = (t-5-j*1.7)/10;
                if (u <= 0 || u >= 1) continue;
                const side = j%2 ? -1 : 1;
                local(180+side*(58+17*sin(PI*u)+j*3),276-69*u, sin(PI*u)**.55,0,() => {
                    g.drawCircle(0,0,4+j%3,"#b0d861","#49612b",1.2);
                    g.drawCircle(-1.5,-2,1.5,"#fffec6");
                },.92);
            }
            if (t < 14) feedback("？！",278,193,"#faff70",26);
            else if (t < 27) {
                const a = (t-14)/13;
                if (r.food === Skewer.Worm) local(180-201*a,277+220*a*a-25*sin(a*PI),(18+41*ease(a))/323,-4*a,
                    () => g.drawImage(art.get("bbq_worm"),-161,-114,323,228));
                for (let j=-1;j<=1;j++) oval(177-a*125,277+155*a*a+j*a*48,2,3,"#bdf3ff");
            }
            if (t >= 8) feedback("介嘛玩意儿？！",180,424,"#fff8ad",23);
        }
        if (r.flash < 8) {
            // 用计分时刻作起点，换串后仍让碎屑落完。金串的星芒与 +3 同步。
            const u = r.flash/8, golden = r.lastPoints === BBQ.gold;
            for (let j=0; j<(golden ? 12 : 8); j++) {
                const side = j%2 ? -1 : 1;
                const x = 180+side*(14+u*(29+13*(j%5)));
                const y = 273-u*(18+(j*31)%42)+113*u*u;
                local(x,y,1-.35*u,side*(u*5+j),() => {
                    if (golden) sparkle(0,0,5+j%4);
                    else {
                        oval(0,0,3.5,2.6,"#7f3a1c");
                        oval(0,-.6,2.8,1.8,j%3 ? "#ffb755" : "#ffebaf");
                    }
                },clamp(3*(1-u)));
            }
        }
        if (r.flash < 10) local(286,235-r.flash*4,1+.24*sin(r.flash*PI/10),-.13,
            () => feedback("+"+r.lastPoints,0,0,"#ffe755",26),clamp((10-r.flash)/3));
        layer(5);
        info(r.delay && t >= 5 ? "误吃！停 "+r.delay/BBQ_TIMING.fps+" 秒" : r.index === 0 ? "点击吃掉" :
            r.index === 3 ? "有虫！滑动扔掉" : m === Skewer.Gold ? "黄金腰子  +"+BBQ.gold : undefined);
    }
    function victory(t: number) {
        if (t < 10) feedback("舒坦！",180,409,undefined,26);
        const a = clamp((t-revealFrame)/8);
        if (a > 0) {
            local(180,433,ease(a)+.1*sin(a*PI),-.18*(1-a),() => {
                aura(0,0,140,1);
                const burst = clamp((t-revealFrame)/15);
                for (let j=0; j<12; j++) {
                    const angle = j*PI/6+.1, radius = 76+42*burst;
                    local(0,0,1,angle,() => g.drawPoly(0,0,[56,-2,radius,-6,radius+6,0,radius,6,56,2],"#fff5a3"),
                        .8*sin(burst*PI));
                }
                skin("portrait_frame",-54,-64,108,128,11);
                skin("card_fern",-49,-59,98,98,8);

                label("二楠",0,49,15);
            },a);
            const k = ease(a)+.1*sin(a*PI);
            layer(4,180-47*k,433-58*k,94*k,96*k);
            // 卡片定格时用舞台绝对坐标，避免引擎合并两次纯平移后把头像裁掉。
            if (a === 1) actor(0,180,475,64);
            else local(180,433,k,-.18*(1-a),() => actor(0,0,42,64),a);
            layer(5);
            feedback("腰子之王",180,342,"#ffe36d",27);
        }
        info(t > revealFrame ? (panel.bbqTest ? "测试演示 · 二楠英雄卡 ×1" : "获得二楠英雄卡 ×"+BBQ.reward) : "挑战成功");
        for (let j=0;j<28;j++) {
            const age = t-j%8;
            if (age < 0) continue;
            const y = 350-(11+(j*53%17)/17*7)*age+.4*age*age;
            const x = 180+(j%2 ? 1 : -1)*(8+j%9*.71)*age*.33;
            if (y <= 525 && x >= 26 && x <= 334)
                local(x,y,1,t*.3+j,() => g.drawRect(-2,-4,4,8,["#ffe569","#ff6933","#74c883"][j%3]));
        }
    }
    function paint() {
        const { frame, round } = scene;
        const phase = scene.exitFrom ?? scene.phase;
        const f = phase === "play" ? frame : scene.clock+44;
        const intro = clamp(scene.clock/10), exit = scene.phase === "leave" ? clamp(frame/leave) : 0;
        const u = phase === "invite" ? 0 : phase === "expand" ? clamp((frame-3)/10) : 1;
        const q = u*u*(3-2*u), edge = 352-13*q, r = 36-15*q, b = 364+171*q, top = 169-91*q;
        box.graphics.clear();
        box.graphics.drawRect(0,0,box.width,box.height,"rgba(42,25,13,"+.49*clamp(intro*2)*(1-exit)+")");
        const k = scale*(1-.08*(1-intro)+.022*sin(intro*PI)-.1*exit);
        stage.scale(k,k);
        const safeCenter = Math.max(layout.safeTop+290*scale,Math.min(layout.height/2,layout.safeBottom-290*scale));
        stage.y = layout.height/2 + safeCenter-(layout.safeTop+layout.safeBottom)/2 + scale*((1-ease(intro))*126+exit*exit*135);
        stage.alpha = clamp(intro*2)*(1-exit);
        g = stage.graphics;
        g.clear();
        for (const node of layers) node.graphics.clear();
        skin("parchment",27-19*q,top,306+38*q,505+87*q-top,14);
        rect(r-3,top+12,366-2*r,b-top-9,7,"#ba8a51","#744b35");
        const w = 360-r*2, h = w*4/3;
        layer(0,r,top+15,w,b-top-15);
        g.drawImage(art.get("bbq_stall"),r,edge-h*.535,w,h);
        if (q === 1) {
            for (const x of [108,145,181,218,256]) aura(x,x === 108 || x === 256 ? 133 : 137,10+1.5*sin(f*.18+x),.4);
            aura(95,313,19+2*sin(f*.5)+2*sin(f*.8),.35);
            for (let j=0;j<6;j++) {
                const t = (f+j*9)%49;
                local(74+j*6+3*sin(t*.16+j),308-t*.88,1,t*.14,() => oval(0,0,1,1.5,"#ffeb86"),sin(t*PI/49)*.94);
            }
        }
        cook(f,edge,q);
        layer(2,r,top+15,w,b-top-15);
        local(180,432,1,0,() => {
            oval(0,10,115,56,"rgba(151,85,48,.31)");
            g.drawImage(art.get("bbq_plate"),-130.5,-74.57,261,149.14);
        },q);
        layer(3);
        const bannerY = 165 - 100 * q;
        g.drawImage(art.get("ui_crown_blue"), 10, bannerY - 39, 340, 74);
        label("有钱就得吃腰子", 180, bannerY + 1, 19, "#ffffff", 3);
        for (const x of [88, 256]) g.drawImage(art.get("ui_pin_star"), x, bannerY - 7, 16, 16);
        if (q < 1) invitation(f,q);
        if (q > .5) local(0,0,1,0,() => hud(round),(q-.5)*2);
        if (q > .5) {
            if (phase === "play") play(f,round);
            else if (phase === "won") victory(frame);
            else if (phase === "lost") {
                feedback("老板…打包吧…",180,399,"#fff3ab",25);
                buttons(true);
                info(scene.retry ? "下次再来！" : "还可以再试一次");
            } else {
                local(0,0,1,0,() => info(),(q-.5)*2);
                if (phase === "countdown") {
                    const u = frame%beat/beat;
                    local(180,427,1,0,() => g.drawCircle(0,0,28+31*ease(u),null,"#f6ac36",3),.85*(1-u));
                    feedback(String(3-Math.floor(frame/beat)),180,427,"#ffd24d",58*(.85+.24*sin(u*PI)));
                }
            }
        }
        if (scene.help) {
            layer(6);
            g.drawRect(21,111,318,424,"rgba(42,25,13,.55)");
            skin("parchment",37,210,286,204,14);
            label("吃腰子小窍门",180,241,19,"#407440");
            label("点击吃串，左右滑动扔掉",180,277);
            label("避开虫子、苍蝇、烤焦和辣椒",180,305);
            label("黄金串算 3 串，误吃会耽误时间",180,333);
            label("点击继续",180,379,16,"#407440");
        }
    }
    paint();
}
