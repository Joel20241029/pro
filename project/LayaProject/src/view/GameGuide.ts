import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { ERNAN } from "../config/ErnanHeroConfig";
import { ZHAO } from "../config/ZhaoHeroConfig";
import { BOSS_INTERVAL_NIGHTS } from "../config/EnemyConfig";
import { TOWER_AMMO } from "../config/DefenseConfig";
import { DELIVERY_HERO } from "../config/DeliveryHeroConfig";
import { HERO, SONGLEI } from "../config/HeroConfig";
import { HERO_TEAM } from "../config/HeroTeamConfig";
import { PATROL } from "../config/PatrolConfig";
import { VILLAGER_QUALITY } from "../config/VillagerQuality";
import { GROWTH, RULE } from "../game/GameConfig";
import { BLAST_TACTIC, DEFAULT_TACTIC, DRAGON_POISON, DRAGON_POISON_TACTIC, HAND_SPEED, HAND_SPEED_TACTIC, KING_MERCY, KING_MERCY_TACTIC, MIND_LOCK_TACTIC, RAGE_TACTIC, SHIELD_TACTIC, SPLIT_TACTIC, SUMMON_CHARGE, SUMMON_TACTIC, TACTIC_SLOTS, TIMED_BLAST, tacticDefinition, ZHOU_LOVE_SPAWN_HEALTH_PERCENT, ZHOU_LOVE_HEAL, ZHOU_LOVE_TACTIC } from "../config/TacticConfig";
import { STARTER_LESSONS } from "./config/StarterGuideConfig";

function tacticRequirement(id: string) {
    const { unlockWaves } = tacticDefinition(id);
    return `当前村庄守住 ${unlockWaves} 波后即可学习。`;
}

/** 游戏内只读手册：依据当前 VillageRules/Growth/BattleSimulation，数值引用同一配置。
 * 章节仅用于表现，不写存档、不提交命令；改玩法时同步说明，避免单独维护另一份数值表。
 */
export interface GuideSection {
    title: string;
    body: string;
    tactic?: string;
    coinDetails?: readonly string[];
}
export const GUIDE_CHAPTERS: ReadonlyArray<{ title: string; sections: readonly GuideSection[] }> = [
    { title: "起步", sections: [
        { title: "前五波怎么开局", body: STARTER_LESSONS.map(({ title, text }, index) => `第 ${index + 1} 波 · ${title}\n${text}`).join("\n\n") },
        { title: "白天和夜晚分别做什么", body: "白天没有倒计时，可以安排工作、成家、迎接孩子和建设。准备好后点“开始守夜”，先查看胜利奖励和防线，再确认出战。守住后进入新一天，继续经营同一座村庄。" },
        { title: "尔币和人口怎么看", body: "圆币图标旁是可用尔币，用来建设、购买、招募和学习战技。双人图标旁的 6/8 表示在村 6 人、住房可容纳 8 人，孩子和老人也占名额。" },
        { title: "每日礼怎么领", body: "每天到村可手动领取一件修门工具，领取后存入背包。当天按设备本地日期计算。" },
        { title: "尔币什么时候到账", body: "成功守夜后统一发放基础奖励、工厂追加和首领奖励。白天进电子厂工作只影响守夜追加。" },
        { title: "灰色按钮为什么点不了", body: "费用标红表示尔币不足，其他条件会写在按钮旁。迎接孩子和接纳旅人都需要住房空位。" },
        { title: "怎么保存和继续", body: "操作成功后自动保存。退出期间不会生产、成长或战斗，回来后点继续。夜战中退出再重进，会从已保存的本夜开头重打；本夜临时换人和战技使用也按战前状态重置。读取失败按提示核对，异版进度需明确确认才能放弃重开。" },
        { title: "好友榜与重新开村", body: "守住一波后，左侧出现排行榜。打开时按微信提示完成授权，以单局最高成功防守波数排行。背包和商城开村当天即可使用。守住第 1、3、6 波后依次开放排行、战技、任务。守夜时收起左侧入口。重新开村会清空村庄进度、背包、商城和智卓引导，已同步的好友榜最高成绩会保留。" }
    ] },
    { title: "村民", sections: [
        { title: "来了就干活，也能自己调岗", body: "未退休的成年村民会自动补电子厂空岗，优先选择工厂贡献高的人。没有空岗时显示「待安排」。可从电子厂或村民名册手动换人。" },
        { title: "白天工作，夜晚守塔", body: "已建塔会自动补人。点塔上的「选村民」，可派任在村、未退休的成年人，白天岗位照常。选其他塔的驻守者会换防，调任淡紫队长后会自动补任。" },
        { title: "“距退休”是什么意思", body: `普通新成人可劳作 ${RULE.adultNights} 夜，精英、英雄、传说分别可劳作 ${VILLAGER_QUALITY.ELITE.adultNights}、${VILLAGER_QUALITY.HERO.adultNights}、${VILLAGER_QUALITY.LEGENDARY.adultNights} 夜。每成功守住一夜，剩余时间减 1，失败或退出不减。开村人的年龄不同，所以有人较早退休。剩余时间不会因休息增加；要提前养育孩子、接纳旅人接班。` },
        { title: "退休后仍是村里的一员", body: `劳作时间用完会变成老人，退出工作和驻塔，不能再成家或生育。普通老人养老 ${RULE.elderNights} 个成功守夜夜晚，精英、英雄、传说分别 ${VILLAGER_QUALITY.ELITE.elderNights}、${VILLAGER_QUALITY.HERO.elderNights}、${VILLAGER_QUALITY.LEGENDARY.elderNights} 夜；仍占住房。养老结束后寿终离村，进入家谱，才空出人口名额。` },
        { title: "家谱留住先辈", body: `家谱只记录已寿终的村民，刚退休的老人仍在名册中。普通记录保留最近 ${RULE.historyCap} 位，可珍藏 ${RULE.favoriteCap} 位；珍藏满了可先取消一位，再收藏其他先辈。` },
        { title: "旅人补充新伙伴", body: "清晨可能有旅人来访，可以欢迎或谢绝。有空住房时可以接纳。客满时来访会记入守夜简报，可在白天扩建民居。成年男女出现断档时，会优先带来缺少的性别，但来访有间隔，不会每夜都补人。" },
        { title: "遇见特殊品质村民", body: `孩子或来访旅人可能是精英。本局守住 ${VILLAGER_QUALITY.HERO.minWins} 波后可能遇到英雄，守住 ${VILLAGER_QUALITY.LEGENDARY.minWins} 波后可能遇到传说。三档分别有青、紫、金色脚环，工厂贡献和驻塔能力更强。品质在出生或来访时决定，孩子需要成功守住 ${RULE.growNights} 夜成年。` }
    ] },
    { title: "家庭", sections: [
        { title: "怎样让两个人成家", body: "打开“家庭”，在“成家”页点“安排村民成家”，再依次选择两位村民。双方要已成年、未退休、没有配偶，且为一男一女。直系亲属、兄弟姐妹不能成家。成家不消耗资源，村民会走到一起并出现红心。" },
        { title: "迎接孩子", body: "夫妻双方仍在劳作年龄，村里有空床位。在「养育」页找到对应家庭并确认，孩子出生后会自动存档。", coinDetails: [`迎接费用 ${RULE.birthCost}`] },
        { title: "一对夫妻能有几个孩子", body: `没有固定的终生孩子数量上限。每次出生后至少再成功守住 ${RULE.birthCooldown} 夜，才可再次迎接。` },
        { title: "孩子怎样长大", body: `成功守夜，成长就加 1；累计 ${RULE.growNights} 次后成年。出生当夜守住就能计入第 1 次，成年后会自动补岗。` },
        { title: "天赋怎样传给孩子", body: "普通村民有 1 项天赋，精英与英雄各 2 项，传说有 3 项。孩子优先继承父母的不同天赋，不足时再从其余天赋中补齐。" },
        { title: "男女与代际接班", body: "出生性别会温和偏向村里较少的一方，仍有随机性，不按一男一女固定轮换。留出住房，分批迎接孩子；结合旅人接纳，避免同一批成年人同时退休后缺少接班人。" }
    ] },
    { title: "建设", sections: [
        { title: "扩建民居", body: `每级扩建增加 1 个住房名额，村里最多可容纳 ${RULE.populationCap} 人。孩子和老人也占住房。` },
        { title: "升级电子厂", body: "升级增加工厂岗位。每两级提高每个在岗村民的贡献，守夜成功后一起结算。" },
        { title: PATROL.building, body: `开村自带 ${PATROL.startLevel} 级，有成年村民时自动安排队长。白天可以更换队长和守夜打法。选旋甩，按住淡紫儿后拉，松手砸地；选连发，按住城门枪架后拉，拉住扫射，松手停火。队长白天照常工作，夜间不能同时驻塔。` },
        { title: "文明里村委会", body: `每夜最多派出 ${HERO_TEAM.limit} 名英雄，可在村委会或守夜准备页调整队伍。${HERO.name}开局出战，擅长贴身打首领。${DELIVERY_HERO.name}守住 ${DELIVERY_HERO.recruitment.waves} 波后开放招募，外卖可溅射和减速。${SONGLEI.name}守住 ${SONGLEI.recruitment.waves} 波后开放招募，优先打离城门最近的怪物，麻痹后换目标。${ZHAO.name}守住 ${ZHAO.recruitment.waves} 波后开放招募，发射升空震波，把怪物抬高后送回地图上方入口，落地再受一次伤害。${ERNAN.name}守住 ${ERNAN.recruitment.waves} 波后开放招募，甩面横扫，整夜留在城外。命中有概率给主目标加辣，二楠和塔后续攻击它时伤害提高。${ZHAIYI.name}守住 ${ZHAIYI.recruitment.waves} 波后可招募，身边的恶臭会持续消耗怪物，近身拍击有概率临时降低生命上限。` },
        { title: "城门加固与修复", body: `加固提高城门耐久上限，并补上本次增加的耐久，原有损伤仍保留。修复针对受损城门，每次基础恢复上限的 ${Math.round(GROWTH.repairFraction * 100)}%，最多恢复到满。城门完好时无需修复。背包中的修门工具也能补一格城门耐久。` },
        { title: "建塔、装弹与升级", body: "开局的两座石炮塔分别装有弓箭和石弹。新塔默认装弓箭，白天可免费换弹。商城可买断冰弹，驻塔村民的强健和灵巧适用于所有弹药。升级塔身强化本塔，升级弹药强化全村同种弹药。" },
        { title: "越往后越需要建设", body: "用尔币升级电子厂、防塔和城门。民居可扩到住房上限。随着来敌变强，可轮流改善收入、防线和居民接班。" }
    ] },
    { title: "守夜", sections: [
        { title: "守住城门就是胜利", body: "有人驻守的塔会自动攻击射程内敌人。敌人到达城门会造成伤害并离场；清完本夜全部敌人且城门仍有耐久，就算守住一波。城门耐久归零则失败，这一夜不计入纪录，也不推进年龄。" },
        { title: "三种弹药各有所长", body: `${TOWER_AMMO.ARROW.name}：单体快攻，适合快速点杀。${TOWER_AMMO.STONE.name}：命中时溅射周围敌人，适合清理成群来敌。${TOWER_AMMO.SLOW.name}：伤害较低，对目标附近敌人减速，让其他塔多攻击几次。强健提高驻塔伤害，灵巧提高射速，可自行换人搭配。` },
        { title: "五类小怪，各有特点", body: "灰牙劫掠者是基础来敌；赤帽疾行者移动快；铁鬃卫士血厚、走得慢；石背野猪厚血、撞门较重；苔角巫医会降低附近防塔攻速。战前列表显示本夜的种类、数量和特点，向上滑动可看全。颜色和配件只改变外观，不额外增加属性。" },
        { title: `每 ${BOSS_INTERVAL_NIGHTS} 夜一场首领战`, body: `每 ${BOSS_INTERVAL_NIGHTS} 夜出现一位首领：裂岩食人魔会召唤援兵；黑铁督军缓慢推进，撞门伤害高；霜脊狼王速度快；熔牙巨兽血量厚、撞门重；古木祭司会扰乱塔的攻速。前五场依次登场，之后循环；夜数和词缀仍会影响强度。` },
        { title: "先准备资源，再确认守夜", body: "启动图上的进度条会显示准备情况，地图、建筑和村民齐备后进入村庄。点击开始守夜时准备战斗素材，完成后再确认出战。准备期间不扣资源、不推进时间。失败可点重试，已经下载的文件会留在缓存中。" },
        { title: "战技：白天装配，守夜施放", body: `守住第 3 波后，排行下方出现战技入口。点要更换的圆槽，选一张战技卡，再点底部「换上」。${tacticDefinition(DEFAULT_TACTIC).name}和第一槽开局自带；其余槽位达到指定波次后付费解锁。白天免费更换已学战技，同一战技只能占一槽。每个战技独立冷却，限次战技各算本夜剩余次数。`, coinDetails: TACTIC_SLOTS.map((s, i) => `第 ${i + 2} 槽费用 ${s.coins} · 守住 ${s.unlockWaves} 波`) },
        { title: "战技：接续施放", body: `同时只生效一种战技，效果结束即可施放其他已就绪的战技。冷却从发动开始，战技列表按常速实际秒数显示冷却。暂停冻结计时。点战技列表中的问号卡片可展开传闻。重新开村后，战技和槽位回到初始状态。` },
        { title: tacticDefinition(DEFAULT_TACTIC).name, body: `加班铃一响，所有已驻人的塔攻速提高 ${Math.round((RULE.bellSpeedMultiplier - 1) * 100)}%，持续 ${RULE.bellTicks * RULE.step} 个战斗秒。塔上金色光圈与倒计时表示正在生效。等敌人进入射程、比较密集时再用，单次伤害不变。` },
        { tactic: SHIELD_TACTIC, title: tacticDefinition(SHIELD_TACTIC).name, body: `${tacticRequirement(SHIELD_TACTIC)}城门免疫触门伤害${tacticDefinition(SHIELD_TACTIC).ticks * RULE.step}个战斗秒。敌人到门仍退场，青蓝护罩和倒计时表示生效。` },
        { tactic: RAGE_TACTIC, title: tacticDefinition(RAGE_TACTIC).name, body: `${tacticRequirement(RAGE_TACTIC)}全塔伤害提高50%，持续${tacticDefinition(RAGE_TACTIC).ticks * RULE.step}个战斗秒。弓箭强化单体伤害，石弹强化范围伤害，冰弹只强化主目标伤害，减速不变。塔顶红白旋刃与倒计时表示正在生效。` },
        { tactic: SPLIT_TACTIC, title: tacticDefinition(SPLIT_TACTIC).name, body: `${tacticRequirement(SPLIT_TACTIC)}全塔每次同时攻击射程内至多3个不同目标，持续${tacticDefinition(SPLIT_TACTIC).ticks * RULE.step}个战斗秒。攻速、射程和单发伤害不变，石弹同轮溅射不叠伤，冰弹保留减速。金色光圈与倒计时表示生效。` },
        { tactic: BLAST_TACTIC, title: tacticDefinition(BLAST_TACTIC).name, body: `${tacticRequirement(BLAST_TACTIC)}点下战技按钮，再点友谊路埋弹。${TIMED_BLAST.delaySeconds}个战斗秒后引爆。脚底在圈内或边线上时，怪物和首领都会被直接击败。每夜可用${tacticDefinition(BLAST_TACTIC).usesPerNight}次。埋下后冷却${tacticDefinition(BLAST_TACTIC).cooldownSeconds}秒，埋下前再点一次战技按钮可取消。` },
        { tactic: MIND_LOCK_TACTIC, title: tacticDefinition(MIND_LOCK_TACTIC).name, body: `${tacticRequirement(MIND_LOCK_TACTIC)}全场怪物停步${tacticDefinition(MIND_LOCK_TACTIC).ticks * RULE.step}个战斗秒，首领和这段时间新入场的怪物也受影响。塔可照常攻击，首领仍会召唤或干扰防塔。冷却结束后可再次使用。` },
        { tactic: HAND_SPEED_TACTIC, title: tacticDefinition(HAND_SPEED_TACTIC).name, body: `${tacticRequirement(HAND_SPEED_TACTIC)}冻结战场，${HAND_SPEED.seconds}秒内点满${HAND_SPEED.burstTaps}次立即引爆，把在场敌人（含首领）的血量压至最大生命的${HAND_SPEED.burstRemainingPercent}%，已低于该值的维持原血量。次数不足时，倒计时结束后每次点击扣除小怪${HAND_SPEED.ordinaryPermille / 10}%、首领${HAND_SPEED.bossPermille / 10}%的最大生命。连点结束后冷却${tacticDefinition(HAND_SPEED_TACTIC).cooldownSeconds}秒，冷却结束即可再用。` },
        { tactic: SUMMON_TACTIC, title: tacticDefinition(SUMMON_TACTIC).name, body: `${tacticRequirement(SUMMON_TACTIC)}${SUMMON_CHARGE.count} 名普通村民在城门前集结，沿路冲锋，一人换一只小怪。每撞到首领一次，扣其最大生命的 ${SUMMON_CHARGE.bossHitPercent}%，对每只首领单次最多扣 ${SUMMON_CHARGE.bossMaxPercent}%。达到上限后，其余村民继续冲锋。每夜可用${tacticDefinition(SUMMON_TACTIC).usesPerNight}次，冷却${tacticDefinition(SUMMON_TACTIC).cooldownSeconds}秒。` },
        { tactic: ZHOU_LOVE_TACTIC, title: tacticDefinition(ZHOU_LOVE_TACTIC).name, body: `${tacticRequirement(ZHOU_LOVE_TACTIC)}按当晚在村的成年村民统计，老人和精英也计入。女多男少时击倒所有在场来敌（含首领），本波后续入场者仅有${ZHOU_LOVE_SPAWN_HEALTH_PERCENT}%的初始生命。男多或持平时，来敌各回复最大生命的${ZHOU_LOVE_HEAL * 100}%，最多回满。每夜可用一次，效果当场结算。` },
        { tactic: DRAGON_POISON_TACTIC, title: tacticDefinition(DRAGON_POISON_TACTIC).name, body: `${tacticRequirement(DRAGON_POISON_TACTIC)}发动时在场的敌人立刻染毒，本夜后续来敌也会在入场时染毒。每只敌人的毒效基础持续${DRAGON_POISON.seconds}个战斗秒。每秒扣小怪${DRAGON_POISON.smallPermille / 10}%、首领${DRAGON_POISON.bossPermille / 10}%最大生命。每击杀一只中毒来敌，其余中毒目标延长1秒，累计最多延长${DRAGON_POISON.maxExtraSeconds}秒。每夜可用一次。` },
        { tactic: KING_MERCY_TACTIC, title: tacticDefinition(KING_MERCY_TACTIC).name, body: `${tacticRequirement(KING_MERCY_TACTIC)}确认修门后支付当前尔币的 ${KING_MERCY.offeringPercent}%，歼灭在场敌人（含首领），修满城门。余额达到最低门槛才可施放。冷却为 ${KING_MERCY.baseCooldownWaves} 波加累计施放次数，从施放后的下一波开始计。卸下也会继续累计成功守夜的进度。`, coinDetails: [`施放所需最低余额 ${KING_MERCY.minimumCoins}`] },
        { title: "守夜、暂停与换人", body: "守夜以固定节奏进行。装备的战技在下方，倒计时显示当前节奏下还剩几秒。按住淡紫儿瞄准时战场放慢，松手恢复。点守夜底栏右上角的“暂停”可以休息，再点“继续”即可恢复。打开面板也会临时暂停。夜间换人会保留防塔攻击冷却和本夜战技次数。" },
        { title: "防塔无人驻守", body: "无人驻守的塔不会开火。战前准备会提示空塔，点塔可安排仍在村庄的成年村民。" },
        { title: "持续守村", body: "按连续天数推进。来敌随守过的波数变强，村庄可以持续经营。" }
    ] }
];
