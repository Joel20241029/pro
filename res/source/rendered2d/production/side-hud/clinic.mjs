// 吴家窑诊所。按侧栏 144 方形母稿绘制急救箱和奶白描边标题，右上留出动态红点。
// 运行图仍由侧栏的 Lanczos 配方制作。可用 CLINIC_FONT 指向同款黑体文件重建。
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('.', import.meta.url));
const box = (fill, stroke, w, rect) => ['-fill',fill,'-stroke',stroke,'-strokewidth',String(w),'-draw','roundrectangle '+rect];
const ink = '#532c1b', white = '#fff5d6';
execFileSync('magick', ['-size','576x576','xc:none',
    '-draw','push graphic-context scale 4,4 fill "#fff7db" stroke "#532c1b" stroke-width 4 roundrectangle 47,13 97,55 12,12 fill "#a6582d" roundrectangle 56,22 88,48 5,5 pop graphic-context',
    ...box('#118d80',ink,19,'84,147 492,417 58,58'),
    ...box('#52dbbb','#167468',12,'86,134 490,364 55,55'),
    ...box('#fff7d5',ink,19,'70,119 506,247 56,56'),
    ...box('#ffdf99','none',0,'78,192 498,238 28,28'),
    ...box('white','none',0,'113,140 462,163 11,11'),
    '-draw','fill "#fff9d5" stroke "#814425" stroke-width 12 circle 288,254 288,143',
    ...box('#d9342b','none',0,'259,173 317,335 9,9'),
    ...box('#d9342b','none',0,'208,224 368,283 9,9'),
    ...box('#ff6754','none',0,'217,228 359,241 6,6'),
    '-font',process.env.CLINIC_FONT || '/System/Library/Fonts/STHeiti Medium.ttc','-pointsize','182',
    '-gravity','center','-fill',white,
    ...[54,29,6].flatMap((w,i)=>['-stroke',i===2?white:ink,'-strokewidth',String(w),'-annotate','+0+'+(i===0?163:150),'诊所']),
    '-resize','144x144','-strip','PNG32:hud_side_clinic.png'],{cwd});
