import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { atlasGroups } from './resource-bundles.mjs';

export const stages = ['village', 'night'];
const imageExtension = /\.(png|jpg)$/;
// 逐页对照后，保留角色和 UI 的 8×8，主地图和活动散件用 10×10，三张独立活动背景用 12×12。
// 块越大占用越低。KTX1 的 GL 格式和块长成对用于编码与验包。
const standardAstc = { block: 8, glInternalFormat: 0x93b7 };
const compactAstc = { block: 10, glInternalFormat: 0x93bb };
const backdropAstc = { block: 12, glInternalFormat: 0x93bd };
const activityBackdrops = new Set(['chicken_streak_map', 'express_road', 'bbq_stall']);

export function nativeResourcePlan(res) {
    const manifest = JSON.parse(fs.readFileSync(path.join(res, 'manifest.json'), 'utf8'));
    const atlas = JSON.parse(fs.readFileSync(path.join(res, 'atlases/frames.json'), 'utf8'));
    if (manifest.version !== 4 || manifest.preferredRuntimeMode !== 'atlas_plus_audio')
        throw new Error('需要二维图集与动画资源清单');
    const pages = new Map(atlas.pages.map(page => [page.runtimeFile, page]));
    const planned = new Set();
    const files = stages.flatMap(stage => manifest.stages[stage].map(bundled => {
        if (!/^bundles\/[a-z_]+\/[a-z0-9_.]+\.(png|jpg|bin|mc)$/.test(bundled) || planned.has(bundled))
            throw new Error('运行资源路径冲突或不合法：' + bundled);
        planned.add(bundled);
        const source = bundled.slice('bundles/'.length);
        const page = pages.get(source);
        if (imageExtension.test(source) !== !!page || (page && atlasGroups[page.group]?.stage !== stage))
            throw new Error('图页与分包阶段不符：' + source);
        return { stage, source, bundled, output: source.replace(imageExtension, '.ktx'), page,
            astc: page && activityBackdrops.has(page.group) ? backdropAstc :
                page && (page.group === 'terrain_straight' || atlasGroups[page.group].category === 'activity') ? compactAstc : standardAstc };
    }));
    if ([...pages.keys()].some(file => !planned.has('bundles/' + file))) throw new Error('图页没有加入分包');
    return files;
}

export function verifyAstcPage(data, { page, output, astc }) {
    const { block, glInternalFormat } = astc;
    const payload = Math.ceil(page.width / block) * Math.ceil(page.height / block) * 16;
    const level = data.length >= 68 ? 64 + data.readUInt32LE(60) : -1;
    if (level < 64 || data.subarray(0, 12).toString('hex') !== 'ab4b5458203131bb0d0a1a0a' ||
        data.readUInt32LE(12) !== 0x04030201 || data.readUInt32LE(28) !== glInternalFormat ||
        data.readUInt32LE(36) !== page.width || data.readUInt32LE(40) !== page.height ||
        data.readUInt32LE(56) !== 1 || level + 4 + payload !== data.length || data.readUInt32LE(level) !== payload)
        throw new Error('ASTC 图页格式或尺寸不符：' + output);
}

/** 从制作清单生成临时项目的微信分包。Laya 编辑器预览继续读取未压缩的制作图集。 */
export function prepareNativeSubpackages(res, assets, destination, encoder = process.env.DAIDAI_ASTCENC || 'astcenc') {
    for (const entry of nativeResourcePlan(res)) {
        const { stage, source, bundled, page, output, astc } = entry;
        const original = path.join(res, bundled), bytes = fs.readFileSync(original);
        if (!bytes.equals(fs.readFileSync(path.join(assets, source))))
            throw new Error('正式 Laya 工程素材未同步：' + source);
        if (page && createHash('sha256').update(bytes).digest('hex') !== page.sha256)
            throw new Error('待压缩图页与制作帧表不符：' + source);
        const target = path.join(destination, stage, output);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        if (!page) { fs.writeFileSync(target, bytes); continue; }
        // Laya 从压缩块上传时不转换 alpha，编码阶段完成预乘。
        execFileSync(encoder, ['-cl', original, target, `${astc.block}x${astc.block}`, '-thorough', '-pp-premultiply']);
        verifyAstcPage(fs.readFileSync(target), entry);
    }
}
