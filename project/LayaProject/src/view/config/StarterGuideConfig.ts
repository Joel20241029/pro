import { XUYONG_EXPRESS } from "../../config/XuyongExpressConfig";
import type { GuideTrack } from "../../storage/VillageGuides";

/** 说明书与开村操作顺序一致。弱提示由实际可操作状态触发。 */
export const STARTER_LESSONS = [
    { title: "完成开局首抽", text: "到商城完成第一次单抽，一次领齐英雄卡、淡紫儿技能和战技。" },
    { title: "为第一波守村做好准备", text: "合成英雄并上阵。淡紫儿技能随首张卡启用。把战技装进第一槽，保存后回到村庄，再点「开始守村」查看敌情和阵容。" },
    { title: "看准敌人再出手", text: "英雄和建好的塔会自动攻击。敌人靠近时点「全塔加班」。淡紫儿就位后，按住任一人向下拉，瞄准后松手发射。" },
    { title: "用首波收益加固村庄", text: "守住后会打开「村民」，点「一键领取」收取劳作收益，也可以攒着以后再领。点有加号的塔位建塔，建好就能开火。" }
] as const;

/** 首次查看只清入口提示，活动待办继续按已保存的进度计算。 */
export const ACTIVITY_VISIT = {
    laohu521: "game521Visit", chickenStreak: "chickenStreakVisit", xuyongExpress: "expressVisit", clinic: "clinicVisit"
} as const satisfies Record<string, GuideTrack>;

/** 引导金额和概率读取活动规则，币值在引导卡片里用统一图标显示。 */
export const EXPRESS_GUIDE = {
    unlock: { text: "青绿餐盒会自动收集。\n守住这波，带外卖回村。" },
    send: { text: "点「送一单」\n消耗 1 份外卖。", coins: `小费 +${XUYONG_EXPRESS.tipCoins}` },
    claim: { text: `送满 ${XUYONG_EXPRESS.ordersPerBonus} 单领终极提成。\n${XUYONG_EXPRESS.bonus.percent}% 概率加送 ${XUYONG_EXPRESS.bonus.count} 张旭勇卡。`,
        coins: `提成 +${XUYONG_EXPRESS.bonusCoins}` }
} as const;

export const VILLAGE_TIPS = {
    firstNight: "准备就绪！点「开始守村」\n先看敌情，再出战。",
    cast: "点这里，防塔加速",
    build: "守村奖励能用来建塔或升级。先选一个空塔位，再看花费。",
    backpack: "从背包查看道具。修门工具留给城门受损时使用。",
    star: "同名卡够了！点「淡紫儿」\n查看升星效果。",
    extraSlot: "有额外的战技槽可以解锁。点锁住的圆槽查看条件。",
    life: "这里能看剩余出战天数。\n靓哥的精华可为英雄延寿。",
    game521: "点鼠标开机，费用在标题下。\n二百三连还有机会拿英雄卡。"
} as const;

/** 只给引导的关键短语上色。奶油纸用深色墨，战场上覆深描边的字用亮色，避免暗底吃字。 */
const GUIDE_INK = {
    paper: ["#bb4507", "#207239", "#ae3030", "#255e99"],
    field: ["#ffcf55", "#aaff87", "#ff9e85", "#92eaff"]
} as const;

/** 分组依次是操作、收益、费用与风险、英雄与战技。引号内优先表示按钮，数字沿用配置的实际值。
 * 一次匹配避免给标签再次着色。说明书和引导进度仍使用原文。 */
const EMPHASIS = new RegExp([
    /(「[^」]+」|合成英雄|点加号|点大门|点这里|点鼠标|点锁槽|点宝箱|点我|往下拉|向下拉|松手发射|打开背包|打开商城|开始守村|选中刚解锁的槽位|选第二招|核对人选|单抽|卡片亮相)/.source,
    /(免费修门|伤害提升|延寿|防塔加速|已到账|已集齐|自动收集|劳作收益|终极提成|\d+% 概率|换尔币|已就绪|自动攻击|绿链怪|强化中)/.source,
    /(城门受损|耐久变化|城门耐久|费用|花费|消耗 \d+ 份外卖|剩余出战天数|落地前|等待来敌|掉血)/.source,
    /(靓哥的精华|修门工具|淡紫儿技能|英雄卡|老照片|装配战技|第一槽|新战技|旭勇卡|战技|英雄|倒带|特批|金伞|空投中)/.source
].join("|"), "g");

export function guideText(copy: string, background: keyof typeof GUIDE_INK = "paper") {
    return copy.replace(EMPHASIS, (phrase, action, gain, cost) => {
        const ink = GUIDE_INK[background][action ? 0 : gain ? 1 : cost ? 2 : 3];
        return `<font color="${ink}">${phrase}</font>`;
    });
}
