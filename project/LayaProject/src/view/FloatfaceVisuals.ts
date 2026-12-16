import { projectHeroPoint } from "./HeroWorldAppearance";
import { FLOATFACE_BOSS } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import type { BattleSimulation, Enemy } from "../game/BattleSimulation";
import type { FloatfaceShift } from "../game/FloatfaceShift";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import type { EnemyActionPose } from "./EnemyVisuals";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";
import type { WorldItem } from "./WorldInteraction";

const CAST = ["rest", "target", "windup", "release", "recoil", "settle"] as const;
/** 使用确认稿在战场等比缩放的母画布宽度，头顶菱标按屏幕尺寸保持清晰。 */
const ART = { effectWidth: 130, badge: 39, badgeGap: 7, appearBlend: .49 } as const;
const frameIndex = (ends: readonly number[], age: number) => Math.max(0, ends.findIndex(end => age < end));

export function floatfaceActionPose(art: SpriteFrames, enemy: Enemy, tick: number, battle: BattleSimulation,
    effect: FloatfaceShift): EnemyActionPose | undefined {
    if (!enemy.floatface) return;
    const age = enemy.floatface.elapsed;
    const kind = FLOATFACE_BOSS.art;
    return { art: kind, body: age === undefined
        ? art.frameId(kind + "_walk", Math.max(0, tick - enemy.born) * RULE.step / battle.normalPace)
        : "floatface_cast_" + CAST[frameIndex(effect.poseEnds, Math.max(0, age - 1))] };
}

/** 场景贴地特效与头顶菱标各自定位，独立攻击、召唤物和图腾仍用各自的画面节点。 */
export class FloatfaceVisuals {
    private readonly portal = new Laya.Sprite();
    private readonly marker = new Laya.Sprite();
    private readonly bounds = new Laya.Rectangle();
    private readonly point = new Laya.Point();
    private readonly faded = new Map<Laya.Sprite, number>();

    constructor(private readonly world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.portal.name = "FloatfacePortal";
        this.marker.name = "FloatfaceMark";
        for (const node of [this.portal, this.marker]) {
            node.visible = node.mouseEnabled = false;
            this.world.addChild(node);
        }
    }

    clear() {
        this.portal.visible = this.marker.visible = false;
        for (const [node, alpha] of this.faded) node.alpha = alpha;
        this.faded.clear();
    }

    update(battle: BattleSimulation, face: FloatfaceShift, layout: GameLayout, groups: readonly WorldItem[][]) {
        const tick = battle.tick - 1, move = face.effect;
        const hero = face.marked ?? move?.hero;
        const group = hero && groups.find(items => items.some(item => item.id === hero));
        const body = group && group.find(item => item.id === hero)?.node;
        const depth: WorldItem[] = [];
        if (move && tick >= move.start && tick < move.end) {
            const leaving = tick < move.land, age = tick - (leaving ? move.start : move.land);
            const ends = leaving ? face.vanishEnds : face.arriveEnds;
            const point = leaving ? move.origin : move.target;
            const at = !leaving && move.home ? projectBattlePoint(layout, point) : projectHeroPoint(layout, point);
            const opacity = leaving ? Math.max(0, 1 - age / ends[ends.length - 2])
                : Math.min(1, age / (ends[ends.length - 1] * ART.appearBlend));
            const shadow = group && group.find(item => item.ground && /shadow/i.test(item.id))?.node;
            for (const node of [body, shadow]) if (node && opacity < 1) {
                this.faded.set(node, node.alpha);
                node.alpha *= opacity;
            }
            const id = "floatface_" + (leaving ? "vanish" : "arrive") + "_0" + frameIndex(ends, age);
            this.art.applyFrame(this.portal, id, ART.effectWidth * battleActorScale(layout, point.y));
            this.portal.pos(at.x, at.y);
            this.portal.visible = true;
            depth.push({ id: this.portal.name, node: this.portal, y: at.y - .02 });
        }
        if (face.marked && body?.visible) {
            const bounds = body.getGraphicBounds(false, this.bounds);
            const head = body.localToGlobal(this.point.setTo(bounds.x + bounds.width / 2, bounds.y), false, this.world);
            this.art.applyFrame(this.marker, "floatface_target_mark", ART.badge);
            this.marker.pos(head.x, head.y - ART.badgeGap);
            this.marker.visible = true;
            depth.push({ id: this.marker.name, node: this.marker, y: Infinity });
        }
        return depth;
    }
}
