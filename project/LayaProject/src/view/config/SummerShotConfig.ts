// 由 res/source/prologue/compose.cjs 生成。按定稿的秒数和 720 × 1280 构图同步字幕与双手。
export const SUMMER_LINES = [
    [3.68, 6.55, 876], // 那年照相，
    [4.34, 6.55, 964], // 咱们还嫌挤。
    [6.56, 9.9, 876], // 这些年，咱们都长大了，
    [7.55, 9.9, 962], // 各奔东西。
    [9.91, 13.83, 876], // 我才明白，
    [10.67, 13.83, 962], // 想再这么挤一回，有多难。
    [13.84, 16.97, 919], // 如今，战火烧到了文明里村。
    [16.98, 23.57, 834], // 老兄弟们，还能再聚一回吗？
    [18.48, 23.57, 930], // 就像照片里那样，
    [19.55, 23.57, 1024], // 肩挨着肩，守住咱们的家。
] as const;
// 每格在母图中的宽度、虎口局部锚点和掌宽补偿，拇指层与手臂共用。
export const SUMMER_GRIPS = [
    [376, 210, 428, 1],
    [412, 240, 429, 0.977],
    [466, 239, 430, 0.946],
] as const;

// 首次合成的镜头焦点，和清晰遮片共用母图坐标。
export const SUMMER_FRIENDS = {
    "Hero:erjie": { key: "erjie", x: -354, y: -174 },
    "Hero:handa": { key: "handa", x: -242, y: -160 },
    "Hero:mingbo": { key: "mingbo", x: -137, y: -174 },
    "Hero:songlei": { key: "songlei", x: 232, y: -161 },
    "Hero:caodazhuang": { key: "caodazhuang", x: 93, y: -168 },
    "Hero:delivery": { key: "delivery", x: -29, y: -176 },
    "Hero:erbai": { key: "erbai", x: -314, y: -49 },
    "Hero:zhaiyi": { key: "zhaiyi", x: 314, y: -56 },
    "Hero:longlong": { key: "longlong", x: 166, y: -52 },
    "Hero:maguocheng": { key: "maguocheng", x: -74, y: -60 },
    "Hero:ernan": { key: "ernan", x: 37, y: -52 },
    "Hero:sibeier": { key: "sibeier", x: -181, y: -37 },
    "Hero:zhoubo": { key: "zhoubo", x: 248, y: 91 },
    "Hero:mengzhaoyi": { key: "mengzhaoyi", x: -274, y: 107 },
    "Hero:xuchao": { key: "xuchao", x: -159, y: 102 },
    "Hero:zhaoliang": { key: "zhaoliang", x: 138, y: 88 },
    "Hero:zhizhuo": { key: "zhizhuo", x: -21, y: 95 },
} as const;
