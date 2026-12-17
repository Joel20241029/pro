import { GOUBULI } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback, Enemy } from "../game/BattleSimulation";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import type { BuildingVisuals } from "./BuildingVisuals";
import type { GameLayout } from "./GameLayout";
import { drawTintedFrame, type SpriteFrames } from "./SpriteFrames";

/** 狗不理包子预演稿的七个 UV，裁切及透明边距见 production/goubuli/recipe.cjs。 */
export const BUN_PARTS = ["enemy_goubuli_body", "enemy_goubuli_hold", "enemy_goubuli_sneeze",
    "enemy_goubuli_lid", "enemy_goubuli_bun", "enemy_goubuli_foot", "enemy_goubuli_closed"] as const;
/** 守村本体与史莱姆同用 92 的显示尺寸，脚点、斜影、头标和受击位置共用此倍率。
 * 飞行及撞门包子保留定稿 148 画幅下的 75%，敌情缩略图仍按卡片高度绘制。 */
export const STEAMER = { size: 92, flightBase: 148, flightScale: .75, canvas: 96, foot: { x: 48, y: 86 }, unit: .14, fps: 10, cycle: 6, contact: 252,
    anchor: { x: 0, y: 0, body: BUN_PARTS[0] } };
const rad = Math.PI / 180;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function ease(v: number, a: number, b: number) {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
}
function arc(t: number) { return 4 * clamp(t) * (1 - clamp(t)); }

/** 逐项对应确认稿的横移、高度、笼身角度、笼盖滞后角、盖升量、步幅、落脚压缩。 */
const steps = [
    [-6,1,-5.4,-9.5,0,1,0], [-15,14,-3.2,-12,-3,.6,.025], [-9,-12,.6,-6,8,-.2,-.016],
    [6,1,5.4,1,0,-1,0], [15,14,3.2,4.6,-3,-.6,.025], [9,-12,-.6,-2.2,8,.2,-.016]
];
/** 足底接触、压地、换步。两脚严格相差半个周期，后脚在笼身背面。 */
const soles = [
    [128,0,189,147,-9], [124,0,184,130,-3], [118,5,167,142,2],
    [116,25,150,121,7], [119,43,153,125,13], [128,38,179,145,9]
];
export type SteamerPose = { step: number; fired: number; time?: number };
export function steamerPose(e: Enemy, pace: number): SteamerPose {
    const s = e.steamer!, hz = pace / RULE.step;
    const i = Math.floor(e.walkDistance * STEAMER.fps / (e.speed * pace));
    return { step: (i % steps.length + steps.length) % steps.length, fired: s.fired,
        time: s.elapsed === undefined ? undefined : (s.elapsed - Math.round(GOUBULI.windup * hz)) / hz };
}

/** 部件一律按原纹理尺寸提交，变化交给变换栈，避免旋转图页按每帧浮点宽高创建新网格。 */
function part(g: Laya.Graphics, art: SpriteFrames, index: number, x: number, y: number,
    width: number, height: number, degrees: number, tint: string) {
    const tex = art.get(BUN_PARTS[index]);
    g.save();
    g.translate(x, y);
    if (degrees) g.rotate(degrees * rad);
    g.scale(width / tex.sourceWidth, height / tex.sourceHeight);
    drawTintedFrame(g, tex, -tex.sourceWidth / 2, -tex.sourceHeight / 2, tex.sourceWidth, tex.sourceHeight, tint);
    g.restore();
}

/** 只露出笼沿以上的包子。用同一弧线裁两只包子，旋转排图后仍按原始 UV 四角取样。 */
function seated(g: Laya.Graphics, art: SpriteFrames, x: number, y: number, width: number, angle: number, tint: string) {
    const tex = art.get(BUN_PARTS[4]), uv = tex.uv;
    const slices = 10, points = new Float32Array((slices + 1) * 4), uvs = new Float32Array(points.length);
    const triangles = new Uint16Array(slices * 6);
    const c = Math.cos(angle * rad), s = Math.sin(angle * rad), h = width * .83;
    for (let i = 0; i <= slices; ++i) {
        const u = i / slices, dx = (u - .5) * width;
        const rimY = -74 - 31 * ((x + dx) / 210) ** 2;
        const bottom = clamp(.5 + (rimY - y - s * dx) / (h * c));
        for (let j = 0; j < 2; ++j) {
            const v = bottom * j, dy = (v - .5) * h, k = 4 * i + 2 * j;
            points[k] = x + c * dx - s * dy; points[k + 1] = y + s * dx + c * dy;
            uvs[k] = uv[0] + u * (uv[2] - uv[0]) + v * (uv[6] - uv[0]);
            uvs[k+1] = uv[1] + u * (uv[3] - uv[1]) + v * (uv[7] - uv[1]);
        }
        const n = i * 2;
        if (i < slices) triangles.set([n,n+2,n+1,n+1,n+2,n+3], i*6);
    }
    g.drawTriangles(tex, 0, 0, points, uvs, triangles, null, 1, tint);
}

function steam(g: Laya.Graphics, x: number, y: number, r: number, opacity: number, angle = 0) {
    if (r <= 0 || opacity <= 0) return;
    g.save(); g.alpha(clamp(opacity)); g.translate(x, y);
    if (angle) g.rotate(angle * rad);
    g.scale(r / 40, r / 40);
    g.drawCircle(0, 6, 27, "#bde1d5");
    g.drawCircle(-15, 0, 22, "#fffbed");
    g.drawCircle(0, -14, 23, "#fffefa");
    g.drawCircle(17, 3, 20, "#fffbed");
    g.restore();
}

/** 时间零点是包子离笼的那一步。所有姿势直接求值，暂停、加速或复用池位不会继承上一只的动作。 */
export function drawSteamer(g: Laya.Graphics, art: SpriteFrames, pose: SteamerPose,
    x: number, y: number, unit: number, tint = "#ffffff", effects = true) {
    const { step, fired, time } = pose;
    const q = time ?? -GOUBULI.windup;
    const launched = q >= 0, second = fired === (launched ? 2 : 1), side = second ? 1 : -1;
    const walk = time === undefined ? 1 : 1 - ease(q, -GOUBULI.windup, -.69) + ease(q, .4, .60);
    const [shift, rise, roll, tilt, lift, swing, squash] = steps[step];
    const prep = ease(q, -.77, -.11) * (1 - ease(q, -.045, .065));
    const jump = arc(q / .33), land = arc((q - .33) / .15);
    const tremor = Math.sin(q * 73) * ease(q, -.57, -.10) * (1 - ease(q, -.06, 0));
    const moveX = shift * walk + 2 * tremor - side * 8 * jump;
    const moveY = -254 + rise * walk + 32 * prep - 67 * jump + 15 * land + 3 * Math.sin(q * 4.5) * (1 - walk);
    const angle = roll * walk + 2.3 * tremor - side * 4.2 * jump;
    const transform = () => {
        g.save(); g.translate(moveX, moveY); g.rotate(angle * rad);
        g.scale(1 + squash * walk + .041 * prep - .034 * jump + .036 * land,
            1 - squash * walk - .12 * prep + .063 * jump - .07 * land);
    };
    const feet = (front: boolean) => {
        for (const sign of [-1, 1]) {
            const i = (step + (sign > 0 ? 3 : 0)) % soles.length;
            if ((walk > .42 && i < 3) !== front) continue;
            const [offset, back, w, h, a] = soles[i];
            const fw = mix(165, w, walk) + 38 * prep + 20 * land, fh = mix(130, h, walk) - 40 * prep - 22 * land;
            part(g, art, 5, sign * (mix(129, offset, walk) + 24 * prep + 11 * jump),
                -fh/2 - back * walk - 65 * jump, -sign * fw, fh, sign * (-a * walk + jump * 11), tint);
        }
    };
    g.save(); g.translate(x,y); g.scale(unit,unit);
    feet(false);
    transform();
    const face = q >= -.49 && q < -.04 ? 1 : q >= -.04 && q < .34 ? 2 : 0;
    part(g, art, face, 0, 0, 562, 342, 0, tint);
    if (effects && q < -.49 && time !== undefined) {
        const f = ease(q, -.77, -.025) * 2.17;
        for (const sign of [-1, 1]) {
            g.save(); g.translate(157 * sign, 49 + 18 * f); g.rotate(-.45 * sign);
            g.drawEllipse(0,0,44+50*f,24+41*f,"#ff633d",null,0);
            g.drawEllipse(-23*sign,-(24+41*f)*.6,15*f,10*f,"#fff0ce",null,0); g.restore();
        }
    }
    g.restore();
    feet(true);
    const lid = arc(q / .64), bounce = arc((q - .64) / .17), settle = arc((q - .81) / .09);
    const closed = fired === GOUBULI.targets.length, pitch = closed ? (time === undefined ? 1 : ease(q,.48,.64)) : 0;
    const lx = moveX + 8 - side * lid * 157 + tremor * 4 + angle * 1.8;
    const ly = moveY - 221 + prep * 17 - lift * walk - lid * 223 - bounce * 35 - settle * 10 + pitch * 57 + tremor * 10;
    const la = angle + (closed ? 0 : mix(-5, tilt, walk) + 7 * tremor) - side * lid * 43 + side * (bounce * 7 + settle * 2.7);
    if (pitch < .58) part(g,art,3,lx,ly,478,234-97*pitch,la,tint);
    else part(g,art,6,lx,ly,479,183+61*pitch,la,tint);
    if (!closed) {
        transform();
        if (!launched) seated(g,art,second ? 0 : -92,-126-prep*10-lift*walk*.7+Math.min(0,-q-.12)*65,219,-6,tint);
        if (!second) seated(g,art,92*(1-ease(q,.1,.43)),-135-prep*8+5*swing*walk-lift*walk*.7-jump*18,218,5-9*jump,tint);
        g.restore();
    }
    if (effects && q > -.63 && q < .06) {
        const k = clamp((q+.63)/.45), opacity = k * (1-ease(q,-.078,.06));
        for (const sign of [-1,1]) {
            const dx = moveX+sign*208, dy = moveY-83;
            g.save(); g.alpha(opacity);
            const jet = [dx,dy,dx+36*k*sign,dy-24*k,dx+46*k*sign,dy-76*k];
            g.drawCurves(0,0,jet,"#8eaf9d",12*k+2);
            g.drawCurves(0,0,jet,"#e8f8eb",12*k);
            g.restore();
            steam(g,dx+sign*46*k,dy-76*k,35*k,opacity,sign*19);
            if (q>-.41) steam(g,dx+sign*57*k,dy-120*k,22*k,opacity,sign*7);
            if (q>-.4 && q<0) for (let i=0;i<2;i++) {
                const a=sign*(222+i*22), b=-319-9*i+7*tremor;
                g.drawCurves(0,0,[a,b,a+sign*27,b+14,a+sign*31,b+36],"#944008",6);
            }
        }
    }
    if (effects && land) for (const sign of [-1,1]) {
        const t = (q-.33)/.15;
        steam(g,sign*(178+86*t),-20*t,26*land,.62);
    }
    g.restore();
}

/** 沿用场景 GIF 的投掷弧、翻转、压扁与热气。两颗的落点随实际门板尺寸和窗口重排。 */
export class BunProjectiles {
    private readonly layer = new Laya.Sprite();
    private readonly point = new Laya.Point();
    private readonly labels: Laya.Text[] = [];
    private readonly hits: { start: number; index: number; blocked: boolean }[] = [];
    private shaking?: { node: Laya.Sprite; x: number; y: number; rotation: number };

    constructor(parent: Laya.Sprite, private art: SpriteFrames) {
        this.layer.name = "BunFlights";
        this.layer.mouseEnabled = false;
        parent.addChild(this.layer);
    }
    reset() {
        this.hits.length = 0;
        this.layer.graphics.clear();
        this.layer.visible = false;
        if (this.shaking) {
            const { node, x, y } = this.shaking;
            if (!node.destroyed) node.pos(x,y).rotation = this.shaking.rotation;
            this.shaking = undefined;
        }
    }
    update(battle: BattleSimulation | null, layout: GameLayout, gate: BuildingVisuals, events: CombatFeedback[], now: number) {
        if (!battle) { if (this.layer.visible) this.reset(); return; }
        for (const e of events) if (e.type === "bunGate")
            this.hits.push({ start: now, index: e.index, blocked: e.blocked });
        while (this.hits.length && now - this.hits[0].start >= .87) this.hits.shift();
        if (!battle.buns.length && !this.hits.length) { if (this.layer.visible) this.reset(); return; }
        const { node, bounds } = gate.bodyRegion();
        if (this.shaking) {
            this.shaking.node.pos(this.shaking.x, this.shaking.y).rotation = this.shaking.rotation;
            this.shaking = undefined;
        }
        const g = this.layer.graphics;
        g.clear();
        this.layer.visible = true;
        const first = this.layer.globalToLocal(node.localToGlobal(this.point.setTo(bounds.x,bounds.y)));
        const left = first.x, top = first.y;
        const last = this.layer.globalToLocal(node.localToGlobal(this.point.setTo(bounds.right,bounds.bottom)));
        const width = last.x - left, scale = width / 218, gateY = mix(top,last.y,.66);
        const gateX = (index: number) => left + width * (index ? .61 : .39);
        for (const bun of battle.buns) {
            const u = clamp((battle.tick - 1 - bun.start) / (bun.land - bun.start));
            const origin = projectBattlePoint(layout,bun), side = bun.index ? 1 : -1;
            const projected = STEAMER.unit / STEAMER.canvas * battleActorScale(layout, bun.y);
            const unit = projected * STEAMER.size;
            const flightUnit = projected * STEAMER.flightBase * STEAMER.flightScale;
            const sx = origin.x + (bun.index ? 0 : -92) * unit, sy = origin.y - 389 * unit;
            const tx = gateX(bun.index);
            // 以定稿 218 宽门板等比换算两条弧线。短屏只在抛物线顶点超出安全区时限制挑高。
            const ceiling = layout.safeTop + 24;
            const peakLimit = (Math.sqrt(Math.max(0, sy-ceiling)) + Math.sqrt(Math.max(0, gateY-ceiling))) ** 2 / 4;
            const arcHeight = Math.min((bun.index ? 157 : 194) * scale, peakLimit);
            const path = (t: number) => ({
                x: mix(sx,tx,t) + side * 71 * scale * Math.sin(Math.PI * t),
                y: mix(sy,gateY,t) - arc(t) * arcHeight,
                // 刚离笼与笼内同宽，在弹道前 15% 平滑过渡到独立飞行尺寸。
                width: mix(219*mix(unit,flightUnit,ease(t,0,.15)),46*scale*STEAMER.flightScale,t)
            });
            const at = path(u), age = u * GOUBULI.flight;
            // 出笼的短气柱与跟随弹道的拖尾各自消散，不额外占图集。
            for (let i=0;i<11;i++) {
                const v = clamp((age-.014*i)/.45), a = Math.sin(v*Math.PI);
                if (a>.01) steam(g, sx+side*(11+36*v+Math.sin(i*6.7)*43+25*v)*unit,
                    sy-unit*(42+132*v+12*Math.cos(i*3)),unit*(23+32*a)*(1-.038*i),.7*a,side*90*v);
            }
            g.drawEllipse(at.x, mix(origin.y, gateY + 30*scale, u), at.width*.44, at.width*.12, "rgba(115,53,17,.24)", null, 0);
            const alpha = ease(age,0,.093) * (1-ease(age,GOUBULI.flight-.13,GOUBULI.flight));
            for (let i=10;i>0;--i) {
                const f=i/11, t=u-f*.142/GOUBULI.flight;
                if (t<0) continue;
                const p=path(t);
                steam(g,p.x+p.width*.06*Math.sin(i*4+t*21.6),p.y+p.width*.05*Math.cos(i*5+t*24.8),
                    p.width*(.35-.265*f),(1-.88*f)*alpha,side*(85*i+55*age));
            }
            if (alpha>0) for (const sign of [-1,1]) {
                const line: number[] = [];
                for (let i=0;i<3;i++) {
                    const t=clamp(u-.018-.04*i), p=path(t), n=path(t+.008);
                    const k=sign*.56*p.width/(Math.hypot(n.x-p.x,n.y-p.y) || 1);
                    line.push(p.x+(n.y-p.y)*k,p.y-(n.x-p.x)*k);
                }
                g.save(); g.alpha(alpha); g.drawCurves(0,0,line,"#f79e11",at.width*.035); g.restore();
            }
            part(g,this.art,4,at.x,at.y,at.width,at.width*.83,side*(348*u+4),"#ffffff");
        }
        let count = 0;
        for (const hit of this.hits) {
            const age = now-hit.start, x=gateX(hit.index), u=clamp(age/.48);
            if (age<.49) {
                const impactScale = scale * STEAMER.flightScale;
                g.save(); g.translate(x,gateY); g.scale(impactScale,impactScale); g.alpha(1-ease(age,.2,.49));
                for (let j=0;j<10;j++) {
                    const b=j*2*Math.PI/10+.2, r=23+44*u*(j%2===0?1.2:.75), h=Math.sin(b), v=Math.cos(b);
                    if (u<.5) g.drawLine(r*v,.8*r*h,(r+15)*v,.8*(r+15)*h,"#fff68d",4*(1-u));
                    if (j%2===0) steam(g,r*v,r*h-10*u,10+6*u,.95,j*18);
                    else g.drawEllipse(r*v,r*h+55*u*u,3,6,"#fff3b6",null,0);
                }
                const press=clamp(age/.081);
                part(g,this.art,4,0,18*u*u,47*(1+press*.28),39*(1-press*.60),hit.index?19:-1,"#ffffff");
                g.restore();
            }
            if (hit.blocked) continue;
            if (age<.24) {
                this.shaking ??= { node, x: node.x, y: node.y, rotation: node.rotation };
                const shake=Math.sin(age*83)*(1-ease(age,0,.24));
                node.pos(this.shaking.x+4.5*shake,this.shaking.y+Math.abs(shake)*2).rotation = this.shaking.rotation+1.32*shake;
            }
            if (!this.labels[count]) {
                const l = this.layer.addChild(new Laya.Text());
                l.size(110,64).pivot(55,32); l.align="center"; l.valign="middle";
                l.bold=true; l.color="#fff4af"; l.strokeColor="#a02809"; l.stroke=3;
                this.labels.push(l);
            }
            const l=this.labels[count++];
            l.visible=true; l.alpha=1-ease(age,.53,.84);
            l.text="−"+GOUBULI.targets[hit.index].damage;
            l.fontSize=Math.round((27+9*arc(age/.22))*scale);
            l.pos(x+(hit.index?36:-36)*scale,gateY-scale*(51+40*ease(age,0,.6)));
        }
        for (let i=count;i<this.labels.length;i++) this.labels[i].visible=false;
    }
}
