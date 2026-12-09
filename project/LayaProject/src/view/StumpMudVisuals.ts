import { RULE } from "../config/RuleConfig";
import type { BattleSimulation, Enemy } from "../game/BattleSimulation";
import type { StumpMud } from "../game/StumpMud";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";
import { HUD, LAYOUT } from "./config/HudConfig";

const POSES = ["idle", "brace", "dig", "release", "sweep", "settle"] as const;
/** 泥团落下后向上下摊开。六块泥斑在常见长短屏覆盖约九成画面，真实触控仍落在底下的场景。 */
const MUD = {
    widthForHeight: .63, drip: .045, fadeStart: .12,
    launchLift: 31, airSize: 37, arc: 46, flights: 3,
    patches: [
        { frame: "fx_stump_mud_left", x: .14, y: .19, alternateY: .17, width: 1.37 },
        { frame: "fx_stump_mud_right", x: .88, y: .19, alternateY: .23, width: 1.36 },
        { frame: "fx_stump_mud_center", x: .52, y: .45, alternateY: .47, width: 1.51 },
        { frame: "fx_stump_mud_left", x: .09, y: .71, alternateY: .68, width: 1.36 },
        { frame: "fx_stump_mud_right", x: .94, y: .76, alternateY: .73, width: 1.36 },
        { frame: "fx_stump_mud_center", x: .52, y: .90, alternateY: .89, width: 1.39 }
    ]
} as const;

export function stumpActionPose(enemy: Enemy, mud: StumpMud) {
    const age = enemy.stump?.elapsed;
    if (age === undefined) return enemy.stump && !enemy.walkDistance ? { body: "enemy_stump_cast_idle" } : undefined;
    const slot = mud.poseEnds.findIndex(end => Math.max(0, age - 1) < end);
    return { body: "enemy_stump_cast_" + POSES[Math.max(0, slot)] };
}

/** 画面层固定在安全视口，不跟随首领和其它战斗对象移动。 */
export class StumpMudVisuals {
    readonly node = new Laya.Sprite();
    private readonly viewport = new Laya.Rectangle();
    private readonly patches: Laya.Sprite[];

    constructor(private readonly art: SpriteFrames) {
        this.node.name = "StumpMudScreen";
        this.node.stackingRoot = true;
        this.node.visible = this.node.mouseEnabled = false;
        this.node.mouseThrough = true;
        this.patches = MUD.patches.map((patch, index) => {
            const sprite = new Laya.Sprite();
            sprite.name = `StumpMudPatch:${index}`;
            sprite.mouseEnabled = false;
            return this.node.addChild(sprite);
        });
    }

    update(battle: BattleSimulation | null, layout: GameLayout) {
        const tick = (battle?.tick ?? 0) - 1;
        const splash = battle && !battle.outcome && this.art.ready("night") ? battle.stumpMud?.at(tick) : undefined;
        this.node.visible = !!splash;
        if (!splash) return;

        const left = Math.max(0, layout.resourcesX - HUD.top.inset);
        const width = LAYOUT.width - left - layout.rightInset;
        const top = layout.safeTop;
        const height = layout.safeBottom - top;
        const size = Math.max(width, height * MUD.widthForHeight);
        this.node.pos(left, top);
        this.viewport.setTo(0, 0, width, height);
        this.node.scrollRect = this.viewport;

        if (tick < splash.lands) {
            const from = projectBattlePoint(layout, splash.origin);
            const scale = battleActorScale(layout, splash.origin.y);
            const t = (tick - splash.starts) / (splash.lands - splash.starts);
            MUD.patches.forEach((patch, index) => {
                const sprite = this.patches[index];
                sprite.visible = index < MUD.flights;
                if (!sprite.visible) return;
                const targetY = (splash.round % 2 ? patch.alternateY : patch.y) * height;
                const startY = from.y - top - MUD.launchLift * scale;
                this.art.applyFrame(sprite, "fx_stump_mud_center", MUD.airSize * scale * (1 + t));
                sprite.pos((from.x - left) * (1 - t) + width * patch.x * t,
                    startY * (1 - t) + targetY * t - MUD.arc * 4 * t * (1 - t) * scale);
                sprite.alpha = 1;
            });
            return;
        }

        const age = (tick - splash.lands) / (splash.expires - splash.lands);
        const fade = Math.max(0, (age - MUD.fadeStart) / (1 - MUD.fadeStart));
        MUD.patches.forEach((patch, index) => {
            const sprite = this.patches[index];
            sprite.visible = true;
            const y = splash.round % 2 ? patch.alternateY : patch.y;
            this.art.applyFrame(sprite, patch.frame, size * patch.width);
            sprite.pos(patch.x * width, (y + age * MUD.drip) * height);
            sprite.alpha = 1 - fade;
        });
    }
}
