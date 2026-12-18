import type { Pulse } from "../game/Clinic";
import { ACTIVITY_AUDIO_ROOT, MUSIC_ROOT } from "../config/ResourceConfig";
import { MUSIC } from "../game/GameConfig";
import type { BarbecueCue, HeroDrawCue, LaohuCue } from "../config/AudioConfig";

/** 仅列本游戏用到的微信官方 InnerAudioContext API；依据 minigame-api-typings。 */
interface InnerAudio {
    src: string; loop: boolean; autoplay: boolean; volume: number;
    play(): void; pause(): void; stop(): void; destroy(): void;
    onError(callback: (error: { errMsg: string; errCode?: number }) => void): void;
}
declare const wx: {
    createInnerAudioContext(): InnerAudio;
    onAudioInterruptionBegin(fn: () => void): void; offAudioInterruptionBegin(fn: () => void): void;
    onAudioInterruptionEnd(fn: () => void): void; offAudioInterruptionEnd(fn: () => void): void;
};

interface SoundCue {
    spec: { file: string; volume: number; root?: string };
    context: InnerAudio | null;
}
interface CombatAudio extends SoundCue {
    spec: SoundCue["spec"] & { intervalMs: number };
    lastAt: number;
}

/** 每类音效共用一个上下文。只由用户手势启动；后台/音频中断结束后不抢播，也不逐帧重试。
 * 失败隔离是已确认规则：保留游戏进程，提示一次，玩家关闭再打开音乐才重试。
 */
export class WechatMusic {
    private audio: InnerAudio | null = null;
    private clickAudio: InnerAudio | null = null;
    private tower: CombatAudio = { spec: MUSIC.tower, context: null, lastAt: -Infinity };
    private defeat: CombatAudio = { spec: MUSIC.defeat, context: null, lastAt: -Infinity };
    private flight: SoundCue = { spec: MUSIC.patrolFlight, context: null };
    private dungRoll: CombatAudio = { spec: MUSIC.dungRoll, context: null, lastAt: -Infinity };
    private dungSplat: CombatAudio = { spec: MUSIC.dungSplat, context: null, lastAt: -Infinity };
    private landing: CombatAudio = { spec: MUSIC.patrolLanding, context: null, lastAt: -Infinity };
    private rapidFire: CombatAudio = { spec: MUSIC.rapidFire, context: null, lastAt: -Infinity };
    private heroHit: CombatAudio = { spec: MUSIC.heroHit, context: null, lastAt: -Infinity };
    private deliveryHit: CombatAudio = { spec: MUSIC.deliverySplash, context: null, lastAt: -Infinity };
    private rewindSnap: CombatAudio = { spec: MUSIC.rewindSnap, context: null, lastAt: -Infinity };
    private rewindMotor: SoundCue = { spec: MUSIC.rewindMotor, context: null };
    private rewindPhase?: "windup" | "reverse" | "release";
    private readonly nightSounds = [this.rewindSnap, this.rewindMotor, this.tower, this.defeat, this.flight, this.landing, this.rapidFire, this.heroHit, this.deliveryHit, this.dungRoll, this.dungSplat];
    private heroDrawSounds: Record<HeroDrawCue, CombatAudio> = {
        flush: { spec: MUSIC.heroDraw.flush, context: null, lastAt: -Infinity },
        pop: { spec: MUSIC.heroDraw.pop, context: null, lastAt: -Infinity },
        reveal: { spec: MUSIC.heroDraw.reveal, context: null, lastAt: -Infinity }
    };
    private laohuSounds: Record<LaohuCue, CombatAudio> = {
        spin: { spec: MUSIC.laohu.spin, context: null, lastAt: -Infinity },
        jackpot: { spec: MUSIC.laohu.jackpot, context: null, lastAt: -Infinity },
        miss: { spec: MUSIC.laohu.miss, context: null, lastAt: -Infinity }
    };
    // 收币与烤串共用黄金短音，独立音轨避免活动关窗或切换战场打断收币尾音。
    private coin: CombatAudio = { spec: MUSIC.bbq.gold, context: null, lastAt: -Infinity };
    private clinicSounds: Record<Pulse, CombatAudio> = {
        low: { spec: MUSIC.clinic.low, context: null, lastAt: -Infinity },
        hit: { spec: MUSIC.clinic.hit, context: null, lastAt: -Infinity },
        hot: { spec: MUSIC.clinic.hot, context: null, lastAt: -Infinity }
    };
    private bbqSounds: Record<BarbecueCue, CombatAudio> = {
        bite: { spec: MUSIC.bbq.bite, context: null, lastAt: -Infinity },
        chew: { spec: MUSIC.bbq.chew, context: null, lastAt: -Infinity },
        flick: { spec: MUSIC.bbq.flick, context: null, lastAt: -Infinity },
        oops: { spec: MUSIC.bbq.oops, context: null, lastAt: -Infinity },
        gold: { spec: MUSIC.bbq.gold, context: null, lastAt: -Infinity },
        wood: { spec: MUSIC.bbq.wood, context: null, lastAt: -Infinity }
    };
    private flightPlaying = false;
    private battle = false;
    private express = false;
    private prologue = false;
    private enabled = false;
    private active = false;
    private failed = false;
    private interrupted = false;
    private disposed = false;
    constructor(private problem: () => void) {
        wx.onAudioInterruptionBegin(this.begin);
        wx.onAudioInterruptionEnd(this.end);
    }
    private begin = () => { this.interrupted = true; this.suspend(); };
    private end = () => { this.interrupted = false; };
    private fail(error: unknown) {
        if (this.disposed || !this.enabled || this.failed) return;
        this.failed = true;
        if (this.active) this.suspend();
        console.error("[村庄音乐]", error); this.problem();
    }
    setEnabled(enabled: boolean) {
        if (this.enabled === enabled || this.disposed) return;
        this.enabled = enabled;
        if (!enabled) this.suspend();
        else if (this.failed) {
            this.releaseAudio(); this.failed = false;
        }
    }
    setBattle(battle: boolean) {
        if (this.battle === battle || this.disposed) return;
        this.battle = battle;
        if (!battle) { this.setPatrolFlight(false); this.setRewind(); }
        this.switchMusic();
    }
    setExpress(playing: boolean) {
        if (this.express === playing || this.disposed) return;
        this.express = playing;
        this.switchMusic();
    }
    /** 开村先停掉旧村音乐，等课桌上的手势。片尾复用此音轨切回村庄循环。 */
    setPrologue(open: boolean) {
        if (this.prologue === open || this.disposed) return;
        if (open) this.suspend();
        this.prologue = open;
        this.switchMusic();
    }
    get prologuePaused() {
        return this.prologue && this.enabled && !this.failed && (!this.active || this.interrupted);
    }
    private switchMusic() {
        const audio = this.audio;
        if (!audio || this.failed) return;
        try {
            if (this.active) audio.stop();
            this.setMusicSource(audio);
            if (this.active) audio.play();
        } catch (error) { this.fail(error); }
    }
    private setMusicSource(audio: InnerAudio) {
        audio.loop = !this.prologue;
        if (this.prologue) {
            audio.volume = MUSIC.prologue.volume;
            audio.src = MUSIC_ROOT + "/" + MUSIC.prologue.file;
        } else if (!this.battle && this.express) {
            audio.volume = MUSIC.express.volume;
            audio.src = ACTIVITY_AUDIO_ROOT + "/" + MUSIC.express.file;
        } else {
            audio.volume = this.battle ? MUSIC.battleVolume : MUSIC.volume;
            audio.src = MUSIC_ROOT + "/" + (this.battle ? MUSIC.battleFile : MUSIC.file);
        }
    }
    interact() {
        if (!this.enabled || this.active || this.failed || this.interrupted || this.disposed) return;
        this.active = true;
        try {
            if (!this.audio) {
                const audio = this.audio = wx.createInnerAudioContext();
                // 微信默认遵循系统静音；本项目不更改全局音频选项。
                // 不把 DevTools 不支持的 setInnerAudioOption 作为播放前置条件。
                audio.autoplay = false;
                audio.onError(error => { if (this.audio === audio) this.fail(error); });
                this.setMusicSource(audio);
            }
            if (this.active) this.audio.play();
        } catch (error) { this.fail(error); }
    }
    click() {
        if (!this.active || this.disposed) return;
        try {
            if (this.clickAudio) this.clickAudio.stop();
            else {
                const audio = this.clickAudio = wx.createInnerAudioContext();
                audio.loop = false; audio.autoplay = false; audio.volume = MUSIC.clickVolume;
                audio.onError(error => { if (this.clickAudio === audio) this.fail(error); });
                audio.src = MUSIC_ROOT + "/" + MUSIC.clickFile;
            }
            if (this.active) this.clickAudio.play();
        } catch (error) { this.fail(error); }
    }
    suspend() {
        this.active = false;
        this.setRewind();
        try { this.audio?.pause(); } catch (error) { this.fail(error); }
        try { this.clickAudio?.stop(); } catch (error) { this.fail(error); }
        try { this.tower.context?.stop(); } catch (error) { this.fail(error); }
        try { this.defeat.context?.stop(); } catch (error) { this.fail(error); }
        this.setPatrolFlight(false);
        this.heroDrawSound(null);
        this.laohuSound(null);
        this.bbqSound(null);
        this.clinicSound(null);
        for (const cue of [this.coin, this.landing, this.rapidFire, this.heroHit, this.deliveryHit, this.dungRoll, this.dungSplat]) {
            try { cue.context?.stop(); } catch (error) { this.fail(error); }
        }
    }
    /** 磁带与特批条共用短促按键声和一个音轨，二者不会在同一场携带。 */
    permitStamp() { if (this.battle) this.playCombatSound(this.rewindSnap); }
    coinArrival() { this.playCombatSound(this.coin); }
    towerShot() { if (this.battle) this.playCombatSound(this.tower); }
    /** 最后一发可以在 BGM 切回白天后才命中，仍随实际死亡开始播放。 */
    enemyDefeat() { this.playCombatSound(this.defeat); }
    /** 只在阶段边界换音。暂停不拖尾，恢复时仅续转卷盘。 */
    setRewind(phase?: typeof this.rewindPhase, paused = false) {
        if (!this.active || !this.battle || this.interrupted || this.disposed || this.failed) phase = undefined;
        if (paused && phase === "reverse") phase = undefined;
        if (this.rewindPhase === phase) return;
        this.rewindPhase = phase;
        try {
            if (phase === "reverse") this.soundContext(this.rewindMotor, true).play();
            else {
                this.rewindMotor.context?.stop();
                if (phase && !paused) this.playCombatSound(this.rewindSnap);
                else this.rewindSnap.context?.stop();
            }
        } catch (error) { this.fail(error); }
    }
    setPatrolFlight(flying: boolean) {
        const play = flying && this.battle && this.active && !this.failed && !this.interrupted && !this.disposed;
        if (play === this.flightPlaying) return;
        this.flightPlaying = play;
        try {
            if (play) {
                const audio = this.soundContext(this.flight, true);
                if (this.flightPlaying) audio.play();
            } else this.flight.context?.stop();
        } catch (error) { this.fail(error); }
    }
    patrolRapidFire() {
        this.playCombatSound(this.rapidFire);
    }
    heroStrike() {
        this.playCombatSound(this.heroHit);
    }
    dungSound(impact: boolean) {
        this.playCombatSound(impact ? this.dungSplat : this.dungRoll);
    }
    deliverySplash() {
        this.playCombatSound(this.deliveryHit);
    }
    heroDrawSound(cue: HeroDrawCue | null) {
        if (cue) this.playCombatSound(this.heroDrawSounds[cue]);
        else for (const sound of Object.values(this.heroDrawSounds)) {
            try { sound.context?.stop(); } catch (error) { this.fail(error); }
        }
    }
    clinicSound(cue: Pulse | null) {
        if (cue) this.playCombatSound(this.clinicSounds[cue]);
        else for (const sound of Object.values(this.clinicSounds)) {
            try { sound.context?.stop(); } catch (error) { this.fail(error); }
        }
    }
    bbqSound(cue: BarbecueCue | null) {
        if (cue) this.playCombatSound(this.bbqSounds[cue]);
        else for (const sound of Object.values(this.bbqSounds)) {
            try { sound.context?.stop(); } catch (error) { this.fail(error); }
        }
    }
    laohuSound(cue: LaohuCue | null) {
        if (cue) this.playCombatSound(this.laohuSounds[cue]);
        else for (const sound of Object.values(this.laohuSounds)) {
            try { sound.context?.stop(); } catch (error) { this.fail(error); }
        }
    }
    patrolLanding() {
        this.setPatrolFlight(false);
        this.playCombatSound(this.landing);
    }
    private soundContext(cue: SoundCue, loop: boolean) {
        if (cue.context) return cue.context;
        const audio = cue.context = wx.createInnerAudioContext();
        audio.loop = loop; audio.autoplay = false; audio.volume = cue.spec.volume;
        audio.onError(error => { if (cue.context === audio) this.fail(error); });
        audio.src = (cue.spec.root ?? MUSIC_ROOT) + "/" + cue.spec.file;
        return audio;
    }
    private playCombatSound(cue: CombatAudio) {
        const now = Date.now();
        if (!this.active || this.failed || this.interrupted || this.disposed || now - cue.lastAt < cue.spec.intervalMs) return;
        cue.lastAt = now;
        try {
            if (cue.context) cue.context.stop();
            const audio = this.soundContext(cue, false);
            if (this.active) audio.play();
        } catch (error) { this.fail(error); }
    }
    /** 回村并播完最后一击后归还守夜音效，下一场按原用户手势懒加载。 */
    releaseNightSounds() {
        this.rewindPhase = undefined;
        this.flightPlaying = false;
        for (const sound of this.nightSounds) {
            const audio = sound.context;
            sound.context = null;
            try { audio?.destroy(); }
            catch (error) { console.warn("[守夜音效释放]", error); }
        }
    }
    private releaseAudio() {
        const contexts = [this.audio, this.clickAudio];
        // 先解除引用，销毁过程中及之后的错误都不能影响当前状态。
        this.audio = this.clickAudio = null;
        for (const sound of [this.coin, ...this.nightSounds, ...Object.values(this.heroDrawSounds), ...Object.values(this.laohuSounds), ...Object.values(this.bbqSounds), ...Object.values(this.clinicSounds)]) {
            contexts.push(sound.context);
            sound.context = null;
        }
        this.rewindPhase = undefined;
        this.flightPlaying = false;
        let failure: { error: unknown } | null = null;
        for (const audio of contexts) {
            try { audio?.destroy(); } catch (error) { failure = { error }; }
        }
        if (failure) throw failure.error;
    }
    destroy() {
        if (this.disposed) return;
        this.disposed = true;
        wx.offAudioInterruptionBegin(this.begin); wx.offAudioInterruptionEnd(this.end);
        this.releaseAudio();
    }
}
