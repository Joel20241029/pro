// 裁切坐标基于确认稿 853 × 1844。图标与标题共用一张画布，避免系统字体替换。
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('.', import.meta.url));
const cuts = JSON.parse(readFileSync(cwd+'cuts.json'));
const magick = (...args) => execFileSync('magick',args,{cwd});
const master = 'approved.png';
for (const [name, { center: [cx, cy], outline, mirror, matte, trim }] of Object.entries(cuts)) {
    const args = [master];
    // 原稿的四枚提示圆点由游戏动态叠加。商城屋顶、小鼠右耳取对侧对应裁片。
    if (mirror) {
        const [axis, x, y, w, h, dy = 0] = mirror;
        args.push('(', master, '-flop');
        args.push('-crop', w+'x'+h+'+'+(853-axis+x)+'+'+(y-dy), '+repage');
        if (matte) args.push('(', '-size', w+'x'+h, 'xc:black', '-fill','white', '-draw', "path '"+matte+"'",
            ')','-alpha','off','-compose','CopyOpacity','-composite');
        args.push(')', '-geometry', '+'+x+'+'+y, '-compose','Over','-composite');
    }
    // 任务板及饭盒的提示点下方仅缺右上角，以原图边缘配色补齐。
    for (const [color, path] of trim || [])
        args.push('-fill',color,'-draw',"path '"+path+"'");
    const crop = '144x144+'+(cx-72)+'+'+(cy-72);
    magick(...args, '-crop',crop,'+repage','(', '-size','853x1844','xc:black','-fill','white',
        '-draw',"path '"+outline+"'",'-crop',crop,'+repage',')','-alpha','off','-compose','CopyOpacity','-composite',
        '-strip','PNG32:hud_side_'+name+'.png');
}
// 折叠态使用单独的透明原稿。留出和背包相同的外侧装饰空间。
magick('chest.png','-trim','+repage','-resize','122x124','-background','none','-gravity','center',
    '-extent','144x144','-strip','PNG32:hud_side_menu.png');
