import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { ERBAI } from "../config/ErbaiHeroConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { ErbaiHit } from "../game/ErbaiSortie";
import type { RoadPoint } from "../game/BattleRoad";
import { appearanceSeed } from "../game/EnemySeed";
import type { GameLayout } from "./GameLayout";
import { applyHeroFrame, heroBodyAppearance, heroGateOpacity } from "./HeroWorldAppearance";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";
import { LAYOUT } from "./config/HudConfig";

/** 白天沿中央南侧空地巡村。箭头用头顶基线定位，避开挥棒时变化的外接框。 */
const STROLL = [{ x: 391, y: 974 }, { x: 351, y: 949 }, { x: 404, y: 905 }] as const;
const MARK_HEIGHT = WORLD_ART.heroStandingHeight + WORLD_ART.erbaiMarks.lift;
// 接触格只在画面上短暂锁定，下一棒仍按模拟的真实节拍运行。
const CONTACT = { live: .05, settle: .14 };
/** 已确认的纯表现抽签。40 桶中 12 桶触发，轮分给四句各 3 桶，独立于重棒抽签。 */
const QUIP = { domain: 0x51455242, buckets: 40, winning: 12,
    // 现行战斗表现时钟为实际时间的 0.8 倍，.68 表现秒约为 .85 常速实秒。
    seconds: .68, pop: .06, settle: .10, fade: .21, edge: 9, fontSize: 39,
    // 头顶箭头固定在 MARK_HEIGHT，留出它的 11 像素半高、描边及间距。
    markerClearance: 17,
    words: [
        { text: "卡哇伊！", color: "#ff9cbc", edge: "#592343", tilt: 7 },
        { text: "伊古伊古！", color: "#ffe07a", edge: "#65331f", tilt: -5 },
        { text: "呀咩爹！", color: "#d0b3ff", edge: "#492a74", tilt: 5 },
        { text: "咕噜噶冷！", color: "#9ae4eb", edge: "#224b64", tilt: -5 },
    ]
} as const;

export class ErbaiVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly walk: WalkAnimation;
    private readonly shadow = new Laya.Sprite();
    private readonly up = new Laya.Sprite();
    private readonly down = new Laya.Sprite();
    private readonly quipNode = new Laya.Sprite();
    private readonly quipOutline = new Laya.Text();
    private readonly quipFace = new Laya.Text();
    private battle: BattleSimulation | null = null;
    private contact: { event: ErbaiHit; at: number } | null = null;
    private quip: { at: RoadPoint; time: number; tilt: number } | null = null;
    private lastQuipSwing = 0;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.body.name = ERBAI.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:erbai";
        this.up.name = "ErbaiAudienceUp";
        this.down.name = "ErbaiAudienceDown";
        this.quipNode.name = "ErbaiAttackQuip";
        this.up.graphics.drawPoly(0, 0, [0, -11, 11, 0, 5, 0, 5, 9, -5, 9, -5, 0, -11, 0], "#8ed256", "#304926", 2.4);
        this.down.graphics.drawPoly(0, 0, [0, 11, 11, 0, 5, 0, 5, -9, -5, -9, -5, 0, -11, 0], "#f48673", "#62312e", 2.4);
        for (const node of [this.up, this.down]) {
            node.visible = node.mouseEnabled = false;
            this.body.addChild(node);
        }
        for (const text of [this.quipOutline, this.quipFace]) {
            text.fontSize = QUIP.fontSize;
            text.bold = true;
            text.mouseEnabled = false;
            this.quipNode.addChild(text);
        }
        this.quipOutline.stroke = 7;
        this.quipFace.stroke = 1.5;
        this.quipFace.strokeColor = "#fff3d7";
        for (const node of [this.shadow, this.body, this.quipNode]) {
            node.mouseEnabled = node.visible = false;
            world.addChild(node);
        }
    }

    get hasImpact() { return this.contact !== null; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[],
        time = 0, day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.walk.reset();
            this.contact = null;
            this.quip = null;
            this.lastQuipSwing = 0;
        }
        if (this.contact && time - this.contact.at >= CONTACT.settle) this.contact = null;
        for (const event of events) if (event.type === "erbaiHit" && event.hurt.length)
            this.contact = { event, at: time };
        this.quipNode.visible = false;
        if (this.quip && time - this.quip.time >= QUIP.seconds) this.quip = null;
        if (battle) for (const event of events) {
            if (event.type !== "erbaiSwing" || event.sequence <= this.lastQuipSwing) continue;
            this.lastQuipSwing = event.sequence;
            const { day, rng } = battle.base;
            const roll = appearanceSeed(QUIP.domain, rng.world, day, event.tick, event.sequence) % QUIP.buckets;
            if (roll >= QUIP.winning) continue;
            const word = QUIP.words[roll % QUIP.words.length];
            this.quip = { at: event.at, time, tilt: word.tilt };
            this.quipOutline.text = this.quipFace.text = word.text;
            this.quipOutline.color = this.quipOutline.strokeColor = word.edge;
            this.quipFace.color = word.color;
            const halfWidth = this.quipFace.textWidth / 2, halfHeight = this.quipFace.textHeight / 2;
            this.quipFace.pos(-halfWidth, -halfHeight);
            this.quipOutline.pos(-halfWidth, -halfHeight + 3);
            const edge = halfWidth + 9, g = this.quipNode.graphics;
            g.clear();
            for (const sign of [-1, 1]) g.drawLine(sign * edge, 4, sign * (edge + 9), 0, word.color, 2.6);
        }
        const hero = battle?.heroReady(ERBAI.actorId) ? battle.erbai : null;
        const active = hero && hero.phase !== "resting" && this.art.ready("night") && (!battle?.outcome || this.contact) ? hero : null;
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, active?.position);
        this.body.visible = this.shadow.visible = (day || !!active) && this.art.ready("village") && gateOpacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        const fighting = this.body.visible && !!active && !battle?.outcome && !battle?.scheduler?.resting(ERBAI.actorId);
        this.up.visible = fighting && active.audience.difference > 0;
        this.down.visible = fighting && active.audience.difference < 0;
        if (!this.body.visible) {
            this.walk.reset();
            return gateOpacity > 0 ? this.placeQuip(layout, time) : [];
        }
        const width = this.art.widthForVisibleHeight(ERBAI.spritePrefix + "_down_idle", WORLD_ART.heroStandingHeight);
        const contact = active && this.contact && (battle?.outcome || time - this.contact.at < CONTACT.live) ? this.contact.event : undefined;
        const direction = contact?.direction ?? active?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = ERBAI.spritePrefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const position = contact?.at ?? active?.position;
        const at = position ? projectBattlePoint(layout, position) : this.stroll.position(layout);
        const { size } = heroBodyAppearance(layout, at.y, position);
        const walking = active ? !contact && active.motion === "walk" : this.stroll.walking;
        const walkFrame = this.walk.frameAt(ERBAI.actorId, { ...at, direction, walking }, root + "_walk", width, layout, time);
        const attack = active && (contact || active.motion === "attack");
        const frame = attack ? this.art.frameId(root + "_attack", contact ? ERBAI.contactSeconds : active.motionSeconds) : walkFrame;
        applyHeroFrame(this.art, this.body, frame, width, size, mirror);
        this.body.pos(at.x, at.y);
        // 涨跌箭头随人物镜像，抵消横向缩放后始终在空投图标右边。
        const paired = (this.up.visible || this.down.visible) && battle?.airdrop?.active(battle.tick);
        const markX = this.body.pivotX + (paired ? WORLD_ART.erbaiMarks.halfGap / this.body.scaleX : 0);
        for (const mark of [this.up, this.down]) mark.pos(markX, this.body.pivotY - MARK_HEIGHT);
        drawHeroGroundShadow(this.shadow, this.art, frame, at, width * size, mirror);
        if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        return [
            { id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
            { id: this.body.name, node: this.body, y: at.y },
            ...this.placeQuip(layout, time, active && position ? position : undefined),
        ];
    }

    private placeQuip(layout: GameLayout, time: number, current?: RoadPoint): WorldItem[] {
        if (!this.quip) return [];
        const age = Math.max(0, time - this.quip.time), t = age / QUIP.seconds;
        const point = current ?? this.quip.at;
        const at = projectBattlePoint(layout, point), scale = battleActorScale(layout, point.y);
        const pop = 1 - (1 - Math.min(1, age / QUIP.pop)) ** 2;
        const settle = Math.max(0, Math.min(1, (age - QUIP.pop) / QUIP.settle));
        const size = (.73 + .37 * pop - .10 * settle) * scale;
        const angle = this.quip.tilt * (1 - .24 * t);
        const lean = Math.abs(Math.sin(angle * Math.PI / 180));
        const extraWidth = 20, halfWidth = (this.quipFace.textWidth / 2 + extraWidth + lean * this.quipFace.textHeight / 2) * size;
        const halfHeight = (this.quipFace.textHeight / 2 + lean * (this.quipFace.textWidth / 2 + extraWidth)) * size;
        const x = Math.max(QUIP.edge + halfWidth, Math.min(LAYOUT.width - QUIP.edge - halfWidth, at.x));
        const { size: bodyScale } = heroBodyAppearance(layout, at.y, point);
        const y = Math.max(layout.mapTop + QUIP.edge + halfHeight,
            at.y - MARK_HEIGHT * bodyScale - QUIP.markerClearance - halfHeight - 26 * t * scale);
        this.quipNode.rotation = angle;
        this.quipNode.scale(size, size);
        this.quipNode.alpha = Math.min(1, age / .036, (QUIP.seconds - age) / QUIP.fade);
        this.quipNode.visible = true;
        this.quipNode.pos(x, y);
        return [{ id: this.quipNode.name, node: this.quipNode, y: Infinity }];
    }
}
