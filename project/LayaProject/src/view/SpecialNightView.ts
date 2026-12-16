import { enemyPoint } from "../game/BattleRoad";
import { projectBattlePoint } from "./BattleProjection";
import { LIZARD_CHARGE, ENEMIES, enemyPreview, type EnemyKind } from "../config/EnemyConfig";
import { SPECIAL, SPECIAL_NIGHTS, specialPercent, type SpecialId } from "../config/SpecialNightConfig";
import type { GameState } from "../game/GameState";
import type { BattleSimulation } from "../game/BattleSimulation";
import { specialTicks } from "../game/SpecialWave";
import { survivalTicks } from "../game/SpecialBattle";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";
import type { UiWidgets } from "./UiWidgets";
import type { PanelContext } from "./panels/PanelContext";

const rim = "#392145", honey = "#ffcb55", ivory = "#fff4c0", violet = "#633879";
const sparkle = [0,-12,3,-3,10,0,3,3,0,12,-3,3,-10,0,-3,-3];
function line(ui: UiWidgets, parent: Laya.Sprite, copy: string, x: number, y: number, w: number, h: number, size: number, color: string) {
    const t = ui.label(parent, copy, x, y, w, size, color, true, h);
    t.align = "center"; t.valign = "middle"; t.wordWrap = false; t.overflow = Laya.Text.SHRINK;
    return t;
}

/** 特殊备战与开战使用相同的怪物徽章。夜包下载期间只画底座和村盾。 */
function crest(ui: UiWidgets, art: SpriteFrames, wave: NonNullable<GameState["wave"]>, ready: boolean, r: number) {
    const badge = new Laya.Sprite(), g = badge.graphics;
    const id = wave.special!.id;
    g.drawCircle(0, 4, r, rim);
    g.drawCircle(0, 0, r, honey, rim, 4);
    g.drawCircle(0, 0, r - 7, "#ffda89", ivory, 3);
    g.drawCircle(0, 0, r - 12, "#d88647", "#ad5c40", 2);
    for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        g.drawPoly(0, 0, [0,0,(r-13)*Math.cos(a),(r-13)*Math.sin(a),(r-13)*Math.cos(a+.23),(r-13)*Math.sin(a+.23)], "#f4ac59");
    }
    const kinds: EnemyKind[] = id === "TWINS" ? wave.entries.filter(e => ENEMIES[e.kind].boss).map(e => e.kind) :
        [id === "BOWLING" ? "enemy_boar" : wave.entries[0].kind];
    if (!ready) ui.image(badge, "icon_night_shield", -r*.66, -r*.66, r*1.32);
    else for (let i=0; i<kinds.length; i++) {
        const frame = art.frameId(enemyPreview(kinds[i], true).art + "_walk", 0, false);
        const size = r * (kinds.length > 1 ? 1.19 : 1.66);
        ui.image(badge, frame, (kinds.length > 1 ? (i-.5)*r : 0) - size/2, -size/2, size);
    }
    if (id === "RICH" && ready) ui.image(badge,"icon_coin", r*.2, r*.12, r*.72);
    return badge;
}

export function specialPreview(ui: UiWidgets, parent: Laya.Sprite, center: number) {
    const chip = parent.addChild(new Laya.Sprite()).pos(center - 103, -39);
    chip.mouseEnabled = false; chip.name = "SpecialNightForecast";
    chip.graphics.drawRoundRect(0, 3, 206, 43, 19,19,19,19, rim);
    chip.graphics.drawRoundRect(0, 0, 206, 43, 19,19,19,19, violet, honey, 3);
    chip.graphics.drawPoly(103, 42, [-11,-1,0,10,11,-1], honey);
    for (const x of [19,187]) chip.graphics.drawPoly(x, 21, sparkle, honey);
    line(ui, chip, "今晚有点怪", 28,0,150,42,27,ivory);
}

export const specialCardHeight = 284;
export function drawSpecialCard(ctx: PanelContext, parent: Laya.Sprite, s: GameState, width: number, builtTowers: number) {
    const wave = s.wave!, id = wave.special!.id, data = SPECIAL_NIGHTS[id], ui = ctx.ui;
    const card = parent.addChild(new Laya.Sprite());
    card.name = "SpecialNightCard"; card.mouseEnabled = false;
    const g = card.graphics;
    g.drawRoundRect(3,3,width-6, specialCardHeight-6,26,26,26,26, rim, "#ac704a", 4);
    g.drawRoundRect(7,7,width-14, specialCardHeight-16,23,23,23,23, violet, honey, 3);
    g.drawRoundRect(12,12,width-24,139,20,20,20,20, "#4b2b62");
    for (const x of [24,width-24]) g.drawPoly(x, 24, sparkle, honey);
    card.addChild(crest(ui, ctx.art, wave, ctx.resources.ready("night"), 62)).pos(86,86);
    const w = width-178;
    line(ui,card,`第 ${s.day} 波  ·  今晚有点怪`,151,17,w,36,25,"#f7d7ff");
    const title = line(ui,card,data.name,151,49,w,56,41,ivory);
    title.stroke = 4; title.strokeColor = rim;
    const pay = id === "RICH" ? "钱袋最高" : "守住追加";
    line(ui,card,`${pay} +${specialPercent(id)}%`,151,106,w,36,26,honey);
    line(ui,card,data.brief,14,155,width-28,40,30,"#fffaf3");
    line(ui,card,data.tip,14,194,width-28,34,24,ivory);
    g.drawLine(28,234,width-28,234,"#aa73ae",2);
    line(ui,card,`${id === "SPLIT" || id === "GIANT" ? "首批来敌" : "预计来敌"} ${wave.entries.length}   ·   已建炮塔 ${builtTowers} 座`, 14,236,width-28,36,23,"#ffdefa");
}

export function specialStatus(b: BattleSimulation): string {
    const sp = b.special!, tick = b.tick, second = specialTicks(1);
    const count = b.enemies.length + b.pendingCount;
    switch (sp.id) {
        case "HOLD": return `${sp.rushing ? "全军冲锋" : "坚守城门"} · ${Math.ceil((survivalTicks-tick)/second)}秒`;
        case "RACE": return sp.nextStart !== undefined ? `下组起跑 · ${Math.max(1, Math.ceil((sp.nextStart-tick)/second))}秒` : "冠军队 · 最后冲刺";
        case "LIGHTS": return `${sp.red ? "红灯 停" : "绿灯 跑"} · ${Math.ceil(sp.lightLeft/second)}秒`;
        case "BOWLING": return sp.fullAt !== undefined && tick - sp.fullAt < second ? "全中！" : `已撞翻 ${sp.hits} 只`;
        case "SPLIT": return `分裂中 · 在场 ${b.enemies.length}`;
        case "GIANT": {
            const boss = b.enemies.find(e => e.giant);
            return boss ? `${boss.raging ? "暴走" : "巨怪"} · ${Math.ceil(100*boss.hp/boss.maxHp)}%` : `剩余 ${count} 只`;
        }
        case "RICH": return `钱袋已收 +${sp.coins} 尔币`;
        case "TOUR": return sp.tourGuide ? "红旗导游 · 护送中" : `旅游团 · 剩余 ${count} 只`;
        case "MIGRATION": return `大迁徙 · 剩余 ${count} 只`;
        case "TWINS": return `双王 · 场上 ${b.enemies.filter(e => ENEMIES[e.kind].boss).length} 位`;
    }
}

/** 开场牌随 GameSession 的前台计时，逐字弹入、停留、整幅上提淡出。没有独立定时器。 */
export class SpecialAnnouncement {
    readonly node = new Laya.Sprite();
    private battle?: BattleSimulation;
    private plate: Laya.Sprite;
    private seal: Laya.Sprite;
    private shade: Laya.Sprite;
    private letters: Laya.Sprite[] = [];
    private sparks: Laya.Sprite[] = [];
    constructor(private ui: UiWidgets, private art: SpriteFrames) {
        this.node.name = "SpecialNightAnnouncement"; this.node.visible = false;
        this.node.mouseEnabled = true; this.node.stackingRoot = true;
    }
    update(b: BattleSimulation | null, left: number, layout: GameLayout) {
        if (!b?.special || left <= 0) {
            if (this.battle) {
                this.node.visible = false; this.node.destroyChildren(); this.battle = undefined;
                this.letters.length = this.sparks.length = 0;
            }
            return;
        }
        if (this.battle !== b) {
            this.node.destroyChildren(); this.letters.length = this.sparks.length = 0;
            this.battle = b; this.draw(b.special.id, b);
        }
        this.node.visible = true; this.node.size(720, layout.height);
        this.shade.scaleY = layout.height;
        const age = SPECIAL.intro - left;
        const show = Math.min(1, age/.28), exit = 1 - Math.min(1,left/.28);
        const ease = 1 - (1-show)**3;
        this.shade.alpha = (1 - exit) * (.28 + .28 * ease);
        this.plate.pos(360, (layout.safeTop + layout.footerTop)/2 + 34 + 85*(1-ease) - 74*exit*exit);
        this.plate.alpha = Math.min(1,show*2)*(1-exit*exit);
        const scale = .64 + .36*ease + .075*Math.sin(show*Math.PI) - .09*exit;
        this.plate.scale(scale,scale);
        this.seal.y = -164 - 12*Math.sin(show*Math.PI) - 4*Math.sin(age*6);
        this.seal.rotation = -18*(1-ease)+3*Math.sin(age*5);
        this.letters.forEach((letter,i) => {
            const t = Math.max(0,Math.min(1,(age-.08-i*.045)/.22));
            const zoom = .5 + .5*t + .19*Math.sin(t*Math.PI);
            letter.scale(zoom,zoom); letter.alpha = Math.min(1,t*2);
        });
        this.sparks.forEach((spark,i) => {
            const t = (age*1.2+i*.37)%1, a = i*Math.PI*2/this.sparks.length;
            spark.pos(Math.cos(a)*(252+t*91),Math.sin(a)*(130+t*81)-48);
            spark.rotation = t*100; spark.alpha = Math.sin(t*Math.PI);
        });
    }
    private draw(id: SpecialId, b: BattleSimulation) {
        const ui = this.ui, spec = SPECIAL_NIGHTS[id];
        this.shade = this.node.addChild(new Laya.Sprite());
        this.shade.graphics.drawRect(0,0,720,1,"#190f30");
        this.plate = this.node.addChild(new Laya.Sprite());
        const p = this.plate, g=p.graphics;
        for (const sign of [-1,1]) {
            const tail = p.addChild(new Laya.Sprite());
            tail.scaleX=sign;
            tail.graphics.drawPoly(0,0,[214,-60,343,-91,316,-22,349,32,225,57], "#8e478d", rim,6);
            tail.graphics.drawPoly(0,0,[257,-42,333,-78,309,-28,269,-8], "#c76497");
            tail.graphics.drawPoly(0,0,[260,-12,309,-28,327,15,248,29], "#713778");
        }
        g.drawCircle(0,-110,145,"#523065",rim,7);
        g.drawCircle(0,-110,137,"#9856a0",honey,4);
        this.seal = p.addChild(crest(ui,this.art,b.base.wave!,true,89));
        const ribbon = p.addChild(new Laya.Sprite()), art = ribbon.graphics;
        const shape = [-290,-57,-206,-82,0,-97,206,-82,290,-57,273,60,0,40,-273,60];
        art.drawPoly(0,6,shape,rim,rim,13);
        art.drawPoly(0,0,shape,violet,honey,6);
        art.drawPoly(0,0,[-280,-50,-202,-74,0,-89,202,-74,280,-50,274,-24,0,-47,-274,-24],"#8b4e9a");
        for (const x of [-244,244]) art.drawPoly(x,-4,sparkle,ivory);
        Array.from("特殊来袭").forEach((glyph,i) => {
            const letter = p.addChild(new Laya.Sprite());
            letter.pos((i-1.5)*104, -14+(i-1.5)**2*7);
            letter.rotation = (i-1.5)*6;
            for (const [dy,ink,outline,stroke] of [[7,"#e4823f",rim,15],[1,"#ffbf49",rim,11],[-4,"#fff3ab","#fead3a",3]] as const) {
                const t = line(ui,letter,glyph,-76,-73+dy,152,146,103,ink);
                t.stroke=stroke; t.strokeColor=outline; t.italic = true;
            }
            this.letters.push(letter);
        });
        art.drawRoundRect(-250,48,500,73,30,30,30,30,rim,honey,4);
        line(ui,p,spec.name,-236,51,472,66,43,ivory);
        const call = line(ui,p,spec.quote,-326,135,652,55,30,"#fff8df");
        call.stroke = 6; call.strokeColor = rim;
        for (let i=0;i<16;i++) {
            const spark = p.addChild(new Laya.Sprite());
            spark.graphics.drawPoly(0,0,sparkle,i%2?ivory:honey);
            this.sparks.push(spark);
        }
    }
}

/** 只绘制当前场次的预警和反馈，不接收触摸。场景标记跟随同一套道路投影。 */
export class SpecialFieldSigns {
    readonly node = new Laya.Sprite();
    private label?: Laya.Text;
    private coins: Laya.Sprite[] = [];
    private twinWave?: GameState["wave"];
    private twins: { kind: EnemyKind; tick: number; name: Laya.Text }[] = [];
    constructor(private ui: UiWidgets) {
        this.node.name = "SpecialFieldSigns";
        this.node.visible = false; this.node.mouseEnabled = false;
    }
    update(b: BattleSimulation | null, layout: GameLayout, intro: boolean, retreat: boolean) {
        const sp = b?.special;
        const visible = !!b && !!sp && !intro && (!b.outcome || retreat);
        if (!visible) { this.node.visible = false; return; }
        this.node.visible = true;
        const g = this.node.graphics;
        g.clear();
        const second = specialTicks(1);
        let label = "", color = violet;
        if (sp.id === "RACE" && sp.nextStart !== undefined && sp.nextStart-b.tick <= specialTicks(SPECIAL.race.lead))
            label = (sp.nextStart === sp.lastStart ? "冠军队 " : "预备 ") + Math.max(1, Math.ceil((sp.nextStart-b.tick)/second));
        if (sp.id === "LIGHTS") {
            label = (sp.red ? "停！ " : "跑！ ") + Math.max(1,Math.ceil(sp.lightLeft/second));
            color = sp.red ? "#b03738" : "#237743";
        }
        if (sp.id === "HOLD" && (sp.rushing || retreat)) label = retreat ? "援军到！撤退！" : "全军冲锋！";
        if (sp.id === "BOWLING") {
            if (sp.fullAt !== undefined && b.tick-sp.fullAt < second) label = "全中！";
            for (const e of b.enemies) {
                const charge = e.lizardCharge;
                if (!charge || charge === "spent" || charge.dash <= b.tick) continue;
                const start = projectBattlePoint(layout, enemyPoint(e));
                const end = projectBattlePoint(layout, enemyPoint({ ...e, progress: Math.min(b.road.length, e.progress +
                    e.speed * b.normalPace * SPECIAL.bowling.dash * LIZARD_CHARGE.dashSpeedScale) }));
                for (let i=0; i<8; i++) {
                    const x = start.x+(end.x-start.x)*i/8, y = start.y+(end.y-start.y)*i/8;
                    g.drawLine(x,y,x+(end.x-start.x)*.072,y+(end.y-start.y)*.072,"#ffebc8",8);
                    g.drawLine(x,y,x+(end.x-start.x)*.072,y+(end.y-start.y)*.072,"#ea3835",5);
                }
                g.drawPoly(end.x,end.y,[-13,-4,13,-4,0,12],"#ea3835","#ffebc8",2);
            }
        }
        const wave = sp.id === "TWINS" ? b.base.wave : undefined;
        if (this.twinWave !== wave) {
            for (const slot of this.twins) slot.name.destroy();
            this.twins.length = 0;
            this.twinWave = wave;
            // 按排好的出场顺序固定左右位置。先登场的首领离开后，另一位的血条留在原位。
            if (wave) for (const { kind, tick } of wave.entries) if (ENEMIES[kind].boss) {
                const name = line(this.ui, this.node, "", 0, 0, 154, 33, 23, ivory);
                name.stroke = 4; name.strokeColor = rim;
                this.twins.push({ kind, tick, name });
            }
        }
        for (let i = 0; i < this.twins.length; i++) {
            const { kind, tick, name } = this.twins[i], boss = b.enemies.find(e => e.kind === kind);
            const x = 200 + i*166, y = layout.resourcesY;
            name.pos(x,y);
            name.text = ENEMIES[kind].name + (boss ? "" : b.tick <= tick ? " · 待战" : " · 退场");
            g.drawRoundRect(x,y+33,154,20,9,9,9,9,rim,ivory,2);
            if (boss) g.drawRoundRect(x+3,y+36,148*boss.hp/boss.maxHp,14,5,5,5,5,i === 0 ? "#ff9272" : honey);
        }
        if (sp.id === "GIANT") {
            const giant = b.enemies.find(e => e.giant);
            if (giant) {
                const x = 201, y = layout.resourcesY - 10, w = 318;
                g.drawRoundRect(x,y,w,22,10,10,10,10,rim,ivory,2);
                g.drawRoundRect(x+3,y+3,(w-6)*giant.hp/giant.maxHp,16,5,5,5,5,giant.raging ? "#ff4132" : "#ff9272");
                for (const at of SPECIAL.giant.thresholds) g.drawLine(x+w*at,y+2,x+w*at,y+20,ivory,2);
            }
        }
        if (label) {
            const t = this.label ??= line(this.ui,this.node,"",0,0,235,47,29,ivory);
            t.visible = true; t.text = label; t.pos(242,layout.resourcesY);
            g.drawRoundRect(242,layout.resourcesY,235,47,22,22,22,22,color,honey,3);
        } else if (this.label) this.label.visible = false;
        let j = 0;
        for (let i=sp.coinBursts.length-1; i>=0; i--) {
            const burst = sp.coinBursts[i], t = (b.tick-burst.tick)/second;
            if (t >= 1) break;
            const pt = projectBattlePoint(layout, burst);
            const coin = this.coins[j++];
            const icon = coin ?? this.ui.image(this.node, "icon_coin",0,0,34);
            if (!coin) { this.coins[j-1] = icon; icon.pivot(17,17); }
            icon.visible = true;
            icon.pos(pt.x+(360-pt.x)*t*t, pt.y+(layout.footerTop-pt.y)*t*t-110*Math.sin(t*Math.PI));
            icon.alpha = Math.min(1,(1-t)*4);
        }
        for (; j<this.coins.length; j++) this.coins[j].visible = false;
    }
}
