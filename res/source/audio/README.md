# 音频制作源

这里保存音频母带、来源、乐谱与导出参数。`village_loop.score.json` 为日间曲，`battle_loop.score.json` 为无鼓夜战曲，`ui_click.score.json` 为操作声，`tower_fire.score.json` 为统一发射声。`enemy_defeat.master.wav` 是体验版 1.0.35 首次使用的 0.28 秒怪物击倒母带，`enemy_defeat.score.json` 保存其哈希和导出参数。正式 MP3 和哈希清单位于 `../../audio`，生成器为 `../../tools/build-audio.py`。

曲谱、采样率、编码参数与振荡器实现需一起保留，不能只替换运行MP3。日间曲本轮保持不变；新夜战曲采用拨弦和低音弦乐，无底鼓、军鼓或镲片。

防塔使用试听 C「帆船重炮」。母带 `tower_fire.master.wav` 取自 Thimras 的 [Battle at sea](https://opengameart.org/content/battle-at-sea) 中的 `cannon_fire_1.ogg`（CC0），保留原音高，截取炮口起音与气浪，滤波并淡出。单发 0.44 秒，22,050 Hz 单声道。`tower_fire.score.json` 记录单发试听文件和母带的 SHA-256。用 `build-audio.py` 校验母带后按 12 kbps 目标平均码率导出，保留 Xing 延迟和补齐信息。重建时核对单发、120 毫秒间隔的重复触发，以及混入夜战音乐后的效果。

`patrol_flight.score.json` 调整巡防飞行气哨的音高轨迹、气息和泛音。每个循环包含整数个载波周期，气流噪声滤波从上个周期末端连续取样。`patrol_landing.score.json` 调整踏地声的下沉音高、鞋底共鸣和砂土颗粒，三层各自衰减。两份乐谱均记录随机种子，可复现相同的母带。

`hero_hit.master.wav` 是定稿的 E 款「卡通剑气」母带，44.1 kHz 单声道，约 0.188 秒。`hero_hit.score.json` 保存母带校验值与编码参数，交付的 `hero_hit.mp3` 与单支试听版逐字节一致。

`hero_draw_flush.score.json`、`hero_draw_pop.score.json` 和 `hero_draw_reveal.score.json` 是马桶彩蛋机的三段合成谱。对应进水开盖、弹蛋水花和裂壳亮相，按抽奖面板时间轴单独播放，三段成品共用 12 KB 预算。

`rewind_snap.score.json` 在龙龙的旧磁带插笔和退笔时各播放一次。`rewind_motor.score.json` 仅在倒转段循环，暂停、结束和切出战斗时停止。使用 `res/tools/build-audio.py` 从两份参数谱重建。

开村曲「那年夏天」使用定稿的 24 秒配乐。first_summer.notes.json 保留旋律、钢琴、拨弦、弦乐和气声各声部，first_summer.master.wav 由定稿混音转成 24 kHz、16 位单声道，first_summer.score.json 记录校验值、峰值与 40 kbps 的 MP3 导出参数。随课桌上的第一次点按启动，独占背景音乐声道，结束切回白天。
