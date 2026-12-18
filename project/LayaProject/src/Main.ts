import { C } from "./view/UiTheme";
import { PERMIT } from "./config/ShopConfig";
import { GameSession } from "./game/GameSession";
import { BattleSimulation } from "./game/BattleSimulation";
import { SaveStore } from "./storage/SaveStore";
import { WechatPlatform } from "./platform/WechatPlatform";
import { SpriteFrames } from "./view/SpriteFrames";
import { GameView } from "./view/GameView";
import { StartupView } from "./view/StartupView";
import { GameLayout } from "./view/GameLayout";
import { WechatMusic } from "./platform/WechatMusic";
import { ResourcePreparation } from "./platform/ResourcePreparation";
import { WechatSubpackageResources } from "./platform/WechatSubpackageResources";
import { GAMEPLAY_ROOT, NIGHT_RESOURCE_IDLE_SECONDS } from "./config/ResourceConfig";
import { releaseLoadedResource } from "./platform/LoadedResource";
const { regClass } = Laya;
@regClass()
export class Main extends Laya.Script {
    private platform: WechatPlatform | null = null;
    private session: GameSession | null = null;
    private view: GameView | null = null;
    private readonly wechatBuild = Laya.Browser?.onWXMiniGame && !Laya.LayaEnv.isPreview;
    private readonly nativeAssets = this.wechatBuild ? new WechatSubpackageResources() : null;
    private frames = new SpriteFrames((file, options, stage) => {
        if (this.nativeAssets) return this.nativeAssets.load(stage, file, options);
        return Laya.loader.load(GAMEPLAY_ROOT + "/" + file, options);
    }, (file, stage, value) => {
        if (this.nativeAssets) this.nativeAssets.release(stage, file, value);
        else releaseLoadedResource(GAMEPLAY_ROOT + "/" + file, value);
    });
    private resources = new ResourcePreparation({
        download: this.nativeAssets?.prepare.bind(this.nativeAssets),
        decode: stage => this.frames.loadStage(stage),
        release: () => this.frames.releaseNight(this.view!.root)
    }, this.nativeAssets?.diagnostics);
    private loading: StartupView | null = null;
    private disposed = false;
    private starting = false;
    private saveRead = false;
    private music: WechatMusic | null = null;
    private soundBattle: BattleSimulation | null = null;
    private heardVolleys = 0;
    private nightIdleSeconds = 0;
    private memoryWarningPending = false;
    private nightAudioRetained = false;
    private heardHeroLanding = false;
    private permitSeals = 0;
    private memoryWarning = () => {
        this.memoryWarningPending = true;
        this.reclaimIdleNight(0);
    };
    private hide = () => { this.music?.suspend(); this.session?.hide(); };
    private show = () => { this.resize(); this.session?.show(); };
    // 微信适配器已把onWindowResize转为Stage.RESIZE，不重复注册原生事件。
    private resize = () => { this.loading?.resize(); this.view?.resize(); };
    private interact = () => {
        const session = this.session;
        if (this.view?.inPrologue || !session?.state || ["BACKGROUND", "WAIT_RESUME", "DAILY_RATION", "DISABLED", "ASSETS"].some(p => session.pauses.has(p as any))) return;
        this.music?.setEnabled(session.state.settings.music); this.music?.interact();
    };
    async onStart() {
        Laya.stage.bgColor = C.nightRibbon;
        const platform = this.platform = new WechatPlatform();
        this.loading = new StartupView(() => { void this.startVillage(); }, () => new GameLayout(platform.window, platform.menu));
        Laya.stage.addChild(this.loading);
        Laya.stage.on(Laya.Event.RESIZE, this, this.resize);
        this.session = new GameSession(new SaveStore(platform), undefined, platform.testEntryEnabled);
        this.session.onPatrolLanding = () => {
            if (this.session?.state?.settings.music && this.resources.ready("night")) this.music?.patrolLanding();
        };
        this.session.onPatrolRapidFire = () => {
            if (this.session?.state?.settings.music && this.resources.ready("night")) this.music?.patrolRapidFire();
        };
        this.session.onHeroHit = () => {
            if (this.session?.state?.settings.music && this.resources.ready("night")) this.music?.heroStrike();
        };
        this.session.onDungSound = impact => {
            if (this.session?.state?.settings.music && this.resources.ready("night")) this.music?.dungSound(impact);
        };
        this.session.onDeliveryHit = () => {
            if (this.session?.state?.settings.music && this.resources.ready("night")) this.music?.deliverySplash();
        };
        this.session.pause("ASSETS"); platform.bind(this.hide, this.show, this.memoryWarning);
        this.resources.changed = () => { this.syncResourcePause(); this.updateLoadingStatus(); this.view?.refresh(); };
        await this.startVillage();
    }
    private async startVillage() {
        if (this.starting || this.view || this.disposed) return;
        this.starting = true;
        try {
            if (!await this.loading!.loadArtwork() || this.disposed) return;
            if (!await this.resources.ensure("village") || this.disposed) return;
            const session = this.session!;
            // 读档可能自动补写双槽恢复。素材重试保留接受过的存档，等待期间始终暂停。
            if (!this.saveRead) {
                this.saveRead = true;
                session.loadOrCreateVillage();
                session.enter();
            }
            if (session.state?.phase === "NIGHT" && (!await this.resources.ensure("night") || this.disposed)) return;
            this.music = new WechatMusic(() => this.view?.showMusicProblem());
            this.view = new GameView(session, this.frames, this.platform!, () => {
                if (this.view?.inPrologue || !session.state || session.saves.pending || session.pauses.has("BACKGROUND") || session.pauses.has("DISABLED") || session.pauses.has("ASSETS")) return;
                this.music?.setEnabled(session.state.settings.music);
                this.music?.setBattle(session.state.phase === "NIGHT" && this.resources.ready("night"));
                this.music?.interact(); this.music?.click();
            }, this.resources, () => {
                if (session.state?.settings.music && this.resources.ready("night")) this.music?.enemyDefeat();
            }, cue => this.music?.heroDrawSound(cue), cue => this.music?.laohuSound(cue), playing => this.music?.setExpress(playing),
            cue => this.music?.bbqSound(cue), this.music);
            Laya.stage.on(Laya.Event.CLICK, this, this.interact);
            Laya.stage.addChild(this.view.root);
            this.loading!.destroy(); this.loading = null;
            this.syncResourcePause();
        } finally {
            this.starting = false;
            this.updateLoadingStatus();
        }
    }
    private updateLoadingStatus() {
        if (!this.loading) return;
        const restoring = this.resources.ready("village") && this.session?.state?.phase === "NIGHT";
        this.loading.showPreparation(restoring ? "正在恢复防守" : "正在准备村庄", this.resources.states[restoring ? "night" : "village"]);
    }
    private syncResourcePause() {
        const session = this.session; if (!session) return;
        const night = session.state?.phase === "NIGHT";
        if (!this.view || !this.resources.ready("village") || (night && !this.resources.ready("night"))) session.pause("ASSETS");
        else if (session.pauses.has("ASSETS")) session.resume("ASSETS");
        // 村庄内手动接受可恢复的夜间存档时，从同一入口准备守夜素材。
        if (this.view && night && this.resources.states.night.phase === "IDLE") void this.resources.ensure("night");
    }
    private reclaimIdleNight(seconds: number) {
        if (!this.view?.canReleaseNight || !this.resources.ready("night")) { this.nightIdleSeconds = 0; return; }
        this.nightIdleSeconds += seconds;
        if ((this.memoryWarningPending || this.nightIdleSeconds >= NIGHT_RESOURCE_IDLE_SECONDS) && this.resources.releaseNight()) {
            this.nightIdleSeconds = 0;
            this.memoryWarningPending = false;
        }
    }
    onUpdate() {
        const delta = Laya.timer.unscaledDelta / 1000;
        this.resources.advance(delta, !!this.session && !this.session.pauses.has("BACKGROUND") && !this.session.pauses.has("DISABLED"));
        this.updateLoadingStatus();
        this.syncResourcePause();
        // 剧情只走前台实际时间。开村礼包、引导及每日任务等到片尾再推进。
        if (this.view?.inPrologue) { this.view.update(delta); return; }
        // update可能在最后一轮发射后完成结算并清空battle；保留该对象消费真实发射事件。
        const finishingBattle = this.session?.battle;
        this.session?.update(delta); this.view?.update(delta);
        if (this.session?.state) {
            this.music?.setEnabled(this.session.state.settings.music);
            const battle = this.session.battle || finishingBattle;
            if (battle !== this.soundBattle) {
                this.soundBattle = battle; this.heardVolleys = 0; this.heardHeroLanding = false;
                if (battle?.special && this.session.state?.settings.music && this.resources.ready("night"))
                    this.music?.heroDrawSound("reveal");
            }
            if (battle && battle.volleys > this.heardVolleys) {
                this.heardVolleys = battle.volleys;
                // 完成结算可能打开日出面板；当帧已发生的发射仍应播放，原音频生命周期负责静音/后台。
                if (!this.session.pauses.size || battle === finishingBattle && battle.outcome !== null) this.music?.towerShot();
            }
            const night = this.session.state.phase === "NIGHT" && this.resources.ready("night");
            this.music?.setBattle(night);
            const live = this.session.battle;
            if (night && live?.heroDrop?.landed !== undefined && !this.heardHeroLanding && !this.session.pauses.size) {
                this.heardHeroLanding = true;
                this.music?.heroDrawSound("reveal");
            }
            // 只跟随两次落章越过的战斗时间点发声。暂停和界面重绘不会重复盖章。
            const age = night ? live?.permitAge : undefined;
            const seals = age === undefined ? 0 : age < PERMIT.stampGap ? 1 : 2;
            if (seals > this.permitSeals && !this.session.pauses.size) this.music?.permitStamp();
            this.permitSeals = seals;
            this.music?.setRewind(night && !live?.outcome ? live?.rewindPhase : undefined, !!this.session.pauses.size);
            this.music?.setPatrolFlight(night && !this.session.pauses.size && !live?.outcome && !!live?.patrol?.spin?.flying);
            if (this.session.presentationBattle) this.nightAudioRetained = true;
            else if (this.nightAudioRetained) {
                this.nightAudioRetained = false;
                this.music?.releaseNightSounds();
            }
        }
        this.reclaimIdleNight(this.session?.pauses.has("BACKGROUND") || this.session?.pauses.has("DISABLED") ? 0 : delta);
        if (this.session?.state && !this.session.saves.pending) {
            const { bestNight, endlessKillBest } = this.session.state.legacy;
            this.platform?.syncBestNight(bestNight);
            if (endlessKillBest) this.platform?.syncBestEndless(endlessKillBest);
        }
    }
    onDisable() { this.music?.suspend(); this.session?.pause("DISABLED"); }
    onEnable() { this.session?.resume("DISABLED"); }
    onDestroy() {
        this.disposed = true; this.resources.destroy();
        Laya.stage.off(Laya.Event.CLICK, this, this.interact); Laya.stage.off(Laya.Event.RESIZE, this, this.resize);
        try { this.music?.destroy(); }
        finally {
            this.music = null;
            try { this.platform?.unbind(this.hide, this.show, this.memoryWarning); }
            finally {
                this.loading?.destroy(); this.loading = null;
                this.view?.destroy(); this.view = null; this.frames.destroy();
                this.platform?.rankingDiagnostics.dispose();
                this.session = this.soundBattle = null;
                this.platform = null;
            }
        }
    }
}
