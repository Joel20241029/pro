import { AIRDROP } from "../config/AirdropConfig";
import { LIANG_ESSENCE } from "../config/ShopConfig";
import { CARD_DRAW } from "../config/CardDrawConfig";
import { BOSS_INTERVAL_NIGHTS } from "../config/EnemyConfig";
import { AMMO_SUPPLY, POPCORN, STARFRUIT_WHEEL, TOWER_AMMO, TOWER_AMMO_HIT_BONUS } from "../config/DefenseConfig";

import { HERO_TEAM } from "../config/HeroTeamConfig";
import { PATROL } from "../config/PatrolConfig";
import { NIGHT_VICTORY_GRADES, POPULATION, RESIDENTIAL, secondsAtBattlePace } from "../config/RuleConfig";
import { GROWTH, RULE } from "../game/GameConfig";
import { BLAST_TACTIC, GROUP_CHAT, GROUP_CHAT_TACTIC, DEFAULT_TACTIC, DRAGON_POISON_TACTIC,
    CARD_TACTIC_EFFECTS, LAOTANER, LAOTANER_TACTIC, MIND_LOCK_TACTIC, PERCENT_TACTIC_DAMAGE, RAGE_TACTIC, SHIELD_TACTIC, SPLIT_TACTIC,
    TACTIC_SLOTS, tacticDefinition } from "../config/TacticConfig";
import { STARTER_LESSONS } from "./config/StarterGuideConfig";
import { LAOHU521 } from "../config/Laohu521Config";
import { DAILY_TASKS } from "../config/DailyTaskConfig";
import { XUYONG_EXPRESS } from "../config/XuyongExpressConfig";
import { CHICKEN_STREAK } from "../config/ChickenStreakConfig";

/** 游戏内只读手册：依据当前 VillageRules/Growth/BattleSimulation，数值引用同一配置。
 * 章节仅用于表现，不写存档、不提交命令；改玩法时同步说明，避免单独维护另一份数值表。
 */
export interface GuideSection {
    title: string;
    body: string | ((pace: number) => string);
    tactic?: string;
    coinDetails?: readonly string[];
    starDetails?: readonly { stars: number; label: string }[];
}
export const GUIDE_CHAPTERS: ReadonlyArray<{ title: string; sections: readonly GuideSection[] }> = [
    { title: "起步", sections: [
        { title: "开村到第一波防守", body: STARTER_LESSONS.map(({ title, text }, index) => `第 ${index + 1} 步 · ${title}\n${text}`).join("\n\n") },
        { title: "村庄经营和防守", body: "村庄经营没有倒计时，村民会自动劳作、成家。你可以扩建民居、建塔、升级防线。准备好后点“开始守村”，先查看胜利奖励和防线，再确认出战。守住后进入新一天，继续经营同一座村庄。" },
        { title: "余额和人口怎么看", body: "圆币图标旁是当前余额，用来建设、购买物品和抽取卡片。双人图标旁的 6/8 表示在村 6 人、住房可容纳 8 人，孩子和老人也占名额。" },
        { title: "每日礼怎么领", body: "每天到村可手动领取一件修门工具，领取后存入背包。当天按设备本地日期计算。" },
        { title: "守村奖励和星级", body: "守村成功时，基础奖励和首领奖励按战后城门剩余耐久评星。特殊守村追加奖励和村民收益单独计算。",
            starDetails: NIGHT_VICTORY_GRADES.map(({ stars, minGatePercent, multiplier }, i) => ({
                stars, label: `城门耐久 ${minGatePercent ? `≥ ${minGatePercent}%` : `< ${NIGHT_VICTORY_GRADES[i - 1].minGatePercent}%`} · 奖励 ×${multiplier}`
            })) },
        { title: "战斗杂物", body: "战斗里击败怪物会掉下杂物，落地后自动飞入本场背包。守住这一波才正式入库。回村打开背包的「杂物」页，可以逐件出售或一键出售。" },
        { title: LAOHU521.title, body: `守住第 ${LAOHU521.unlockWaves} 波后，可点村庄地图右侧的「521」打开。当天领完村礼后也会自动打开一次。点击鼠标开机，停稳后只看中间一排。恰好两个相同就返还，首尾相同也算。三个相同只领三连奖励。二百三连另有 ${LAOHU521.bonus.chance}% 概率获得 ${LAOHU521.bonus.count} 张二百卡。奖励自动到账，余额足够可继续玩。`,
            coinDetails: [`开机 · ${LAOHU521.price}`, `两个相同返还 · ${LAOHU521.reward.pair}`,
                `普通三连 · ${LAOHU521.reward.triple}`, `二百三连 · ${LAOHU521.reward.jackpot}`] },
        { title: CHICKEN_STREAK.title, body: `守住第 ${CHICKEN_STREAK.unlockWaves} 波后免费报名。达成连胜目标后领取终点宝箱，另有 ${CHICKEN_STREAK.bonus.chance}% 概率获得 ${CHICKEN_STREAK.bonus.count} 张孟昭易卡。` },
        { title: "每日任务", body: `守住 ${DAILY_TASKS.winsToUnlock} 波后，点右侧「任务」查看进度。每天最多 ${DAILY_TASKS.limit} 项，前两项从大喇叭、引怪香和关系红包中随机选取且不重复，第三项给靓哥的精华。每项 1 件，跨日未领失效。` },
        { title: "村庄消耗品", body: "备战时在背包中使用。大喇叭消耗一张空床招工。引怪香可选一场特殊守村，避开首领夜，不改变今晚。关系红包每天能将一项未完成的任务改成再守住 1 波，原奖励不变。" },
        { title: XUYONG_EXPRESS.title, body: `本村守住 ${XUYONG_EXPRESS.unlockWaves} 波后，击败怪物有机会掉落青绿餐盒。餐盒自动收集，守住当波后入库。点右侧「宅急送」送外卖，送满 ${XUYONG_EXPRESS.ordersPerBonus} 单可领提成。` },
        { title: "灰色按钮为什么点不了", body: "费用标红表示余额不足，其他条件会写在按钮旁。待领的村民收益要在「村民」里领取后才能花。" },
        { title: "怎么保存和继续", body: "操作成功后自动保存。退出期间不会生产、成长或战斗，回来后点继续。防守中退出再重进，会从已保存的本场开头重打，战技使用按战前状态重置。读取失败按提示核对。" },
        { title: "好友榜与重新开村", body: "守住一波后，点左侧「功能」里的「排行」。打开时按微信提示完成授权，以单局最高成功防守波数排行。背包和商城开村当天即可使用。点底部「战技」即可装配，排行榜和任务随守村进度开放。守村时收起左侧入口。重新开村会清空村庄进度、背包、商城和本村引导，已同步的好友榜最高成绩会保留。" }
    ] },
    { title: "村民", sections: [
        { title: "劳作收益怎么领", body: "守住后，结算回村时会自动打开村民面板。点「一键领取」把累计收益存入钱包。直接关闭也没关系，待领金额会保留。备战时点左上角人口或底部「村民」可再打开。重新开村会清空待领金额。" },
        { title: "每夜净得怎么算", body: "守住后按开战时的人数计算。劳作产出先扣全村生活费，剩下的存入待领，星级不影响这笔钱。产出不足时净得为零。孩子和老人也要生活费。",
            coinDetails: [`每名劳动力每夜产出 +${POPULATION.earn}`, `每人每夜消耗 −${POPULATION.upkeep}`] },
        { title: "村里怎么添孩子", body: `每 ${POPULATION.pairSize} 名劳动力自动配成一对。每守住一波，每对累计一份进度。全村每满 ${POPULATION.birthThreshold} 份，就能在有空床时迎来一个孩子。住满时不会保留本次多出的出生名额。` },
        { title: "成年、劳作和养老", body: `孩子在守住 ${RULE.growNights} 波后成年，再劳作 ${RULE.adultNights} 波，最后养老 ${RULE.elderNights} 波后离村。开村时每人的年龄不同。失守或退出不会推进年龄。` },
        { title: "扩建能住更多人", body: `在「村民」里点「扩建」，每次增加 ${RESIDENTIAL.capacityPerLevel} 个名额，可以一直扩建。孩子和老人都占用名额。`,
            coinDetails: [`首次扩建 ${RESIDENTIAL.coinsBase}`, `往后每次加价 ${RESIDENTIAL.coinsPerLevel}`] }
    ] },
    { title: "建设", sections: [
        { title: "扩建民居", body: `点底部「村民」，在人数旁点「扩建」并确认费用。扩建次数不限，村里住满后要腾出床位或继续扩建，才能迎来新生儿。` },
        { title: PATROL.spin.name, body: `首抽学会后自动启用，不占战技槽。点底部「淡紫儿」查看属性。训练从 ${PATROL.startLevel} 级开始，花尔币升级可提高伤害、缩短就绪间隔。同名卡升星可提高砸地伤害。两人就位后按住任一人向下拉，瞄准后松手发射。` },
        { title: "英雄名册", body: `点右下角「英雄」打开名册，可跳转到商城抽卡。集卡时可查看头像和合成进度。首次合成解锁英雄资料和高清立绘，之后可以上阵和升星。每场最多上阵 ${HERO_TEAM.limit} 位。有些英雄开大招会自动花钱，上阵前可查看花费。` },
        { title: "商城抽卡", body: "英雄卡、淡紫儿技能卡和战技卡统一在商城购买。首抽一次获得三类开局卡片，普通抽卡支持单抽、五连和十连。", coinDetails: [`单抽 ${CARD_DRAW.price}`] },
        { title: "英雄寿命与传承", body: `每守住一波，在世英雄的寿命各减少一天。英雄寿终后，可以用同名卡合成下一代。背包里的靓哥的精华可给在世英雄随机延寿 ${LIANG_ESSENCE.minNights}–${LIANG_ESSENCE.maxNights} 天，英雄可反复使用。` },
        { title: "城门加固与修复", body: `备战时点地图上的城门，可以加固、修一次或修满。也可以在守村准备页点「修复」。加固提高城门耐久上限，并补上本次增加的耐久，原有损伤仍保留。修复针对受损城门，每次基础恢复上限的 ${Math.round(GROWTH.repairFraction * 100)}%，最多恢复到满。城门完好时无需修复。背包中的修门工具也能补一格城门耐久。` },
        { title: "建塔、装弹与升级", body: `开局的两座石炮塔分别装有樱桃弹和核桃弹，两种弹药不限场次。商城补给豌豆弹、秋葵弹、春笋弹和杨桃弹，每组可用 ${AMMO_SUPPLY.pack} 场。同种弹药全村共享，每场首次开火扣 1 场。升级塔身强化本塔，升级弹药强化全村同种弹药。` },
        { title: "越往后越需要建设", body: "用守村奖励和已领取的劳作收益升级防塔与城门。住房已满时也可扩建，为新生儿留出位置。" }
    ] },
    { title: "守村", sections: [
        { title: "守住城门就是胜利", body: "防塔建好后会自动攻击射程内的敌人。敌人到达城门会造成伤害并离场；清完本波全部敌人且城门仍有耐久，就算守住一波。城门耐久归零则失败，这一波不计入纪录，也不推进年龄。" },
        { title: "老六空投", body: `守住第 ${AIRDROP.unlockWaves} 波后，带英雄出战，常速第 ${AIRDROP.first} 秒免费投放一次，错过不补。落地前点伞或宝箱，全体出战英雄和召唤物共享加成。金伞必出全村狂暴。` },
        { title: "战斗道具", body: "守村准备时限带一件，本波只能使用一次。点淡紫儿左侧竹匾，使用 BP 机加叫金伞，漏接也消耗。重来或回村撤销。两次空投不叠加，先用道具时免费箱会顺延。" },
        { title: "空投补给", body: AIRDROP.supplies.map(item => `${item.name} · ${item.tip}，持续 ${item.seconds} 秒（${item.weight}%）`).join("。") + "。" },
        { title: "七种弹药各有所长", body: `${TOWER_AMMO.ARROW.name}：单体快攻，适合快速点杀。${TOWER_AMMO.STONE.name}：命中时溅射周围敌人，适合清理成群来敌。${TOWER_AMMO.SLOW.name}：伤害较低，拖慢落点附近的敌人。春笋弹沿弹道贯穿前后排成一线的敌人，单发最多 3 只。豌豆弹有 20% 概率连续射出 3 枚。弹种附伤按每枚结算，樱桃、秋葵、豌豆 +${TOWER_AMMO_HIT_BONUS.damage.ARROW}，核桃、春笋 +${TOWER_AMMO_HIT_BONUS.damage.STONE}。` },
        { title: "爆米花弹", body: `每发直击附伤 +${TOWER_AMMO_HIT_BONUS.damage.POPCORN}，一只怪只挂一粒玉米。挂上后 ${POPCORN.seconds} 秒内再被任意塔直接打中 ${POPCORN.hits} 次，或提前被击倒，就会爆花。过时脱落。爆花飞向 ${POPCORN.radius} 范围内最近的 ${POPCORN.targets} 只其他怪，各造成首击伤害的 ${POPCORN.damageShare * 100}%。附近没怪就回击存活的原目标一次。溅射和弹花不加热，弹花不会连锁。` },
        { title: "杨桃轮", body: `杨桃弹命中有 ${STARFRUIT_WHEEL.chance}% 概率落下一枚杨桃轮，原地旋转 ${STARFRUIT_WHEEL.pulseSeconds * STARFRUIT_WHEEL.pulses} 秒，每 ${STARFRUIT_WHEEL.pulseSeconds} 秒攻击附近怪物。全村同时最多 ${STARFRUIT_WHEEL.maxActive} 个，转完空出位置后可再次触发。` },
        { title: "五类小怪，各有特点", body: "田埂史莱姆是基础来敌；跃露蛙短跳突进；泥壳田螺首次进入防塔射程时嘲讽最多两座，被选中的塔优先攻击它；撞头芋会蓄力冲锋，秋葵弹能拖慢它；迷絮蒲降低附近防塔攻速。战前列表向上滑动可看全。" },
        { title: `每 ${BOSS_INTERVAL_NIGHTS} 波一场首领战`, body: `第 ${BOSS_INTERVAL_NIGHTS} 波的南楼大叔会停步扔出两只分路的纽扣兔。第 ${BOSS_INTERVAL_NIGHTS * 2} 波的滨湖大耍会用飞吻让一至三位英雄暂时停战。第 ${BOSS_INTERVAL_NIGHTS * 3} 波的泥根桩会停步拔根扬泥，泥浆铺开时连淡紫儿的瞄准线和落点也会被盖住。第 ${BOSS_INTERVAL_NIGHTS * 4} 波的突突老田踩油门时会降低防塔伤害，还有概率暂扣城门耐久。歪门脸会点名传送一位英雄，送回村内的英雄会穿过城门重新参战。` },
        { title: "先准备资源，再确认守村", body: "启动图上的进度条会显示准备情况，村庄地图和建筑准备好后进入村庄。点击开始守村时准备战斗素材，完成后再确认出战。准备期间不扣资源、不推进时间。失败可点重试，已经下载的文件会留在缓存中。" },
        { title: "战前装配战技，战中施放", body: "从商城抽到战技即学会。点圆槽后选一张已学会的战技装配。有备用战技时，优先填空槽，再考虑解锁新槽。备战时可免费更换，一个战技只能占一槽。各战技独立计算冷却或本场次数。", coinDetails: TACTIC_SLOTS.map((s, i) => `第 ${i + 2} 槽费用 ${s.coins} · 守住 ${s.unlockWaves} 波`) },
        { title: "战技：接续施放", body: `同时只生效一种战技，效果结束即可施放其他已就绪的战技。冷却从发动开始，战技列表按常速实际秒数显示冷却。暂停冻结计时。点已学战技的「资料」查看效果、使用和传闻。未知战技可点「去抽卡」。重新开村后，战技和槽位回到初始状态。` },
        { title: tacticDefinition(DEFAULT_TACTIC).name, body: pace => `${tacticDefinition(DEFAULT_TACTIC, undefined, pace).summary}。塔上金色光圈与倒计时表示正在生效。等敌人进入射程、比较密集时再用，单次伤害不变。` },
        { tactic: SHIELD_TACTIC, title: tacticDefinition(SHIELD_TACTIC).name, body: pace => `城门免疫触门伤害 ${secondsAtBattlePace(tacticDefinition(SHIELD_TACTIC).ticks * RULE.step, pace)} 秒。金色光点沿城门边缘绕行，敌人撞门时溅出火星并退场。底栏倒计时显示剩余时间。` },
        { tactic: RAGE_TACTIC, title: tacticDefinition(RAGE_TACTIC).name, body: pace => `${tacticDefinition(RAGE_TACTIC, undefined, pace).summary}。樱桃、春笋和豌豆提高命中伤害，核桃提高溅射伤害，秋葵只提高主目标伤害。塔身升温冒火，倒计时显示剩余时间。` },
        { tactic: SPLIT_TACTIC, title: tacticDefinition(SPLIT_TACTIC).name, body: pace => `${tacticDefinition(SPLIT_TACTIC, undefined, pace).summary}。攻速、射程和单发伤害不变，核桃弹同轮溅射不叠伤，秋葵保留减速，春笋每发照常贯穿。豌豆触发连发时，每个锁定目标各射 3 枚。金色光圈与倒计时表示生效。` },
        { tactic: BLAST_TACTIC, title: tacticDefinition(BLAST_TACTIC).name, body: pace => `点下战技按钮，再点友谊路埋弹。${secondsAtBattlePace(CARD_TACTIC_EFFECTS.blast.delaySeconds, pace)} 秒后引爆，圈内普通怪扣 ${PERCENT_TACTIC_DAMAGE.blastOrdinary}%，首领扣 ${PERCENT_TACTIC_DAMAGE.blastBoss}% 最大生命。每场可用 ${tacticDefinition(BLAST_TACTIC).usesPerNight} 次。埋下后冷却 ${tacticDefinition(BLAST_TACTIC).cooldownSeconds} 秒，埋下前再点一次战技按钮可取消。` },
        { tactic: MIND_LOCK_TACTIC, title: tacticDefinition(MIND_LOCK_TACTIC).name, body: pace => `全场怪物停步 ${secondsAtBattlePace(tacticDefinition(MIND_LOCK_TACTIC).ticks * RULE.step, pace)} 秒，首领和这段时间新入场的怪物也受影响。塔可照常攻击，首领仍会召唤或干扰防塔。冷却结束后可再次使用。` },
        { tactic: DRAGON_POISON_TACTIC, title: tacticDefinition(DRAGON_POISON_TACTIC).name, body: pace => `发动时在场的敌人立刻染毒，本波后续来敌也会在入场时染毒。每只敌人的毒效基础持续 ${secondsAtBattlePace(tacticDefinition(DRAGON_POISON_TACTIC).ticks * RULE.step, pace)} 秒。每 ${secondsAtBattlePace(CARD_TACTIC_EFFECTS.poison.intervalTicks * RULE.step, pace)} 秒扣小怪${CARD_TACTIC_EFFECTS.poison.smallPermille / 10}%、首领${CARD_TACTIC_EFFECTS.poison.bossPermille / 10}%最大生命。每击杀一只中毒来敌，其余中毒目标延长一个扣血间隔，累计最多延长 ${secondsAtBattlePace(CARD_TACTIC_EFFECTS.poison.maxExtraSeconds * CARD_TACTIC_EFFECTS.poison.intervalTicks * RULE.step, pace)} 秒。每场可用一次。` },
        { tactic: LAOTANER_TACTIC, title: tacticDefinition(LAOTANER_TACTIC).name, body: `守住 ${LAOTANER.unlockWaves} 波后可在商城抽到。点下战技按钮，${tacticDefinition(LAOTANER_TACTIC).summary} 每位队员撞中一次后退场，冷却 ${LAOTANER.cooldownSeconds} 秒。` },
        { tactic: GROUP_CHAT_TACTIC, title: tacticDefinition(GROUP_CHAT_TACTIC).name, body: `随机选 ${GROUP_CHAT.minGroup}～${GROUP_CHAT.maxGroup} 只怪，只有 ${GROUP_CHAT.minReady}～${GROUP_CHAT.minGroup - 1} 只时全部入群。头顶出现绿色链环，退场后不补人。每 ${GROUP_CHAT.intervalSeconds} 秒合计其他群员挨打掉的血，小怪额外扣其中的 ${GROUP_CHAT.ordinaryPercent}%，首领扣 ${GROUP_CHAT.bossPercent}%。共享伤害不再转发。共 ${GROUP_CHAT.rounds} 轮，冷却 ${GROUP_CHAT.cooldownSeconds} 秒。` },
        { title: "守村与暂停", body: "守村以固定节奏进行。装备的战技在下方，倒计时显示当前节奏下还剩几秒。按住淡紫儿瞄准时战场放慢，松手恢复。点守村底栏右上角的“暂停”可以休息，再点“继续”即可恢复。打开面板也会临时暂停。" },
        { title: "今晚有点怪", body: "第8波起可能遇到特殊守村。两次特殊波至少相差4波，首领夜照常。点击开始守村查看本场规则、建议和追加奖励。开场文字收起后才出怪。特殊追加按原始基础奖励计算，不受星级影响。钱袋以实际收集为准，守住后领取。" },
        { title: "持续守村", body: "普通守村中，同种来敌的血量随波次增长，移速和撞门伤害固定。特殊守村按当晚的规则变化。" }
    ] }
];
