import { PATROL, PATROL_SPIN_ACTOR_FRAME } from "../../config/PatrolConfig";
import { HERO } from "../../config/HeroConfig";

/** GameLayout 的 720 逻辑像素布局参数。
 * 只决定屏幕映射、阅读尺寸和居民区高度，不修改 PATH/PADS、射程或生长速度。
 * 资源条避让微信胶囊，回收的顶部间距交给地图。
 */
export const LAYOUT = {
    width: 720,
    // 悬浮底栏与清晨摘要共用 190 逻辑像素，地图装饰继续铺到手势区。
    footerHeight: 190, battleMax: 700, villageMin: 260, battleMin: 440, battleRatio: .68,
    // 高清共同画布含完整四向动作留白；按2026-11-13反馈再放大约7%，足点/速度不变，步幅随显示尺寸换算。
    personMin: 86, personMax: 90, personBase: 56, personGrowthHeight: 300, personGrowthStep: 40,
    // 390逻辑宽对照后确定：地图村民放大5%，保留足点及行走目标。砍树接触检查覆盖6个成年模型和5棵树。
    personDisplayScale: 1.05,
    // 战场北端多露出86逻辑像素草地，给首塔12级武器及升级回弹留顶边空隙；居民区和总地图高度不变。
    // 第五塔在道路北段，北端多留20逻辑单位以容纳最高寒塔；仍固定城墙830，保持地图/寻路同一映射。
    referenceTop: 140, referenceGate: 830, referenceBattleHeight: 690, referenceVillageHeight: 208
} as const;
/** 当前六塔画幅的确认稿。最多给守村路增加 148 逻辑像素，短屏保留房屋与村内通路。 */
export const COMPACT_VILLAGE = {
    roadGain: 148, villageRatio: .34, minimumVillageHeight: 188,
    // 村内人物单独缩放，防塔仍受炮口、HUD 和塔名的净空限制。
    actorScale: .84, towerBoost: 1.17,
    // 按两侧屋檐分别腾出空间。左侧住宅足点略靠后，留出前景树丛和底栏间隙。
    houseFrontDepth: .975, gateGap: 10, rowGap: 7
} as const;
/** 常驻 HUD 的坐标、尺寸与图文间距，单位为逻辑像素。
 * 只管理显示和点击区域；塔标签偏移不得用于战斗或寻路，城门血量始终按同一中心对齐。
 */
export const HUD = {
    // 左上同框读数可与微信胶囊同排；给可能出现的「更多游戏」留出左侧宽度。
    top: { inset: 14, menuGap: 8, moreGamesWidth: 170, sideGap: 13,
        // 夜间读数与状态共用左侧窄列，给中央入场的怪物留出可见宽度。
        statusGap: 8, statusHeight: 36, statusWidth: 239, nightStatusWidth: 156 },
    // 720 宽布局下，右侧活动的图文按圆形正面的中心排布。
    activity: { right: 10, size: 108, gap: 10, icon: 38, iconY: 22, textY: 58, font: 23 },
    // 主面板左右圆钮按功能分类着色。规格以 720 宽画布为准，只影响底色、图文和红点的画面占用。
    sideButton: {
        skins: {
            regular: { fill: "#F4D6A0", rim: "#BC884C" },
            system: { fill: "#A7D1F0", rim: "#648FAD" },
            activity: { fill: "#D3B9EF", rim: "#9979BA" }
        },
        outline: "#674832", highlight: "#FFF5DA", textInset: 10, textHeight: 28,
        // 长文案抬高到圆内更宽的一段，两端避开底边弧线。
        longCaption: { minLength: 4, font: 19, inset: 14, rise: 4 },
        decoration: { outlineWidth: 3, rimDrop: 4, highlightRadius: 3.5 },
        dot: { size: 34, inset: 16 }
    },
    // 共用一块纯色底，两个单元各自居中，容纳缩写余额和三位数人口。
    resource: { width: 269, height: 57, radius: 16, cellInset: 7, font: 28 },
    // 直道村庄的山石门按人物通行高度绘制，血条在拱顶留出间隙。连发时读数仍在门脚下方。
    gate: { x: 304, width: 112, font: 22, height: 28, stroke: 1.5, barTop: -76, rapidBarBottom: 70,
        stoneArchBarTop: -140,
        // 路面中席留给英雄，城门读数放在门内侧正下方。
        fieldBarBottom: 58,
        // 短屏仍为旋转双人的头顶和起手预留净空，单位为逻辑像素。
        spinActorGap: 18, barWidth: 88, barHeight: 7, barInset: 2, fillWidth: 84, fillHeight: 3, dangerRatio: .35 },
    // 四塔说明贴近足底（pad.y-95+124*15/16），统一居中且不按塔位左右偏移。
    // 20号字、2px行距和轻描边让长精英名也与短屏城门分开；144宽保持两行，点击区另按放大后的塔身配置。
    tower: { hitX: -68, hitY: -98, hitWidth: 136, hitHeight: 152, labelWidth: 144, top: 24, font: 20, leading: 2, stroke: 1.5, occupiedHeight: 44, emptyHeight: 28 },
    // 加号挂在空底座中心，较明显的呼吸帮助找出可建位置。命中区域仍用固定矩形。
    towerBuildHint: { size: 42, centerAbovePad: 29, hitHeight: 176, seconds: 1.65, amplitude: .16 },
    // 按钮右上角28px矢量红点，圆心内缩7px，约14px手机显示；随 buttonFace 按压，不遮图文。
    // 仅底部村务按钮使用，地图防塔不再放红点。
    // 所有可操作和新战技红点共用放大 1.5 倍后的尺寸；内收重定中心以保留边框留白。
    actionDot: { size: 42, inset: 14 },
    // 白天开始守夜及夜间战技共用的圆钮底图。盾牌、战技图标及文字分别叠绘。
    roundButtonSkin: "button_heart_round",
    /** 白天三项村务和三项战斗养成围绕主按钮排列，主按钮保持圆形并为底部手势留出净空。
     */
    footer: {
        // 白天用两张独立的读数牌；整块空白仍属于地图。来敌保留完整牌面的热区。
        info: { x: 25, y: 9, width: 224, height: 42, font: 23, radius: 13 },
        wave: { x: 471, y: 9, width: 224, height: 42, font: 24 },
        // 盾牌与四字按钮文案居中，保留圆钮边缘留白。
        start: { x: 274, y: 8, size: 172, icon: 70, iconY: 17, textX: 29, textY: 90, textWidth: 114, textHeight: 36, font: 28 },
        // 720 宽下六块可见面宽 80，90 宽的触控区域相邻不重叠，中央 172 宽的主按钮不动。
        navigation: { xs: [7, 97, 187, 453, 543, 633], y: 61, width: 80, hitWidth: 90, height: 112,
            icon: 49, iconY: 12, textX: 4, textY: 67, textHeight: 34, font: 25, patrolFont: 22, dot: { size: 24, inset: 13 } },
        // 清晨和失败的系统摘要独立成牌，并为下一行入口和安全区预留高度。
        summary: { x: 28, y: 9, width: 664, height: 79, inset: 12, font: 23, navigationY: 99 }
    },
    /** 守夜底栏上方固定暂停，下一行按已装配数量居中。 */
    night: {
        // 首夜战技和首次入群说明在底栏短显。只限制教学时长，不影响战技持续或冷却。
        lessonSeconds: 4,
        // 夜况在退出和暂停之间缩排，两边热区与三战技圆钮保持间距。
        status: { x: 190, y: 3, width: 340, height: 37, font: 22, radius: 12 },
        exitX: 11,
        // 100 方形热区进入 320 宽屏仍有 44 点；奶油按钮的可见高度较小，给战技让出视觉空间。
        pause: { x: 609, y: 14, width: 100, height: 61, hitHeight: 100, icon: 33, iconX: 6, textX: 34, textWidth: 57, font: 23 },
        // 按一至三项战技排列。圆环、按钮弹性及地图高度沿用原值，第三枚的热区与暂停相隔 12 逻辑像素。
        rows: [
            { y: 52, size: 128, centers: [360] },
            { y: 54, size: 124, centers: [264, 456] },
            { y: 56, size: 120, centers: [197, 360, 523] }
        ],
        // 两行分别按圆皮在该高度的宽度留边，缩小到多槽时沿用同一比例。
        heart: { icon: 61, iconY: 15, textY: 79, textWidth: 118, textHeight: 32, textFont: 28,
            noteY: 108, noteWidth: 76, noteHeight: 28, noteFont: 19, stroke: 1.4 },
        ring: { radius: 90, width: 4, segments: 64, color: "#fff0a3", track: "#a76b26", cooldownColor: "#e6eddb", cooldownTrack: "#80916e" }
    },
    navigation: [
        { title: "村民", panel: "people", icon: "icon_population" },
        { title: "家庭", panel: "families", icon: "icon_family" },
        { title: "建设", panel: "build", icon: "icon_build" },
        { title: PATROL.actor, panel: "patrol", icon: PATROL_SPIN_ACTOR_FRAME },
        { title: "战技", panel: "tactics", icon: "icon_tactic_scroll" },
        { title: "英雄", panel: "heroCommittee", icon: HERO.portrait }
    ]
} as const;
