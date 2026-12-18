# 那年夏天

制作源采用 2026-12-17 确认的开村分镜。合影共 17 位英雄。智卓的双手从画面下方入镜，左手先松、右手后松。没有人物全身图和视频轨。

| 原稿 | 运行用途 |
| --- | --- |
| desk.png | 旧式木课桌、铅笔盒、田字格作业本与树影。保留 941 × 1672 原稿，输出 540 × 960 的独立课桌，图集 JPG 质量 78，微信 ASTC 12×12。 |
| friends.png | 1536 × 1024 原有 16 人的合影仅供制作。风景、开场失焦层与 17 人独立裁切，题字、红章和折角保留在清晰镂空相纸上。 |
| songlei-master.png | AIArt 以黑发定稿和合影 (960,64) 起的 480×480 区域绘制。按宋磊原轮廓与前排遮挡套准，再统一生成清晰、柔焦、失焦和相纸层。见[任务记录](songlei-art.json)。 |
| maguocheng-master.png | [马国成](maguocheng-art.json)取合影 (400,250) 起的 480 × 480 区域。以现役立绘和头像校正浓眉、方腮和咬牙神情，保留搭肩、前排遮挡与相纸色调。 |
| caodazhuang-master.png | [曹大壮](caodazhuang-art.json)取合影 (714,28) 起的 480 × 480 区域。以现役立绘和头像校正八字眉、睁眼笑和下巴痣，保留歪头与比耶。与马国成、宋磊共用套准流程。 |
| erjie-master.png | 二姐后排独立人像。用原稿透明通道切片，遮挡关系先于统一的相纸光照和失焦采样。 |
| zhizhuo-master.png | [村长智卓](zhizhuo-art.json)取合影 (488,544) 起的 480 × 480 区域。保留坐姿和举瓶大笑的表情，按双瓶立绘统一眼镜、短发、花泳装和瓶标。 |
| xuchao-master.png | [徐超制作记录](xuchao-art.json)对应 (240,544) 起的 480 × 480 区域。保留伸手、闭眼大笑和前排村长的遮挡，沿用原显影轮廓。 |
| zhizhuo-hand-master.png | 智卓的持握、松手、收手三格，手指遮挡按 cells 路径裁成 thumbs。整手和拇指用同一格、同一虎口、同一倍率，两侧镜像。手、字幕与光影片使用 ASTC 10×10。 |

## 拼片与首次合成

friends.cjs 按原稿坐标登记 17 位英雄的轮廓和脸部中心。二姐用完整透明人像的轮廓扣除韩达和二百，先入相纸再统一模糊。顺序从后排到前排，前面人物的可见轮廓从后面的人物里扣除。将合影印到 1240 × 916 相纸内的 1176 × 784 区域，先做两档模糊取样，再裁成每位英雄自己的 soft 和 mist 拼片。模糊片向外延伸 12 个相纸像素，清晰片按可见轮廓做 1.6 像素羽化。清晰风景 mount 和开场失焦风景 scenery_fog 共用整组人物的镂空轮廓。mount 的切口羽化 3 像素，edge 只表现相纸厚度。相纸和清晰片使用 ASTC 8×8，失焦风景和模糊片复用 10×10 的开场组。

SummerPhoto 以相同中心锚点将每个裁片还原到 868 × 641。开村先画 mount，再用 310 × 229 的 scenery_fog 只遮住印刷区的风景，最后用两档人物模糊片调焦。合成时先铺所有 soft 拼片，再用清晰的 mount 覆盖出血边缘，叠加已合成者，最后让当前人物单独显影。图集导出保留各拼片裁边偏移。人物焦点由生成器按同一缩放规则写入 SummerShotConfig.ts。调轮廓后检查开场两档失焦、清晰村牌和模糊人物、逐人清晰及全员清晰的画面。

## 重建

在 macOS 上使用 Node 与 @napi-rs/canvas 1.2.1，需有系统的行楷、翩翩体和楷体。字体用于制作题字和独立字幕，运行端不依赖字库。仓库根目录运行以下命令，将工作目录设在 Downloads 下。

```sh
node res/source/prologue/compose.cjs
python3 res/tools/build-audio.py --work "$HOME/Downloads/daidai-summer-build/audio"
node res/tools/build-resources.mjs --work "$HOME/Downloads/daidai-summer-build/graphics" --sync
```

修改文案、时间段、手势切图时维护 compose.cjs 中的 lines 与 cells。脚本生成相纸、分层图、源文件哈希及 asset_recipe.json 的 prologue 分类，同时导出 SummerShotConfig.ts。推镜、放下相片、镜面反光、泪珠、尘埃、火光和字幕的时序由项目 src/view/VillagePrologue.ts 实时演算。素材对照见 [预览](../../preview/prologue/index.html)。微信实录只用于验收，保存在本机 Downloads 目录。
