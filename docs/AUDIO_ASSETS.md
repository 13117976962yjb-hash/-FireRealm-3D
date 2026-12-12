# 真实烟花音效素材清单

本项目的烟花声音必须来自可核验授权的真实烟花录音。禁止使用 Web Audio 振荡器、随机噪声或 AI 生成音频伪装成真实烟花录音。

## 已核验的候选录音

| 用途 | 原始录音 | 来源 | 授权 | 状态 |
|---|---|---|---|---|
| 空中礼花爆响、余响 | Firework Display.wav（约 8:03，24-bit/44.1 kHz/立体声） | [Freesound #409055](https://freesound.org/people/mike_stranks/sounds/409055/) | CC0 | 已核验页面与授权；原始文件尚未取得 |
| 单次烟花爆响 | single firework.wav（约 2.896 秒，24-bit/44.1 kHz/立体声） | [Freesound #422079](https://freesound.org/people/johnnyguitar01/sounds/422079/) | CC0 | 已核验页面与授权；原始文件尚未取得 |

## 授权与署名

两条录音的 Freesound 页面均标示 Creative Commons 0（CC0）。CC0 允许复制、修改、再分发及商业使用。即使无需署名，项目仍保留来源记录，避免把录音作者误认为项目作者。

## 目标音频资源

取得录音文件后，经过人工听辨与剪辑、降噪、峰值/响度控制、淡入淡出和移动端编码，按实际可用片段生成：

- `public/audio/launch.ogg`：真实礼花弹发射/升空声。
- `public/audio/burst.ogg`：真实空中爆开声。
- `public/audio/crackle.ogg`：真实细碎噼啪声（仅当原始录音中确实存在清晰片段时生成）。
- `public/audio/ambience.ogg`：可选的真实烟花现场远景声，不与单次音效混用。

不得通过重复同一爆炸片段来假装不同烟花品类具有不同真实录音。对尚无对应录音的品类，应明确标记为未配置，不能合成替代。

## 获取路径与当前限制

- Freesound 官方 API 的原始音频下载接口需要 OAuth2；预览文件可通过 `previews` 字段提供的 CDN URL 获取，访问预览本身不需要 OAuth2。
- 取得 `previews` 字段需要调用 Freesound APIv2 的 Sound Instance 元数据接口（`GET https://freesound.org/apiv2/sounds/{sound_id}/`），并通过 `Authorization: Token YOUR_API_KEY` 或 `?token=YOUR_API_KEY` 提供 API key。**这一步只需普通 API token，不需要 OAuth2**；OAuth2 只用于受限操作，例如下载原始文件。请求可用 `?fields=id,name,username,license,type,duration,filesize,samplerate,channels,previews` 限定返回字段。拿到 JSON 中的 `previews.preview-hq-ogg` 或 `previews.preview-hq-mp3` 后，才可访问其真实 CDN URL。不得猜测 CDN 路径或拼接预览 URL。
- API key 申请入口：<https://freesound.org/apiv2/apply>（需要 Freesound 账号登录）。API key 属于凭证，不要贴到公开仓库、聊天记录或前端代码；如果后续需要用户提供，应通过安全的私密凭证输入渠道，而不是直接粘贴在对话里。
- **API 使用条款与音源许可是两件事**：即使单条录音是 CC0，Freesound API 本身仍有独立条款；官方条款说明 API 免费使用限于非商业用途，商业用途需联系 Freesound/UPF 协商。项目若进入商业化阶段，不能仅凭音源 CC0 就推断 API 使用也获商业许可。
- SoundSpool 可用于核对声音说明、授权和在线试听；其数据来源说明明确表示它只转播 Freesound 官方预览 URL，不托管或再分发音频文件，因此网页链接不能直接当作项目音频资产。
- 当前开发环境已核验公开页面与授权，但尚未取得这两条录音的音频二进制文件，也没有可验证的预览 CDN URL。故暂不创建音频占位文件，不把网页地址当作音频文件，也不先切换播放代码造成部署静音/404。
- 下一步获取顺序：优先使用官方 API 元数据取得真实 preview URL，再下载预览并核验文件格式/时长/内容；若需要原始 WAV，则通过 Freesound 官方登录/OAuth2 下载。取得文件后再人工听辨、剪辑和压缩。

## 验收要求

1. 仓库内每个音频文件均有来源、作者、原始页面、授权和处理记录。
2. 播放来源必须是录音文件，不得调用振荡器/随机噪声生成烟花声音。
3. 预加载失败时给出可理解的状态，不得无声地假装播放成功。
4. 在 Android Chrome 上验证首次交互解锁、发射声、爆响、重叠播放、音量和网络失败处理。
5. 音频总下载体积应适合移动网络；保留原始高质量素材来源记录，运行时使用经过听辨的压缩片段。
