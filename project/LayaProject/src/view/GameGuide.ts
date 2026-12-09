import { LIANG_ESSENCE } from "../config/ShopConfig";
import { CARD_DRAW } from "../config/CardDrawConfig";
import { BOSS_INTERVAL_NIGHTS } from "../config/EnemyConfig";
import { TOWER_AMMO } from "../config/DefenseConfig";

import { HERO_TEAM } from "../config/HeroTeamConfig";
import { PATROL } from "../config/PatrolConfig";
import { VILLAGER_QUALITY } from "../config/VillagerQuality";
import { secondsAtBattlePace } from "../config/RuleConfig";
import { GROWTH, RULE } from "../game/GameConfig";
import { BLAST_TACTIC, DEFAULT_TACTIC, DRAGON_POISON_TACTIC, HAND_SPEED_TACTIC, KING_MERCY, KING_MERCY_TACTIC,
    CARD_TACTIC_EFFECTS, MIND_LOCK_TACTIC, PERCENT_TACTIC_DAMAGE, RAGE_TACTIC, SHIELD_TACTIC, SPLIT_TACTIC, SUMMON_TACTIC,
    TACTIC_SLOTS, tacticDefinition, ZHOU_LOVE_TACTIC } from "../config/TacticConfig";
import { STARTER_LESSONS } from "./config/StarterGuideConfig";
import { LAOHU521 } from "../config/Laohu521Config";

/** 游戏内只读手册：依据当前 VillageRules/Growth/BattleSimulation，数值引用同一配置。
 * 章节仅用于表现，不写存档、不提交命令；改玩法时同步说明，避免单独维护另一份数值表。
 */
export interface GuideSection {
    title: string;
    body: string | ((pace: number) => string);
    tactic?: string;
    coinDetails?: readonly string[];
}
export const GUIDE_CHAPTERS: ReadonlyArray<{ title: string; sections: readonly GuideSection[] }> = [
    { title: "起步", sections: [
        { title: "开村到首夜", body: STARTER_LESSONS.map(({ title, text }, index) => `第 ${index + 1} 步 · ${title}\n${text}`).join("\n\n") },
        { title: "白天和夜晚分别做什么", body: "白天没有倒计时，可以安排工作、成家、迎接孩子和建设。准备好后点“开始守夜”，先查看胜利奖励和防线，再确认出战。守住后进入新一天，继续经营同一座村庄。" },
        { title: "余额和人口怎么看", body: "圆币图标旁是当前余额，用来建设、购买物品和抽取卡片。双人图标旁的 6/8 表示在村 6 人、住房可容纳 8 人，孩子和老人也占名额。" },
        { title: "每日礼怎么领", body: "每天到村可手动领取一件修门工具，领取后存入背包。当天按设备本地日期计算。" },
        { title: "守夜奖励什么时候到账", body: "成功守夜后统一发放基础奖励、工厂追加和首领奖励。白天进电子厂工作只影响守夜追加。" },
        { title: LAOHU521.title, body: "守住首夜后，白天从「功能」打开。点击桌面鼠标开机，三只滚轮一起启动，停稳后按中间一排自动结算。只要余额足够即可继续玩。旧版留下的待领奖励可以收一次。",
            coinDetails: [`开机 · ${LAOHU521.price}`, `三图各异 · ${LAOHU521.reward.distinct}`, `两图相同 · ${LAOHU521.reward.pair}`,
                `三图相同 · ${LAOHU521.reward.triple}`, `二百三连 · ${LAOHU521.reward.jackpot}`] },
        { title: "灰色按钮为什么点不了", body: "费用标红表示余额不足，其他条件会写在按钮旁。迎接孩子和接纳旅人都需要住房空位。" },
        { title: "怎么保存和继续", body: "操作成功后自动保存。退出期间不会生产、成长或战斗，回来后点继续。夜战中退出再重进，会从已保存的本夜开头重打；本夜临时换人和战技使用也按战前状态重置。读取失败按提示核对，异版进度需明确确认才能放弃重开。" },
        { title: "好友榜与重新开村", body: "守住一波后，左侧出现排行榜。打开时按微信提示完成授权，以单局最高成功防守波数排行。背包和商城开村当天即可使用。战技开村即可打开，排行榜和任务随守夜进度开放。守夜时收起左侧入口。重新开村会清空村庄进度、背包、商城和本村引导，已同步的好友榜最高成绩会保留。" }
    ] },
    { title: "村民", sections: [
        { title: "来了就干活，也能自己调岗", body: "在村民名册点「安排」，可调整白天的电子厂岗位和夜间驻塔。自然空岗会自动补人，主动撤掉的岗位会留空，直到你手动补上。" },
        { title: "白天工作，夜晚守塔", body: "已建塔会自动补人。点塔上的「选村民」，可派任在村、未退休的成年人，白天岗位照常。选其他塔的驻守者会换防。" },
        { title: "“距退休”是什么意思", body: `普通新成人可劳作 ${RULE.adultNights} 夜，精英、英雄、传说分别可劳作 ${VILLAGER_QUALITY.ELITE.adultNights}、${VILLAGER_QUALITY.HERO.adultNights}、${VILLAGER_QUALITY.LEGENDARY.adultNights} 夜。每成功守住一夜，剩余时间减 1，失败或退出不减。开村人的年龄不同，所以有人较早退休。剩余时间不会因休息增加；要提前养育孩子、接纳旅人接班。` },
        { title: "退休后仍是村里的一员", body: `劳作时间用完会变成老人，退出工作和驻塔，不能再成家或生育。普通老人养老 ${RULE.elderNights} 个成功守夜夜晚，精英、英雄、传说分别 ${VILLAGER_QUALITY.ELITE.elderNights}、${VILLAGER_QUALITY.HERO.elderNights}、${VILLAGER_QUALITY.LEGENDARY.elderNights} 夜；仍占住房。养老结束后寿终离村，进入家谱，才空出人口名额。` },
        { title: "家谱留住先辈", body: `家谱只记录已寿终的村民，刚退休的老人仍在名册中。普通记录保留最近 ${RULE.historyCap} 位，可珍藏 ${RULE.favoriteCap} 位；珍藏满了可先取消一位，再收藏其他先辈。` },
        { title: "旅人补充新伙伴", body: "清晨可能有旅人来访，可以欢迎或谢绝。有空住房时可以接纳。客满时来访会记入守夜简报，可在白天扩建民居。成年男女出现断档时，会优先带来缺少的性别，但来访有间隔，不会每夜都补人。" },
        { title: "遇见特殊品质村民", body: `孩子或来访旅人可能是精英。本局守住 ${VILLAGER_QUALITY.HERO.minWins} 波后可能遇到英雄，守住 ${VILLAGER_QUALITY.LEGENDARY.minWins} 波后可能遇到传说。三档分别有青、紫、金色脚环，工厂贡献和驻塔能力更强。品质在出生或来访时决定，孩子需要成功守住 ${RULE.growNights} 夜成年。` }
    ] },
    { title: "家庭", sections: [
        { title: "怎样让两个人成家", body: "打开「家庭」，点「安排成家」，村里会自动为符合条件的两人牵线。双方需要成年、未退休且单身。直系亲属和兄弟姐妹不能成家。成家免费，成功后村民会走到一起并出现红心。" },
        { title: "迎接孩子", body: "打开「家庭」，看好空床和费用，点「迎接孩子」。系统会为符合条件的一户安排，孩子会加入村民名册。", coinDetails: [`迎接费用 ${RULE.birthCost}`] },
        { title: "一对夫妻能有几个孩子", body: `没有固定的终生孩子数量上限。每次出生后至少再成功守住 ${RULE.birthCooldown} 夜，才可再次迎接。` },
        { title: "婴儿怎样长大", body: `婴儿累计守住 ${RULE.growNights} 夜后直接成年。出生当夜守住就能计入第 1 次，成年后会自动补岗。` },
        { title: "天赋怎样传给孩子", body: "普通村民有 1 项天赋，精英与英雄各 2 项，传说有 3 项。孩子优先继承父母的不同天赋，不足时再从其余天赋中补齐。" },
        { title: "男女与代际接班", body: "出生性别会温和偏向村里较少的一方，仍有随机性，不按一男一女固定轮换。留出住房，分批迎接孩子；结合旅人接纳，避免同一批成年人同时退休后缺少接班人。" }
    ] },
    { title: "建设", sections: [
        { title: "扩建民居", body: `每级扩建增加 1 个住房名额，村里最多可容纳 ${RULE.populationCap} 人。孩子和老人也占住房。` },
        { title: "升级电子厂", body: "升级增加工厂岗位。每两级提高每个在岗村民的贡献，守夜成功后一起结算。" },
        { title: PATROL.building, body: `开村自带 ${PATROL.startLevel} 级。技能卡可从商城的彩蛋券中获得。白天选用已学会的技能即可出征，同名技能卡升星会提升该技能伤害。` },
        { title: "文明里村委会", body: `点村委会直接打开英雄名册，也可在名册跳转到商城抽卡。拿到英雄卡后可以查看头像和合成进度。首次合成会解锁英雄资料和高清立绘；合成后的英雄可以上阵和升星。每夜最多上阵 ${HERO_TEAM.limit} 位英雄。` },
        { title: "商城抽卡", body: "英雄卡、淡紫儿技能卡和战技卡统一在商城购买。首抽一次获得三类开局卡片，普通抽卡支持单抽、五连和十连，已有彩蛋券可抵扣普通抽卡。", coinDetails: [`单抽 ${CARD_DRAW.price}`] },
        { title: "英雄寿命与传承", body: `每次守夜获胜，在世英雄各减少一夜寿命。英雄寿终后记入家谱，同名英雄可再次合成。背包里的靓哥的精华可给在世英雄随机延寿 ${LIANG_ESSENCE.minNights}–${LIANG_ESSENCE.maxNights} 夜，英雄可反复使用，成年村民每代每人最多用 ${LIANG_ESSENCE.maxUses} 次。` },
        { title: "城门加固与修复", body: `加固提高城门耐久上限，并补上本次增加的耐久，原有损伤仍保留。修复针对受损城门，每次基础恢复上限的 ${Math.round(GROWTH.repairFraction * 100)}%，最多恢复到满。城门完好时无需修复。背包中的修门工具也能补一格城门耐久。` },
        { title: "建塔、装弹与升级", body: "开局的两座石炮塔分别装有弓箭和石弹。新塔默认装弓箭，白天可免费换弹。商城可买断冰弹，驻塔村民的强健和灵巧适用于所有弹药。升级塔身强化本塔，升级弹药强化全村同种弹药。" },
        { title: "越往后越需要建设", body: "用守夜奖励升级电子厂、防塔和城门。民居可扩到住房上限。随着来敌变强，可轮流改善收入、防线和居民接班。" }
    ] },
    { title: "守夜", sections: [
        { title: "守住城门就是胜利", body: "有人驻守的塔会自动攻击射程内敌人。敌人到达城门会造成伤害并离场；清完本夜全部敌人且城门仍有耐久，就算守住一波。城门耐久归零则失败，这一夜不计入纪录，也不推进年龄。" },
        { title: "三种弹药各有所长", body: `${TOWER_AMMO.ARROW.name}：单体快攻，适合快速点杀。${TOWER_AMMO.STONE.name}：命中时溅射周围敌人，适合清理成群来敌。${TOWER_AMMO.SLOW.name}：伤害较低，对目标附近敌人减速，让其他塔多攻击几次。强健提高驻塔伤害，灵巧提高射速，可自行换人搭配。` },
        { title: "五类小怪，各有特点", body: "田埂史莱姆贴地蠕行，是基础来敌；跃露蛙短跳突进；泥壳田螺血厚、慢慢爬行；撞头芋蓄力后沿路冲锋一次，冰弹能拖慢它；迷絮蒲让附近防塔攻速降低，受影响的塔顶会飘絮。战前列表向上滑动可看全。" },
        { title: `每 ${BOSS_INTERVAL_NIGHTS} 夜一场首领战`, body: `第 ${BOSS_INTERVAL_NIGHTS} 波的南楼大叔会停步扔出两只分路的纽扣兔。第 ${BOSS_INTERVAL_NIGHTS * 2} 波的滨湖大耍会用飞吻让一至三位英雄暂时停战。第 ${BOSS_INTERVAL_NIGHTS * 3} 波的泥根桩会停步拔根扬泥，泥浆铺开时连淡紫儿的瞄准线和落点也会被盖住。看到根须扎进地里，可以提前瞄准。后续依次出现熔牙巨兽和古木祭司。` },
        { title: "先准备资源，再确认守夜", body: "启动图上的进度条会显示准备情况，地图、建筑和村民齐备后进入村庄。点击开始守夜时准备战斗素材，完成后再确认出战。准备期间不扣资源、不推进时间。失败可点重试，已经下载的文件会留在缓存中。" },
        { title: "战技：白天装配，守夜施放", body: "从商城抽到战技即学会。点圆槽后选一张已学会的战技装配。白天可免费更换，一个战技只能占一槽。各战技独立计算冷却或当夜次数。", coinDetails: TACTIC_SLOTS.map((s, i) => `第 ${i + 2} 槽费用 ${s.coins} · 守住 ${s.unlockWaves} 波`) },
        { title: "战技：接续施放", body: `同时只生效一种战技，效果结束即可施放其他已就绪的战技。冷却从发动开始，战技列表按常速实际秒数显示冷却。暂停冻结计时。点战技列表中的问号卡片可展开传闻。重新开村后，战技和槽位回到初始状态。` },
        { title: tacticDefinition(DEFAULT_TACTIC).name, body: pace => `${tacticDefinition(DEFAULT_TACTIC, undefined, pace).summary}。塔上金色光圈与倒计时表示正在生效。等敌人进入射程、比较密集时再用，单次伤害不变。` },
        { tactic: SHIELD_TACTIC, title: tacticDefinition(SHIELD_TACTIC).name, body: pace => `城门免疫触门伤害 ${secondsAtBattlePace(tacticDefinition(SHIELD_TACTIC).ticks * RULE.step, pace)} 秒。敌人到门仍退场，青蓝护罩和倒计时表示生效。` },
        { tactic: RAGE_TACTIC, title: tacticDefinition(RAGE_TACTIC).name, body: pace => `${tacticDefinition(RAGE_TACTIC, undefined, pace).summary}。弓箭强化单体伤害，石弹强化范围伤害，冰弹只强化主目标伤害，减速不变。塔顶红白旋刃与倒计时表示正在生效。` },
        { tactic: SPLIT_TACTIC, title: tacticDefinition(SPLIT_TACTIC).name, body: pace => `${tacticDefinition(SPLIT_TACTIC, undefined, pace).summary}。攻速、射程和单发伤害不变，石弹同轮溅射不叠伤，冰弹保留减速。金色光圈与倒计时表示生效。` },
        { tactic: BLAST_TACTIC, title: tacticDefinition(BLAST_TACTIC).name, body: pace => `点下战技按钮，再点友谊路埋弹。${secondsAtBattlePace(CARD_TACTIC_EFFECTS.blast.delaySeconds, pace)} 秒后引爆，圈内普通怪扣 ${PERCENT_TACTIC_DAMAGE.blastOrdinary}%，首领扣 ${PERCENT_TACTIC_DAMAGE.blastBoss}% 最大生命。每夜可用 ${tacticDefinition(BLAST_TACTIC).usesPerNight} 次。埋下后冷却 ${tacticDefinition(BLAST_TACTIC).cooldownSeconds} 秒，埋下前再点一次战技按钮可取消。` },
        { tactic: MIND_LOCK_TACTIC, title: tacticDefinition(MIND_LOCK_TACTIC).name, body: pace => `全场怪物停步 ${secondsAtBattlePace(tacticDefinition(MIND_LOCK_TACTIC).ticks * RULE.step, pace)} 秒，首领和这段时间新入场的怪物也受影响。塔可照常攻击，首领仍会召唤或干扰防塔。冷却结束后可再次使用。` },
        { tactic: HAND_SPEED_TACTIC, title: tacticDefinition(HAND_SPEED_TACTIC).name, body: `冻结战场，${CARD_TACTIC_EFFECTS.hand.seconds}秒内点满${CARD_TACTIC_EFFECTS.hand.burstTaps}次立即引爆，把在场敌人（含首领）的血量压至最大生命的${CARD_TACTIC_EFFECTS.hand.burstRemainingPercent}%，已低于该值的维持原血量。次数不足时，倒计时结束后每次点击扣除小怪${CARD_TACTIC_EFFECTS.hand.ordinaryPermille / 10}%、首领${CARD_TACTIC_EFFECTS.hand.bossPermille / 10}%的最大生命。连点结束后冷却${tacticDefinition(HAND_SPEED_TACTIC).cooldownSeconds}秒，冷却结束即可再用。` },
        { tactic: SUMMON_TACTIC, title: tacticDefinition(SUMMON_TACTIC).name, body: `${tacticDefinition(SUMMON_TACTIC).detail} 达到上限后，其余村民继续冲锋。每夜可用 ${tacticDefinition(SUMMON_TACTIC).usesPerNight} 次，冷却 ${tacticDefinition(SUMMON_TACTIC).cooldownSeconds} 秒。` },
        { tactic: ZHOU_LOVE_TACTIC, title: tacticDefinition(ZHOU_LOVE_TACTIC).name, body: `按当晚在村的成年村民统计，老人和精英也计入。${tacticDefinition(ZHOU_LOVE_TACTIC).summary}。每夜可用一次，效果当场结算。` },
        { tactic: DRAGON_POISON_TACTIC, title: tacticDefinition(DRAGON_POISON_TACTIC).name, body: pace => `发动时在场的敌人立刻染毒，本夜后续来敌也会在入场时染毒。每只敌人的毒效基础持续 ${secondsAtBattlePace(tacticDefinition(DRAGON_POISON_TACTIC).ticks * RULE.step, pace)} 秒。每 ${secondsAtBattlePace(CARD_TACTIC_EFFECTS.poison.intervalTicks * RULE.step, pace)} 秒扣小怪${CARD_TACTIC_EFFECTS.poison.smallPermille / 10}%、首领${CARD_TACTIC_EFFECTS.poison.bossPermille / 10}%最大生命。每击杀一只中毒来敌，其余中毒目标延长一个扣血间隔，累计最多延长 ${secondsAtBattlePace(CARD_TACTIC_EFFECTS.poison.maxExtraSeconds * CARD_TACTIC_EFFECTS.poison.intervalTicks * RULE.step, pace)} 秒。每夜可用一次。` },
        { tactic: KING_MERCY_TACTIC, title: tacticDefinition(KING_MERCY_TACTIC).name, body: `确认修门后按当前余额扣费，歼灭在场敌人（含首领），修满城门。余额达到最低门槛才可施放。冷却为 ${KING_MERCY.baseCooldownWaves} 波加累计施放次数，从施放后的下一波开始计。卸下也会继续累计成功守夜的进度。`, coinDetails: [`支付余额的 ${CARD_TACTIC_EFFECTS.mercy.offeringPercent}%`, `施放所需最低余额 ${KING_MERCY.minimumCoins}`] },
        { title: "守夜、暂停与换人", body: "守夜以固定节奏进行。装备的战技在下方，倒计时显示当前节奏下还剩几秒。按住淡紫儿瞄准时战场放慢，松手恢复。点守夜底栏右上角的“暂停”可以休息，再点“继续”即可恢复。打开面板也会临时暂停。夜间换人会保留防塔攻击冷却和本夜战技次数。" },
        { title: "防塔无人驻守", body: "无人驻守的塔不会开火。战前准备会提示空塔。点塔的「安排驻守」，到村民名册选一位在村的成年村民。" },
        { title: "持续守村", body: "按连续天数推进。同种来敌随波次增长的是血量，移速和撞门伤害固定。每夜的来敌阵容和数量会变化。" }
    ] }
];
