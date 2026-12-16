import { SPECIAL, type SpecialId } from "../config/SpecialNightConfig";
import { SpriteFrames } from "./SpriteFrames";

const GATE_DOOR_CLIP = "motion_gate_doors";
/** 工厂沿用定稿的四秒工作节拍。角速度单位为度/秒，待机时保持慢转，开停只影响表现。 */
const FACTORY_MOTION = { idleSpeed: 42, workSpeed: 270, cycle: 4, rampSeconds: .38 } as const;

/** 按新原画窗格配准，只让透光变化，屋身和按钮热区沿用原节点。 */
const BUILDING_WINDOWS = {
    house: { x: .235, y: .735, radius: .035, seconds: 3.8 },
    committee: { x: .523, y: .699, radius: .028, seconds: 4.7 },
} as const;
/** 灯光跟随旧灯笼局部帧，不叠加到墙体或道路上。 */
const PATROL_LANTERN = { clip: "motion_patrol_lantern", x: .59, y: .48, radius: .15, seconds: 2.6 } as const;

// 门灯、塔座和萤火共享一张 64×64 径向衰减纹理。夜档恢复时村庄会早于守村分包绘制，不能借用战斗图集。
let falloff: Laya.Texture;
export function drawLightPool(g: Laya.Graphics, x: number, y: number, rx: number, ry: number, color: string, alpha: number) {
    if (!falloff) {
        const size = 64, pixels = new Uint8Array(size * size * 4);
        for (let i = 0; i < size * size; i++) {
            const u = (i % size + .5) / (size / 2) - 1, v = (Math.floor(i / size) + .5) / (size / 2) - 1;
            const value = Math.round(255 * Math.max(0, 1 - Math.hypot(u, v)) ** 2.6);
            pixels.fill(value, i * 4, i * 4 + 4);
        }
        const bitmap = new Laya.Texture2D(size, size, Laya.TextureFormat.R8G8B8A8, false, false);
        // Laya 的纹理对象和底图独立回收。两者均常驻，避免回村后清理分包时只留下空纹理。
        bitmap.lock = true;
        bitmap.setPixelsData(pixels, false, false);
        falloff = new Laya.Texture(bitmap);
        falloff.lock = true;
    }
    g.drawTexture(falloff, x - rx, y - ry, rx * 2, ry * 2, null, alpha, color);
}

/** Local clips only replace the sprite attached to the moving component. */
export class BuildingAmbient {
    private time = 0;
    private night = false;
    private gateElapsed: number | null = null;
    private nodes: { node: Laya.Sprite; clip: string }[] = [];
    private lights: { node: Laya.Sprite; seconds: number }[] = [];
    private factoryMotion?: (delta: number, working: boolean, reset: boolean) => void;
    private peachMotion?: (time: number) => void;
    constructor(private readonly art: SpriteFrames) {}
    clear() { this.nodes.length = this.lights.length = 0; }
    reset() {
        this.time = 0; this.night = false; this.gateElapsed = null;
        this.lights.forEach(light => light.node.alpha = .18);
        this.peachMotion?.(0);
        this.factoryMotion?.(0, false, true);
    }
    bind(node: Laya.Sprite) {
        const clip = node.name === "GateDoors" ? GATE_DOOR_CLIP :
            node.name.startsWith("Loop:") ? node.name.slice("Loop:".length) : null;
        if (clip) this.nodes.push({ node, clip });
        if (clip === PATROL_LANTERN.clip) {
            const lamp = PATROL_LANTERN;
            this.addLamp(node, "PatrolLanternGlow", node.width * lamp.x, node.height * lamp.y,
                node.width * lamp.radius, lamp.seconds, "#ffcf65");
        }
    }
    /** 按门楼原画两侧石柱挂灯。灯罩保留亮芯，只有投在石面上的光晕随原有灯光时钟呼吸。 */
    bindGateLamps(body: Laya.Sprite) {
        for (const x of [-25, 153]) {
            const lamp = body.addChild(new Laya.Sprite()).pos(x, 49);
            lamp.name = "GateLantern";
            lamp.mouseEnabled = false;
            const g = lamp.graphics;
            drawLightPool(g, 0, 6, 50, 80, "#ff9029", .66);
            drawLightPool(g, 0, 0, 35, 39, "#ffcb45", .75);
            const brass = "#894019";
            g.drawEllipse(0, -17, 3.5, 5, "#ffb040", brass, 2);
            g.drawRoundRect(-10, -11, 20, 25, 8, 8, 8, 8, "#ffac1b", brass, 1.8);
            g.drawRoundRect(-7.5, -9, 15, 20, 6, 6, 6, 6, "#fff480");
            g.drawEllipse(-1, 1, 4.7, 8, "#ffffea", null, 0);
            g.drawPoly(0, 0, [-11, -9, -8, -14, -3, -16, 3, -16, 8, -14, 11, -9], "#dc7115", brass, 1.4);
            g.drawLine(-7, -12, 4, -13, "#ffeb93", 2);
            g.drawRoundRect(-7, 12, 14, 4, 2, 2, 2, 2, "#da7414", brass, 1.3);
            this.addLamp(lamp, "GateLanternGlow", 0, 0, 7, x < 0 ? 3.2 : 3.7, "#fffaba");
        }
    }
    bindWindow(node: Laya.Sprite, kind: keyof typeof BUILDING_WINDOWS) {
        const pane = BUILDING_WINDOWS[kind];
        this.addLamp(node, "WindowGlow", node.width * pane.x, node.height * pane.y,
            node.width * pane.radius, pane.seconds, "#fff3b3");
    }
    private addLamp(parent: Laya.Sprite, name: string, x: number, y: number, radius: number, seconds: number, color: string) {
        const node = parent.addChild(new Laya.Sprite()).pos(x, y);
        node.name = name;
        node.mouseEnabled = false;
        node.alpha = .18;
        // 窗外透光沿原有亮度曲线呼吸，不扩大建筑点击范围。
        node.graphics.drawCircle(0, 0, radius * 3.2, "rgba(255,202,86,0.06)");
        node.graphics.drawCircle(0, 0, radius * 2.3, "rgba(255,218,114,0.11)");
        node.graphics.drawCircle(0, 0, radius * 1.6, "rgba(255,214,106,0.24)");
        node.graphics.drawCircle(0, 0, radius, color);
        this.lights.push({ node, seconds });
    }
    /** 局部帧都按原稿裁区摆放，换帧不会改变锚点和父节点的点击范围。 */
    private part(parent: Laya.Sprite, name: string, frame: string, x: number, y: number, w: number, h: number) {
        const node = parent.addChild(new Laya.Sprite()).size(w, h).pos(x, y);
        node.name = name;
        node.mouseEnabled = false;
        node.texture = this.art.get(frame);
        return node;
    }
    bindPeach(body: Laya.Sprite) {
        const layer = body.addChild(new Laya.Sprite()).pos(0, -346);
        layer.mouseEnabled = false;
        const swing = this.part(layer, "PeachSwing", "yard_swing_0", 76, 496, 224, 260);
        // 秋千自带座板影，补两根吊绳顺着地面拉长的投影。相位复用原稿的 21 帧半周期。
        const ropes = layer.addChild(new Laya.Sprite());
        ropes.mouseEnabled = false;
        ropes.name = "SwingShadows";
        for (const x of [-33, 33]) ropes.graphics.drawLine(x, 0, x - 31, -18, "#4a431a", 3);
        const water = this.part(layer, "Brook", "yard_brook_0", 28, 740, 140, 120);
        const fish = [0, 1].map(i => this.part(layer, "Koi:" + i, "yard_koi_0", 0, 0, 80, 64)
            .pivot(48, 32).scale(1 - i * .15, 1 - i * .15));
        const rings = [0, 1, 2].map(i => {
            const n = layer.addChild(new Laya.Sprite());
            n.mouseEnabled = false;
            n.name = "BrookRing:" + i;
            n.graphics.drawEllipse(0, 0, 52, 21, null, "#dcffff", 3);
            return n;
        });
        const petals = Array.from({ length: 5 }, (_, i) =>
            this.part(layer, "Petal:" + i, "yard_petal", 0, 0, 28, 22).pivot(14, 11));
        const glints = [[51, 881], [119, 855], [171, 934], [259, 890]].map(([x, y], i) =>
            this.part(layer, "Ripple:" + i, "yard_glint", x, y, 16, 16).pivot(8, 8));
        this.peachMotion = t => {
            // 秋千原帧已经包含重力加减速，往返只反转帧序，避免端点重复停顿。
            const phase = t / 8 * Math.PI * 2;
            const frame = Math.round(20 - Math.abs(t * 15 % 40 - 20));
            swing.texture = this.art.get("yard_swing_" + frame);
            const theta = .39 * Math.cos(frame * Math.PI / 20), offset = Math.sin(theta);
            ropes.pos(192 + offset * 98, 717 + offset * 47 + (1 - Math.cos(theta)) * 37);
            ropes.scaleY = 1 + .7 * offset;
            ropes.alpha = .42 - .33 * offset;
            // 阵风从远林到树下时，摆轴仍固定在树枝上。
            swing.x = 76 + 3 * gust(t - 1.8);
            water.texture = this.art.get("yard_brook_" + Math.floor(t * 16 % 16));
            fish.forEach((node, i) => {
                const angle = phase + i * 2.55 + .16 * Math.sin(phase * 2 + i);
                const c = Math.cos(angle), s = Math.sin(angle);
                node.texture = this.art.get("yard_koi_" + Math.floor((t * 10.5 + i * 3) % 6));
                node.pos(119 + 49 * c + 32 * s, 889 + 31 * s + i * 4);
                node.rotation = Math.atan2(31 * c, -49 * s + 32 * c) * 180 / Math.PI;
            });
            rings.forEach((n, i) => {
                const p = (t * .71 + i * .47) % 1;
                if (i === 2) n.pos(fish[0].x, fish[0].y).scale(.23 + .24 * p, .26 + .26 * p);
                else n.pos(95 + p * 21, 844 + p * 34).scale(.28 + .96 * p, .39 + .92 * p);
                n.alpha = Math.sin(Math.PI * p) * (i === 2 ? .42 : .68);
            });
            petals.forEach((node, i) => {
                const p = (t * .25 + i * .207) % 1, a = p * Math.PI * 2;
                node.pos(24 + i * 48 + (56 + i * 7) * p + 18 * Math.sin(a * 1.75 + i), 457 + 230 * p - 7 * Math.sin(a * 2));
                if (i === 0) {
                    // 一瓣落在水边，落水后顺流飘走。
                    const drift = Math.max(0, p - .68);
                    node.pos(65 + 28 * p + 101 * drift, 625 + Math.min(.68, p) * 348 + drift * 78);
                }
                node.rotation = p * 346 + i * 57;
                node.scaleX = node.scaleY = .62 + .18 * Math.cos(i + a * 3);
                node.alpha = Math.min(1, p * 5, (1 - p) * 5);
            });
            glints.forEach((node, i) => node.alpha = fish.some(f => Math.abs(f.x - node.x) < 30 && Math.abs(f.y - node.y) < 13)
                ? 0 : Math.pow(Math.max(0, Math.cos(phase * 4 + i * 1.54)), 5));
        };
        this.peachMotion(0);
    }
    bindFactory(body: Laya.Sprite) {
        const roof = body.addChild(new Laya.Sprite()).pos(0, 0);
        const shop = body.addChild(new Laya.Sprite());
        roof.name = "FactoryMachinery";
        roof.mouseEnabled = shop.mouseEnabled = false;
        const rotor = this.part(roof, "FactoryFanRotor", "yard_fan", 414, 69, 88, 88).pivot(44, 44);
        const vent = this.part(roof, "FactoryVents", "yard_vent_0", 132, -20, 192, 116);
        const lamp = this.part(shop, "FactoryDeskLamp", "yard_lamp_0", 348, 2, 160, 160);
        const lights = [[967,778,117,137], [1087,735,119,130], [1183,735,119,130],
            [1135,880,185,172], [1129,918,266,68], [1011,637,86,72]].map(([x,y,w,h], i) => {
            const light = this.part(y < 700 ? roof : shop, i ? "FactoryLight:" + i : "FactoryStandbyLamp",
                "yard_light", x - 916, y < 700 ? y - 500 : y - 700, w, h).pivot(w / 2, h / 2);
            light.blendMode = "lighter";
            return light;
        });
        const reflections = [[429, 126, 180, 120], [216, 253, 320, 64], [230, 51, 202, 63]].map(([x,y,w,h],i) => {
            const glow = this.part(i === 2 ? roof : shop, "FactoryBounce:" + i, "yard_light", x, y, w, h).pivot(w / 2, h / 2);
            glow.blendMode = "lighter";
            return glow;
        });
        const chip = this.part(shop, "FactoryTrace:chip", "yard_glint", 429, 122, 40, 40).pivot(20, 20);
        const glint = this.part(roof, "FactoryAwning", "yard_glint", 0, 179, 32, 32).pivot(16, 16);
        let phase = 0, power = 0;
        this.factoryMotion = (delta, working, reset) => {
            if (reset) phase = power = rotor.rotation = 0;
            const top = body.height - 252;
            roof.scaleY = top / 200;
            shop.y = top;
            const { rampSeconds, cycle, idleSpeed, workSpeed } = FACTORY_MOTION;
            power = Math.max(0, Math.min(1, power + delta / rampSeconds * (working ? 1 : -1)));
            phase = (phase + delta * power) % cycle;
            if (!power) phase = 0;
            rotor.rotation = (rotor.rotation + delta * (idleSpeed + (workSpeed - idleSpeed) * power)) % 360;
            // 抬窗先行，灯臂跟进，焊点最后亮。停工时所有部件从当前姿势收回。
            const lift = Math.min(phase - .15, 3.22 - phase) * power;
            vent.visible = lift > .04;
            if (vent.visible) vent.texture = this.art.get("yard_vent_" + Math.min(15, Math.floor(lift / .08)));
            const task = Math.max(0, Math.min(1, (phase - .40) / .96, (3.7 - phase) / 1.22)) * power;
            lamp.texture = this.art.get("yard_lamp_" + Math.round(task * 12));
            const energy = Math.max(0, Math.min(1, (phase - .1) / .74, 3.23 - phase)) * power;
            lights.forEach((light, i) => light.alpha = i === 0 ? .25 + .12 * Math.sin(this.time * 2) + .38 * task
                : energy * (i === 3 || i === 4 ? .12 : .39));
            reflections[0].alpha = .08 + .52 * task;
            reflections[1].alpha = .10 + .45 * energy;
            reflections[2].alpha = Math.max(0, lift) * .19;
            chip.alpha = Math.max(0, 1 - Math.abs(phase - 1.87) * 2) * power;
            const sweep = Math.min(1, Math.max(0, (phase - .25) / 2.54));
            glint.x = 95 + 230 * sweep;
            glint.alpha = Math.sin(sweep * Math.PI) * power;
        };
        this.factoryMotion(0, false, true);
    }
    advance(delta: number, night: boolean, working: boolean, factoryWorking = false) {
        this.time += delta;
        for (const { node, seconds } of this.lights)
            node.alpha = .18 + .54 * (1 - Math.cos(this.time / seconds * Math.PI * 2)) / 2;
        if (this.night !== night) this.gateElapsed = night && !working ? null : 0;
        this.night = night;
        for (const { node, clip } of this.nodes) {
            if (clip === GATE_DOOR_CLIP) {
                const doors = this.art.animation(clip);
                const openTime = (doors.frameIds.length - 1) / (2 * doors.fps);
                if (working) {
                    // 局部帧前半展开、后半合拢。有人通过时停在全开帧，连续来人从当前开度接续。
                    if (this.gateElapsed === null) this.gateElapsed = 0;
                    if (this.gateElapsed > openTime)
                        this.gateElapsed = Math.max(0, 2 * openTime - this.gateElapsed);
                }
                const index = this.gateElapsed === null ? -1 : Math.floor(this.gateElapsed * doors.fps);
                const frame = index < 0 ? doors.restFrame : doors.frameIds[index] ?? doors.restFrame;
                node.texture = this.art.get(frame);
                if (index >= doors.frameIds.length) this.gateElapsed = null;
                if (this.gateElapsed !== null) this.gateElapsed = working ?
                    Math.min(openTime, this.gateElapsed + delta) : this.gateElapsed + delta;
            } else {
                node.texture = this.art.get(this.art.frameId(clip, this.time));
            }
        }
        this.factoryMotion?.(delta, factoryWorking, false);
        this.peachMotion?.(this.time);
    }
}

/** 每轮短风自远而近经过各处。延迟按屏幕行号施加，时钟只读表现时间。 */
function gust(time: number) {
    const t = (time + 11) % 11;
    return t < 2 ? Math.sin(t * Math.PI / 2) ** 2 : 0;
}

/** 林带的局部风动。坐标按城外高度或门内草坪配准，全部使用场景时钟，不参与点击或战斗随机数。 */
export class VillageBreeze {
    private readonly entrance: Laya.Sprite[] = [];
    private readonly leaves: { node: Laya.Sprite; x: number; phase: number }[] = [];
    private readonly grass: Laya.Sprite[] = [];
    private readonly fireflies: { node: Laya.Sprite; x: number; y: number }[] = [];
    private readonly petals: { node: Laya.Sprite; x: number; y: number; drift: number; fall: number }[] = [];

    /** 旧节点由 scenery.destroyChildren 统一回收。重排时只重新建立局部装饰。 */
    bind(layer: Laya.Sprite, art: SpriteFrames, gate: number, yard: number, daylight: boolean, special?: SpecialId, top = 0) {
        this.entrance.length = 0;
        this.leaves.length = this.grass.length = this.petals.length = this.fireflies.length = 0;
        const add = (name: string, x: number, y: number) => {
            const node = layer.addChild(new Laya.Sprite());
            node.mouseEnabled = false;
            node.name = name;
            return node.pos(x, y);
        };
        // 特殊守村只在已有开场时间里改变路口，不额外延迟战斗。一次最多八个复用帧。
        if (special) {
            const twins = special === "TWINS", gold = special === "RICH", dust = special === "MIGRATION";
            for (let i = 0; i < (twins ? 2 : 8); i++) {
                const x = twins ? 317 + i * 86 : 267 + (i * 73 % 190);
                const n = add("ForestEntrance:" + special, x, top + 55 + i % 3 * 17);
                if (twins) drawLightPool(n.graphics, 0, 0, 57, 93, "#241124", .9);
                else if (dust) drawLightPool(n.graphics, 0, 0, 70, 39, daylight ? "#eeb476" : "#c3cce0", .70);
                else art.applyFrame(n, gold ? "yard_glint" : "yard_petal", gold ? 25 : 18);
                this.entrance.push(n);
            }
        }
        // 树下的斑驳投影和叶间漏光共用一层，边沿逐渐稀疏。村内一组沿西侧树冠偏移。
        if (daylight) {
            const clusters = [[43, gate * .21], [665, gate * .42], [64, gate * .61],
                [662, gate * .77], [39, gate + yard * .32]];
            clusters.forEach(([x, y], i) => {
                const node = add("CanopyShade", x, y);
                for (let j = 0; j < 24; j++) {
                    const angle = j * 2.4 + i, reach = Math.sqrt(j / 24);
                    const u = Math.cos(angle) * 88 * reach, v = Math.sin(angle) * 37 * reach + u * .22;
                    const r = 17 - 8 * reach;
                    node.graphics.drawEllipse(u, v, r, r * .53, "#274819", null, 0);
                    if (j % 3 === 0) node.graphics.drawEllipse(u + 11, v - 8, 6, 3, "#fff7ac", null, 0);
                }
                this.leaves.push({node, x, phase: i * 1.7});
            });
            // 一次最多六片，活动区域留在草坡里。粉瓣、淡黄花瓣和嫩叶分别配合附近树冠。
            const sources = [[75,.16,99], [650,.18,-72], [47,.46,109], [680,.55,-103], [78,.72,67], [630,.06,-84]];
            sources.forEach(([x, row, drift], i) => {
                const node = add("DriftPetal", x, gate * row);
                const tone = ["#ffb5cc", "#ffe898", "#ffc5ee", "#ffadc9", "#cbea62", "#ffc0cc"][i];
                node.graphics.drawPoly(0, 0, [-6,0,-4,-3,0,-4,5,-2,6,0,2,3,-2,3], tone, "#a07141", .6);
                node.graphics.drawLine(-4, -1, 1, -2, "#fff7de", 1.2);
                this.petals.push({node, x, y: gate * row, drift, fall: gate * (.14 + .018 * (i % 3))});
            });
        } else {
            // 萤火只在两侧林缘和门后草坪活动，避开中央交战区、城门血条与旋转操作区。
            const spots = [[32,.09],[112,.19],[634,.10],[676,.28],[84,.43],[48,.56],[604,.51],
                [109,.65],[655,.69],[42,.80],[60,1.23],[546,1.36],[150,1.72],[662,1.84]];
            for (const [x, row] of spots) {
                const y = row < 1 ? gate * row : gate + yard * (row - 1);
                const node = add("Firefly", x, y);
                drawLightPool(node.graphics, 0, 0, 14, 14, "#c0ff1d", .31);
                drawLightPool(node.graphics, 0, 0, 6, 6, "#eaff33", .81);
                node.graphics.drawCircle(0, 0, 1.7, "#fffec0");
                this.fireflies.push({node, x, y});
            }
        }
        // 草根固定，只有叶尖摆动。复用村内已有嫩芽。
        for (const [x, y, width] of [[212, gate*.22, 20], [535, gate*.38, 24], [145, gate*.48, 26],
            [522, gate*.64, 26], [135, gate*.70, 30], [607, gate*.87, 29],
            [194, gate+yard*.37, 27], [470, gate+yard*.76, 29]]) {
            const sprig = add("BreezeGrass", x, y);
            art.applyFrame(sprig, "yard_sprig", width);
            if (!daylight) {
                sprig.texture = null;
                sprig.graphics.drawTexture(art.get("yard_sprig"), 0, 0, width, sprig.height, null, 1, "#41d7ee");
            }
            sprig.pivot(width / 2, sprig.height * .86);
            sprig.alpha = daylight ? .94 : .47;
            this.grass.push(sprig);
        }
    }

    update(time: number, introLeft = 0) {
        const progress = Math.min(1, 1 - introLeft / SPECIAL.intro);
        this.entrance.forEach((n,i) => {
            n.visible = introLeft > 0;
            if (!n.visible) return;
            const p = Math.min(1, Math.max(0, progress * 1.4 - i * .05));
            n.y = 66 + i % 3 * 22 + p * 126;
            n.rotation = n.texture ? i * 48 + p * 236 : 0;
            n.alpha = Math.sin(Math.PI * p);
        });
        const wind = Math.sin(time * 1.27) + .35 * Math.sin(time * 2.13);
        for (const { node, phase, x } of this.leaves) {
            const sway = Math.sin(time * .91 + phase);
            node.x = x + 3 * wind + 3 * sway + 10 * gust(time - node.y / 540) +
                (introLeft > 0 ? 6 * Math.sin(progress * Math.PI * 12) * (1 - progress) : 0);
            node.rotation = 2 * sway;
            node.alpha = .105 + .025 * sway;
        }
        this.grass.forEach((node, i) => node.rotation = wind * 5 + 4 * Math.sin(time * 2 + i) + 19 * gust(time - node.y / 540));
        this.fireflies.forEach(({node, x, y}, i) => {
            const phase = time * (.52 + i % 4 * .09) + i * 2.39;
            node.pos(x + Math.sin(phase) * 12, y + Math.cos(phase * 1.47) * 8);
            node.alpha = .06 + .94 * (.5 + .5 * Math.sin(phase * 2.63)) ** 2;
        });
        this.petals.forEach(({node, x, y, drift, fall}, i) => {
            const t = (time / (6.4 + i * .51) + i * .37) % 1;
            node.visible = t < .76;
            if (!node.visible) return;
            const progress = t / .76, spin = progress * 11 + i;
            node.pos(x + drift * progress + Math.sin(spin) * 13, y + fall * progress + 4 * Math.sin(2 * spin));
            node.scale(.82, .67 + Math.sin(spin) * .4);
            node.rotation = spin * 28;
            node.alpha = .88 * Math.min(1, progress * 7, (1 - progress) * 5);
        });
    }
}
