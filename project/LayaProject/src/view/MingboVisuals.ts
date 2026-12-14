import { MINGBO, MINGBO_CONTACT_STEPS } from "../config/MingboHeroConfig";
import { NIGHT_PACE, RULE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import { heroBodyAppearance, heroGateOpacity } from "./HeroWorldAppearance";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import type { UiWidgets } from "./UiWidgets";
import { WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

// 白天沿村委会以南巡走，沿用村庄避障和其他英雄的步频。
const STROLL = [{ x: 326, y: 1002 }, { x: 282, y: 1035 }, { x: 313, y: 1070 }] as const;
// 提示显示暂记金额，实际扣款以结算时余额为准。时长按未暂停的画面时钟换算。
const NOTICE_SECONDS = .85 * NIGHT_PACE.presentationRate;
/** 浮字的逻辑像素尺寸只影响表现，中心跟随命中坐标。 */
const NOTICE = { width: 270, height: 38, font: 22 } as const;
const strike = MINGBO.strike;

export class MingboVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly shadow = new Laya.Sprite();
    private readonly notice = new Laya.Sprite();
    private noticeCoins: number | undefined;
    private readonly walk: WalkAnimation;
    private battle: BattleSimulation | null = null;
    private impact: { event: Extract<CombatFeedback, { type: "mingboHit" }>; time: number } | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames, private readonly ui: UiWidgets) {
        // 取实际投影足点的路程，守夜加速时不沿用白天固定周期而拖着承重鞋滑行。
        this.walk = new WalkAnimation(art);
        this.body.name = MINGBO.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:mingbo";
        this.shadow.graphics.drawEllipse(0, 1, 16, 5, "rgba(48,29,31,.38)", null, 0);
        this.notice.name = "MingboCoinNotice";
        this.notice.size(NOTICE.width, NOTICE.height);
        for (const node of [this.shadow, this.body, this.notice]) {
            node.mouseEnabled = node.visible = false;
            world.addChild(node);
        }
    }

    get hasImpact() { return this.impact !== null; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[],
        time = 0, day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.walk.reset();
            this.impact = null;
        }
        if (this.impact && time - this.impact.time >= NOTICE_SECONDS) this.impact = null;
        for (const event of events) if (event.type === "mingboHit") this.impact = { event, time };
        const hero = battle?.heroReady(MINGBO.actorId) ? battle.mingbo : null;
        const frozenStep = battle?.outcome && this.impact?.event.tick === battle.tick
            ? MINGBO_CONTACT_STEPS + (time - this.impact.time) * battle.normalPace / (RULE.step * NIGHT_PACE.presentationRate)
            : strike.poseSteps;
        const contact = frozenStep < strike.poseSteps ? this.impact!.event : null;
        const active = hero && this.art.ready("night") && (!battle?.outcome || !!contact) ? hero : null;
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, active?.position);
        this.body.visible = this.shadow.visible = (day || !!active) && this.art.ready("village") && gateOpacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        this.notice.visible = false;
        const depth: WorldItem[] = [];
        if (this.body.visible) {
            const direction = contact?.direction ?? active?.direction ?? this.stroll.direction;
            const mirror = direction === "LEFT";
            const root = `${MINGBO.spritePrefix}_${mirror ? "right" : direction.toLowerCase()}`;
            const position = contact?.at ?? active?.position;
            const at = position ? projectBattlePoint(layout, position) : this.stroll.position(layout);
            const { frameScale: scale, multiplier, size } = heroBodyAppearance(layout, at.y, position);
            const width = this.art.widthForVisibleHeight(`${MINGBO.spritePrefix}_down_idle`, WORLD_ART.heroStandingHeight) * scale;
            const walking = active ? !contact && active.motion === "walk" : this.stroll.walking;
            const walkFrame = this.walk.frameAt(MINGBO.actorId, { ...at, direction, walking }, root + "_walk", width, layout, time);
            let frame = walkFrame;
            if (active && (contact || active.motion === "attack")) {
                const step = contact ? frozenStep : active.motionStep;
                const index = strike.frameStartSteps.reduce<number>((current, start, i) => step >= start ? i : current, 0);
                frame = this.art.animation(root + "_attack").frameIds[index];
            }
            this.art.applyFrame(this.body, frame, width);
            this.body.scaleX = mirror ? -multiplier : multiplier;
            this.body.scaleY = multiplier;
            this.body.pos(at.x, at.y);
            this.shadow.scale(size, size);
            drawHeroGroundShadow(this.shadow, this.art, frame, at, width * multiplier, mirror);
            if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
            depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
                { id: this.body.name, node: this.body, y: at.y });
        } else this.walk.reset();
        const coins = this.impact?.event.coins;
        if (this.impact && coins !== undefined) {
            const { x, y } = projectBattlePoint(layout, this.impact.event.at);
            const t = (time - this.impact.time) / NOTICE_SECONDS;
            if (this.noticeCoins !== coins) {
                this.noticeCoins = coins;
                this.notice.destroyChildren();
                const copy = coins > 0 ? `待结算 ＋${coins}` : `待结算 最多扣 ${-coins}`;
                const icon = this.ui.iconValue(this.notice, "icon_coin", copy, 0, 0, NOTICE.width, NOTICE.height,
                    coins > 0 ? "#ffdd7e" : "#ffb2a1", NOTICE.font);
                const text = icon.parent.getChildByName("readoutText") as Laya.Text;
                text.stroke = 4;
                text.strokeColor = "#43282a";
            }
            const { multiplier } = heroBodyAppearance(layout, y, this.impact.event.at);
            this.notice.pos(x - NOTICE.width / 2, y - 96 * multiplier - 24 * t);
            this.notice.alpha = Math.min(1, (1 - t) * 3);
            this.notice.visible = true;
            depth.push({ id: this.notice.name, node: this.notice, y: Infinity });
        }
        return depth;
    }
}
