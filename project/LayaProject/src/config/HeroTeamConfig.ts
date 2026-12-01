import { ZHAIYI } from "./ZhaiyiHeroConfig";
import { DELIVERY_HERO } from "./DeliveryHeroConfig";
import { HERO, SONGLEI } from "./HeroConfig";
import { ZHAO } from "./ZhaoHeroConfig";

/** 多人战前名单按槽位先后派出。时间为战斗秒，暂停和瞄准减速与其他战斗时序一致。 */
export const HERO_TEAM = {
    rules: "STAGGERED_TEAM",
    limit: 3,
    /** 首次离村拉开距离，后续按各英雄的出战和休息时间独立轮换。 */
    entrySeconds: 2.4,
    /** 同类进退动作最小间隔，只延后发生冲突的动作，避免整队同帧进退。 */
    separationSeconds: 1.35,
    // 较短的组队轮换限制多人整夜叠加输出。控制型缩短在外时间，二楠仍整夜在场。
    profiles: {
        [HERO.actorId]: { fightSeconds: 18, restSeconds: 10 },
        [DELIVERY_HERO.actorId]: { fightSeconds: 16, restSeconds: 12 },
        [SONGLEI.actorId]: { fightSeconds: 15, restSeconds: 11 },
        [ZHAO.actorId]: { fightSeconds: 13, restSeconds: 13 },
        [ZHAIYI.actorId]: ZHAIYI.tour
    }
} as const;
