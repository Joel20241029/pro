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
    { ...ZHOUBO, opensAfter: ZHOUBO.recruitment.waves }
] as const;

/** 已解锁的英雄在需要完整形象的界面共用独立全身立绘。 */
export function heroFullPortrait(hero: { spritePrefix: string }) {
    return `portrait_${hero.spritePrefix}_full`;
}

/** 胜波和抽卡各自计保底。起始寿命按胜场消耗，晚年和预警阈值只影响表现。 */
export const HERO_CARDS = {
    recruitCards: 4, starCardOffset: 1, startingYears: 30, elderYears: 6, warningYears: 3,
    victoryPercent: 35, victoryPity: 3, wishPity: 6,
    // 与村民家谱近似的容量，代数单独保存，裁剪记录不影响同名后代。
    historyLimit: 60,
    // 与家庭和世界独立的随机流，改卡池不影响原人口或敌人分布。
    randomMask: 0x95de246b
} as const;
