import { LAUNCHER_IMAGE } from "../config/ResourceConfig";
import { PreparationState } from "../platform/ResourcePreparation";
import { bindButtonClick } from "./ButtonFeedback";
import { ResourceProgress } from "./ResourceProgress";
import { GameLayout } from "./GameLayout";
import { C } from "./UiTheme";
import { releaseLoadedResource } from "../platform/LoadedResource";

/** 村口冲锋原画的分界线在智卓鞋底以下。只延展草地，左右裁切控制在标题和车轮以外。 */
const STRETCH_START = .775;
const PREPARATION_LAYOUT = { progressWidth: 504, retryTop: 72, retryWidth: 252, retryHeight: 84, safeGap: 32 };

export class StartupView extends Laya.Sprite {
    private readonly progress = new ResourceProgress("launcher");
    private readonly retryButton = new Laya.Sprite();
    private readonly retryFace = new Laya.Sprite();
    private readonly retryText = new Laya.Text();
    private top: Laya.Texture | null = null;
    private bottom: Laya.Texture | null = null;
    private source: Laya.Texture | null = null;
    private artworkFailed = false;

    constructor(retry: () => void, private readonly layout: () => GameLayout) {
        super();
        this.name = "StartupView";
        this.addChild(this.progress);
        this.addChild(this.retryButton);
        this.retryButton.name = "LauncherRetry";
        const { retryWidth, retryHeight } = PREPARATION_LAYOUT;
        this.retryButton.size(retryWidth, retryHeight);
        this.retryButton.addChild(this.retryFace);
        this.retryFace.addChild(this.retryText);
        this.retryFace.mouseEnabled = this.retryText.mouseEnabled = false;
        this.retryFace.graphics.drawRoundRect(0, 0, retryWidth, retryHeight, 21, 21, 21, 21, C.actionLip, C.outline, 4);
        this.retryFace.graphics.drawRoundRect(4, 4, retryWidth - 8, retryHeight - 15, 17, 17, 17, 17, C.actionFace);
        this.retryText.text = "重新下载";
        this.retryText.fontSize = 30;
        this.retryText.color = C.ink;
        this.retryText.bold = true;
        this.retryText.align = "center";
        this.retryText.valign = "middle";
        this.retryText.size(retryWidth, retryHeight);
        this.retryButton.visible = false;
        bindButtonClick(this.retryButton, retry, this.retryFace);
        this.resize();
    }

    async loadArtwork() {
        if (this.top) return true;
        try {
            const texture: Laya.Texture = await Laya.loader.load(LAUNCHER_IMAGE, { type: Laya.Loader.IMAGE, ignoreCache: this.artworkFailed });
            if (this.destroyed) {
                if (texture) releaseLoadedResource(LAUNCHER_IMAGE, texture);
                return false;
            }
            if (!texture) throw new Error("主包启动图读取失败");
            this.source = texture;
            const split = Math.round(texture.height * STRETCH_START);
            this.top = Laya.Texture.create(texture, 0, 0, texture.width, split);
            this.bottom = Laya.Texture.create(texture, 0, split, texture.width, texture.height - split);
            this.artworkFailed = false;
            this.resize();
            return true;
        } catch (error) {
            this.artworkFailed = true;
            console.error("[启动图]", error);
            return false;
        }
    }

    showPreparation(title: string, state: PreparationState) {
        const retry = this.artworkFailed || state.phase === "FAILED";
        if (this.retryButton.visible !== retry) {
            this.retryButton.visible = retry;
            this.resize();
        }
        if (this.artworkFailed) this.progress.render("启动图载入", { phase: "FAILED", progress: 0, slow: false, error: "" });
        else this.progress.render(title, state);
    }

    resize() {
        const width = Laya.stage.width, height = Laya.stage.height;
        const safeBottom = Math.min(height, this.layout().safeBottom);
        this.size(width, height);
        this.graphics.clear();
        this.graphics.drawRect(0, 0, width, height, C.nightRibbon);
        if (this.top && this.bottom) {
            const ratio = (this.top.height + this.bottom.height) / this.top.width;
            const artWidth = Math.max(width, Math.min(width * 1.13, height * 1.09 / ratio));
            const x = (width - artWidth) / 2;
            // 由短屏到长屏逐渐保留更多天空，避免标题碰到微信胶囊。
            const skyCrop = Math.max(.06, Math.min(.091, .091 - (height / width - 1.78) * .09));
            const topHeight = Math.min(this.top.height * artWidth / this.top.width, height * .85);
            const y = -topHeight * skyCrop / STRETCH_START;
            this.graphics.drawImage(this.top, x, y, artWidth, topHeight);
            this.graphics.drawImage(this.bottom, x, y + topHeight, artWidth, height - y - topHeight);
        }
        const p = PREPARATION_LAYOUT;
        this.progress.setWidth(Math.min(p.progressWidth, width * .8));
        const block = this.retryButton.visible ? p.retryTop + p.retryHeight : this.progress.height;
        const y = Math.min(safeBottom - block - p.safeGap, height * .85 - block / 2);
        this.progress.pos((width - this.progress.width) / 2, y);
        this.retryButton.pos((width - p.retryWidth) / 2, y + p.retryTop);
    }

    destroy(destroyChild = true) {
        const top = this.top, bottom = this.bottom, source = this.source;
        this.top = this.bottom = this.source = null;
        super.destroy(destroyChild);
        top?.destroy();
        bottom?.destroy();
        if (source) releaseLoadedResource(LAUNCHER_IMAGE, source);
    }
}
