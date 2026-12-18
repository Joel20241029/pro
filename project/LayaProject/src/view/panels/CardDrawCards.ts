import { ERJIE } from "../../config/ErjieHeroConfig";
import { SIBEIER } from "../../config/SibeierHeroConfig";
import { CAODAZHUANG } from "../../config/CaodazhuangHeroConfig";
import { HANDA } from "../../config/HandaHeroConfig";
import { MENGZHAOYI } from "../../config/MengzhaoyiHeroConfig";
import { LONGLONG } from "../../config/LonglongHeroConfig";
import { MINGBO } from "../../config/MingboHeroConfig";
import { MAGUOCHENG } from "../../config/MaguochengHeroConfig";
import { ZHOUBO } from "../../config/ZhouboHeroConfig";
import { HERO_CARD_ROSTER, heroFullPortrait } from "../../config/HeroCardConfig";
import { HERO, SONGLEI } from "../../config/HeroConfig";
import { XUCHAO } from "../../config/XuchaoHeroConfig";
import { DELIVERY_HERO } from "../../config/DeliveryHeroConfig";
import { ZHAO } from "../../config/ZhaoHeroConfig";
import { ERNAN } from "../../config/ErnanHeroConfig";
import { ZHAIYI } from "../../config/ZhaiyiHeroConfig";
import { ERBAI } from "../../config/ErbaiHeroConfig";
import { PATROL_CARD_ART, PATROL_MODE } from "../../config/PatrolConfig";
import { tacticDefinition } from "../../config/TacticConfig";
import type { CardId } from "../../game/CardDraw";
import { heroInfoUnlocked } from "../../game/HeroCollection";
import type { GameState } from "../../game/GameState";
import type { PanelContext } from "./PanelContext";

/** 按现有卡图实际不透明边界标注头部高度。只用于合成前的头像，高清立绘仍使用原帧。 */
const CARD_HEAD_HEIGHT: Readonly<Record<string, number>> = {
    [HERO.portrait]: 120 / 144, [DELIVERY_HERO.portrait]: 94 / 169,
    // 宋磊正面站姿从发顶到下巴含上方透明边共 114 像素，合成前的头像裁到衣领上沿。
    [SONGLEI.portrait]: 114 / 180,
    [ZHAO.portrait]: 94 / 180, [ERNAN.portrait]: 102 / 180,
    // 翟毅第五版站姿卡图高 180 像素，未合成时保留额头到下巴的完整轮廓。
    [ZHAIYI.portrait]: 109 / 180,
    [ERBAI.portrait]: 92 / 180, [LONGLONG.portrait]: 60 / 98,
    // 徐超新版正面待机裁透明边后高 96，保留发顶到下巴的 60 像素，限未合成头像。
    [XUCHAO.portrait]: 60 / 96,
    [ZHOUBO.portrait]: 53 / 96, [MINGBO.portrait]: 108 / 180, [MENGZHAOYI.portrait]: 58 / 100, [HANDA.portrait]: 59 / 95,
    // 马国成卡图只取头和少量领口，按源图头顶至下颌的 116 像素计算裁剪。
    [ERJIE.portrait]: 128 / 115,
    [MAGUOCHENG.portrait]: 116 / 128,
    // 图集裁透明边后起点 y=2，可见高度 122。保留下颌至 y=116 和嘴角下方的痣。
    [CAODAZHUANG.portrait]: 115 / 122,
    // 四辈儿方形头像由正面整帧裁出，保留镜框与白领。
    [SIBEIER.portrait]: 109 / 125
};

export function cardDrawArt(s: GameState, id: CardId) {
    if (id === PATROL_MODE.spin || id === PATROL_MODE.rapid)
        return { name: PATROL_CARD_ART[id].name, portrait: PATROL_CARD_ART[id].icon, category: "淡紫儿技能" as const };
    const hero = HERO_CARD_ROSTER.find(entry => entry.actorId === id);
    if (hero) {
        const unlocked = heroInfoUnlocked(s, hero.actorId);
        return { name: unlocked ? hero.name : "未合成英雄", portrait: unlocked ? heroFullPortrait(hero) : hero.portrait,
            headOnly: !unlocked,
            category: "英雄" as const };
    }
    const tactic = tacticDefinition(id);
    return { name: tactic.name, portrait: tactic.icon, category: "战技" as const };
}

export function drawCardImage(ctx: PanelContext, parent: Laya.Sprite, id: string, x: number, y: number, width: number, height = width, headOnly = false) {
    if (!headOnly) return ctx.ui.image(parent, id, x, y, width, height);
    const { rect } = ctx.art.contentBounds(id);
    const headHeight = rect.h * CARD_HEAD_HEIGHT[id];
    const scale = Math.min(width / rect.w, height / headHeight);
    const visible = headHeight * scale;
    const head = parent.addChild(new Laya.Sprite()).pos(x, y + (height - visible) / 2).size(width, visible);
    head.name = "HeroCardHead";
    head.mouseEnabled = false;
    head.scrollRect = new Laya.Rectangle(0, 0, width, visible);
    ctx.ui.image(head, id, 0, 0, width, rect.h * scale);
    return head;
}
