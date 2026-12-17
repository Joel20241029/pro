/** 宋氏电疗。正式守村第 35 波守住起发号，按设备自然日限制发号量。 */
export const CLINIC = {
    title: "宋氏电疗", unlockWaves: 35, dailyLimit: 10,
    /** 仅作开场白，前四句同时用于识别旧档中已扣号的患者。 */
    lines: ["大夫，我下面有点痒", "大夫，帮我揉揉", "里面好像进东西了", "屁股上长了个大包"],
    /** 预演的三次放电。秒数和指数控制指针加速，绿区起点按整数百分比在 min 至 max 间抽取以符合存档要求，宽度是全表比例。 */
    pulses: [
        { seconds: 2.2, exponent: 1, min: 37, max: 37, width: .30 },
        { seconds: 1.9, exponent: 1.35, min: 12, max: 26, width: .23 },
        { seconds: 1.7, exponent: 1.66, min: 50, max: 69, width: .18 }
    ],
    /** 保留四档诊金。全中、部分命中、零中以欠电或过载居多分别结算，试玩只显示。 */
    fees: { perfect: 12, normal: 8, low: 5, hot: 6 }
} as const;
