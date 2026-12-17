import { REWIND } from "../config/ShopConfig";
import type { BattleSimulation } from "../game/BattleSimulation";
import type { GameLayout } from "./GameLayout";
import { LAYOUT } from "./config/HudConfig";
import type { SpriteFrames } from "./SpriteFrames";
import type { UiWidgets } from "./UiWidgets";

/** 倒带的三层原稿与转轴见 production/rewind/recipe.cjs。全部位置从战斗步推导，暂停和重排不重播。 */
export class RewindVisuals {
    readonly node = new Laya.Sprite();
    private readonly ribbon = this.node.addChild(new Laya.Sprite());
    private readonly deck = this.node.addChild(new Laya.Sprite());
    private readonly pen = this.deck.addChild(new Laya.Sprite());
    private readonly wheels: Laya.Sprite[] = [];
    private readonly banner = this.node.addChild(new Laya.Sprite());
    constructor(private art: SpriteFrames, ui: UiWidgets) {
        this.node.name = "RewindTape";
        this.node.visible = this.node.mouseEnabled = false;
        for (const x of [64, 176]) {
            const wheel = this.deck.addChildAt(new Laya.Sprite(), 0);
            wheel.pos(x, 82);
            wheel.graphics.drawCircle(0, 0, 19, "#fff6c2");
            wheel.graphics.drawCircle(0, 0, 14, "#391a1d");
            for (let j = 0; j < 6; j++) {
                const a = j * Math.PI / 3;
                wheel.graphics.drawCircle(13 * Math.cos(a), 13 * Math.sin(a), 3, "#fff6c2");
            }
            this.wheels.push(wheel);
        }
        const g = this.banner.graphics;
        g.drawPoly(0,0,[-141,0,-126,-23,126,-23,141,0,126,23,-126,23], "#64321c", "#ffb13d", 4);
        for (const side of [-1, 1]) for (const x of [99, 114])
            g.drawPoly(side * x, 0, [7,-10,-6,0,7,10], "#ffdc5c");
        const title = ui.label(this.banner, "龙龙倒带了！", -92, -22, 184, 29, "#fff2bf", true, 44);
        title.align = "center";
    }

    update(battle: BattleSimulation | null, layout: GameLayout) {
        const phase = battle?.rewindPhase;
        if (!phase || battle.outcome || !this.art.ready("night")) {
            if (this.node.visible) {
                this.deck.texture = this.pen.texture = null;
                this.ribbon.graphics.clear();
                this.node.visible = false;
            }
            return;
        }
        this.node.visible = true;
        const age = battle.rewindAge;
        const enter = Math.min(1, age / REWIND.windup);
        const t = Math.max(0, Math.min(1, (age - REWIND.windup) / REWIND.reverse));
        const exit = Math.max(0, (age - REWIND.windup - REWIND.reverse) / REWIND.release);
        // 让出免费空投正下方的点击区与空投横幅。
        const aside = battle.airdrop?.busy(battle.tick);
        const zoom = (.35 + .65 * enter + .28 * Math.sin(Math.PI * enter)) * (1 - exit * exit) * (aside ? .74 : 1);
        this.node.pos(aside ? LAYOUT.width - 128 : LAYOUT.width / 2,
            Math.max(layout.rightControlsY, layout.statusY) + (aside ? 178 : 105) - 32 * (1 - enter));
        this.node.scale(zoom, zoom);
        this.node.alpha = Math.min(1, enter * 3, (1 - exit) * 2);
        this.banner.y = -70;
        this.art.applyFrame(this.deck, "fx_rewind_deck", 240);
        this.deck.pivot(120, 84).pos(0, 5).scale(.60, .60);
        this.deck.rotation = -5 + Math.sin(t * Math.PI * 14) * 3;
        this.art.applyFrame(this.pen, "fx_rewind_pencil", 32);
        this.pen.pivot(16,124).pos(176 + (1 - enter) * 54 + exit * 188, 82 - (1 - enter) * 100 - 130 * Math.sin(exit * 2.7));
        this.pen.rotation = 32 - 2160 * t - 160 * exit;
        this.wheels[0].rotation = -1620 * t;
        this.wheels[1].rotation = -2160 * t;

        const g = this.ribbon.graphics;
        g.clear();
        const width = Math.min(1, t * 7, (1 - t) * 6);
        if (width > 0) for (const side of [-1, 1]) {
            const points: number[] = [];
            for (let i = 0; i <= 18; i++) {
                const p = i / 18, a = p * Math.PI * 3 - t * 22;
                points.push(side * (55 + p * 102 * width + 12 * Math.sin(a) * width),
                    16 + Math.cos(a) * 19 * width + p * 10);
            }
            g.drawLines(0, 0, points, "#451a1a", 8);
            g.drawLines(0, -1, points, "#ae6336", 3);
        }
    }
}
