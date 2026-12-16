// 定稿小游戏的频率、时限、目标和单次发卡数。只影响守村结算后的邀请，不改变常规卡池。
export const BBQ = { interval: 10, seconds: 30, target: 15, reward: 1, gold: 3 } as const;
// 与烤串原画的格号一致，第二个虫子姿态只用于动画，不单独参与抽取。
export enum Skewer { Plain, Worm, Wriggle, Fly, Burnt, Chili, Gold }
// 普通、虫、苍蝇、烤焦、辣椒、黄金的累计百分比。开场示范过后才随机。
const distribution = [[60, Skewer.Plain], [75, Skewer.Worm], [85, Skewer.Fly],
    [93, Skewer.Burnt], [98, Skewer.Chili], [100, Skewer.Gold]] as const;
// 对应定稿的 20 帧/秒。第 4 帧记分，咬串 8 帧、甩串 7 帧，误吃额外停顿。
export const BBQ_TIMING = { fps: 20, credit: 4, bite: 8, flick: 7, insect: 20, burnt: 16, chili: 24 } as const;
// 前 25 串至少有 15 串可吃，连续坏串不超过两串，避免出现无解序列。
const openingCount = 25, maxBadRun = 2;

export class BarbecueRound {
    readonly foods: Skewer[] = [Skewer.Plain, Skewer.Plain, Skewer.Plain, Skewer.Worm];
    index = 0;
    score = 0;
    remaining: number = BBQ.seconds * BBQ_TIMING.fps;
    age = 0;
    action = -1;
    direction = 0;
    points = 0;
    delay = 0;
    flash = Infinity;
    lastPoints = 0;
    finished = false;

    constructor(random = Math.random) {
        let bad = 1, run = 1;
        // 最短一次出手为甩串，排到整场连续甩串也不会耗尽。
        while (this.foods.length <= this.remaining / BBQ_TIMING.flick) {
            const roll = random() * 100;
            let food: Skewer = distribution.find(([until]) => roll < until)![1];
            if (run >= maxBadRun || this.foods.length < openingCount && bad >= openingCount - BBQ.target)
                food = Skewer.Plain;
            if (food === Skewer.Plain || food === Skewer.Gold) run = 0;
            else { run++; bad++; }
            this.foods.push(food);
        }
    }

    get food() { return this.foods[this.index]; }
    get won() { return this.score >= BBQ.target; }
    get teachingSwipe() { return this.index === 3 && this.action < 0; }

    input(direction: -1 | 0 | 1) {
        if (this.finished || this.action >= 0 || this.remaining <= 0) return;
        this.direction = direction;
        this.action = 0;
        this.age = 0;
        this.points = direction ? 0 : this.food === Skewer.Gold ? BBQ.gold : this.food === Skewer.Plain ? 1 : 0;
        this.delay = direction || this.points ? 0 : this.food === Skewer.Chili ? BBQ_TIMING.chili :
            this.food === Skewer.Burnt ? BBQ_TIMING.burnt : BBQ_TIMING.insect;
    }

    advance(frames: number) {
        if (this.finished) return;
        const t = BBQ_TIMING;
        this.age += frames;
        this.flash += frames;
        if (!this.teachingSwipe) this.remaining = Math.max(0, this.remaining - frames);
        if (this.action >= 0) {
            const previous = this.action;
            this.action += frames;
            if (previous < t.credit && this.action >= t.credit && this.points) {
                this.score += this.points;
                this.flash = this.action - t.credit;
                this.lastPoints = this.points;
            }
            // 截止前已经点下的最后一串仍把动作播完并计分。
            const length = this.direction ? t.flick : t.bite + this.delay;
            if (this.action < length) return;
            this.age = this.action - length;
            this.action = -1;
            this.index++;
            this.direction = this.delay = this.points = 0;
        }
        this.finished = this.won || this.remaining <= 0;
    }
}
