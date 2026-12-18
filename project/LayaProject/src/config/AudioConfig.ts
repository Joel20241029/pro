import { ACTIVITY_AUDIO_ROOT } from "./ResourceConfig";

/** 原生音乐只用一条循环，音量低于前景反馈；不随战斗倍速，遵循系统静音。 */
/** 原创单声道小音频；日间舒缓、夜间加快节奏，点击独立音轨。音量仅改变听感，不参与规则。 */
export const MUSIC = { file: "village_loop.mp3", battleFile: "battle_loop.mp3", clickFile: "ui_click.mp3", volume: .3, battleVolume: .25, clickVolume: .35,
    // 与开村定稿同长，轻点课桌起播一次。独占音乐通道，不随战斗倍速。
    prologue: { file: "first_summer.mp3", volume: .55, seconds: 24 },
    // doc/tech/46：防塔共用短炮声；按现实时间限频，最高档（实际倍率3）与齐射不叠成噪声，不参与战斗计时。
    tower: { file: "tower_fire.mp3", volume: .22, intervalMs: 120 },
    // 一盘仅启动、弹出各响一次按键。卷盘声仅在倒放段循环，暂停和倍速都跟战斗阶段对齐。
    rewindSnap: { file: "rewind_snap.mp3", volume: .42, intervalMs: 0 },
    rewindMotor: { file: "rewind_motor.mp3", volume: .29 },
    // 小怪和首领共用 0.43 秒喉音。两次播放留出 20 毫秒余量，密集击杀不会打断尾音。
    defeat: { file: "enemy_defeat.mp3", volume: .27, intervalMs: 450 },
    // 淡紫儿脱手后循环播放轻风声，音量低于落地瞬态；时长由真实在飞状态决定。
    patrolFlight: { file: "patrol_flight.mp3", volume: .24 },
    // 每次真实落地只产生一个事件，空砸和群体命中使用同一声，无需现实时间限频。
    patrolLanding: { file: "patrol_landing.mp3", volume: .36, intervalMs: 0 },
    // 屎来运转整次施放共用一声滚动。约 0.2 秒的爆裂音按听感限频，合并同时命中的多颗球。
    dungRoll: { file: "dung_roll.mp3", volume: .30, intervalMs: 0 },
    dungSplat: { file: "dung_splat.mp3", volume: .34, intervalMs: 180 },
    // 机关枪每次实际扣弹播放一次发射声，使用原试听稿的音量。
    rapidFire: { file: "patrol_rapid_fire.mp3", volume: .30, intervalMs: 0 },
    // 所有英雄共用实际命中的短击声。50 毫秒间隔防重播，保留三倍速下相距约 83 毫秒的双瓶接触。
    heroHit: { file: "hero_hit.mp3", volume: .35, intervalMs: 50 },
    // 一袋落地只发一次餐盒与汤汁声，群伤不会叠音。
    deliverySplash: { file: "delivery_splash.mp3", volume: .38, intervalMs: 0 },
    // 村委会彩蛋机的三段短音，分别随进水、弹蛋和裂壳开始。走现有声音开关，音量按白天背景音乐混合。
    heroDraw: {
        flush: { file: "hero_draw_flush.mp3", volume: .37, intervalMs: 0 },
        pop: { file: "hero_draw_pop.mp3", volume: .46, intervalMs: 0 },
        reveal: { file: "hero_draw_reveal.mp3", volume: .41, intervalMs: 0 }
    },
    // 三次电疗共用，放电锁定期间不接受下一击，故无需额外节流。
    clinic: {
        low: { file: "clinic_low.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .32, intervalMs: 0 },
        hit: { file: "clinic_hit.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .35, intervalMs: 0 },
        hot: { file: "clinic_hot.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .29, intervalMs: 0 }
    },
    // 吃腰子单次手势和倒数短音，沿用活动音频目录。动作时间轴负责去重，木梆让位给咬串和亮卡。
    bbq: {
        bite: { file: "bbq_bite.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .44, intervalMs: 0 },
        chew: { file: "bbq_chew.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .44, intervalMs: 0 },
        flick: { file: "bbq_flick.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .37, intervalMs: 0 },
        oops: { file: "bbq_oops.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .40, intervalMs: 0 },
        gold: { file: "bbq_gold.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .32, intervalMs: 0 },
        wood: { file: "bbq_wood.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .26, intervalMs: 0 }
    },
    // 521 机械转轴低于按钮声，停稳后的大奖与空奖各播一次。音量只影响当地混音。
    // 4.615 秒快板是派送分镜背景。活动前后恢复当时的村庄背景音乐。
    express: { file: "express_kuaiban.mp3", volume: .72 },
    laohu: {
        spin: { file: "game521_spin.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .24, intervalMs: 0 },
        jackpot: { file: "game521_jackpot.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .42, intervalMs: 0 },
        miss: { file: "game521_miss.mp3", root: ACTIVITY_AUDIO_ROOT, volume: .29, intervalMs: 0 }
    }
} as const;

export type HeroDrawCue = keyof typeof MUSIC.heroDraw;
export type BarbecueCue = keyof typeof MUSIC.bbq;
export type LaohuCue = keyof typeof MUSIC.laohu;
