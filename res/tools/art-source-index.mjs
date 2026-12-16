import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

// 仅制作端使用。实际的导入散图、母图、运行散图是不同阶段，分别核对，不能拿旧渲染过程的 outputHash 替代三者。
export function writeArtSourceIndex(root, assets, pages, frames) {
    const hashes = new Map();
    const verify = (name, expected, id) => {
        if (!hashes.has(name)) hashes.set(name, createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex'));
        if (expected && hashes.get(name) !== expected) throw new Error(id + ' 的原稿或成品与配方不一致 ' + name);
        return hashes.get(name);
    };
    const sheets = new Map(pages.map(page => [page.id, page.path]));
    const index = assets.filter(a => a.runtime).map(a => {
        const p = a.provenance || {};
        const sources = new Set();
        for (const [field, checksum] of [['master', 'masterHash'], ['approvedMaster', 'approvedMasterHash'],
            ['authoringSheet'], ['source', 'sourceHash']]) {
            const file = p[field];
            // 旧脚本记录的是生成时的代码版本，只有实际图片才作为可打开的原稿。
            if (!file || !/\.(png|jpe?g|webp)$/i.test(file)) continue;
            verify(file, p[checksum], a.id);
            sources.add(file);
        }
        const sourceHash = verify(a.sourceSheet, null, a.id);
        sources.delete(a.sourceSheet);
        verify(a.path, a.sha256, a.id);
        const atlas = sheets.get(frames[a.id]?.page);
        if (!atlas) throw new Error('图集无此素材 ' + a.id);
        const {x,y,w,h} = frames[a.id].rect;
        return [a.id,a.category,a.path,a.sourceSheet,[...sources],atlas,[x,y,w,h],sourceHash,a.width,a.height,
            a.animation || '',!!frames[a.id].rotated];
    });
    const template = fs.readFileSync(path.join(root, 'tools/art-source-index.html'), 'utf8');
    fs.writeFileSync(path.join(root, 'preview/art-sources.html'), template.replace('/*ART_INDEX*/', () => JSON.stringify(index).replaceAll('<','\\u003c')));
}
