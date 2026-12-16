import { LONGLONG } from "./LonglongHeroConfig";

/** 四辈儿首版战前快照。招募沿用龙龙的 24 胜常规卡池，升星只改变分身普攻的百分比。 */
export const SIBEIER = {
    rule: "SIBEIER_PRAYER_V1",
    actorId: "Hero:sibeier", name: "father·四辈儿", givenName: "四辈儿",
    portrait: "sibeier_portrait", spritePrefix: "hero_sibeier", recruitment: LONGLONG.recruitment,
    attackName: "为你祈祷",
    lore: "四辈儿去村口念经，从来不带家伙。有人问他碰见怪物怎么办。他扶了扶黑框眼镜，指着身后说，宋磊来了。再一指，又来一个宋磊。",
    // 一星复制本体普攻的 100%，共用卡牌整数成长。本人不会对敌挥击。
    copyPercent: 100,
    // 用户确认常速秒。到场后首轮计时，间隔从成功起手算，持续时间从生效帧算。
    // 以原稿翻书、低头、抬手、睁眼四张图接回抬手和翻书，收势不增加图集帧。
    prayer: {
        first: 2, interval: 8, release: .5, pose: .75, duration: 4,
        damage: 6, movement: 2, attackSpeed: 4, tip: "感谢father！", tipSeconds: 1,
        frames: [[0, 0], [.15, 1], [.35, 2], [.5, 3], [.625, 2], [.69, 0]]
    },
    // 五张抛书原画，生效后按反序落回手里。分身独立参战，禁止再触发技能和经济事件。
    copy: {
        name: "上帝造人", first: 6, interval: 15, release: .75, pose: 1, duration: 12,
        frames: [[0, 0], [.15, 1], [.3, 2], [.45, 3], [.6, 4], [.79, 3], [.84, 2], [.895, 1], [.95, 0]]
    },
    // PRAY 和 COPY 使用独立的战斗随机流。缺少目标或重复读档都不扰动村庄或其他队员。
    prayerSeed: 0x50524159, copySeed: 0x434f5059,
    // 以城门外的路幅为基准交替走两侧，分身留出一个身位，统一交由道路边界约束。
    patrol: { depths: [113, 177, 91, 145], offsets: [-.24, .1, .25, -.08], pause: .8, copyGap: 52 }
} as const;
