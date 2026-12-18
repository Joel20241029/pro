import { ENDLESS } from "../config/EndlessConfig";
import { tacticClock } from "../game/Tactics";
import { specialStatus } from "./SpecialNightView";
import { guideText, VILLAGE_TIPS } from "./config/StarterGuideConfig";
import { DEFAULT_TACTIC, GROUP_CHAT, tacticCooldownTicks } from "../config/TacticConfig";
import type { TacticDefinition } from "../config/TacticConfig";
import { GameSession } from "../game/GameSession";
import { RULE } from "../game/GameConfig";
import { GamePanels } from "./GamePanels";
import { FEEDBACK } from "./config/FeedbackConfig";
import { HUD, LAYOUT } from "./config/HudConfig";
import { C } from "./UiTheme";
import { UiWidgets } from "./UiWidgets";
import { amount } from "./ViewText";

// 守夜提示每帧读取，富文本只排一次。深色状态栏使用亮色强调。
const CAST_TIP = guideText(VILLAGE_TIPS.cast), AUTO_TIP = guideText("英雄和塔自动攻击");
const GROUP_TIP = guideText("打中绿链怪，其他群员也掉血", "field");

/** 守夜底栏的纯表现组件。随HUD销毁，不注册计时器；所有操作和倒计时读取既有会话。 */
export class NightControls {
    readonly node = new Laya.Sprite();
    private readonly status: Laya.Text;
    private readonly castHint?: { node: Laya.Sprite; ring: Laya.Sprite; label: Laya.Text };
    private castStart?: number;
    private explainGroup = false;
    private readonly groupNotice?: { banner: Laya.Sprite; text: Laya.Text; status: Laya.Sprite };
    private readonly buttons: { tactic: TacticDefinition; heart: Laya.Sprite; skin: Laya.Sprite; icon: Laya.Sprite; note: Laya.Text;
        ring: Laya.Sprite; muted: boolean; shownTicks: number; shownClock: string | null }[];

    constructor(private game: GameSession, ui: UiWidgets, private panels: GamePanels, refresh: () => void) {
        this.node.name = "NightControls";
        this.node.size(LAYOUT.width, LAYOUT.footerHeight);
        this.node.mouseThrough = true;
        const cfg = HUD.night, main = HUD.footer.start;
        const tactics = game.battle!.tactics;
        const spec = cfg.status, radius = spec.radius;
        const status = this.node.addChild(new Laya.Sprite()).pos(spec.x, spec.y).size(spec.width, spec.height);
        status.mouseEnabled = false;
        status.graphics.drawRoundRect(0, 0, spec.width, spec.height, radius, radius, radius, radius, C.outline, C.trim, 2);
        this.status = ui.label(this.node, "", spec.x, spec.y, spec.width, spec.font, C.lightEdge, true, spec.height);
        this.status.html = true;
        this.status.name = "NightStatus";
        this.status.align = "center"; this.status.wordWrap = false; this.status.overflow = Laya.Text.SHRINK;
        const paused = game.pauses.has("USER");
        const pause = cfg.pause;
        const exit = ui.button(this.node, "退出", pause.x, cfg.exitY, pause.width,
            () => {if(!game.endlessBlocked) panels.open({ type: "nightExit" });}, C.muted, pause.height);
        exit.size(pause.width, pause.hitHeight);
        const exitFace = exit.getChildByName("buttonFace") as Laya.Sprite;
        exitFace.y += pause.y;
        (exitFace.getChildByName("buttonText") as Laya.Text).fontSize = pause.font;
        const control = ui.button(this.node, paused ? "继续" : "暂停", pause.x, cfg.pauseY, pause.width, () => {
            if (game.pauses.has("USER")) game.resume("USER"); else game.pause("USER");
            refresh();
        }, C.muted, pause.height);
        control.size(pause.width, pause.hitHeight);
        const controlFace = control.getChildByName("buttonFace") as Laya.Sprite;
        controlFace.y += pause.y;
        ui.image(controlFace, paused ? "icon_play_dark" : "icon_pause_dark", pause.iconX,
            (pause.height - pause.icon) / 2, pause.icon).name = "buttonIcon";
        const controlText = controlFace.getChildByName("buttonText") as Laya.Text;
        controlText.pos(pause.textX, 0); controlText.size(pause.textWidth, pause.height);
        controlText.fontSize = pause.font; controlText.color = C.ink; controlText.stroke = 0;
        const row = cfg.rows[tactics.length - 1];
        this.buttons = tactics.map((tactic, i) => {
            const size = row.size, ratio = size / main.size;
            const x = row.centers[i] - size / 2;
            const heart = ui.button(this.node, "", x, row.y, size, () => game.bell(tactic.id), C.gold, size);
            heart.name = `button:${tactic.name}`;
            const face = heart.getChildByName("buttonFace") as Laya.Sprite;
            face.graphics.clear();
            const skin = ui.image(face, HUD.roundButtonSkin, 0, 0, size, size, false);
            skin.name = "buttonSkin";
            const iconSize = cfg.heart.icon * ratio;
            const icon = ui.image(face, tactic.icon, (size - iconSize) / 2, cfg.heart.iconY * ratio, iconSize);
            icon.name = "buttonIcon";
            const textWidth = cfg.heart.textWidth * ratio, noteWidth = cfg.heart.noteWidth * ratio;
            const title = ui.label(face, tactic.buttonName ?? tactic.name, (size - textWidth) / 2, cfg.heart.textY * ratio, textWidth, cfg.heart.textFont, C.ink, true, cfg.heart.textHeight * ratio);
            title.name = "buttonText"; title.align = "center"; title.wordWrap = false; title.overflow = Laya.Text.SHRINK;
            title.fontSize = Math.round(cfg.heart.textFont * ratio); title.stroke = 0; title.strokeColor = C.outline;
            const note = ui.label(face, "", (size - noteWidth) / 2, cfg.heart.noteY * ratio, noteWidth, cfg.heart.noteFont, C.ink, true, cfg.heart.noteHeight * ratio);
            note.fontSize = Math.round(cfg.heart.noteFont * ratio);
            note.name = "HeartState"; note.align = "center"; note.wordWrap = false; note.overflow = Laya.Text.SHRINK;
            const ring = new Laya.Sprite(); ring.name = "HeartCountdownRing"; ring.mouseEnabled = false;
            ring.scale(ratio, ratio); face.addChild(ring);
            return { tactic, heart, skin, icon, note, ring, muted: false, shownTicks: -1, shownClock: null as string | null };
        });
        if (game.state?.completed === 0 && tactics.length === 1 && tactics[0].id === DEFAULT_TACTIC && !panels.guideSeen("castAction")) {
            const heart = this.buttons[0].heart;
            // 首槽左侧只在首战教学时短显，避开右下角的退出和暂停。
            const hint = heart.addChild(new Laya.Sprite());
            hint.name = "FirstCastHint";
            hint.mouseEnabled = false;
            const ring = hint.addChild(new Laya.Sprite());
            ring.name = "FirstCastRing";
            ring.mouseEnabled = false;
            ring.graphics.drawCircle(heart.width / 2, heart.height / 2, heart.width / 2 + 4, null, "#fff7a2", 5);
            const width = 228, height = 56, x = -width - 30, y = 54;
            hint.graphics.drawRoundRect(x, y, width, height, 27,27,27,27, "#ffdd91", C.outline, 3);
            hint.graphics.drawRoundRect(x+4,y+3,width-8,height-9,23,23,23,23,C.cream);
            hint.graphics.drawPoly(x + width, y + height / 2, [-2, -10, 14, 0, -2, 10], C.cream);
            const label = ui.label(hint, "", x + 6, y, width - 12, 25, C.ink, true, height);
            label.html = true; label.align = "center"; label.wordWrap = false; label.overflow = Laya.Text.SHRINK;
            this.castHint = { node: hint, ring, label };
        }
        const share = tactics.find(t => t.effect === "DAMAGE_SHARE");
        if (share) {
            this.explainGroup = !panels.guideSeen("groupChatIntro");
            const { noticeWidth: w, noticeHeight: h } = FEEDBACK.groupMark;
            const banner = this.node.addChild(new Laya.Sprite());
            banner.name = "GroupChatJoined";
            banner.mouseEnabled = false;
            banner.size(w, h).pivot(w / 2, h / 2).pos(LAYOUT.width / 2, 15);
            const g = banner.graphics;
            g.drawRoundRect(0, 4, w, h, 28, 28, 28, 28, "#0d4738");
            g.drawRoundRect(0, 0, w, h, 28, 28, 28, 28, "#107451", "#ffe498", 4);
            g.drawRoundRect(6, 6, w - 12, h - 12, 22, 22, 22, 22, null, "#65c986", 1.5);
            for (const x of [-10, w + 10])
                g.drawPoly(x, h / 2, [0,-12, 4,-4, 10,0, 4,4, 0,12, -4,4, -10,0, -4,-4], "#fff5ac", "#236143", 2);
            ui.image(banner, share.icon, 16, 4, 46);
            const text = ui.label(banner, "", 62, 0, w - 83, 29, "#fff9d2", true, h);
            text.align = "center"; text.wordWrap = false; text.overflow = Laya.Text.SHRINK;
            this.groupNotice = { banner, text, status };
        }
        this.update();
    }

    update() {
        const battle = this.game.battle;
        if (!battle) return;
        const active = !battle.outcome && battle.bellTicks > 0;
        if (this.groupNotice) {
            const { banner, text, status } = this.groupNotice;
            const { noticeSeconds, fadeSeconds, popSeconds } = FEEDBACK.groupMark;
            const age = battle.groupAge;
            banner.visible = age !== undefined && age < noticeSeconds;
            // 复用人数栏的空间，短屏也不压住淡紫儿的瞄准提示或战技按钮。
            status.visible = this.status.visible = !banner.visible;
            if (age !== undefined && banner.visible) {
                const t = Math.min(1, age / popSeconds);
                const scale = 1 + .09 * Math.sin(Math.PI * t);
                banner.scale(scale, scale);
                banner.alpha = Math.min(1, (noticeSeconds - age) / fadeSeconds);
                banner.y = 15 - 5 * (1 - banner.alpha);
                text.text = `${tacticClock(battle, "DAMAGE_SHARE")!.tactic!.name} · ${battle.groupJoined} 只入群！`;
            }
        }
        const stateText = this.game.pauses.size ? "已暂停 · " : this.game.patrolAiming ? "瞄准中 · " : "";
        this.status.text = this.game.endless?.step==="drop" ? `第${this.game.endless.won}波已守住` :
            this.game.endless?.step === "result" ? "挑战结束" : this.game.endless?.flow ?
                stateText || (this.game.endless.flow.active.length ? "首领来袭" : "距首领 " + Math.max(0, (this.game.endless.flow.chiefs + 1) * ENDLESS.killsPerTier * ENDLESS.boss - this.game.endless.kills) + " 只") : battle.special && !stateText ? specialStatus(battle) : `${stateText}场上 ${amount(battle.enemies.length, true)} · 待来 ${amount(battle.pendingCount, true)}`;
        const available = !this.game.specialIntroLeft && !stateText && !battle.outcome && !this.game.saves.pending;
        if (this.castHint) {
            const { node, label, ring } = this.castHint;
            const canTeach = available && !active && this.game.canCast(DEFAULT_TACTIC);
            if (canTeach && battle.towerHasFired) this.castStart ??= battle.tick;
            const elapsed = this.castStart === undefined ? 0 : (battle.tick - this.castStart) * RULE.step / battle.normalPace;
            node.visible = canTeach && (battle.towerHasFired ? elapsed < HUD.night.lessonSeconds : battle.enemies.length > 0);
            if (node.visible) {
                label.text = battle.towerHasFired ? CAST_TIP : AUTO_TIP;
                ring.visible = battle.towerHasFired;
                ring.alpha = .7 + .3 * Math.cos(elapsed * 8);
            }
        }
        if (this.explainGroup && available && battle.groupAge !== undefined) {
            const elapsed = battle.groupAge - FEEDBACK.groupMark.noticeSeconds;
            if (elapsed >= HUD.night.lessonSeconds) this.explainGroup = false;
            else if (elapsed >= 0) {
                this.status.text = GROUP_TIP;
                this.panels.finishGuide("groupChatIntro");
            }
        }
        for (const button of this.buttons) {
            const { tactic, heart, skin, icon, note, ring } = button;
            const current = tacticClock(battle, tactic.effect);
            const ringing = active && !!current?.bellTicks;
            const left = battle.usesLeftFor(tactic);
            const cooldown = battle.cooldownFor(tactic.id);
            const cooling = !ringing && left !== 0 && cooldown > 0;
            const clock = ringing ? "active" : cooling ? "cooldown" : null;
            const ticks = ringing ? current!.bellTicks : cooling ? cooldown : 0;
            const seconds = Math.ceil(ticks * RULE.step / this.game.battleSpeed);
            const enabled = this.game.canCast(tactic.id);
            heart.mouseEnabled = enabled;
            const muted = !ringing && !enabled;
            if (muted !== button.muted) {
                // Laya会绑定滤镜到所属节点，清除后不可重用。
                skin.filters = muted ? [new Laya.ColorFilter().gray()] : null;
                icon.filters = muted ? [new Laya.ColorFilter().gray()] : null;
                button.muted = muted;
            }
            const blast = tactic.effect === "TIMED_BLAST";
            note.text = blast && this.game.blastAiming ? "点路面" :
                ringing ? `${blast ? "引爆" : "生效"} ${seconds}秒` :
                left === 0 ? "本场已用完" :
                cooling ? (left === null ? `冷却 ${seconds}秒` : `余${left}次 · ${seconds}秒`) :
                this.game.pauses.size ? "暂停中" : enabled && battle.permitPending ? "可特批" : active && !battle.permitPending ? "待机" :
                tactic.effect === "DAMAGE_SHARE" && !battle.canCast(tactic.id) ? `至少${GROUP_CHAT.minReady}只` : left === null ? "就绪" : `剩 ${left} 次`;
            if (button.shownTicks === ticks && button.shownClock === clock) continue;
            button.shownTicks = ticks; button.shownClock = clock;
            ring.graphics.clear();
            if (!clock) continue;
            const cfg = HUD.night.ring, center = HUD.footer.start.size / 2;
            ring.graphics.drawCircle(center, center, cfg.radius, null, cooling ? cfg.cooldownTrack : cfg.track, cfg.width);
            const span = cooling ? tacticCooldownTicks(tactic, battle.normalPace) : tactic.ticks;
            const points: number[] = [], end = Math.PI * 2 * Math.min(1, ticks / span);
            for (let i = 0; i <= cfg.segments; i++) {
                const angle = -Math.PI / 2 + end * i / cfg.segments;
                points.push(center + Math.cos(angle) * cfg.radius, center + Math.sin(angle) * cfg.radius);
            }
            ring.graphics.drawLines(0, 0, points, cooling ? cfg.cooldownColor : cfg.color, cfg.width);
        }
    }
}
