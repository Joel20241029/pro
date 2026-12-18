import { ERJIE } from "./ErjieHeroConfig";
import { SIBEIER } from "./SibeierHeroConfig";
import { CAODAZHUANG } from "./CaodazhuangHeroConfig";
import { MAGUOCHENG } from "./MaguochengHeroConfig";
import { HANDA } from "./HandaHeroConfig";
import { MENGZHAOYI } from "./MengzhaoyiHeroConfig";
import { MINGBO } from "./MingboHeroConfig";
import { ZHOUBO } from "./ZhouboHeroConfig";
import { LONGLONG } from "./LonglongHeroConfig";
import { DELIVERY_HERO } from "./DeliveryHeroConfig";
import { ERBAI } from "./ErbaiHeroConfig";
import { ERNAN } from "./ErnanHeroConfig";
import { HERO, SONGLEI } from "./HeroConfig";
import { ZHAIYI } from "./ZhaiyiHeroConfig";
import { ZHAO } from "./ZhaoHeroConfig";
import { XUCHAO } from "./XuchaoHeroConfig";

/** 开局奖励覆盖一次合成。常规卡池前三位从首夜开放，其余沿用原招募波数。 */
export const HERO_CARD_ROSTER = [
    { ...HERO, opensAfter: 0 }, { ...DELIVERY_HERO, opensAfter: 0 }, { ...SONGLEI, opensAfter: 0 },
    { ...ZHAO, opensAfter: ZHAO.recruitment.waves }, { ...ERNAN, opensAfter: ERNAN.recruitment.waves },
    { ...ZHAIYI, opensAfter: ZHAIYI.recruitment.waves }, { ...ERBAI, opensAfter: ERBAI.recruitment.waves },
    { ...XUCHAO, opensAfter: XUCHAO.recruitment.waves },
    { ...LONGLONG, opensAfter: LONGLONG.recruitment.waves },
    { ...ZHOUBO, opensAfter: ZHOUBO.recruitment.waves },
    { ...MINGBO, opensAfter: MINGBO.recruitment.waves },
    { ...MENGZHAOYI, opensAfter: MENGZHAOYI.recruitment.waves },
    { ...HANDA, opensAfter: HANDA.recruitment.waves },
    { ...MAGUOCHENG, opensAfter: MAGUOCHENG.recruitment.waves },
    { ...CAODAZHUANG, opensAfter: CAODAZHUANG.recruitment.waves },
    { ...SIBEIER, opensAfter: SIBEIER.recruitment.waves },
    { ...ERJIE, opensAfter: ERJIE.recruitment.waves }
] as const;

/** 已解锁的英雄在需要完整形象的界面共用独立全身立绘。 */
export function heroFullPortrait(hero: { spritePrefix: string }) {
    return `portrait_${hero.spritePrefix}_full`;
}

/** 寿命按正式守村胜负各消耗一天，晚年和预警阈值只影响表现。 */
export const HERO_CARDS = {
    recruitCards: 4, starCardOffset: 1, startingYears: 30, elderYears: 6, warningYears: 3,
    /** 二百与孟昭易新增活动来源，合成改用 6 张，每次升星在原门槛上加 1 张。 */
    eventHeroes: { ids: [ERBAI.actorId, MENGZHAOYI.actorId], recruitCards: 6, extraStarCards: 1 },
    // 旧规则第 3 胜必掉卡，存档中最多记录 2 次未掉。该上限只用于校验旧档。
    wishPity: 6,
    // 与家庭和世界独立的随机流，改卡池不影响原人口或敌人分布。
    randomMask: 0x95de246b
} as const;
