/** 720逻辑画布的表现规格。秒均为可暂停的表现秒；不参与伤害、产出或存档。 */
export const FEEDBACK = {
    // 普通爆米花按预览中的鼓起、弹开与错峰抵达节奏，全部跟随可暂停的表现时钟。
    popcorn: { swell: .16, bloom: .12, flight: .43, stagger: .12 },
    // 完整染红只保留0.14秒，仍能看清原有轮廓；多次命中重新计时。
    flashSeconds: .14, flashColor: '#ff6560',
    // 视觉接触后短促衰减，位移是 720 画布像素。身体和挂件使用同一偏移，足点及阴影固定。
    hitShake: { seconds: .10, pixels: 4.2, cycles: 1.5 },
    // 英雄命中沿出手方向后挫，普通怪与首领分别限幅。纯表现位移使用 720 逻辑像素。
    heroRecoil: { seconds: .30, peakSeconds: .065, commonPixels: 34, bossPixels: 19, auraShare: .62 },
    // 脚下有惊喜的普通怪飞散。720 画布像素和可暂停表现秒，仅控制身体弧线和落地收尾。
    blastScatter: { distance: 118, lift: 54, tilt: 55, airSeconds: .43, settleSeconds: .27 },
    // 电棍命中的躯干闪电使用表现秒，独立于怪物的麻痹时间和箭击帧长。
    electricImpactSeconds: .25,
    // 淡紫落地对实际命中的怪单独加重反馈，720 画布像素，不参与塔弹或伤害计算。
    patrolHit: { seconds: .26, shakeSeconds: .19, pixels: 13, cycles: 2, frameSizeScale: 1.48,
        // 旋甩落地的径向回弹，约一帧起动后向外到顶，再回到站位。数值是屏幕逻辑像素。
        recoilSeconds: .28, recoilPeak: .075, commonRecoil: 26, bossRecoil: 14 },
    // 淡紫旋甩直接击杀才会翻转一周。按评审提高升空高度和弹开距离，并延长滞空给玩家看清落地。
    // 距离和高度为屏幕逻辑像素，秒数仅影响死亡演出和等待演出结束的结算。
    patrolDeath: { airSeconds: .78, bossAirSeconds: .85, distance: 88, bossDistance: 52, lift: 120,
        bossLift: 83, turns: 1, squashSeconds: .09, holdSeconds: .18, fadeSeconds: .30, scaleY: .27,
        // 新快投夜在守夜常速下约 550／625 毫秒落地，普通怪／首领沿用原弹开距离、弧高和落地动作。
        fastAir: { airSeconds: .44, bossAirSeconds: .50 } },
    // 用户指定压扁后完整停留0.5秒；两端各用短过渡。可暂停的实际表现秒，不随守夜倍速缩短，不参与结算。
    death: { squashSeconds: .12, scaleY: .22, holdSeconds: .5, fadeSeconds: .24 },
    // 让落点上的弹体至少停留一个30FPS画面；同帧refresh不会提前删掉接触姿态，不改变伤害时点。
    contactSeconds: .045,
    // 其他战技特效仍用既有倍率。三塔命中独立使用定稿尺寸。
    impactScale: 2.5,
    // 巡防和战技的共享命中沿用原 5 帧节拍。
    impact: { fps: 24, frameCount: 5 },
    // 终场命中后留出渲染缓冲，再打开胜负面板。
    finalImpactSeconds: .28,
    // 最后一只怪物淡出后，胜利结算前保留的空场时间（真实表现秒）。
    victoryClearSeconds: .18,
    // 按 720 画布的实际图宽排版，普通标统一 24，细节较多的药瓶和群标稍大。
    // 单行最多三个，更多时平分为上下两行。行距为常驻群标高度加留白，不改变命中位置。
    enemyStatus: { size: 24, gap: 4, singleRowLimit: 3, rowStep: 34, lift: 24, spiceFrame: "loot_chili" },
    poisonMark: { size: 30 },
    // 拉个群即时显标、分批弹起再回落，第一轮共享前收成常驻图标。人数横幅留出一次完整阅读时间。
    groupMark: { size: 28, flashScale: 1.1, popSeconds: .42, peak: 1.65, lift: 10,
        noticeSeconds: 1.35, fadeSeconds: .25, noticeWidth: 336, noticeHeight: 54 },
    // 秋葵减速黏液标按既有头顶状态的逻辑像素大小绘制。透明度与原炮塔状态一致，避免盖过其他状态。
    okraSlowMark: { alpha: .84, frame: "fx_okra_slow_mark" },
    tree: { degrees: 1.6, seconds: .32, oscillations: 1.5 }
} as const;


/** 128 px 定稿设计网格对应既有 160 逻辑像素，供复用箭击的表现保留原有大小。 */
const SHARED_HIT_SIZE = 128 * 1.25;
/** 英雄复用箭击帧时保留 300 逻辑像素的原展示尺度。 */
export const SHARED_HIT = { clip: "fx_impact_arrow", size: SHARED_HIT_SIZE, scale: 300 / SHARED_HIT_SIZE } as const;
/** 320 像素原帧在守夜画布上的显示宽度。樱桃突出单体命中，核桃扩大碎壳散开的可见范围；数值只用于绘制。 */
export const TOWER_HIT_DRAW_WIDTH = { ARROW: 400, STONE: 440, SLOW: 280, PIERCE: 160, PEA: 110, STARFRUIT: 160, POPCORN: 160 } as const;
export const TOWER_IMPACT = {
    // 对应三段已定稿弹药命中序列，帧数及帧率沿用同弹种原时长，影响表现留存而非伤害。
    ARROW: { clip: "fx_tower_cherry_impact", fps: FEEDBACK.impact.fps, frameCount: FEEDBACK.impact.frameCount },
    STONE: { clip: "fx_tower_walnut_impact", fps: 28, frameCount: 8 },
    SLOW: { clip: "fx_tower_okra_impact", fps: 30, frameCount: 8 },
    // 春笋多次接触复用巡防的金色序列；使用较小画布，保持相邻接触可辨。
    PIERCE: { clip: SHARED_HIT.clip, fps: FEEDBACK.impact.fps, frameCount: FEEDBACK.impact.frameCount },
    // 豌豆缩小并着色复用同一组命中帧，短闪之间留出三连发节拍。
    PEA: { clip: SHARED_HIT.clip, fps: 44, frameCount: FEEDBACK.impact.frameCount },
    // 爆米花首次直击与弹花均使用现有金色命中帧，不引入额外的受击资源。
    POPCORN: { clip: SHARED_HIT.clip, fps: FEEDBACK.impact.fps, frameCount: FEEDBACK.impact.frameCount },
    // 杨桃直击与轮击共用金色命中帧，尺寸沿用同为单点命中的春笋。
    STARFRUIT: { clip: SHARED_HIT.clip, fps: FEEDBACK.impact.fps, frameCount: FEEDBACK.impact.frameCount }
} as const;
