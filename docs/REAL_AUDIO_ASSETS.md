# 真实烟花录音素材说明

本目录中的音频均来自 Freesound 页面标注为 CC0 1.0 的录音：

- [Firework Display.wav — mike_stranks / 409055](https://freesound.org/people/mike_stranks/sounds/409055/)
- [single firework.wav — johnnyguitar01 / 422079](https://freesound.org/people/johnnyguitar01/sounds/422079/)

## 处理方式

- 使用 44.1 kHz、双声道 OGG Vorbis 预览音频。
- 从现场烟花表演录音中裁出 4 段约 3.2 秒的候选片段；另保留 1 段约 2.9 秒的单次烟花录音。
- 裁切片段仅加 35 ms 边缘淡入淡出；没有 AI 声音生成、振荡器、随机噪声或变速处理。
- `manifest.json` 记录来源、裁切时间、许可和 SHA-256。

## 已知限制

- 这些是 HQ OGG 预览文件，不是原始无损 WAV。
- 现场录音片段通过峰值包络初筛，尚未逐段人工听辨；不能把它们宣传为已确认的独立发射声、升空声或特定烟花类型声。
- 当前播放系统只把这些真实录音用作爆响候选；独立火箭升空/嘶鸣声仍待取得合适的真实录音。
- Freesound 音频的 CC0 许可与 Freesound API 的商业使用条款是两回事。若产品商业化，仍需单独核查并解决 API 商业使用许可。
