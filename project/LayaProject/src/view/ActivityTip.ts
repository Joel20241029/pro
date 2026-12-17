import { clinicDay } from "../game/Clinic";
import { CHICKEN_STREAK } from "../config/ChickenStreakConfig";
import { LAOHU521 } from "../config/Laohu521Config";
import { XUYONG_EXPRESS } from "../config/XuyongExpressConfig";
import { activeDailyTasks, dailyTaskStatus } from "../game/DailyTaskState";
import type { GameSession } from "../game/GameSession";
import type { GameState } from "../game/GameState";
import type { GameHud } from "./GameHud";
import type { SpriteFrames } from "./SpriteFrames";
import { C } from "./UiTheme";
import { ACTIVITY_TIP as STYLE, ANCHORED_TIP } from "./config/AnchoredTipConfig";
import { SIDE_FEATURES } from "./config/TacticUiConfig";

export type Activity = Extract<typeof SIDE_FEATURES[number], { category: "activity" }>["panel"];
type Offer = { key: string; text: string; claim: boolean; chest?: boolean };
type RecordEntry = { key: string; shown: number; last: number; visited: boolean };
const activities = SIDE_FEATURES.filter(entry => entry.category === "activity");

/** 已解锁、可操作的按钮才会来询问。首访红点不是奖励资格。 */
export function activityOffer(panel: Activity, s: GameState, date: string, shown521: boolean): Offer | undefined {
    const streak = s.chickenStreak, express = s.xuyongExpress;
    switch (panel) {
        case "dailyTasks": {
            const ready = activeDailyTasks(s, date)?.tasks.filter(t => dailyTaskStatus(t) === "ready");
            if (ready?.length) return {
                key: date + ready.map(t => t.kind).join(","), claim: true,
                text: ready.length === 1 ? "任务奖励可领" : `有 ${ready.length} 项奖励可领`
            };
            break;
        }
        case "chickenStreak":
            if (!streak) return { key: "join", text: "来挑战连胜吧", claim: false };
            if (!streak.failed && streak.wins === streak.target && streak.shown === streak.target)
                return { key: "chest", text: "宝箱可领啦", claim: true, chest: true };
            break;
        case "xuyongExpress":
            if (express?.delivered === XUYONG_EXPRESS.ordersPerBonus)
                return { key: "bonus", text: "终极提成可领", claim: true, chest: true };
            if (express && express.orders > 0 && express.delivered < XUYONG_EXPRESS.ordersPerBonus)
                return { key: `orders:${express.orders + express.delivered}`, text: `有 ${express.orders} 单待送`, claim: false };
            break;
        case "clinic": {
            const day = clinicDay(s, date);
            if (day.patient) return { key: "continue", text: "村民还在等你", claim: false };
            if (day.remaining) return { key: date + day.issued, text: "可接诊 " + day.remaining + " 次", claim: false };
            break;
        }
        case "laohu521":
            if (!shown521 && s.coins >= LAOHU521.price) return { key: date, text: "来玩一局吧", claim: false };
            break;
    }
}

/** 全部入口共用一个非交互气泡。只用视图时钟，不持有每次重绘后失效的按钮。 */
export class ActivityTip extends Laya.Sprite {
    private paper = this.addChild(new Laya.Sprite());
    private label = this.paper.addChild(new Laya.Text());
    private chest = this.paper.addChild(new Laya.Sprite());
    private tail = this.addChild(new Laya.Sprite());
    private clip = new Laya.Rectangle();
    private anchorPoint = new Laya.Point();
    private matrix = new Laya.Matrix();
    private history = new Map<Activity, RecordEntry>();
    private clock = 0;
    private idle = 0;
    private due = 0;
    private started = 0;
    private lastGap = 0;
    private current?: Activity;
    private revision = -1;
    private date521?: string;
    private observed?: GameState;
    private visited?: Activity;

    constructor(private art: SpriteFrames) {
        super();
        this.name = "ActivityTip";
        this.visible = false;
        for (const node of [this, this.paper, this.label, this.chest, this.tail]) node.mouseEnabled = false;
        this.tail.name = "ActivityPointer";
        const text = this.label;
        text.name = "ActivityTipText";
        text.font = "sans-serif";
        text.fontSize = STYLE.font;
        text.bold = true;
        text.html = true;
        text.align = "center";
        text.valign = "middle";
        text.wordWrap = false;
        text.overflow = Laya.Text.SHRINK;
    }

    /** 只记录玩家成功打开的活动。回到地图时按提交后的剩余奖励消音，部分领取也不会马上追问。 */
    visit(panel: Activity, date: string) {
        if (panel === "laohu521") this.date521 = date;
        this.visited = panel;
        this.visible = false;
        this.idle = 0;
    }

    tick(game: GameSession, hud: GameHud, free: boolean, dt: number) {
        if (this.revision !== game.villageRevision) {
            this.revision = game.villageRevision;
            this.history.clear();
            this.visited = this.current = undefined;
            this.idle = this.due = this.clock = 0;
            this.visible = false;
        }
        const s = game.state;
        if (!free) {
            this.idle = 0;
            this.visible = false;
            return;
        }
        this.clock += dt;
        this.idle += dt;
        if (this.visible && this.observed === s) {
            const name = activities.find(entry => entry.panel === this.current)!.name;
            const node = hud.featureButtons.find(b => b.name === name);
            if (node?.visible && node.mouseEnabled) {
                this.place(node);
                this.animate(this.clock - this.started);
                return;
            }
        }
        this.visible = false;
        const due = this.idle >= STYLE.idle && this.clock >= this.due;
        if (!due && !this.visited && this.observed === s) return;
        this.observed = s;
        const date = game.taskDate, seen521 = this.date521 === date || game.daily521Shown(date);
        const options: { panel: Activity; node: Laya.Sprite; offer: Offer; record: RecordEntry; priority: number }[] = [];
        for (const { panel, name } of activities) {
            const node = hud.featureButtons.find(b => b.name === name);
            if (!node?.visible || !node.mouseEnabled) continue;
            const offer = activityOffer(panel, s, date, seen521);
            let record = this.history.get(panel);
            if (!offer) {
                // 进行中的连胜或已送空的订单结束了上一轮机会。余额波动不重置 521 的当日次数。
                if (record && panel !== "laohu521") record.key = "";
                continue;
            }
            if (record?.key !== offer.key) {
                record = { key: offer.key, last: record?.last ?? -Infinity, shown: 0, visited: false };
                this.history.set(panel, record);
            }
            if (panel === this.visited) record.visited = true;
            if (!due || record.visited || this.clock - record.last < STYLE.repeat ||
                record.shown >= (offer.claim ? STYLE.claimLimit : STYLE.inviteLimit)) continue;
            // 奖励优先，其次是有单可送、可报名，最后才是付费参与。组内让等待最久的入口先讲。
            const priority = offer.claim ? 0 : panel === "laohu521" ? 2 : 1;
            options.push({ panel, node, offer, record, priority });
        }
        this.visited = undefined;
        if (!due) return;
        options.sort((a, b) => a.priority - b.priority || a.record.last - b.record.last);
        if (options.length) {
            const { panel, node, offer, record } = options[0];
            this.place(node);
            this.paint(offer);
            this.current = panel;
            this.started = record.last = this.clock;
            record.shown++;
            this.due = this.clock + STYLE.minGap + Math.random() * (STYLE.maxGap - STYLE.minGap);
            this.visible = true;
            this.animate(0);
            return;
        }
        // 暂无可显示内容时只低频复核，不在每帧读取日期、枚举任务。
        this.due = this.clock + STYLE.idle;
    }

    private place(node: Laya.Sprite) {
        const p = node.localToGlobal(this.anchorPoint.setTo(0, node.height / 2), false, this.parent as Laya.Sprite);
        this.pos(p.x - STYLE.iconGap, p.y);
    }

    private paint(offer: Offer) {
        const t = this.label, h = STYLE.height;
        t.color = offer.claim ? C.tipInk : STYLE.inviteInk;
        t.size(STYLE.maxText, h);
        t.text = offer.text.replace(/\d+/, n => `<font color="${STYLE.numberInk}">${n}</font>`);
        const extra = offer.chest ? STYLE.chest : 0;
        const w = Math.min(STYLE.maxText, Math.ceil(t.textWidth)) + STYLE.pad * 2 + extra;
        this.paper.graphics.clear();
        this.paper.size(w, h);
        this.art.panel(this.paper, ANCHORED_TIP.bodyFrame, w, h);
        t.size(w - extra, h).pos(extra, 0);
        this.chest.visible = !!offer.chest;
        if (offer.chest) {
            this.chest.texture = this.art.get(CHICKEN_STREAK.closedChest);
            // 按宝箱画面的可见边界补偿透明留白，让图文整体在纸框内居中。
            this.chest.size(extra, extra).pos(STYLE.pad - 1, (h - extra) / 2 - 8);
        }
        this.lastGap = 0;
    }

    private animate(age: number) {
        const duration = STYLE.enter + STYLE.shake + STYLE.hold + STYLE.exit;
        if (age >= duration) { this.visible = false; return; }
        const k = Math.min(1, Math.max(0, (age - STYLE.enter) / STYLE.shake));
        const shake = Math.sin(k * Math.PI * 2 * STYLE.shakes) * (1 - k) * STYLE.amplitude;
        const reveal = 1 - Math.pow(1 - Math.min(1, age / STYLE.enter, (duration - age) / STYLE.exit), 3);
        const w = this.paper.width, left = (1 - reveal) * w;
        const gap = STYLE.pointer - shake;
        this.alpha = Math.min(1, reveal * 2);
        this.paper.pos(-gap - w + left, -STYLE.height / 2);
        this.paper.scrollRect = this.clip.setTo(left, 0, w - left, STYLE.height);
        if (this.lastGap === gap) return;
        this.lastGap = gap;
        // 原指角朝下。以可见尖端为局部原点，仅改变接纸框的一边。
        const length = gap + STYLE.tailOverlap, h = ANCHORED_TIP.tailHeight;
        const tipY = h * STYLE.tipRatio;
        this.matrix.setTo(0, -1, length / tipY, 0, -length, STYLE.tailWidth / 2);
        const g = this.tail.graphics;
        g.clear();
        g.drawTexture(this.art.get("panel_anchored_tip_tail"), 0, 0, STYLE.tailWidth, h, this.matrix);
    }
}
