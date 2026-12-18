# 智卓 · 双瓶村长

[制作记录](registration.json)保存八张 AIArt 母图的任务、提示词、参考图指纹及 43 个资源的裁切与定位。合影另见[制作记录](../../../prologue/zhizhuo-art.json)。正面站姿同时生成头像和立绘。战败坐姿单独保留创可贴与托腮表情。

1. 依照 masterRect 读取整格，取与白色最大通道差值超过 56 的八连通主体并填孔。距外沿小于 2.1 像素的透明度按差值减 12 再除以 100，限制在 0 到 1。按 crop 左上右下去边，再按 target 左上宽高等比采样到现役透明画布。源图与正式输出分别校验 sourceHash 和 outputHash。
2. 正面站姿以发际到下巴为脸高。下巴到鞋底归一为 69 时脸宽 83.8、脸高 70，宋磊为 82、74。村长原画布站高 138，身体约 57，用 152 作为与宋磊 184 对齐的显示比例尺。动作画布中线为水平锚点，承重脚底 y 为 156。按 17/24 采样。左向镜像右向。
3. [走路](../../../../preview/animations/hero_zhizhuo_up_walk.gif)保留六格。背向资源编号 4、5、6、0、1、2 分别取 bpass 的第 1、2、3、5、4、6 格。逐格对照两次触地、过脚和抬起的鞋底。[普攻](../../../../preview/animations/hero_zhizhuo_right_attack.gif)四格，第二格砸下，第四格回到各自的站姿。[旋风](../../../../preview/animations/hero_zhizhuo_spin_loop.gif)按站姿校准头部和脚线，使用六张独立原画，末两格复用侧向镜像。
4. 合照通过 node res/source/prologue/compose.cjs 生成。在仓库根目录运行 `node res/tools/build-resources.mjs --work "$HOME/Downloads/zhizhuo-rebuild" --sync`。复查实际图集、站姿与复制体的脚点、旋风、战败坐姿、引导头像和显影层。

侧走六格取同一份 side-walk 母图。以耳根、后脑弧顶和后领检查过脚与回环；后脑只保留外缘线。砸瓶接触时的咬牙保留。
