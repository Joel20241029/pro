import { CARD_DRAW } from "../../config/CardDrawConfig";
import type { HeroDrawCue } from "../../config/AudioConfig";
import type { GameState } from "../../game/GameState";
import { heroCardId, heroCardSpendReady, heroInfoUnlocked } from "../../game/HeroCollection";
import { actionHintsBlocked } from "../ActionHints";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount, coinReason } from "../ViewText";
import { cardDrawArt, drawCardImage } from "./CardDrawCards";
import type { Panel, PanelContext } from "./PanelContext";

const MACHINE = "hero_egg_machine";
const LID = "hero_egg_toilet_lid";
const MOTION = { feed: 350, shake: 820, open: 1160, pop: 1580, cracks: 1860, reveal: 2150, end: 2800 };
// 从对应画面起播。跨过节拍时只消费游标，避免恢复前台后补播过时音效。
const CUE_BEATS: ReadonlyArray<{ cue: HeroDrawCue; at: number }> = [
    { cue: "reveal", at: MOTION.cracks }, { cue: "pop", at: MOTION.open }, { cue: "flush", at: MOTION.feed }
];
const CUE_MAX_LAG_MS = 160;
// 连抽分批出蛋。每颗保留独立飞行、破壳和结果图，最后停在五列结果位。
const EGG_WAVE = { columns: 5, firstGapMs: 47, secondWaveMs: 310, flyMs: 450, revealMs: 720 } as const;
// 两张贴图使用同一母图的比例。后沿铰点和盆口坐标跟随本体缩放，动画不靠各图集的裁边推断。
const TOILET = { aspect: 480 / 653, bodyHeight: .78, hingeX: .47, hingeY: .38, lidWidth: .91, lidHeight: .30, bowlY: .555 };
const clamp = (t: number) => Math.max(0, Math.min(1, t));
type Particle = {
    sprite: Laya.Sprite;
    start: number;
    duration: number;
    x: number;
    y: number;
    travelX: number;
    travelY: number;
    gravity: number;
    turn: number;
};
// 单次舞台发射的数量与颜色。水花用冷色，裂壳和亮卡切到暖色。
const PARTICLES = {
    bubbles: 12, drops: 20, chips: 10, confetti: 32,
    water: ["#b0f5ff", "#55c7e7", "#e8ffff"],
    paper: ["#ffe36d", "#ff8b75", "#e7aaff", "#82f1cd", "#fff5bc"]
} as const;

function center(ctx: PanelContext, parent: Laya.Sprite, text: string, y: number, font: number, color: string, height = 38, bold = false) {
    const label = ctx.ui.label(parent, text, 14, y, parent.width - 28, font, color, bold, height);
    label.align = "center"; label.valign = "middle"; label.overflow = Laya.Text.SHRINK;
    return label;
}

class EggStage extends Laya.Sprite {
    private machine: Laya.Sprite;
    private ticket = new Laya.Sprite();
    private lid: Laya.Sprite;
    private mouthY: number;
    private spray = new Laya.Sprite();
    private sparks = new Laya.Sprite();
    private particles: Particle[] = [];
    private popWord: Laya.Text;
    private egg = new Laya.Sprite();
    private shells = [new Laya.Sprite(), new Laya.Sprite()];
    private burst = new Laya.Sprite();
    private portrait?: Laya.Sprite;
    private batch = new Laya.Sprite();
    private eggs: { node: Laya.Sprite; card: Laya.Sprite; shell: Laya.Sprite; color: string; x: number; y: number; delay: number }[] = [];
    private readonly end: number;

    constructor(ctx: PanelContext, width: number, height: number, portraits: readonly ReturnType<typeof cardDrawArt>[], started: number,
        active: (elapsed: number) => boolean, done: () => void) {
        super();
        this.name = "HeroEggStage";
        this.size(width, height);
        this.mouseEnabled = false;
        const portrait = portraits.length === 1 ? portraits[0] : undefined;
        this.end = portraits.length > EGG_WAVE.columns ? MOTION.end + EGG_WAVE.revealMs : MOTION.end;
        const radius = 28, cx = width / 2, cy = height * .45;
        this.graphics.drawRoundRect(0, 0, width, height, radius, radius, radius, radius, "#173536", "#70452d", 4);
        this.graphics.drawRoundRect(9, 9, width - 18, height - 18, 20, 20, 20, 20, "#224d49", "#d09e59", 2);
        this.graphics.drawEllipse(cx, cy, width * .40, height * .37, "#295853", null, 0);
        this.graphics.drawEllipse(cx, height - 38, width * .30, 23, "#183b39", null, 0);
        const mh = height * TOILET.bodyHeight, mw = mh * TOILET.aspect;
        const top = height * .16;
        this.machine = this.addChild(new Laya.Sprite()).pos(cx, top + mh);
        ctx.ui.image(this.machine, MACHINE, -mw / 2, -mh, mw, mh, false);
        const lw = mw * TOILET.lidWidth, lh = mh * TOILET.lidHeight;
        this.lid = ctx.ui.image(this.machine, LID, mw * (TOILET.hingeX - .5), mh * (TOILET.hingeY - 1), lw, lh, false);
        this.lid.name = "HeroToiletLid";
        this.lid.pivot(lw / 2, 0);
        this.mouthY = top + mh * TOILET.bowlY;

        const tg = this.ticket.graphics;
        tg.drawRoundRect(-53, -24, 106, 48, 8, 8, 8, 8, "#ffdd99", "#9c5f30", 3);
        tg.drawRoundRect(-44, -17, 88, 34, 5, 5, 5, 5, "#ffc977", "#f4ad59", 2);
        tg.drawPoly(0, 0, [0,-13,5,-5,14,0,5,5,0,13,-5,5,-14,0,-5,-5], "#fff4c4");
        this.addChild(this.ticket);
        this.addChild(this.spray).name = "HeroWaterParticles";
        const pop = this.popWord = ctx.ui.label(this, "啵！", cx + mw * .28, 0, 118, 38, "#fff0a3", true, 59);
        pop.align = "center"; pop.stroke = 4; pop.strokeColor = "#6d4628";

        const eg = this.egg.graphics;
        eg.drawEllipse(0, 0, 36, 46, "#ffb851", "#8e552c", 4);
        eg.drawEllipse(-10, -13, 17, 23, "#ffda78", null, 0);
        eg.drawEllipse(-14, -21, 6, 9, "#fff5cd", null, 0);
        this.addChild(this.egg);
        this.addChild(this.burst).pos(cx, cy);
        this.addChild(this.sparks).name = "HeroRevealParticles";
        for (let i = 0; i < this.shells.length; i++) {
            const shell = this.shells[i], shape = i === 0
                ? [-33,0,-32,-20,-22,-36,0,-44,21,-36,32,-19,34,1,17,-5,10,5,-1,-4,-14,7,-22,-1]
                : [-34,-3,-22,0,-14,-9,-1,2,10,-6,17,3,35,-3,28,22,16,35,0,39,-18,33,-29,20];
            shell.graphics.drawPoly(0, 0, shape, i === 0 ? "#ffd881" : "#e9a04c", "#b57136", 3);
            this.addChild(shell);
        }
        if (portrait) {
            const display = this.addChild(new Laya.Sprite());
            display.name = "HeroDrawPortrait";
            display.pos(cx, cy);
            display.graphics.drawRoundRect(-102, -119, 204, 238, 27, 27, 27, 27, "#fff1c9", "#eab450", 5);
            display.graphics.drawRoundRect(-91, -108, 182, 216, 20, 20, 20, 20, "#edd59f", "#b98958", 2);
            drawCardImage(ctx, display, portrait.portrait, -88, -98, 176, 196, portrait.headOnly);
            this.portrait = display;
        }
        if (portraits.length > 1) {
            this.addChild(this.batch).name = "BatchEggs";
            const columns = Math.min(EGG_WAVE.columns, portraits.length);
            const spacing = Math.min(109, width * .83 / columns);
            const size = Math.min(67, spacing * .79, height * .15);
            portraits.forEach((art, index) => {
                const lane = index % EGG_WAVE.columns, row = Math.floor(index / EGG_WAVE.columns);
                const x = cx + (lane - (columns - 1) / 2) * spacing;
                const y = height * (.185 + row * .245);
                const delay = lane * EGG_WAVE.firstGapMs + row * EGG_WAVE.secondWaveMs;
                const color = PARTICLES.paper[(index + row) % PARTICLES.paper.length];
                const shell = this.batch.addChild(new Laya.Sprite());
                const node = this.batch.addChild(new Laya.Sprite());
                node.name = `DrawEgg:${index + 1}`;
                node.graphics.drawEllipse(0, 0, size * .36, size * .46, color, "#783d2d", 3);
                node.graphics.drawEllipse(-size * .1, -size * .1, size * .12, size * .19, "#fff4d6", null, 0);
                const card = this.batch.addChild(new Laya.Sprite());
                card.name = `EggReveal:${index + 1}`;
                card.graphics.drawRoundRect(-size / 2, -size * .58, size, size * 1.16, 9, 9, 9, 9, "#fff0c2", color, 4);
                drawCardImage(ctx, card, art.portrait, -size * .42, -size * .45, size * .84, size * .9, art.headOnly);
                this.eggs.push({ node, card, shell, x, y, color, delay });
            });
        }
        this.buildParticles(cx, cy);
        const animate = () => {
            const elapsed = Math.min(this.end, Math.max(0, Date.now() - started));
            if (!active(elapsed)) { Laya.timer.clearAll(this); return; }
            this.frame(elapsed);
            if (elapsed >= this.end) {
                Laya.timer.clearAll(this);
                done();
            }
        };
        this.frame(Math.min(this.end, Math.max(0, Date.now() - started)));
        Laya.timer.frameLoop(1, this, animate);
    }

    private buildParticles(cx: number, cy: number) {
        const fit = Math.min(1, this.height / 425), mouth = this.mouthY;
        const { bubbles, drops, chips, confetti, water, paper } = PARTICLES;
        for (let i = 0; i < bubbles; i++) {
            const sprite = this.spray.addChild(new Laya.Sprite());
            const size = 4 + i % 4 * 2, side = i % 2 ? 1 : -1;
            sprite.graphics.drawCircle(0, 0, size, "#55bdb6", "#baf8e9", 2);
            sprite.graphics.drawCircle(-size * .32, -size * .39, size * .20, "#ffffff");
            this.particles.push({ sprite, start: MOTION.feed + i * 40, duration: 380 + i % 4 * 42,
                x: cx + side * (24 + i * 2), y: mouth, travelX: side * (26 + i * 2), travelY: -(54 + i % 5 * 13) * fit,
                gravity: 0, turn: 0 });
        }
        for (let i = 0; i < drops; i++) {
            const sprite = this.spray.addChild(new Laya.Sprite());
            const size = 4 + i % 5, side = i % 2 ? 1 : -1;
            sprite.graphics.drawEllipse(0, 0, size * .72, size * 1.5, water[i % water.length], null, 0);
            sprite.graphics.drawEllipse(-size * .18, -size * .46, size * .24, size * .42, "#ffffff", null, 0);
            this.particles.push({ sprite, start: MOTION.open + i % 5 * 16, duration: 395 + i % 6 * 36,
                x: cx + side * (4 + i % 6 * 3), y: mouth, travelX: side * (67 + i * 6),
                travelY: -(72 + i % 8 * 15) * fit, gravity: (89 + i % 4 * 13) * fit, turn: side * (32 + i * 4) });
        }
        for (let i = 0; i < chips + confetti; i++) {
            const sprite = this.sparks.addChild(new Laya.Sprite()), chip = i < chips;
            const index = chip ? i : i - chips, angle = index * 2.39996;
            const distance = (chip ? 86 : 158) + index % 6 * 17;
            const size = (chip ? 5 : 7) + index % 4 * 1.7;
            const color = chip ? "#ffcb71" : paper[index % paper.length];
            if (chip) sprite.graphics.drawPoly(0, 0, [-size, size * .54, 0, -size, size, size * .78], color, "#aa662f", 1);
            else if (index % 3 === 0) sprite.graphics.drawPoly(0, 0,
                [0, -size * 1.5, size * .35, -size * .37, size, 0, size * .35, size * .37,
                    0, size * 1.5, -size * .35, size * .37, -size, 0, -size * .35, -size * .37], color);
            else sprite.graphics.drawRect(-size, -size * .38, size * 2, size * .76, color);
            this.particles.push({ sprite, start: (chip ? MOTION.cracks : MOTION.reveal - 65) + index % 5 * 16,
                duration: (chip ? 420 : 490) + index % 6 * 20, x: cx, y: cy,
                travelX: Math.cos(angle) * distance, travelY: Math.sin(angle) * distance * .57 * fit - 52 * fit,
                gravity: (chip ? 91 : 53) * fit, turn: (index % 2 ? 1 : -1) * (75 + index % 5 * 36) });
        }
    }

    private frame(ms: number) {
        const center = this.width / 2, cy = this.height * .45;
        const shakePhase = clamp((ms - MOTION.feed) / (MOTION.shake - MOTION.feed));
        const hinge = clamp((ms - MOTION.shake) / (MOTION.open - MOTION.shake));
        const flying = clamp((ms - MOTION.open) / (MOTION.pop - MOTION.open));
        const cracked = clamp((ms - MOTION.cracks) / (MOTION.reveal - MOTION.cracks));
        const reveal = clamp((ms - MOTION.reveal) / (MOTION.end - MOTION.reveal));
        const inserting = clamp(ms / MOTION.feed);
        this.ticket.visible = ms < MOTION.feed;
        this.ticket.pos(center + 119 * (1 - inserting), this.height * .32 - 46 * (1 - inserting));
        this.ticket.rotation = 16 * (1 - inserting);
        this.ticket.scale(1 - .35 * inserting, 1 - .35 * inserting);
        this.ticket.alpha = 1 - .6 * inserting;

        const shake = Math.sin(shakePhase * Math.PI * 6) * Math.sin(shakePhase * Math.PI);
        this.machine.x = center + shake * 11;
        this.machine.rotation = shake * 4 + Math.sin(flying * Math.PI * 2) * (1 - flying) * 5;
        this.machine.alpha = 1 - .76 * Math.max(cracked, reveal);
        const lift = 1 - (1 - hinge) ** 3 + Math.sin(hinge * Math.PI * 2) * hinge * (1 - hinge) * .32;
        const swing = Math.cos(lift * Math.PI * .82) * (1 + .36 * lift);
        this.lid.scaleY = swing >= 0 ? Math.max(.06, swing) : Math.min(-.06, swing);

        for (const particle of this.particles) {
            const { sprite, start, duration, x, y, travelX, travelY, gravity, turn } = particle;
            const q = (ms - start) / duration;
            sprite.visible = q >= 0 && q < 1;
            if (!sprite.visible) continue;
            const spread = q * (2 - q);
            sprite.pos(x + travelX * spread, y + travelY * spread + gravity * q * q);
            sprite.rotation = turn * q;
            sprite.alpha = Math.min(1, q * 16, (1 - q) * 2.4);
            const size = 1 - .44 * q;
            sprite.scale(size, size);
        }
        this.popWord.visible = flying > 0 && flying < .85;
        this.popWord.y = this.mouthY - 45 - 36 * flying;
        this.popWord.rotation = -12 + 16 * flying;
        this.popWord.alpha = Math.min(1, (1 - flying) * 3);
        this.egg.visible = !this.eggs.length && ms >= MOTION.open && ms < MOTION.cracks;
        const bounce = Math.sin(flying * Math.PI);
        this.egg.pos(center - Math.sin(flying * Math.PI * 2) * 29 + Math.sin(ms * .075) * (ms >= MOTION.pop ? 4 : 0),
            this.mouthY + (cy - this.mouthY) * flying - bounce * this.height * .21);
        this.egg.rotation = (-1 + flying * 2) * 35 + Math.sin(ms * .08) * (ms >= MOTION.pop ? 6 : 0);
        const eggScale = .62 + .38 * flying;
        this.egg.scale(eggScale, eggScale);
        this.shells.forEach((shell, index) => {
            const dir = index === 0 ? -1 : 1, flight = clamp((ms - MOTION.cracks) / (MOTION.end - MOTION.cracks));
            shell.visible = !this.eggs.length && ms >= MOTION.cracks && flight < .85;
            shell.pos(center + dir * (4 + flight * 208), cy - 36 * Math.sin(flight * Math.PI * 2) + flight * flight * 124);
            shell.rotation = dir * flight * 145;
            shell.alpha = 1 - flight;
        });
        const sparks = this.burst.graphics;
        sparks.clear();
        if (ms >= MOTION.cracks && ms < MOTION.end) {
            const flash = Math.sin(clamp(cracked * 2) * Math.PI);
            if (flash > .03) {
                sparks.drawCircle(0, 0, 58 + 64 * flash, "rgba(255,216,114,0.28)");
                sparks.drawCircle(0, 0, 40 + 36 * flash, "#ffdea0");
                sparks.drawCircle(0, 0, 20 + 29 * flash, "#fffdf0");
            }
            if (reveal > 0 && reveal < .75) {
                const ring = reveal / .75;
                this.burst.alpha = 1 - ring;
                sparks.drawCircle(0, 0, 82 + 106 * ring, null, "#ffde88", 5 * (1 - ring));
                sparks.drawCircle(0, 0, 104 + 116 * ring, null, "rgba(255,236,172,0.6)", 3 * (1 - ring));
            }
        }
        for (const egg of this.eggs) {
            const age = ms - MOTION.open - egg.delay;
            const t = clamp(age / EGG_WAVE.flyMs);
            const revealed = age - EGG_WAVE.flyMs;
            egg.node.visible = age >= 0 && revealed < 0;
            egg.node.pos(center + (egg.x - center) * t,
                this.mouthY + (egg.y - this.mouthY) * t - Math.sin(Math.PI * t) * this.height * .12);
            egg.node.rotation = (egg.x - center) * t * .22;
            egg.node.scale(.55 + .45 * t, .55 + .45 * t);
            egg.card.visible = revealed >= 0;
            const pop = clamp(revealed / 200);
            egg.card.pos(egg.x, egg.y).scale(.8 + .2 * pop + Math.sin(pop * Math.PI) * .18, .8 + .2 * pop);
            egg.shell.visible = revealed >= 0 && revealed < 470;
            if (egg.shell.visible) {
                const p = revealed / 470, g = egg.shell.graphics;
                egg.shell.pos(egg.x, egg.y); egg.shell.alpha = 1 - p;
                g.clear();
                g.drawCircle(0, 0, 15 + 57 * p, null, egg.color, 4);
                for (let shard = 0; shard < 8; shard++) {
                    const angle = shard * Math.PI / 4;
                    const distance = 20 + p * 62;
                    g.drawCircle(Math.cos(angle) * distance, Math.sin(angle) * distance + p * p * 22, 4 * (1 - p), egg.color);
                }
            }
        }
        if (this.portrait) {
            this.portrait.visible = ms >= MOTION.reveal;
            this.portrait.alpha = clamp(reveal * 2.75);
            this.portrait.scale(.64 + .36 * reveal + Math.sin(reveal * Math.PI) * .16, .64 + .36 * reveal + Math.sin(reveal * Math.PI) * .16);
            this.portrait.y = cy + 33 * (1 - reveal);
        }
    }
    destroy(destroyChild = true) {
        Laya.timer.clearAll(this);
        super.destroy(destroyChild);
    }
}

export function drawHeroDraw(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    const last = s.lastCardDraw;
    const motion = p.heroDrawMotion;
    const committed = motion && last?.serial === motion.after + 1 && !ctx.game.saves.pending;
    if (committed) motion.started ??= Date.now();
    const animating = committed && motion.started !== undefined;
    const revealed = last && p.heroRevealedSerial === last.serial;
    // 结果按实际卡种调高，短屏只压缩可滚列表。固定底部按钮与开奖演出互不遮挡。
    const resultsTop = 176, resultStep = 164, footer = 94, gutter = 12;
    const resultHeight = revealed ? resultsTop + Math.max(resultStep, last.entries.length * resultStep) + footer + gutter : 385;
    const width = UI.panelWidth, height = Math.min(animating ? 748 : Math.min(840, resultHeight), available - 28);
    const box = ctx.modal(animating ? "马桶彩蛋机" : "抽卡结果", "", false, { width, height });
    const back = () => p.back ? ctx.open(p.back, true) : ctx.close();
    if (animating) {
        const finish = (skipped = false) => {
            if (ctx.current !== p || p.heroDrawMotion !== motion) return;
            p.heroRevealedSerial = last.serial;
            delete p.heroDrawMotion;
            if (skipped) ctx.heroDrawSound?.(null);
            ctx.refresh();
        };
        center(ctx, box, CARD_DRAW.name + " · " + (last.starter ? "开局首抽" : CARD_DRAW.labels[last.size]), 104, 27, C.ink, 44, true);
        const portraits: ReturnType<typeof cardDrawArt>[] = [];
        for (const entry of last.entries) {
            const portrait = cardDrawArt(s, entry.id);
            for (let i = 0, count = last.starter ? 1 : entry.count; i < count; i++) portraits.push(portrait);
        }
        box.addChild(new EggStage(ctx, width - 60, height - 275, portraits, motion.started, elapsed => {
            if (ctx.current !== p || p.heroDrawMotion !== motion) return false;
            const beat = CUE_BEATS.find(step => elapsed >= step.at);
            if (beat && beat.cue !== motion.cue) {
                motion.cue = beat.cue;
                if (elapsed - beat.at <= CUE_MAX_LAG_MS) ctx.heroDrawSound?.(beat.cue);
            }
            return true;
        }, finish)).pos(30, 154);
        if (!s.openingGuide || s.openingGuide.complete) {
            const skip = ctx.ui.centerButton(box, "跳过动画", height - 97, () => finish(true), C.green, true, 244, 70);
            skip.name = "HeroDrawSkip";
        }
        return;
    }
    ctx.ui.backButton(box, back);
    const bottom = height - footer;
    if (revealed) {
        const total = last.entries.reduce((sum, entry) => sum + entry.count, 0);
        const summary = center(ctx, box, `${last.starter ? "开局首抽" : CARD_DRAW.labels[last.size]} · 获得 ${amount(total)} 张卡`,
            108, 32, C.ink, 54, true);
        summary.name = "HeroDrawReceipt";
        const list = new ScrollList(UI.contentWidth, bottom - resultsTop - gutter, last.entries.length * resultStep,
            p.scroll, offset => p.scroll = offset);
        box.addChild(list).pos(UI.inset, resultsTop);
        list.setVirtualRows(last.entries.length, resultStep, (index, row) => {
            const reward = last.entries[index], art = cardDrawArt(s, reward.id);
            const hero = reward.id;
            const freeNavigation = !s.openingGuide || s.openingGuide.complete;
            const synthesis = heroCardId(hero) && freeNavigation && s.phase === "DAY" && !s.heroCards?.living[hero] && heroCardSpendReady(s, hero);
            const details = heroCardId(hero) && heroInfoUnlocked(s, hero) && freeNavigation;
            row.name = `CardReward:${reward.id}`;
            row.size(UI.contentWidth - UI.scrollGutter, resultStep - 10);
            ctx.art.panel(row, "panel_card", row.width, row.height);
            drawCardImage(ctx, row, art.portrait, 14, 14, 126, 126, art.headOnly);
            const textX = 158, countX = row.width - 111, textWidth = countX - textX - 14;
            ctx.ui.label(row, synthesis ? "英雄卡 · 去合成 ›" : details ? "英雄卡 · 查看资料 ›" : art.category + "卡",
                textX, 16, textWidth, 25, C.timber, true, 34);
            const name = ctx.ui.label(row, art.name, textX, 53, textWidth, 34, C.ink, true, 46);
            name.wordWrap = false; name.overflow = Laya.Text.SHRINK;
            if (reward.learned) ctx.ui.label(row, heroCardId(reward.id) ? "首次获得" : "已学会", textX, 105, textWidth, 24, C.green, true, 33);
            const count = ctx.ui.label(row, `×${amount(reward.count)}`, countX, 51, 92, 35, C.ink, true, 52);
            count.align = "center"; count.wordWrap = false; count.overflow = Laya.Text.SHRINK;
            if ((synthesis || details) && !actionHintsBlocked(ctx.game)) ctx.ui.bindClick(row, () => {
                if (ctx.current !== p || ctx.game.state !== s || actionHintsBlocked(ctx.game)) return;
                ctx.open(synthesis ? { type: "heroCommittee", heroFocus: hero, back: p }
                    : { type: "heroCommittee", id: hero, back: p }, true);
            });
        });
    } else {
        const message = ctx.game.error || "抽卡尚未完成";
        if (coinReason(message)) ctx.ui.costReason(box, message, UI.inset, (height - 54) / 2, box.width - 2 * UI.inset, 54, 30);
        else center(ctx, box, message, (height - 54) / 2, 30, C.muted, 54);
    }
    const recruit = revealed && last.starter && s.openingGuide && !s.openingGuide.complete;
    const done = ctx.ui.centerButton(box, recruit ? "去合成英雄" : revealed ? "完成" : "返回商城", bottom,
        recruit ? () => ctx.open({ type: "heroCommittee" }) : back, C.green, true, 252, 68);
    done.name = "CardDrawDone";
}
