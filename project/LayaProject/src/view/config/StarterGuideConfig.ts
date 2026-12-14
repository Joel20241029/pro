import { RULE } from "../../config/RuleConfig";
import { XUYONG_EXPRESS } from "../../config/XuyongExpressConfig";
import type { GuideTrack } from "../../storage/VillageGuides";

/** 说明书与开村操作顺序一致。弱提示由实际可操作状态触发。 */
export const STARTER_LESSONS = [
    { title: "完成开局首抽", text: "到商城完成第一次单抽，一次领齐英雄卡、淡紫儿技能和战技。" },
    { title: "为第一波守村做好准备", text: "合成英雄并上阵。淡紫儿技能随首张卡启用。把战技装进第一槽，保存后回到村庄，再点「开始守村」查看敌情和阵容。" },
    { title: "看准敌人再出手", text: "英雄和有人驻守的塔自行攻击。敌人靠近时点「全塔加班」。淡紫儿就位后，按住任一人向下拉，瞄准后松手发射。" },
    { title: "用首波收益加固村庄", text: "城门受损时可从背包使用修门工具。点有加号的空塔位建塔，空塔需安排驻守才会开火。" }
] as const;

export type StarterTarget = "start" | "families" | "factory" | "tower" | "tactics" | "build" | "people";

/** 首次查看只清入口提示，活动待办继续按已保存的进度计算。 */
export const ACTIVITY_VISIT = {
    laohu521: "game521Visit", chickenStreak: "chickenStreakVisit", xuyongExpress: "expressVisit"
} as const satisfies Record<string, GuideTrack>;

/** 引导金额和概率读取活动规则，币值在引导卡片里用统一图标显示。 */
export const EXPRESS_GUIDE = {
    unlock: { text: "守村时掉落的青绿餐盒会自动收集。守住这一波，就能把外卖带回村。", nearTarget: true },
    send: { text: "点「送一单」消耗 1 份外卖。", coins: `小费 +${XUYONG_EXPRESS.tipCoins}` },
    claim: { text: `送满 ${XUYONG_EXPRESS.ordersPerBonus} 单，领取终极提成。\n${XUYONG_EXPRESS.bonus.percent}% 概率加送 ${XUYONG_EXPRESS.bonus.count} 张旭勇卡。`,
        coins: `提成 +${XUYONG_EXPRESS.bonusCoins}` }
} as const;

/** 沿用原家庭教学的第二次守村胜利门槛，只影响主动推荐，不限制提前办理。 */
export const FAMILY_GUIDE_WINS = 2;

export const VILLAGE_TIPS = {
    firstNight: "三项能力都准备好了。\n点「开始守村」看本波来敌，\n准备好再出战。",
    cast: "点这里，防塔加速",
    build: "守村奖励能用来建塔或升级。先选一个空塔位，再看花费。",
    family: "村里有人看对眼啦！点「家庭」看看，成家免费。",
    birth: `迎接孩子需要 ${RULE.birthCost} 尔币和一张空床。也可以以后再来。`,
    staff: "这座塔还没人驻守。安排村民后才能开火。",
    people: "村民平时可以进厂，防守时也能驻塔。在名册点「安排」，可以分开调整两项岗位。",
    backpack: "从背包查看道具。修门工具留给城门受损时使用。",
    star: "同名卡够了，点底部「淡紫儿」查看升星效果。",
    extraSlot: "有额外的战技槽可以解锁。点锁住的圆槽查看条件。",
    life: "这里能看英雄还可出战多少天。靓哥的精华可给英雄延寿，也可延后村民退休。",
    game521: "点鼠标开机，费用看左上。\n二百三连还有机会拿英雄卡。"
} as const;
