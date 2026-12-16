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
    // 战场北端多露出86逻辑像素草地，给首塔12级武器及升级回弹留顶边空隙；居民区和总地图高度不变。
    // 第五塔在道路北段，北端多留20逻辑单位以容纳最高寒塔；仍固定城墙830，保持地图/寻路同一映射。
    referenceTop: 140, referenceGate: 830, referenceBattleHeight: 690, referenceVillageHeight: 208
} as const;
/** 当前六塔画幅的确认稿。最多给守村路增加 148 逻辑像素，短屏保留房屋与村内通路。 */
export const COMPACT_VILLAGE = {
    roadGain: 148, villageRatio: .34, minimumVillageHeight: 188,
    // 村内人物单独缩放，防塔仍受炮口、HUD 和塔名的净空限制。
    actorScale: .84, towerBoost: 1.17,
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
    // 直道村庄按原画约 192 高的门架在拱顶留出血条间隙。连发时读数仍在门脚下方。
    // 门体相对地图门脚的可点区域。气泡贴在瓦顶上方，满耐久隐藏血条时仍能点击。
    gateAction: { width: 234, height: 186, tipGap: 16 },
    gate: { x: 304, width: 112, font: 22, height: 28, stroke: 1.5, barTop: -76, rapidBarBottom: 70,
        // 石门红瓦脊下的凹槽。白天满耐久收起读数，过路人物不会从数字后穿过。
        stoneArchBarTop: -140,
        // 路面中席留给英雄，城门读数放在门内侧正下方。
        fieldBarBottom: 58,
        // 旋转双人身后留出轨道纵深、手绘箭头和两端间隙，避免短屏上箭头碰到血条。
        spinActorGap: 78, barWidth: 88, barHeight: 7, barInset: 2, fillWidth: 84, fillHeight: 3, dangerRatio: .35 },
    // 塔脚单行展示弹种与等级，铭牌与城门血条错开，点击区仍按塔身覆盖。
    tower: { hitX: -68, hitY: -98, hitWidth: 136, hitHeight: 152, labelWidth: 144, top: 24, plateHeight: 22 },
    // 加号挂在空底座中心，较明显的呼吸帮助找出可建位置。命中区域仍用固定矩形。
    towerBuildHint: { size: 42, centerAbovePad: 29, hitHeight: 176, seconds: 1.65, amplitude: .16 },
    // 按钮右上角28px矢量红点，圆心内缩7px，约14px手机显示；随 buttonFace 按压，不遮图文。
    // 仅底部村务按钮使用，地图防塔不再放红点。
    // 所有可操作和新战技红点共用放大 1.5 倍后的尺寸；内收重定中心以保留边框留白。
    actionDot: { size: 42, inset: 14 },
    // 白天开始守夜及夜间战技共用的圆钮底图。盾牌、战技图标及文字分别叠绘。
    roundButtonSkin: "button_heart_round",
    /** 白天四项入口等宽对称排列，主按钮保持圆形并为底部手势留出净空。
     */
    footer: {
        // 白天用两张独立的读数牌；整块空白仍属于地图。来敌保留完整牌面的热区。
        info: { x: 25, y: 9, width: 224, height: 42, font: 23, radius: 13 },
        wave: { x: 471, y: 9, width: 224, height: 42, font: 24 },
        // 盾牌与四字按钮文案居中，保留圆钮边缘留白。
        start: { x: 274, y: 8, size: 172, icon: 70, iconY: 17, textX: 29, textY: 90, textWidth: 114, textHeight: 36, font: 28 },
        // 城门操作回到地图。两侧各两项，点击区延伸到按钮间隙的中线。
        navigation: { xs: [12, 142, 460, 590], y: 61, width: 118, hitWidth: 130, height: 112,
            icon: 49, iconY: 12, textX: 4, textY: 67, textHeight: 34, font: 25, dot: { size: 24, inset: 13 } },
        // 清晨和失败的系统摘要独立成牌，并为下一行入口和安全区预留高度。
        summary: { x: 28, y: 9, width: 664, height: 79, inset: 12, font: 23, navigationY: 99, gap: 14 }
    },
    /** C 款竹匾跟随淡紫儿站位。尺寸按 720 参考宽度，与下拉提示和底栏分离。 */
    battleItem: { x: 131, lift: 33, hit: 124, tray: "fx_airdrop_tray", trayWidth: 126, trayHeight: 60, icon: 83 },
    /** 右下角纵排退出和暂停，战技始终居中。 */
    night: {
        // 首夜战技和首次入群说明在底栏短显。只限制教学时长，不影响战技持续或冷却。
        lessonSeconds: 4,
        // 夜况在战技上方居中，左下角留空。
        status: { x: 190, y: 3, width: 340, height: 37, font: 22, radius: 12 },
        // 两个 100 高的触区间隔 6；在 190 高底栏上方借用右下 16 像素。
        exitY: -16, pauseY: 90,
        // 100 方形热区进入 320 宽屏仍有 44 点；奶油按钮的可见高度较小，给战技让出视觉空间。
        pause: { x: 609, y: 19, width: 100, height: 61, hitHeight: 100, icon: 33, iconX: 6, textX: 34, textWidth: 57, font: 23 },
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
        { title: PATROL.actor, panel: "patrol", icon: PATROL_SPIN_ACTOR_FRAME },
        { title: "战技", panel: "tactics", icon: "icon_tactic_scroll" },
        { title: "英雄", panel: "heroCommittee", icon: HERO.portrait }
    ]
} as const;
