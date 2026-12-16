import { drawLightPool } from "./BuildingAmbient";
import { SpriteFrames } from "./SpriteFrames";
import { TOWER_VIEW, VILLAGE_FENCE } from "./config/VillageSceneConfig";
import { WORLD_ART } from "./config/WorldArtConfig";

/** 在现有图页上拼静态地面。遵守图集 UV 的旋转和裁边，只合并连续同页的图块，不跨层重排。 */
class GroundLayer {
    private texture?: Laya.Texture;
    private points: number[] = [];
    private uv: number[] = [];
    private colors: number[] = [];
    private indices: number[] = [];
    constructor(private g: Laya.Graphics) {}

    frame(tex: Laya.Texture, x: number, y: number, w: number, h: number, left: number, right = left) {
        if (this.texture && this.texture.bitmap !== tex.bitmap) this.flush();
        this.texture = tex;
        const sx = w / tex.sourceWidth, sy = h / tex.sourceHeight;
        const x0 = x + tex.offsetX * sx, x1 = x0 + tex.width * sx;
        const y0 = y + tex.offsetY * sy, y1 = y0 + tex.height * sy;
        const i = this.points.length / 2;
        this.points.push(x0, y0, x1, y0, x1, y1, x0, y1);
        for (let u = 0; u < tex.uv.length; u++) this.uv.push(tex.uv[u]);
        this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
        for (const rgb of [left, right, right, left])
            this.colors.push((rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, 1);
    }

    flush() {
        this.g.drawTriangles(this.texture!, 0, 0, new Float32Array(this.points), new Float32Array(this.uv),
            new Uint16Array(this.indices)).colors = new Float32Array(this.colors);
        this.points.length = this.uv.length = this.colors.length = this.indices.length = 0;
    }
}

/** 两侧栏杆复用同一块画面，内柱靠灯，外柱退入月色。牌子保持正向，影子随各自的牌底走。 */
export function paintFence(art: SpriteFrames, wall: Laya.Sprite, east: boolean) {
    const rail = wall.getChildByName(VILLAGE_FENCE.frame) as Laya.Sprite;
    const plaque = east ? WORLD_ART.friendshipSign : WORLD_ART.villageSign;
    const sign = wall.getChildByName(plaque.frame) as Laya.Sprite;
    const bed = east ? WORLD_ART.eastFlowers : WORLD_ART.westFlowers;
    const flowers = wall.getChildByName(bed.frame) as Laya.Sprite;
    const dark = art.darkGround;
    rail.texture = sign.texture = flowers.texture = null;
    rail.graphics.clear();
    sign.graphics.clear();
    flowers.graphics.clear();
    const fence = new GroundLayer(rail.graphics);
    fence.frame(art.get(rail.name), 0, 0, rail.width, rail.height,
        dark ? 0x57749e : 0xfff8ef, dark ? 0xffcf9f : 0xffffff);
    fence.flush();
    if (sign.visible) {
        const face = new GroundLayer(sign.graphics);
        const plate = art.get(plaque.frame);
        face.frame(plate, 1, 4, sign.width, sign.height, dark ? 0x352d48 : 0x88523c);
        face.frame(plate, 0, 0, sign.width, sign.height, dark ? 0xd9dcf2 : 0xffffff);
        face.flush();
    }
    const leaves = new GroundLayer(flowers.graphics);
    leaves.frame(art.get(bed.frame), 0, 0, bed.width, bed.height, dark ? 0x93b6de : 0xffffff);
    leaves.flush();
}

/** 地面随布景换色，空石圈和前草随塔位排序。两套静态绘制只在换景、重排时建立。 */
export function paintTowerSite(art: SpriteFrames, earth: Laya.Graphics, base: Laya.Graphics, pad: Laya.Sprite,
    index: number, facing: number, perspective: boolean) {
    const tower = WORLD_ART.buildingGround.tower, dark = art.darkGround;
    // 旧弯路的塔位不按左右交替编号，取实际朝路方向。直道近排多露一簇草。
    const outer = -facing, far = perspective && index < 2, near = !perspective || index >= 4;
    const deep = dark ? 0x2b788f : 0x77983a, light = dark ? 0x5badae : 0xdff59b;
    const leaf = (g: GroundLayer, x: number, y: number, w: number, color: number) =>
        g.frame(art.get("yard_sprig"), x - w / 2, y - w * .39, w, w * .76, color);
    const edging = art.get(tower.paving), shadow = art.get("shadow_actor");
    const soil = new GroundLayer(earth);
    // 试摆③的土斑向草地收，铺石向路侧错开。前缘只留一道窄暗部，避免整圈裸土盖住坡沿。
    soil.frame(art.get(tower.frame), -52 + outer * 4, -35, 104, 46, dark ? 0x385260 : 0xc3a36c);
    soil.frame(edging, -46 + facing * 3, -36, 92, 41, dark ? 0x456b97 : 0xd7bb86);
    soil.frame(shadow, -46, -38, 96, 44, dark ? 0x071c2f : 0x492f22);
    soil.frame(shadow, -38, -25, 83, 31, dark ? 0x011530 : 0x45201a);
    leaf(soil, outer * 39, -15, far ? 15 : 22, deep);
    if (!far) leaf(soil, outer * 41, -13, 14, light);
    soil.flush();

    pad.graphics.clear();
    const front = new GroundLayer(pad.graphics), scale = TOWER_VIEW.emptyScale;
    // 现役石圈母图足点与原塔节点重合。色调替代整层透明，夜里石缝可透地、石面不透地。
    front.frame(art.get("building_tower_pad"), -pad.x * scale, (5 - pad.y) * scale,
        TOWER_VIEW.size * scale, (TOWER_VIEW.size - 6) * scale, dark ? 0x789cca : 0xffedcc);
    const x = outer * (near ? 30 : 27);
    leaf(front, x, -5, far ? 16 : 23, deep);
    leaf(front, x + outer * 7, -3, 15, light);
    if (!far) leaf(front, x - outer * 4, -1.5, 13, dark ? 0x5294b3 : 0xa0c154);
    if (near || !far && outer > 0) {
        leaf(front, facing * (near ? 31 : 25), -4, 17, deep);
        leaf(front, facing * (near ? 30 : 24), -3, 11, light);
    }
    front.flush();

    // 建好后用同一砂岩在路侧垫高一层，草坡一端收回。前缘与铜牌仍按原来的 front 留空。
    const stones = new GroundLayer(base);
    stones.frame(shadow, -85, -119, 174, 158, dark ? 0x28455a : 0xa77746);
    stones.frame(edging, facing * 42 - 39, tower.front - 34, 78, 36, dark ? 0x384566 : 0x95634a);
    stones.frame(edging, -80 + facing * 2, tower.front - 44, 160, 44, dark ? 0x8e9ec0 : 0xfff3da);
    stones.frame(shadow, -58, -39, 118, 43, dark ? 0x191832 : 0x4e2918);
    leaf(stones, outer * 70, -9, far ? 20 : 27, deep);
    leaf(stones, outer * 62, -4, 17, light);
    stones.flush();
    if (dark) {
        // 暖光仅照徽灯下两三块石头，外侧留月光。远处最弱，近处最亮。
        const depth = near ? 1 : far ? 0 : .5;
        drawLightPool(base, 0, -5, 40 + 14 * depth, 31, "#ff902a", .36 + .22 * depth);
        drawLightPool(base, 0, -1, 30, 10, "#ffcf65", .31 + .18 * depth);
    }
}
