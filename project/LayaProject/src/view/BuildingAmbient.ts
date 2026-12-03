import { SpriteFrames } from "./SpriteFrames";

const GATE_DOOR_CLIP = "motion_gate_doors";
/** PCB 焊点与排风口实测自 188×158 门面图。时长为画面秒，随建筑缩放及暂停。 */
const FACTORY_MOTION = {
    sourceWidth: 188, fan: { x: 152.5, y: 57, radius: 5.5, turnsPerSecond: .8 },
    traces: [[78, 109], [87, 110], [94, 105], [102, 105], [109, 100], [116, 101]],
    scanSeconds: 2.2, rampSeconds: .38,
} as const;

/** Local clips only replace the sprite attached to the moving component. */
export class BuildingAmbient {
    private time = 0;
    private night = false;
    private gateElapsed: number | null = null;
    private nodes: { node: Laya.Sprite; clip: string }[] = [];
    private factory?: { rotor: Laya.Sprite; lights: Laya.Sprite[]; phase: number; power: number };
    constructor(private readonly art: SpriteFrames) {}
    clear() { this.nodes.length = 0; }
    reset() {
        this.time = 0; this.night = false; this.gateElapsed = null;
        if (this.factory) {
            this.factory.phase = this.factory.power = this.factory.rotor.rotation = 0;
            this.factory.lights.forEach(light => light.alpha = 0);
        }
    }
    bind(node: Laya.Sprite) {
        const clip = node.name === "GateDoors" ? GATE_DOOR_CLIP :
            node.name.startsWith("Loop:") ? node.name.slice("Loop:".length) : null;
        if (clip) this.nodes.push({ node, clip });
    }
    bindFactory(body: Laya.Sprite) {
        const motion = FACTORY_MOTION, vent = motion.fan;
        const layer = body.addChild(new Laya.Sprite()).scale(body.width / motion.sourceWidth, body.width / motion.sourceWidth);
        layer.name = "FactoryMachinery";
        layer.mouseEnabled = false;
        const housing = layer.addChild(new Laya.Sprite()).pos(vent.x, vent.y).scale(.91, 1.1);
        housing.graphics.drawCircle(0, 0, vent.radius, "#484447");
        const rotor = housing.addChild(new Laya.Sprite());
        rotor.name = "FactoryFanRotor";
        for (let i = 0; i < 3; i++) {
            const blade = rotor.addChild(new Laya.Sprite());
            blade.rotation = i * 120;
            blade.graphics.drawPoly(0, 0, [0, 0, -1, -2, .2, -4.9, 2.3, -4.3, 1.6, -1.2], "#b6c6c6");
        }
        rotor.graphics.drawCircle(0, 0, 1.15, "#d1d7cf");
        const grille = housing.addChild(new Laya.Sprite());
        for (const y of [-2.5, 0, 2.5]) grille.graphics.drawLine(-4.2, y, 4.2, y, "rgba(48,51,49,0.60)", .7);
        const lights = motion.traces.map(([x, y], index) => {
            const light = layer.addChild(new Laya.Sprite()).pos(x, y);
            light.name = `FactoryTrace:${index}`;
            light.graphics.drawCircle(0, 0, 3.8, "rgba(60,233,196,0.28)");
            light.graphics.drawCircle(0, 0, 1.95, "#97fff1");
            light.alpha = 0;
            return light;
        });
        this.factory = { rotor, lights, phase: 0, power: 0 };
    }
    advance(delta: number, night: boolean, working: boolean, factoryWorking = false) {
        this.time += delta;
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
        const factory = this.factory;
        if (factory) {
            const { fan, scanSeconds, rampSeconds } = FACTORY_MOTION;
            factory.power = Math.max(0, Math.min(1, factory.power + delta / rampSeconds * (factoryWorking ? 1 : -1)));
            const travel = delta * factory.power;
            factory.phase = (factory.phase + travel) % scanSeconds;
            factory.rotor.rotation = (factory.rotor.rotation + travel * fan.turnsPerSecond * 360) % 360;
            const count = factory.lights.length, head = factory.phase / scanSeconds * count;
            factory.lights.forEach((light, index) => {
                const offset = (head - index + count) % count;
                const distance = Math.min(offset, count - offset);
                light.alpha = Math.max(0, 1 - distance / 1.35) * factory.power;
            });
        }
    }
}
