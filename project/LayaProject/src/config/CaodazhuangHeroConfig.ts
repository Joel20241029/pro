import { LONGLONG } from "./LonglongHeroConfig";

/** 曹大壮战前快照。与龙龙同档、同基础攻速，一星单发伤害按确认的强力远程设定。 */
export const CAODAZHUANG = {
    // V1 的普攻和连发沿用原龙龙射程，V2 独立调整。按开夜时的版本恢复，已射出的追踪弹继续飞行。
    rule: "CAODAZHUANG_BURST_V2",
    legacy: { rule: "CAODAZHUANG_BURST_V1", range: LONGLONG.note.range },
    actorId: "Hero:caodazhuang",
    name: "伦巴腰王·曹大壮",
    givenName: "大壮",
    portrait: "caodazhuang_portrait",
    spritePrefix: "hero_caodazhuang",
    attackName: "弹弓射腰子",
    lore: "大壮跳伦巴讲究腰劲，守村也一样。腰子一上弹弓，他就把兜里的钱数了个遍：够吃几串，就打几串！",
    recruitment: LONGLONG.recruitment,
    // 确认的一星基础伤害，普攻与连发主弹共用。新开战斗按星级写入攻击快照，分弹沿用主弹半伤。
    damage: 120,
    // interval 沿用战斗秒。其余时间是审定 GIF 常速实秒，四格普攻第 3 格离手，飞行 7 格（20 fps）。
    shot: {
        // 按新版弹弓审定的主弹锁定距离（地图单位），不影响命中点选取分弹的半径。
        range: 175, interval: LONGLONG.note.interval,
        draw: .15, windup: .40, recover: .55, pose: .75, flight: .35,
    },
    burst: {
        name: "有钱就得吃腰子", speech: "有钱就得吃腰子！", depletedSpeech: "多可恨呐！",
        // 只在可支付、已冷却的普攻命中时抽签。CDZB 独立域不推动其他英雄或村庄的随机数。
        chance: 12, randomDomain: 0x43445a42, cooldown: 10,
        // 连发定速，不叠攻速。可用余额限定持续时间，每对主弹的第二发离手才记账。
        seconds: 5, maximum: 20, shotsPerCoin: 2,
        // 审定连发每五格循环，首格准备后两格拉伸、两格离手、一格收势。
        firstRelease: .15, draw: .10, recoil: .10,
        // 腰爆按命中点选另外三只，按主弹快照结算。三颗分弹分别飞行 6、7、8 格，错峰反馈。
        radius: 160, targets: 3, ratio: .5, flights: [.30, .35, .40],
    },
} as const;
