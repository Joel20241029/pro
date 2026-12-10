/** 用户指定的两种成人外观；出生、旅人及开村统一使用，与性别和天赋分别保存。 */
export const ADULT_APPEARANCE = { MALE: "male_a", FEMALE: "female_a" } as const;
/** 所有品质共用出生字根和旅人名。出生名附编号，旅人使用原名；已有姓名从存档读取。 */
export const VILLAGER_NAMES = {
    child: ["禾", "桃", "松", "竹", "杏", "川"], traveler: ["行舟", "云溪", "山青", "晚晴"]
} as const;
export const TRAITS = {
    trait_crafty: ["巧手", "提高守村成功后的工厂追加。"],
    trait_strong: ["强健", "驻塔或担任淡紫队长时，提高攻击伤害。"],
    trait_nimble: ["灵巧", "驻塔提高攻速，任淡紫队长时缩短两种打法的准备时间。"]
} as const;
export type Trait = keyof typeof TRAITS;
export const TRAIT_POOL = Object.keys(TRAITS) as Trait[];
export const FOUNDERS = [
    { name: "阿禾", sex: "MALE", appearance: "male_a", trait: "trait_crafty", nights: 4, job: "WAITING" },
    { name: "春杏", sex: "FEMALE", appearance: "female_a", trait: "trait_crafty", nights: 6, job: "WAITING" },
    { name: "石生", sex: "MALE", appearance: "male_a", trait: "trait_strong", nights: 8, job: "WAITING" },
    { name: "青竹", sex: "FEMALE", appearance: "female_a", trait: "trait_nimble", nights: 10, job: "WAITING" },
    { name: "林川", sex: "MALE", appearance: "male_a", trait: "trait_nimble", nights: 12, job: "WAITING" },
    { name: "小满", sex: "FEMALE", appearance: "female_a", trait: "trait_strong", nights: 12, job: "WAITING" }
] as const;
