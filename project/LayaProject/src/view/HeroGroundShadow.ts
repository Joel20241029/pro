import type { SpriteFrames } from "./SpriteFrames";

/** At the common standing scale, use a fixed soft footprint across alternate steps. */
export function drawHeroGroundShadow(shadow: Laya.Sprite, art: SpriteFrames, frame: string,
    at: { x: number; y: number }, width: number, mirrored = false) {
    const { pivot, sourceSize, groundContact } = art.contentBounds(frame);
    if (!groundContact) throw new Error("英雄帧缺少阴影接地点：" + frame);
    const scale = width / sourceSize.w;
    shadow.pos(at.x + (groundContact.x - pivot.x) * scale * (mirrored ? -1 : 1),
        at.y + (groundContact.y - pivot.y) * scale);
}
