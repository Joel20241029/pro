import { HERO_CARD_ROSTER } from "../../config/HeroCardConfig";
import { HERO } from "../../config/HeroConfig";
import { PATROL_CARD_ART, PATROL_MODE } from "../../config/PatrolConfig";
import { tacticDefinition } from "../../config/TacticConfig";
import type { CardId } from "../../game/CardDraw";

export function cardDrawArt(id: CardId) {
    if (id === PATROL_MODE.spin || id === PATROL_MODE.rapid)
        return { name: PATROL_CARD_ART[id].name, portrait: PATROL_CARD_ART[id].icon, category: "淡紫儿技能" as const };
    const hero = HERO_CARD_ROSTER.find(entry => entry.actorId === id);
    if (hero) return {
        ...hero, portrait: hero.actorId === HERO.actorId ? `portrait_${hero.spritePrefix}_full` : hero.portrait,
        category: "英雄" as const
    };
    const tactic = tacticDefinition(id);
    return { name: tactic.name, portrait: tactic.icon, category: "战技" as const };
}
