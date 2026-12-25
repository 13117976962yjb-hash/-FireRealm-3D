# 烟花视觉参考图谱（Firework Reference Atlas）

> 用途：为 3D 烟花效果建立可追溯的真实照片参考与视觉验收标准。参考图用于观察形状、星体分布、尾迹和时间变化，不直接把照片贴到 3D 场景中。
>
> 版权规则：本文件只保存来源链接和观察笔记，不复制第三方图片文件。任何图片若要进入产品、宣传页或公开素材包，必须另行确认许可、署名和商业使用范围。搜索结果中的图片尺寸/标题不等于授权证明。

## 参考判定原则

1. 优先使用烟花制造商、专业烟火组织、官方资料或明确标注可商用的摄影作品。
2. 静态照片只能判断最终轮廓、颜色层次和星体密度；无法单独证明速度、重力、闪烁频率、分裂时序。动态行为必须再找视频或多帧资料。
3. 不把 Peony、Chrysanthemum、Willow 等不同类型合并成只改颜色的同一套粒子参数。
4. 同一类型的颜色变体可以共享运动模型，但必须保留各自的颜色层、密度、半径、寿命等参数差异。
5. 参考不足的项目标记为“待补动态证据”，不能假装已经真实还原。
6. **AI 生成效果约束**：允许使用 AI 生成或增强烟花绽放效果，但必须受真实品种特征约束（轮廓、重力下垂、尾迹长度、闪烁/分裂节奏、视角一致性），生成结果须与本图谱参考对照，偏差过大不得标记为“已还原”。

## 现有预设的参考映射（持续扩充）

| 预设 ID | 视觉参考 | 主要观察点 | 证据状态 |
|---|---|---|---|
| `peony` | [紫色牡丹实拍](https://tiimg.tistatic.com/fp/1/767/violet-peony-751.jpg) | 近球形、均匀径向星体、短或不明显的尾迹 | 静态形态参考 |
| `chrysanthemum` | [日本红色菊花实拍](https://www.nippon.com/es/ncommon/contents/views/98939/98939.jpg) | 球形展开、每颗星体有连续火花尾迹 | 静态形态参考 |
| `ring` | [红色外环与金色内芯](https://ilrorwxhijkkll5q.ldycdn.com/cloud/pjBpmKiqRlkSnonqjolpl/6-Yungfeng-style-shell-red-and-brocade-crown-ring-with-crackling-pistil-800-800.png) | 星体集中在环形半径，中心留空或形成独立内芯 | 静态形态参考 |
| `double-ring` | 同 `ring` 类同心环参考（待补专属双环照片） | 内外两圈同心平面环清晰分离、中心留空 | 近似参考；待补专属实拍 |
| `double-peony` | [双层花瓣菊花结构资料](https://fireworking.com/sites/default/files/Articles/double-petal/a%20method%20of%20construction%20for%2012%20double%20petalled%20chrysanthemum_1.pdf) | 内外两层半径、颜色和密度分离，不是简单叠加同一球体 | 专业结构资料 |
| `pistil` | [红色外环与金色内芯](https://ilrorwxhijkkll5q.ldycdn.com/cloud/pjBpmKiqRlkSnonqjolpl/6-Yungfeng-style-shell-red-and-brocade-crown-ring-with-crackling-pistil-800-800.png) | 中心独立紧凑花芯包裹在饱满外层花球内 | 静态形态参考；待补动态证据 |
| `color-core` | 同 `pistil` 类花芯参考（待补高对比双色实拍） | 高对比度内外双色花芯与外层分离 | 近似参考；待补专属实拍 |
| `willow` | [金柳实拍](https://www.fireworks-display.com/product/4-golden-willow-display-shell-individual-copy/) | 长寿命金色星体、下垂弧线、缓慢熄灭 | 静态形态参考 |
| `silver-willow` | [银白长尾烟花参考](https://images.unsplash.com/photo-1582073298684-895d527ba68d?auto=format&fit=crop&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&ixlib=rb-4.0.3&q=80&w=1000) | 冷白色细尾、长寿命、明显重力下垂 | 近似参考；待补银柳专属照片 |
| `palm` | [日本花火棕榈形态](https://hanabikoushien.com/assets/img/about/img_about_type_04.jpg) | 少量粗壮主枝、分叉式树冠，不应形成均匀细密球 | 静态形态参考 |
| `crossette` | [十字分裂实拍](https://www.americanpyro.com/assets/images/DisplayGlossary/crossette.jpg) | 主星先外扩，再分裂成四向子星；子星有独立轨迹 | 静态形态参考；分裂时序待动态验证 |
| `strobe` | [烟火类型与效果说明](https://www.pbs.org/a-capitol-fourth/fireworks-fun/name-that-firework/) | 星体亮度按时间闪烁，不能用随机透明度抖动冒充稳定闪烁 | 动态证据不足，待补视频 |
| `glitter` | [烟火类型与效果说明](https://www.pbs.org/a-capitol-fourth/fireworks-fun/name-that-firework/) | 银白色细密高频闪耀星尘，起伏较 `strobe` 柔和 | 动态证据不足，待补视频 |
| `crackle` | [Nishiki Kamuro / Crackling 效果资料](https://www.isleofpalms.gov/sites/default/files/uploads/agendas-files/council_packet_1-28-25rev2.pdf#page=36) | 主体长尾与末端细碎爆裂层分开，次级火星短促且密集 | 图文参考；待补动态证据 |
| `color-change` | [日本官方介绍：菊花变色](https://www.gov-online.go.jp/pdf/hlj/20180801/20180801all.pdf#page=9) | 颜色随燃烧阶段有顺序地变化，不是全体粒子同时随机换色 | 官方图文参考 |
| `horsetail` | [金色垂落尾束实拍](https://epicfireworks.com/cdn/shop/articles/DSC_0184-angel_hair_-_instagram_800x800.JPG?v=1594026415) | 短促开花后形成集中向下的尾束，轮廓明显偏下方 | 近似参考；待补标准 Horsetail 专属照片 |
| `comet` | [银色彗星罗马烛光单发效果](https://enno.nico-europe.com/media/54/46/e1/1749723542/96295_effekt.webp?ts=1769015809) | 明亮单颗星体、连续尾迹、轨迹方向清楚 | 静态形态参考 |
| `multi-break` | [三远烟火：组合弹 / Cluster 结构说明](https://san-en-fireworks.com/index/products/productse/) | 主层散开后多个子弹/子星团在不同位置再次绽放 | 专业图文参考；时序待补视频 |
| `fountain` | [日本花火地面喷泉照片说明](https://www.pakutaso.com/en/20201257343post-32362.html) | 地面起喷、扇形喷射、连续供给；不应出现空中球形爆炸 | 可商用来源页面，仍需遵守原站条款 |
| `golden-brocade` | [Brocade Crown 专业效果资料](https://www.isleofpalms.gov/sites/default/files/uploads/agendas-files/council_packet_1-28-25rev2.pdf#page=36) | 粗细金色火星形成冠状下垂幕，颗粒感比普通柳枝更明显 | 专业图文参考 |
| `dahlia` | [大尺寸球形烟花实拍参考](https://online.katakai.jp/cdn/shop/files/size_07.jpg?v=1732525021) | 大半径、较饱满、尾迹较短；需与牡丹的密度和速度区别 | 近似参考；待补 Dahlia 专属照片 |
| `rocket-peony` | [可见升空轨迹的球形烟花](https://www.pakutaso.com/en/20180640172post-16572.html) | 升空尾迹与高点球形绽放是两个阶段 | 静态参考；需视频验证阶段时序 |
| `rocket-willow` | [金柳实拍](https://www.fireworks-display.com/product/4-golden-willow-display-shell-individual-copy/) | 升空后形成长寿命下垂金色星体 | 绽放静态参考；升空过程待补视频 |
| `roman-candle` | [银色彗星罗马烛光](https://www.nico-europe.com/en/Roman-candle-Silver-Comet-8-shots/96295) | 多颗星体按间隔依次发射，不是一次性空中爆炸 | 产品效果资料 |
| `z-cake` | 待补专属 Z 形组合烟花实拍视频 | 多发交替左右扫射编排，节奏均匀 | 待补动态视频证据 |

## 核心类型的视觉差异

- **Peony**：球形、星体均匀向外，尾迹少。
- **Chrysanthemum**：同样近球形，但每颗星体拖出明显火花尾迹。
- **Willow / Kamuro**：长燃烧时间与重力下垂决定最终形状；尾迹不能只靠拉长静态线段实现。
- **Palm**：少数粗壮彗星星体形成树枝状结构，数量和分布都不同于球形牡丹。
- **Crossette**：每颗主星都应有一次受控的四向次级分裂；必须控制分裂总量。
- **Ring**：使用环形分布，不应填满中心。
- **Horsetail**：绽放后整体重心偏下，形成下垂尾束。
- **Roman Candle**：多个发射事件按时间间隔发生。
- **Fountain**：从地面连续喷射，扇形扩散并受重力影响。

## 开发与验收顺序

1. 先把现有 20 个预设逐个对照本图谱，检查当前实现是否真的匹配。
2. 对“静态照片无法说明”的闪烁、爆裂、分裂、多段绽放和连续发射补充动态视频证据。
3. 为每种基础运动模型建立独立参数和可重复的单元测试。
4. 在同一相机、同一背景、同一规模下生成 20 种效果对比图，检查轮廓是否可辨。
5. 在 Android Chrome 上测试帧率、粒子上限、内存和连续播放稳定性。
6. 只有完成视觉对照与移动端测试，才把该类型标记为“已验收”。

## 当前限制

本图谱是第一版研究底稿，不代表 20 种效果已经完成真实还原。若来源只提供静态照片，必须明确标记动态行为未验证。不能为了让清单看起来完整而编造动态规律或授权状态。
