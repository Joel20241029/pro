import type { StoragePort } from "./SaveStore";

/** 独立引导进度，重开村庄时清除。版本只描述引导记录，村庄双槽格式独立。 */
export const GUIDE_SAVE_KEY = "daidai_village.guides";
export const TACTIC_NOTICES_KEY = "daidai_village.tactic_notices";
const GUIDE_SAVE_VERSION = 1;
export type GuideTrack = "endless" | "backpack" | "shop" | "tacticChange" | "tacticAction" | "patrolLaunch"
    | "firstNight" | "firstCast" | "firstBuild" | "itemUse"
    | "skillStar" | "extraTactic" | "heroLifespan"
    | "callHero" | "callPager" | "rewindTape" | "usePermit" | "airdrop" | "nightAction" | "castAction" | "buildAction"
    | "claim" | "starAction" | "extraSlotAction" | "essenceAction" | "game521Start" | "lootSale"
    // 修门工具在提交成功后单独记录。首次共享说明独立于战技施放。
    | "gateAction" | "gateKitAction" | "groupChatIntro"
    | "clinicVisit" | "game521Visit" | "chickenStreakVisit" | "expressVisit" | "expressUnlock" | "expressSend" | "expressClaim";
interface GuideSave { version: number; villageId: string | null; progress: Partial<Record<GuideTrack, number>>; }

export function clearVillageGuides(port: StoragePort) {
    for (const key of [GUIDE_SAVE_KEY, TACTIC_NOTICES_KEY]) {
        if (port.read(key) === null) continue;
        port.remove?.(key);
        if (port.read(key) !== null) throw new Error("旧村引导进度尚未清除，请重试");
    }
}

export class VillageGuides {
    private sharingReads = false;
    private snapshot?: GuideSave;

    constructor(private port: StoragePort, private owner: () => string | null) {}

    /** 只在同一次同步绘制期间复用成功校验的记录。嵌套刷新、异常退出均不把快照带到下一次绘制。 */
    withSharedReads(draw: () => void) {
        const outer = this.sharingReads;
        this.sharingReads = true;
        this.snapshot = undefined;
        try { draw(); }
        finally {
            this.snapshot = undefined;
            this.sharingReads = outer;
        }
    }

    /** StarterGuide 通过单条数字读写完成进度。 */
    track(name: GuideTrack): StoragePort {
        return { read: () => String(this.get(name)),
            write: (_key, value) => this.mark(name, Number(value)) };
    }

    get(name: GuideTrack) {
        if (!this.sharingReads) return this.read().progress[name] ?? 0;
        if (!this.snapshot || this.snapshot.villageId !== this.owner()) this.snapshot = this.read();
        return this.snapshot.progress[name] ?? 0;
    }

    mark(name: GuideTrack, step = 1) {
        if (!Number.isSafeInteger(step) || step < 1) throw new Error("引导进度无效");
        this.snapshot = undefined;
        const save = this.read();
        if ((save.progress[name] ?? 0) >= step) return;
        save.progress[name] = step;
        this.port.write(GUIDE_SAVE_KEY, JSON.stringify(save));
    }

    private read(): GuideSave {
        const raw = this.port.read(GUIDE_SAVE_KEY), villageId = this.owner();
        if (raw === null) return { version: GUIDE_SAVE_VERSION, villageId, progress: {} };
        const save: GuideSave = JSON.parse(raw);
        if (save?.version !== GUIDE_SAVE_VERSION || save.villageId !== villageId || !save.progress ||
            typeof save.progress !== "object" || Array.isArray(save.progress) ||
            Object.values(save.progress).some(n => !Number.isSafeInteger(n) || n < 0)) throw new Error("无法读取引导进度，原记录已保留");
        return save;
    }
}
