# 音频制作源

这里保存原创合成音频的乐谱与参数。`village_loop.score.json` 为日间曲，`battle_loop.score.json` 为无鼓夜战曲，`ui_click.score.json` 为操作声，`tower_fire.score.json` 为统一发射声。`enemy_defeat.master.wav` 是体验版 1.0.35 首次使用的 0.28 秒怪物击倒母带，`enemy_defeat.score.json` 保存其哈希和导出参数。正式 MP3 和哈希清单位于 `../../audio`，生成器为 `../../tools/build-audio.py`。

曲谱、采样率、编码参数与振荡器实现需一起保留，不能只替换运行MP3。日间曲本轮保持不变；新夜战曲采用拨弦和低音弦乐，无底鼓、军鼓或镲片。

`patrol_flight.score.json` 调整巡防飞行气哨的音高轨迹、气息和泛音。每个循环包含整数个载波周期，气流噪声滤波从上个周期末端连续取样。`patrol_landing.score.json` 调整踏地声的下沉音高、鞋底共鸣和砂土颗粒，三层各自衰减。两份乐谱均记录随机种子，可复现相同的母带。

`hero_hit.master.wav` 是定稿的 E 款「卡通剑气」母带，44.1 kHz 单声道，约 0.188 秒。`hero_hit.score.json` 保存母带校验值与编码参数，交付的 `hero_hit.mp3` 与单支试听版逐字节一致。

`hero_draw_flush.score.json`、`hero_draw_pop.score.json` 和 `hero_draw_reveal.score.json` 是马桶彩蛋机的三段合成谱。对应进水开盖、弹蛋水花和裂壳亮相，按抽奖面板时间轴单独播放，三段成品共用 12 KB 预算。
