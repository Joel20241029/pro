import { RULE } from "../game/GameConfig";
import { ProjectilePose } from "./ProjectileMotion";
import { drawTintedFrame, SpriteFrames } from "./SpriteFrames";
import { RAGE_VISUAL } from "./config/RageVisualConfig";
import type { CombatPresentation } from "./CombatPresentation";
import { enemyPoint } from "../game/BattleRoad";
import { copterActionPose } from "./BambooCopter";
import { enemyDisplayScale, enemyImpactLift } from "./EnemyVisuals";
import { FEEDBACK, TOWER_HIT_DRAW_WIDTH } from "./config/FeedbackConfig";
import type { BattleSimulation } from "../game/BattleSimulation";
import type { GameLayout } from "./GameLayout";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";

/** 樱桃母画布的果身前缘 (100,77)，按 128 px 定稿画布归一化。
 * 只影响直射弹体贴图的接触点。重画弹体轮廓时同步核对，战斗逻辑继续使用原落点。
 */
const CHERRY_CONTACT = { x: 100 / 128, y: 77 / 128 } as const;
/** 春笋尖端按定稿母画布标点。金色尾迹采用两个短线宽度，仅读取弹体的显示坐标。 */
const BAMBOO_VISUAL = { x: 116 / 128, y: 62 / 128, color: "#e0a64e", light: "#fff0b8",
    width: 4, highlight: 1.5 } as const;

/** 豌豆接触时沿弹道压扁。共享命中帧沿用原绿色的 RGB 乘数，保持贴图透明度。 */
const PEA_VISUAL = { compression: .76, expansion: 1.08, tint: "#9effad" } as const;
/** 杨桃切面采用定稿的贴地透视和厚边。角速度按常速秒，画布宽度按 720 逻辑坐标。 */
const STARFRUIT_VISUAL = { size: 110, squash: 51 / 87, top: -5, rind: 1, spin: 490 } as const;

/** 投射物固定节点池：只呈现已有弹道，生命周期由 shots 父节点管理，不推进战斗或动画时钟。 */
export class ProjectileVisuals {
    private tintedGlows = new Set<Laya.Sprite>();
    private bambooTrail = new Laya.Sprite();
    private popcornNodes: Laya.Sprite[] = [];
    private bambooImpacts: Laya.Sprite[] = [];
    private projectileNodes: Laya.Sprite[] = [];
    private projectileGlows: Laya.Sprite[] = [];
    private wheelNodes: { plane: Laya.Sprite; face: Laya.Sprite; rind: Laya.Sprite }[] = [];
    constructor(private shots: Laya.Sprite, private art: SpriteFrames) {
        this.bambooTrail.mouseEnabled = false;
        shots.addChild(this.bambooTrail);
        for (let i = 0; i < RULE.effectCap; i++) {
            const glow = new Laya.Sprite(); glow.mouseEnabled = false; glow.visible = false;
            shots.addChild(glow); this.projectileGlows.push(glow);
            const s = new Laya.Sprite();
            s.mouseEnabled = false;
            s.visible = false;
            shots.addChild(s);
            this.projectileNodes.push(s);
        }
    }
    clear() {
        this.bambooTrail.graphics.clear();
        this.popcornNodes.forEach(n => n.visible = false);
        this.bambooImpacts.forEach(n => n.visible = false);
        this.projectileNodes.forEach(n => n.visible = false);
        this.projectileGlows.forEach(n => n.visible = false);
        this.wheelNodes.forEach(({ plane }) => plane.visible = false);
        for (const glow of this.tintedGlows) { glow.graphics.clear(); glow.scale(1, 1); }
        this.tintedGlows.clear();
    }
    releaseBattle() {
        this.clear();
        for (const node of this.bambooImpacts) node.destroy(true);
        this.bambooImpacts.length = 0;
        for (const node of this.popcornNodes) node.destroy(true);
        this.popcornNodes.length = 0;
        for (const { plane } of this.wheelNodes) plane.destroy(true);
        this.wheelNodes.length = 0;
        for (const node of this.projectileNodes) node.texture = null;
        for (const glow of this.projectileGlows) glow.texture = null;
    }
    drawStarfruit(battle: BattleSimulation, layout: GameLayout, ground: Laya.Sprite) {
        let visible = 0;
        const depth: { id: string; y: number; node: Laya.Sprite; ground: true }[] = [];
        const spec = STARFRUIT_VISUAL;
        for (const wheel of battle.starfruitWheels) {
            const age = (battle.tick - 1 - wheel.landed) * RULE.step / battle.normalPace;
            if (age < 0) continue;
            let visual = this.wheelNodes[visible];
            if (!visual) {
                const plane = ground.addChild(new Laya.Sprite());
                const rind = plane.addChild(new Laya.Sprite()), face = plane.addChild(new Laya.Sprite());
                plane.name = `StarfruitWheel:${visible}`;
                plane.mouseEnabled = rind.mouseEnabled = face.mouseEnabled = false;
                visual = this.wheelNodes[visible] = { plane, face, rind };
            }
            visible++;
            const { plane, face, rind } = visual;
            const at = projectBattlePoint(layout, wheel.at), scale = battleActorScale(layout, wheel.at.y);
            const width = spec.size * scale;
            this.art.applyFrame(rind, "fx_starfruit_wheel_rind", width);
            this.art.applyFrame(face, "fx_starfruit_wheel", width);
            rind.y = spec.rind * scale;
            face.y = spec.top * scale;
            face.rotation = rind.rotation = age * spec.spin;
            plane.pos(at.x, at.y).scale(1, spec.squash);
            plane.visible = true;
            depth.push({ id: plane.name, y: at.y - .01, node: plane, ground: true });
        }
        return depth;
    }
    /** 从锁定的引爆点分三条弧线飞向当前身体位置。飞行只读表现时钟，落点的受击由怪物节点统一播放。 */
    drawPopcorn(feedback: CombatPresentation, battle: BattleSimulation, layout: GameLayout) {
        const g = this.bambooTrail.graphics, spec = FEEDBACK.popcorn;
        let used = 0;
        const sprite = (id: string, x: number, y: number, size: number, angle: number) => {
            let n = this.popcornNodes[used];
            if (!n) {
                n = this.popcornNodes[used] = this.shots.addChild(new Laya.Sprite());
                n.mouseEnabled = false;
            }
            used++;
            // 复用同一图块时固定纹理画幅，用变换做鼓起，防止引擎缓存开花首帧的小尺寸。
            const width = this.art.contentBounds(id).sourceSize.w;
            this.art.applyFrame(n, id, width);
            n.scale(size / width, size / width);
            n.visible = true;
            n.pos(x, y);
            n.rotation = angle;
        };
        for (const burst of feedback.popcornBursts) {
            if (burst.trigger) continue;
            const age = feedback.time - burst.start, bloom = age - spec.swell;
            const at = enemyPoint(burst.source), foot = projectBattlePoint(layout, at);
            const scale = battleActorScale(layout, at.y);
            const x = foot.x, y = foot.y - enemyImpactLift(this.art, burst.source, copterActionPose(this.art, burst.source, battle.tick - 1, battle.normalPace), 0) * scale * enemyDisplayScale(burst.source, battle.special?.id) - FEEDBACK.enemyStatus.lift;
            if (bloom < 0) {
                sprite("fx_popcorn_hot", x, y, 38 + 26 * age / spec.swell, 16 * Math.sin(age * 76));
                continue;
            }
            const t = Math.min(1, bloom / (spec.bloom * 2));
            if (t < .999) {
                const r = 18 + 54 * (1 - (1 - t) ** 2);
                g.drawCircle(x, y, r * .86, "rgba(255,216,85,.30)");
                g.drawCircle(x, y, r * .76, null, "#ffcb40", 6 * (1 - t));
                g.drawCircle(x, y, r * .69, null, "#fffadd", 3 * (1 - t));
                for (let j = 0; j < 12; j++) {
                    const a = j * Math.PI / 6 + .13, dist = r * (j % 2 ? .86 : 1.1);
                    const dx = Math.cos(a), dy = Math.sin(a);
                    g.drawLine(x + dx * dist * .78, y + dy * dist * .78, x + dx * dist, y + dy * dist,
                        j % 2 ? "#fffbd8" : "#ffb327", 6 * (1 - t));
                }
                sprite("fx_popcorn_flower", x, y, Math.max(8, 88 * Math.sin(Math.PI * t) ** .6), 28 * t);
            }
            if (bloom < spec.bloom) continue;
            for (let i = burst.next; i < burst.hurt.length; i++) {
                const hit = burst.hurt[i], enemy = battle.enemies.find(e => e.seq === hit.seq) ?? hit;
                const to = enemyPoint(enemy), dest = projectBattlePoint(layout, to), depth = battleActorScale(layout, to.y);
                const dx = dest.x - x, dy = dest.y - y - enemyImpactLift(this.art, enemy, copterActionPose(this.art, enemy, battle.tick - 1, battle.normalPace)) * depth * enemyDisplayScale(enemy, battle.special?.id);
                const u = (bloom - spec.bloom) / (spec.flight + spec.stagger * i);
                const arc = Math.abs(dx) < 30 && dy < 0 ? 6 : 54 - i * 8;
                for (let j = 1; j <= 7; j++) {
                    const p = u - j * .03;
                    if (p < 0) break;
                    g.drawCircle(x + dx * p, y + dy * p - 4 * arc * p * (1 - p), (8 - j) * .75,
                        j % 2 ? "#ffe497" : "#ffa723");
                }
                sprite("fx_popcorn_flower", x + dx * u, y + dy * u - 4 * arc * u * (1 - u),
                    (36 + 12 * Math.sin(Math.PI * u)) * depth, u * (dx < 0 ? -290 : 290));
            }
        }
    }
    draw(poses: readonly ProjectilePose[]) {
        let bambooImpact = 0;
        poses.forEach((p, i) => {
            const n = this.projectileNodes[i];
            const body = !p.impacted || p.contact;
            const glow = this.projectileGlows[i];
            n.name = `projectile:${p.shot.kind}:${p.shot.tower}:${p.shot.tick}:${i}`;
            n.visible = body || p.shot.empowered && !p.bamboo && !p.shot.missed;
            // 只比较最近几发的屏幕重叠。保留首发和接触帧，压低同一小块区域里的后续弹体与余辉。
            let overlap = 0;
            for (let j = i - 1; j >= 0 && j >= i - 6; j--) {
                const q = poses[j];
                if (q.impacted !== p.impacted || (p.impacted && !q.impactFrame)) continue;
                const radius = p.impacted ? TOWER_HIT_DRAW_WIDTH[p.shot.kind] * p.depthScale * .35 : (p.size + q.size) * .4;
                const square = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
                if (square < radius * radius) overlap = Math.max(overlap, 1 - square / (radius * radius));
            }
            if (n.visible) {
                const width = p.impacted ? p.size : p.size * (1 - .28 * overlap);
                this.art.applyFrame(n, p.frame, width);
                // 樱桃果身前缘与弹道接触点对齐，核桃和秋葵绕可见中心转动。
                const frame = this.art.contentBounds(p.frame), unit = width / frame.sourceSize.w;
                const tip = body ? (p.bamboo ? BAMBOO_VISUAL : p.shot.kind === "ARROW" ? CHERRY_CONTACT : undefined) : undefined;
                n.pivot(tip ? tip.x * width : (frame.trimOffset.x + frame.rect.w / 2) * unit,
                    tip ? tip.y * frame.sourceSize.h * unit : (frame.trimOffset.y + frame.rect.h / 2) * unit);
                if (p.shot.kind === "PEA" || n.scaleX !== 1 || n.scaleY !== 1) {
                    const squeezed = p.shot.kind === "PEA" && p.contact;
                    n.scale(squeezed ? PEA_VISUAL.compression : 1, squeezed ? PEA_VISUAL.expansion : 1);
                }
                n.pos(p.x, p.y);
                n.rotation = p.rotation;
                n.alpha = p.alpha;
                if (p.shot.empowered && !p.impacted) {
                    // 狂怒柔光跟随弹体的裁框中心。
                    const angle = n.rotation * Math.PI / 180;
                    const dx = (frame.trimOffset.x + frame.rect.w / 2) * unit - n.pivotX;
                    const dy = (frame.trimOffset.y + frame.rect.h / 2) * unit - n.pivotY;
                    const width = frame.rect.w * unit * RAGE_VISUAL.projectileScale, height = frame.rect.h * unit * RAGE_VISUAL.projectileScale;
                    glow.texture = this.art.get("fx_rage_glow"); glow.size(width, height).pivot(width / 2, height / 2);
                    glow.name = `projectileGlow:${i}`;
                    glow.pos(p.x + dx * Math.cos(angle) - dy * Math.sin(angle), p.y + dx * Math.sin(angle) + dy * Math.cos(angle));
                    glow.rotation = n.rotation; glow.alpha = RAGE_VISUAL.projectileAlpha[p.shot.kind] * (1 - overlap * .58); glow.visible = true;
                }
            }
            if (p.shot.kind === "POPCORN" && !p.impacted) {
                for (let j = 1; j <= 6; j++) {
                    const t = j * .04;
                    this.bambooTrail.graphics.drawCircle(p.x + (p.from.x - p.x) * t, p.y + (p.from.y - p.y) * t,
                        (7 - j) * p.depthScale, j % 2 ? "#ffb128" : "#ffeb91");
                }
            }
            if (p.bamboo) {
                if (body) {
                    const trail = this.bambooTrail.graphics, { tailX, tailY } = p.bamboo;
                    trail.drawLine(tailX, tailY, p.x, p.y, BAMBOO_VISUAL.color, BAMBOO_VISUAL.width * p.depthScale);
                    trail.drawLine(tailX, tailY, p.x, p.y, BAMBOO_VISUAL.light, BAMBOO_VISUAL.highlight * p.depthScale);
                }
                for (const hit of p.bamboo.visible) {
                    let sprite = this.bambooImpacts[bambooImpact];
                    if (!sprite) {
                        sprite = new Laya.Sprite();
                        sprite.mouseEnabled = false;
                        this.shots.addChild(sprite);
                        this.bambooImpacts[bambooImpact] = sprite;
                    }
                    bambooImpact++;
                    this.art.applyFrame(sprite, hit.frame, TOWER_HIT_DRAW_WIDTH.PIERCE * hit.depth);
                    sprite.pos(hit.x, hit.y);
                    sprite.rotation = p.rotation;
                    sprite.visible = true;
                }
            }
            if (p.impactFrame) {
                const size = TOWER_HIT_DRAW_WIDTH[p.shot.kind] * p.depthScale;
                if (p.shot.kind === "PEA") {
                    const { sourceSize, pivot } = this.art.contentBounds(p.impactFrame);
                    glow.texture = null;
                    glow.size(sourceSize.w, sourceSize.h).pivot(pivot.x, pivot.y);
                    glow.scale(size / sourceSize.w, size / sourceSize.w);
                    drawTintedFrame(glow.graphics, this.art.get(p.impactFrame), 0, 0, sourceSize.w, sourceSize.h, PEA_VISUAL.tint);
                    this.tintedGlows.add(glow);
                } else this.art.applyFrame(glow, p.impactFrame, size);
                glow.name = `impact:${p.shot.kind}:${i}`;
                glow.pos((p.impactAt?.x ?? p.x) + p.impactShift!, p.impactAt?.y ?? p.y);
                glow.rotation = p.impactAngle!;
                glow.alpha = p.contact ? 1 : 1 - .76 * overlap;
                glow.visible = true;
            }
        });
    }
}
