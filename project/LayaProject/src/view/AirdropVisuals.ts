import { PATROL_SPIN_ACTOR_FRAME } from "../config/PatrolConfig";
import { ENDLESS } from "../config/EndlessConfig";
import { supplyText } from "../game/Endless";
import { HeroFieldDirector } from "../game/HeroFieldDirector";
import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import { RULE } from "../config/RuleConfig";
import { projectHeroPoint } from "./HeroWorldAppearance";
import { HERO } from "../config/HeroConfig";
import { guideText } from "./config/StarterGuideConfig";
import { AIRDROP as C, AIRDROP_V1 } from "../config/AirdropConfig";
import type { HeroChoice } from "../game/GameState";
import type { GameSession } from "../game/GameSession";
import { drawTintedFrame, type SpriteFrames } from "./SpriteFrames";
import type { UiWidgets } from "./UiWidgets";
import type { GameLayout } from "./GameLayout";
import { HUD, LAYOUT } from "./config/HudConfig";

const tau = Math.PI * 2;
// 拖尾占飞行路程的 45%，新开战斗约 0.18 秒收完。尾端采样与停止绘制共用此比例。
const RAY_TAIL = .45;
function ease(v: number) {
    v = Math.max(0, Math.min(1, v));
    return v * v * (3 - 2 * v);
}

/** 免费箱、BP 机和援军箱共用老六的携带、松手、喷焰。各自独立计时和命中区。 */
function drawPilot(art: SpriteFrames, pilot: Laya.Sprite, g: Laya.Graphics, px: number, py: number,
    dir: number, scale: number, flight: number, fall: number) {
    pilot.visible = true;
    art.applyFrame(pilot, fall <= 0 ? "fx_airdrop_carry" : "fx_airdrop_release", 106 * scale);
    pilot.scale(dir, 1).pos(px - 6 * scale * dir, py - 4 * scale);
    for (const dy of [-11, 2]) {
        const left = px - dir * 54 * scale, nozzle = py + dy * scale;
        const tail = dir * scale * (42 + 9 * Math.sin(41 * flight + dy) + 19 * ease(fall / .35));
        g.drawPoly(left, nozzle, [0,-7,-tail*.5,-6,-tail*1.25,1,-tail*.58,3,-tail*.71,6,0,7], "#ff692c");
        g.drawPoly(left, nozzle, [0,-5,-tail,0,0,5], "#ffe66b");
        g.drawPoly(left, nozzle, [0,-3,-tail*.55,0,0,3], "#fffbd9");
    }
}

/** 投放员与伞共用箱心坐标。触摸区只覆盖正在下落的伞和箱，底栏、瞄准与弹窗保留原有输入。 */
export class AirdropVisuals {
    readonly node = new Laya.Sprite();
    private readonly area = new Laya.Rectangle();
    private readonly bounds = new Laya.Rectangle();
    private readonly pilot = new Laya.Sprite();
    private readonly canopy = new Laya.Sprite();
    private readonly chest = new Laya.Sprite();
    private readonly effects = new Laya.Sprite();
    private readonly finger = new Laya.Sprite();
    private readonly guide = new Laya.Sprite();
    private readonly banner = new Laya.Sprite();
    private readonly heading: Laya.Text;
    private readonly notice: Laya.Text;
    private readonly chief = new Laya.Sprite();

    constructor(private game: GameSession, private art: SpriteFrames, ui: UiWidgets) {
        this.node.name = "Airdrop";
        this.node.visible = this.node.mouseEnabled = false;
        this.node.hitArea = this.area;
        for (const layer of [this.pilot, this.canopy, this.chest, this.effects, this.finger, this.guide]) {
            this.node.addChild(layer);
            layer.mouseEnabled = false;
        }
        this.chest.name = "AirdropChest";
        this.guide.name = "AirdropGuide";
        this.guide.graphics.drawRoundRect(-155, 0, 310, 92, 42,42,42,42, "#ffdb86", "#78451e", 3);
        this.guide.graphics.drawRoundRect(-151, 4, 302, 79, 38,38,38,38, "#fff3ce");
        this.guide.addChild(this.chief);
        this.chief.mouseEnabled = false;
        ui.label(this.guide, HERO.name, -60, 6, 197, 24, "#9e4b19", true, 36).align = "center";
        const hint = ui.label(this.guide, guideText("落地前点宝箱！"), -60, 37, 197, 26, "#55321c", true, 46);
        hint.align = "center"; hint.wordWrap = false;
        hint.overflow = Laya.Text.SHRINK;
        // 与空投预览一致的绿底金边横幅，背景和文字只创建一次，不拦截战场点击。
        this.node.addChild(this.banner);
        this.banner.name = "AirdropBanner";
        this.banner.mouseEnabled = false;
        const ribbon = this.banner.graphics;
        ribbon.drawRect(-214, -46, 428, 92, "rgba(12,70,57,.94)");
        for (const dir of [-1, 1]) {
            for (let i = 0; i < 16; i++)
                ribbon.drawRect(dir * (217 + 6 * i) - 3, -46, 6, 92, `rgba(12,70,57,${.94 * (1 - i / 16)})`);
            ribbon.drawLine(-177, dir * 46, 177, dir * 46, "#ffe799", 3);
            ribbon.drawPoly(dir * 130, -24, [0,-12,3,-3,10,0,3,3,0,12,-3,3,-10,0,-3,-3], "#ffeb94");
            ribbon.drawCircle(dir * 177, -46, 3, "#fff5ba");
            ribbon.drawCircle(dir * 177, 46, 3, "#fff5ba");
        }
        this.heading = ui.label(this.banner, "", -200, -43, 400, 25, "#ffdf85", true, 36);
        this.notice = ui.label(this.banner, "", -211, -10, 422, 32, "#fff9d5", true, 51);
        for (const label of [this.heading, this.notice]) {
            label.align = "center";
            label.wordWrap = false;
            label.overflow = Laya.Text.SHRINK;
            label.stroke = 2;
            label.strokeColor = "#123e33";
        }
        ui.bindClick(this.node, () => {
            if (this.node.visible && this.node.mouseEnabled) this.game.collectAirdrop();
        });
    }

    reset() {
        this.node.visible = this.node.mouseEnabled = false;
        for (const layer of [this.pilot, this.canopy, this.chest, this.finger, this.chief]) layer.texture = null;
        this.effects.graphics.clear();
        this.node.graphics.clear();
    }

    update(layout: GameLayout, blocked: boolean, allies: Laya.Sprite[]) {
        const battle = this.game.battle, drop = battle?.airdrop;
        this.node.visible = this.node.mouseEnabled = false;
        if (!battle || battle.outcome || !drop?.supply || !this.art.ready("night")) return;
        const tick = battle.tick, taken = drop.collected >= drop.start;
        // 收伞、宝箱淡出、碎光与落点光环按原动画同比提速，投放、教学与横幅读取时间不变。
        const pickupRate = (AIRDROP_V1.open + AIRDROP_V1.flight) / (drop.timing.open + drop.timing.flight);
        const age = (tick - drop.collected) / drop.hz * pickupRate;
        const fall = drop.fallTime(taken ? drop.collected : tick);
        if (taken ? tick >= drop.until : fall >= C.fall) return;
        const top = layout.leftControlsY, mid = LAYOUT.width / 2;
        // 说明与余额栏并排，留出顶端系统胶囊和两侧塔位。
        const helpX = layout.resourcesX + HUD.top.nightStatusWidth + 171;
        const helpY = layout.resourcesY;
        const floor = layout.gateY - 86;
        const scale = Math.max(.68, Math.min(1.2, (floor - top) / 490));
        const flyY = top + 155 * scale;
        const flight = fall + C.carry, dir = drop.fromRight ? -1 : 1;
        const drift = Math.max(0, fall);
        const x = mid + dir * (fall < 0 ? (mid + 134) * fall / C.carry :
            22 * Math.sin(2.8 * drift) * ease(drift / .4) + 11 * Math.sin(5 * drift));
        const y = fall < 0 ? flyY + 5 * Math.sin(flight * tau / C.carry) :
            flyY + (floor - flyY) * (.08 * ease(drift / .5) + .92 * drift / C.fall);
        const teaching = !blocked && this.game.teachingAirdrop;
        const g = this.node.graphics, fx = this.effects.graphics;
        g.clear(); fx.clear();
        this.node.visible = true;
        this.guide.visible = this.finger.visible = teaching;
        this.pilot.visible = this.canopy.visible = this.chest.visible = this.banner.visible = false;
        if (teaching) {
            g.drawRect(0, 0, LAYOUT.width, layout.height, "rgba(39,20,13,.22)");
            this.guide.pos(helpX, helpY);
            this.chief.texture = this.art.get(HERO.portrait);
            this.chief.size(80, 80).pos(-144, 2);
            const press = Math.pow(Math.max(0, Math.cos((fall - C.guideDelay) * 13)), 4);
            this.art.applyFrame(this.finger, "fx_airdrop_finger", 110 - 15 * press);
            this.finger.pos(x + 23 - 18 * press, y + 13 - 15 * press);
            fx.drawCircle(x, y, (55 - press * 7) * scale, null, "#fff6b5", 3);
        }
        if (!taken && fall < 1.2) {
            const px = fall < 0 ? x : mid + dir * (352 * drift + 245 * drift * drift);
            const py = (fall < 0 ? y : flyY) - (82 + 23 * ease(drift / .38)) * scale;
            drawPilot(this.art, this.pilot, g, px, py, dir, scale, flight, fall);
        }
        const active = drop.active(tick);
        // 四种补给统一用预览中的青绿色分光和命中闪光。
        const color = "#42ffde";
        if (!taken || age < .64) {
            const open = ease((fall - .23) / .36) * (taken ? 1 - ease(age / .28) : 1);
            const alpha = taken ? 1 - ease((age - .24) / .4) : 1 - .27 * drift / C.fall - .73 * ease((fall - C.fall + 1.02) / 1.02);
            const tilt = Math.sin(drift * 2.8) * 6 * ease(drift / .55);
            if (open > 0) {
                this.canopy.visible = true;
                this.art.applyFrame(this.canopy, drop.supply.rare ? "fx_airdrop_gold" : "fx_airdrop_canopy", 168 * scale);
                this.canopy.pos(x, y).scale(open, open).rotation = -tilt;
                this.canopy.alpha = alpha;
            }
            if (fall < .18) for (const side of [-1, 1]) {
                const left = x + side * 10.4 * scale;
                for (const offset of [-5, 5]) {
                    const sx = left + offset * scale, topY = y - (46 - 22 * ease(drift / .18)) * scale;
                    g.drawLine(sx, y - 20 * scale, sx, topY, "#753d1e", 5);
                    g.drawLine(sx, y - 20 * scale, sx, topY, "#ffde6e", 2);
                }
            }
            this.chest.visible = true;
            const opened = taken && age >= .1;
            const width = (82 + 6 * open + (taken ? Math.sin(age * 18) * -6 : 0)) * scale;
            this.chest.texture = this.art.get(opened ? "chicken_streak_chest_open" : "chicken_streak_chest_closed");
            this.chest.size(width, width).pivot(width / 2, width / 2).pos(x, y - (opened ? 8 : 0)).rotation = tilt;
            this.chest.alpha = alpha;
            if (alpha > .45) for (let i = 0; i < 4; i++) {
                const angle = flight * 2 + i * tau / 4;
                this.spark(x + Math.cos(angle) * width * .51, y + Math.sin(angle) * width * .42, 5 + 4 * Math.sin(angle * 3), "#fff8ae");
            }
            this.node.mouseEnabled = !blocked && this.game.canCollectAirdrop;
            const half = (55 + 32 * open) * scale;
            this.area.setTo(x - half, y - (55 + 79 * open) * scale, half * 2, (110 + 79 * open) * scale);
        }
        if (!taken && !active) return;
        if (age < .75) {
            const p = ease(age / .75);
            this.spark(x, y, Math.sin(Math.PI * p) * 58, "#fff9cf");
        }
        // 以实际起效帧为终点，避免战斗步长取整造成图标和光束错开一帧。
        const since = (tick - drop.activeFrom) / drop.hz;
        const travel = 1 + since / drop.timing.flight;
        if (travel <= 0) return;
        const bodies = allies.filter(body => body.visible && body.alpha > 0).sort((a, b) => a.x - b.x);
        bodies.forEach((body, i) => {
            const tx = body.x, feet = body.y, ty = feet - Math.min(65, Math.abs(body.height * body.scaleY) * .37);
            if (travel < 1 + RAY_TAIL) this.ray(x, y, tx, ty, travel, color, i, bodies.length);
            if (!active) return;
            // 按当前帧头顶放置，横向以足点为准，挥拳和转身不会把图标带向一侧。
            const bounds = body.getGraphicBounds(false, this.bounds);
            const resting = battle.scheduler?.resting(body.name as HeroChoice);
            const by = feet - (body.pivotY - bounds.y) * Math.abs(body.scaleY) - (resting ? 59 : 22);
            fx.drawCircle(tx, by, 16, "#096957", "#44301f", 3);
            fx.drawCircle(tx, by, 14, "#0b8c70", "#ffe699", 2);
            drawTintedFrame(fx, this.art.get("fx_rage_up"), tx - 14, by - 13, 28, 28, "#ffffff");
            if (since * pickupRate < .68) {
                const v = since * pickupRate / .68;
                this.spark(tx, ty, (1 - v) * 41, "#fffed4");
                fx.drawCircle(tx, ty, 6 + v * 48, null, color, 4 * (1 - v));
            }
        });
        if (active && since < 3) {
            const effect = drop.effect!;
            // 新版抵达帧即出现横幅，缩短入场而保留完整的阅读时间。
            const enter = drop.timing === AIRDROP_V1 ? ease(since / .22) : .35 + .65 * ease(since / .12);
            const exit = ease((since - 2.65) / .35);
            const zoom = .88 + .12 * enter;
            this.banner.visible = true;
            this.banner.alpha = enter * (1 - exit);
            this.banner.scale(zoom, zoom).pos(mid, Math.max(layout.rightControlsY, layout.statusY) + 46 + 18 * (1 - enter) - 6 * exit);
            this.heading.text = `${effect.name}  ·  ${effect.seconds} 秒`;
            this.notice.text = effect.tip;
        }
    }

    private spark(x: number, y: number, r: number, color: string) {
        this.effects.graphics.drawPoly(x, y, [0,-r,r*.2,-r*.2,r*.76,0,r*.2,r*.2,0,r,-r*.2,r*.2,-r*.76,0,-r*.2,-r*.2], color);
    }

    private ray(x: number, y: number, tx: number, ty: number, t: number, color: string, index: number, count: number) {
        const g = this.effects.graphics;
        const bend = (index - (count - 1) / 2) * 38;
        const cx = (x + tx) / 2 + bend, cy = (y + ty) / 2 - 56;
        let px = x, py = y;
        for (let i = 0; i <= 12; i++) {
            const v = Math.min(1, Math.max(0, t - RAY_TAIL * (1 - i / 12))), u = 1 - v;
            const sx = x*u*u + 2*cx*u*v + tx*v*v, sy = y*u*u + 2*cy*u*v + ty*v*v;
            if (i && (sx !== px || sy !== py)) {
                g.drawLine(px, py, sx, sy, color, i * 1.2);
                g.drawLine(px, py, sx, sy, "#fffee4", i * .47);
            }
            px = sx; py = sy;
        }
        if (t < 1) this.spark(px, py, 17, "#fffef1");
    }
}

/** 右侧携带援军的宝箱。点击只请求提前落地，自然落地始终由战斗模拟推进。 */
export class HeroChestVisuals {
    readonly node = new Laya.Sprite();
    private readonly pilot = new Laya.Sprite();
    private readonly canopy = new Laya.Sprite();
    private readonly box = new Laya.Sprite();
    private readonly notice: Laya.Text;
    private readonly area = new Laya.Rectangle();

    constructor(private game: GameSession, private art: SpriteFrames, ui: UiWidgets) {
        this.node.name = "HeroReinforcement";
        this.node.hitArea = this.area;
        this.box.name = "HeroChest";
        for (const sprite of [this.pilot, this.canopy, this.box]) {
            this.node.addChild(sprite);
            sprite.mouseEnabled = false;
        }
        this.notice = ui.label(this.node, "", 0, 0, 300, 23, "#fff5bd", true, 36);
        this.notice.mouseEnabled = false;
        this.notice.align = "center";
        this.notice.stroke = 4;
        this.notice.strokeColor = "#4e2716";
        ui.bindClick(this.node, () => {
            if (this.node.visible && this.node.mouseEnabled) this.game.openHeroChest();
        });
        this.reset();
    }

    reset() {
        this.node.visible = this.node.mouseEnabled = false;
        this.pilot.texture = this.canopy.texture = this.box.texture = null;
        this.node.graphics.clear();
    }

    update(layout: GameLayout, blocked: boolean) {
        const battle = this.game.battle, drop = battle?.heroDrop;
        this.node.visible = this.node.mouseEnabled = false;
        if (!battle || !drop || battle.outcome || !this.art.ready("night")) return;
        const tick = battle.tick, sec = RULE.step / battle.normalPace;
        const ground = projectHeroPoint(layout, drop.at);
        const g = this.node.graphics;
        g.clear();
        this.pilot.visible = this.canopy.visible = this.box.visible = false;
        this.node.visible = true;
        const label = this.notice;
        label.alpha = 1;
        label.color = "#fff0a3";
        const mid = LAYOUT.width / 2;
        if (drop.landed !== undefined) {
            const age = (tick - drop.landed) * sec;
            const remaining = (drop.until! - tick) * sec;
            if (remaining <= 0) {
                const t = -remaining / .75;
                this.node.visible = t < 1;
                label.text = "到点下班！";
                label.alpha = Math.max(0, 1 - t);
                label.pos(ground.x - 150, ground.y - 95 - t * 54);
                return;
            }
            if (age < .38) {
                const progress = age / .38;
                this.box.visible = true;
                this.box.texture = this.art.get("chicken_streak_chest_open");
                this.box.size(84, 84).pivot(42, 42).pos(ground.x, ground.y - 34);
                this.box.alpha = 1 - progress;
                this.box.rotation = 0;
                g.drawCircle(ground.x, ground.y - 12, 18 + 60 * progress, null, "#ffdc79", 4 * (1 - progress));
            }
            const hero = HERO_CARD_ROSTER.find(h => h.actorId === drop.id)!;
            const foot = battle.scheduler instanceof HeroFieldDirector ? battle.scheduler.activeFoot(drop.id) : undefined;
            const at = foot ? projectHeroPoint(layout, foot) : ground;
            label.text = (age < 1.5 ? hero.name : "援军") + " · " + Math.ceil(remaining) + "秒";
            label.color = remaining <= 5 ? "#ff8364" : remaining <= 10 ? "#ffcf43" : "#fff0a3";
            label.alpha = remaining <= 5 ? .82 + .18 * Math.cos(remaining * tau * 2) : 1;
            label.pos(at.x - 150, Math.max(layout.leftControlsY, at.y - 146));
            return;
        }

        // 右侧开伞，与免费补给的中央触控带分开。最后一段向落点收拢。
        const fall = (tick - drop.release) * sec, flight = (tick - drop.start) * sec;
        const t = Math.max(0, fall / ((drop.autoOpen - drop.release) * sec));
        const scale = Math.max(.72, Math.min(1, (layout.gateY - layout.leftControlsY) / 620));
        const releaseX = mid + 195, flyY = layout.leftControlsY + 186 * scale;
        const x = fall < 0 ? releaseX - (LAYOUT.width - releaseX + 120) * fall / C.carry :
            releaseX + Math.sin(t * tau) * 10 + (ground.x - releaseX) * ease(t);
        const y = flyY + (ground.y - 34 - flyY) * t;
        if (fall < 1.2) {
            const px = fall < 0 ? x : releaseX - (420 * fall + 210 * fall * fall);
            drawPilot(this.art, this.pilot, g, px, flyY - 87 * scale, -1, scale, flight, fall);
        }
        const opening = ease((fall - .08) / .25);
        if (opening > 0) {
            this.canopy.visible = true;
            this.art.applyFrame(this.canopy, "fx_airdrop_canopy", 164 * scale);
            this.canopy.pos(x, y).scale(opening, opening).rotation = Math.sin(t * tau) * 5;
        }
        const size = 85 * scale;
        this.box.visible = true;
        this.box.texture = this.art.get("chicken_streak_chest_closed");
        this.box.size(size, size).pivot(size / 2, size / 2).pos(x, y);
        this.box.alpha = 1;
        this.box.rotation = -this.canopy.rotation * opening;
        label.text = fall < 0 ? "援军来啦" : "援军 · 点箱落地";
        label.pos(x - 150, y + size * .38);
        this.node.mouseEnabled = !blocked && this.game.canOpenHeroChest;
        // 同屏时按两个箱子的中线划分，不覆盖免费箱中心。
        const left = Math.max(x - 72 * scale, battle.airdrop?.canCollect(tick) ? (mid + x) / 2 : 0);
        this.area.setTo(left, y - 135 * scale, x + 72 * scale - left, 203 * scale);
    }
}


/** 波间暂停模拟，沿用淡紫的携带、松手和伞锚点。重绘按会话时钟还原，无独立定时器。 */
export function endlessDelivery(game: GameSession, art: SpriteFrames, ui: UiWidgets, parent: Laya.Sprite, top: number, bottom: number) {
    const r = game.endless!, item = game.endlessLast;
    const root = parent.addChild(new Laya.Sprite());
    const ground = top + (bottom - top) * .52, start = top + (bottom - top) * .22;
    if (item) {
        const icon = item.icon === PATROL_SPIN_ACTOR_FRAME ? ui.patrolPair(root, -44, -44, 88) : ui.image(root, item.icon, -44, -44, 88);
        const text = ui.label(root, item.name + " · " + supplyText(item), -295, 47, 590, 29, "#fff7bf", true, 50);
        text.align = "center"; text.stroke = 4; text.strokeColor = "#543321";
        root.pos(360, ground);
        return () => {
            const p = Math.min(1, game.endlessElapsed / ENDLESS.reward), q = ease((p - .35) / .65);
            icon.pos(-44 - 273 * q, -44 + (bottom - ground + 24) * q - 84 * Math.sin(q * Math.PI)).scale(1 - .6 * q, 1 - .6 * q);
            text.alpha = 1 - q; text.y = 46 - p * 28;
        };
    }
    const pilot = root.addChild(new Laya.Sprite()), canopy = root.addChild(new Laya.Sprite());
    const gold = game.endlessGold, rare = r.flow ? game.flightBox?.kind !== "normal" : r.won % ENDLESS.boss === 0;
    art.applyFrame(canopy, gold ? "fx_airdrop_gold" : "fx_airdrop_canopy", 180);
    if (rare && !gold) canopy.filters = [new Laya.ColorFilter([
        .65, .18, .12, 0, 32, .15, .32, .13, 0, 12, .22, .38, .5, 0, 48, 0, 0, 0, 1, 0])];
    const parcel = root.addChild(new Laya.Sprite()).size(188, 180).pivot(94, 70);
    parcel.name = "EndlessDrop";
    ui.image(parcel, "chicken_streak_chest_closed", 44, 20, 100, 100);
    const tag = parcel.addChild(new Laya.Sprite()).pos(4, 127);
    tag.graphics.drawRoundRect(0, 0, 180, 47, 23, 23, 23, 23, rare && !gold ? "#71478d" : "#643718", "#ffda83", 2);
    ui.label(tag, gold ? "金色空投" : rare ? "选择强化" : "点击空投", 0, 0, 180, 26, "#fff1be", true, 47).align = "center";
    ui.bindClick(parcel, () => { if (!game.pauses.size) game.openEndlessDrop(); });
    return () => {
        const t = game.endlessElapsed, fall = t - ENDLESS.fly, p = Math.min(1, Math.max(0, fall / ENDLESS.fall));
        const px = 360 + fall * 420, x = fall < 0 ? px : 360 + Math.sin(p * Math.PI * 2) * 31 + (r.flow ? 229 * ease(p) : 0);
        const y = start + (ground - start) * p + Math.sin(t * 5) * 4;
        const g = root.graphics;
        g.clear();
        pilot.visible = px < 855;
        if (pilot.visible) drawPilot(art, pilot, g, px, start - 82 - 42 * ease(fall), 1, 1, t, fall);
        const open = ease(fall / .32);
        canopy.visible = fall > 0; canopy.alpha = 1 - ease((p - .72) / .28);
        canopy.pos(x, y).scale(open, open).rotation = -Math.sin(p * Math.PI * 2) * 6;
        parcel.pos(x, y).scale(r.flow ? .86 : 1, r.flow ? .86 : 1); tag.visible = parcel.mouseEnabled = fall >= 0;
        if (fall >= 0) for (let i = 0; i < 5; i++) {
            const a = t * 2 + i * tau / 5;
            g.drawCircle(x + Math.cos(a) * 60, y + Math.sin(a) * 48, 3 + Math.cos(a * 3) * 2, gold ? "#ffdb4e" : "#fff6c8");
        }
    };
}
