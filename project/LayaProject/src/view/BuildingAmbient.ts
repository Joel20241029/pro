import { SPECIAL, type SpecialId } from "../config/SpecialNightConfig";
import { GARDEN } from "./config/VillageSceneConfig";
import { SpriteFrames } from "./SpriteFrames";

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
    private nodes: { node: Laya.Sprite; clip: string }[] = [];
    private lights: { node: Laya.Sprite; seconds: number }[] = [];
    private readonly gardenMotion: ((time: number) => void)[] = [];
    constructor(private readonly art: SpriteFrames) {}
    clear() { this.nodes.length = this.lights.length = this.gardenMotion.length = 0; }
    reset() {
        this.time = 0;
        this.lights.forEach(light => light.node.alpha = .18);
        for (const move of this.gardenMotion) move(0);
    }
    bind(node: Laya.Sprite) {
        if (node.name.startsWith("Loop:")) this.nodes.push({ node, clip: node.name.slice("Loop:".length) });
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
    private addLamp(parent: Laya.Sprite, name: string, x: number, y: number, radius: number, seconds: number, color: string) {
        const node = parent.addChild(new Laya.Sprite()).pos(x, y);
        node.name = name;
        node.mouseEnabled = false;
        node.alpha = .18;
        // 门灯光晕沿原有亮度曲线呼吸，不扩大建筑点击范围。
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
    /** 各摆件用定稿的局部坐标挂接。回村、暂停和重排沿用场景时钟，风与麻雀均不消耗游戏随机数。 */
    bindGarden(body: Laya.Sprite, frame: string) {
        if (frame === "yard_rail") {
            const crown = GARDEN.flowers;
            const flowers = this.part(body, "Sunflowers", crown.frame, crown.x + 73, crown.y + 149, crown.width, crown.height).pivot(73, 149);
            const bird = this.part(body, "Sparrow", "yard_sparrow", 218, 119, 72, 52).pivot(42, 49);
            const wing = this.part(bird, "SparrowWing", "yard_wing", 44, 19, 40, 28).pivot(30, 9);
            this.gardenMotion.push(t => {
                flowers.rotation = Math.sin(t * 1.9) * 3 + gust(t) * 6;
                // 原地起跳和落爪落在同一根木桩，翅膀只在这段时间拍动。
                const jump = Math.max(0, 1 - Math.abs(t % 5.6 - 2.7) / .27);
                bird.y = 119 - 34 * jump * (2 - jump);
                bird.rotation = 3 * Math.sin(3 * t) + 15 * Math.max(0, Math.sin(4 * t)) ** 8;
                wing.visible = jump > 0;
                wing.rotation = jump * (52 + 34 * Math.sin(t * 37));
            });
        } else if (frame === "yard_cards") {
            const card = this.part(body, "CardCorner", "yard_card", 110, 68, 42, 42).pivot(28, 34);
            this.gardenMotion.push(t => {
                // 扑克下端固定，偶尔翻起上角，始终留在凳面上。
                const lift = Math.max(0, Math.sin(t * 1.35 - .6)) ** 10;
                card.rotation = -13 * lift;
                card.scaleY = 1 + .24 * lift;
            });
        } else if (frame === "yard_harvest") {
            const wheat = this.part(body, "Wheat", "yard_wheat", 85, 151, 202, 160).pivot(85, 141);
            this.gardenMotion.push(t => wheat.rotation = 3 * Math.sin(t * 2.1 + .8) + 5 * gust(t - .4));
        } else if (frame === "yard_persimmon") {
            const crown = GARDEN.branch;
            const branch = this.part(body, "PersimmonBranch", crown.frame, crown.x + 370, crown.y + 181, crown.width, crown.height).pivot(370, 181);
            const leaf = this.part(body, "FallingLeaf", "yard_autumn_leaf", 0, 0, 46, 23).pivot(23, 12);
            this.gardenMotion.push(t => {
                branch.rotation = 1.5 * Math.sin(t * 1.42) + 2.5 * gust(t - .2);
                const p = t % 7 / 3.1;
                leaf.visible = p < 1;
                leaf.pos(178 + 47 * Math.sin(p * 9) - 32 * p, 184 + p * 224);
                leaf.rotation = 30 + p * 280;
                leaf.alpha = Math.max(0, Math.min(1, p * 5, (1 - p) * 6));
            });
        } else if (frame === "yard_grill") {
            const embers = body.addChild(new Laya.Sprite());
            embers.name = "Embers";
            embers.mouseEnabled = false;
            for (const x of [63, 94, 117, 146])
                embers.graphics.drawEllipse(x, 51 + (x - 63) * .09, 8, 3, "#ffb339", null, 0);
            const smoke = [0, 1, 2].map(i => {
                const puff = body.addChild(new Laya.Sprite());
                puff.name = "GrillSmoke" + i;
                puff.mouseEnabled = false;
                puff.graphics.drawPoly(0, 0, [-3, 4, -10, -11, 1, -29, -7, -46, 6, -37, 9, -28, -2, -10, 4, 4], "#fffbe9");
                return puff;
            });
            this.gardenMotion.push(t => {
                embers.alpha = .4 + .21 * Math.sin(t * 8) + .16 * Math.sin(t * 17);
                smoke.forEach((puff, i) => {
                    const p = (t * .49 + i / smoke.length) % 1;
                    puff.pos(89 + 20 * p + 10 * Math.sin(p * 8 + i * 2), 34 - 97 * p);
                    puff.scale(.48 + .9 * p, .62 + .74 * p);
                    puff.alpha = .32 * Math.sin(p * Math.PI);
                });
            });
        }
    }
    advance(delta: number) {
        this.time += delta;
        for (const { node, seconds } of this.lights)
            node.alpha = .18 + .54 * (1 - Math.cos(this.time / seconds * Math.PI * 2)) / 2;
        for (const { node, clip } of this.nodes)
            node.texture = this.art.get(this.art.frameId(clip, this.time));
        for (const move of this.gardenMotion) move(this.time);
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
        // 树下的斑驳投影和叶间漏光共用一层，边沿逐渐稀疏。村内一组落在东侧柿子树下。
        if (daylight) {
            const clusters = [[43, gate * .21], [665, gate * .42], [64, gate * .61],
                [662, gate * .77], [579, gate + yard * .41]];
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
            // 最远处斑驳树影比中近景轻，保留原风速与位移。
            node.alpha = (.105 + .025 * sway) * (phase === 0 ? .62 : 1);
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
