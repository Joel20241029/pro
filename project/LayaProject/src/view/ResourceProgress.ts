import { PreparationState } from "../platform/ResourcePreparation";
import { C } from "./UiTheme";

const themes = {
    launcher: { text: C.cream, background: "#79451e", trim: "#582e12", fill: "#83ce26" },
    panel: { text: C.ink, background: "#f0dbac", trim: "#a97135", fill: "#86c64f" }
} as const;

/** 只在整数百分比或提示变化时改绘制，守夜等待期间保持列表和按钮原位。 */
export class ResourceProgress extends Laya.Sprite {
    private readonly copy = new Laya.Text();
    private shownPercent = -1;
    private barHidden = false;
    private progressWidth = 0;
    constructor(private readonly theme: keyof typeof themes) {
        super();
        this.name = "ResourceProgress";
        this.mouseEnabled = this.copy.mouseEnabled = false;
        this.copy.name = "ResourceProgressText";
        this.copy.fontSize = 26;
        this.copy.color = themes[theme].text;
        if (theme === "launcher") {
            this.copy.fontSize = 31;
            this.copy.bold = true;
            this.copy.stroke = 4;
            this.copy.strokeColor = themes.launcher.trim;
        }
        this.copy.align = "center";
        this.copy.valign = "middle";
        this.copy.wordWrap = false;
        this.copy.overflow = Laya.Text.SHRINK;
        this.addChild(this.copy);
    }

    setWidth(width: number) {
        if (width === this.progressWidth) return;
        this.progressWidth = width;
        this.shownPercent = -1;
        this.size(width, this.theme === "launcher" ? 100 : 62);
        this.copy.size(width, this.theme === "launcher" ? 44 : 38);
    }

    render(title: string, state: PreparationState) {
        const percent = Math.floor(Math.max(0, Math.min(1, state.progress)) * 100);
        const text = state.phase === "UNSUPPORTED" ? state.error
            : state.phase === "FAILED" ? (this.theme === "launcher" ? "资源加载失败" : title + "未完成 · 点击重试")
            : state.phase === "DECODE" ? "下载完成 · 正在载入素材"
            : state.phase === "READY" ? "准备完成"
            : (state.slow ? "网络较慢 · " : title + " · ") + percent + "%";
        if (text !== this.copy.text) this.copy.text = text;
        // 启动页失败时把进度条所在位置留给重试键，同一百分比恢复下载也要重绘。
        const hidden = this.theme === "launcher" && state.phase === "FAILED";
        if (percent === this.shownPercent && hidden === this.barHidden) return;
        this.shownPercent = percent;
        this.barHidden = hidden;
        const skin = themes[this.theme], height = 17, y = 39;
        this.graphics.clear();
        if (hidden) return;
        if (this.theme === "launcher") {
            // 启动时村庄图集还未就绪。用主包图形画木框、亮面和随真实进度移动的嫩芽。
            const g = this.graphics, w = this.progressWidth, fill = (w - 18) * percent / 100;
            g.drawRoundRect(0, 60, w, 39, 19, 19, 19, 19, skin.trim, "#ffedab", 2);
            g.drawRoundRect(4, 64, w - 8, 29, 15, 15, 15, 15, skin.background, "#ffc052", 4);
            if (fill > 0) {
                const radius = Math.min(11, fill / 2);
                g.drawRoundRect(9, 67, fill, 23, radius, radius, radius, radius, skin.fill);
                for (let x = 25; x < fill - 10; x += 26)
                    g.drawPoly(x, 68, [0,0,12,0,2,21,-10,21], "#a5e73b");
                if (fill >= 18) g.drawRoundRect(15, 69, fill - 12, 5, 2, 2, 2, 2, "#e8ff91");
            }
            const tip = 9 + fill;
            g.drawPoly(tip, 69, [0,0,-4,-13,-12,-19,-24,-20,-21,-8,-14,-2], "#acdc31", skin.trim, 3);
            g.drawPoly(tip, 69, [0,0,1,-15,9,-25,26,-30,23,-15,15,-7], "#c4f149", skin.trim, 3);
            g.drawLine(tip, 70, tip + 16, 50, "#71971d", 3);
            g.drawLine(tip, 70, tip - 15, 57, "#71971d", 3);
            g.drawCircle(tip, 78, 12, "#ffbe2a", skin.trim, 3);
            g.drawPoly(tip, 78, [0,-9,3,-3,9,0,3,3,0,9,-3,3,-9,0,-3,-3], "#fffadd");
            return;
        }
        this.graphics.drawRoundRect(0, y, this.progressWidth, height, 8, 8, 8, 8, skin.background, skin.trim, 2);
        const fill = Math.max(0, this.progressWidth - 6) * percent / 100;
        if (fill > 0) {
            const x = 3, insetY = y + 3, fillHeight = height - 6;
            const radius = fillHeight / 2;
            if (fill < fillHeight) this.graphics.drawCircle(x + fill / 2, insetY + radius, fill / 2, skin.fill);
            else this.graphics.drawRoundRect(x, insetY, fill, fillHeight, radius, radius, radius, radius, skin.fill);
        }
    }

    watch(title: string, state: PreparationState) {
        const render = () => this.render(title, state);
        render();
        Laya.timer.frameLoop(1, this, render);
    }

    destroy(destroyChild = true) {
        Laya.timer.clearAll(this);
        super.destroy(destroyChild);
    }
}
