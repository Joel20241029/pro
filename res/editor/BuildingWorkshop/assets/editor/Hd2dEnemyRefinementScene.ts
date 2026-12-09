/** 只更新怪物。Laya 原生保存逐帧身体和共用足点。 */
@IEditorEnv.regClass()
export class Hd2dEnemyRefinementScene {
    static async rebuildFromFiles(seedsFile: string, recipeFile: string, output: string) {
        const fs = IEditorEnv.require('fs');
        const { enemies } = JSON.parse(fs.readFileSync(seedsFile, 'utf8'));
        const recipe = JSON.parse(fs.readFileSync(recipeFile, 'utf8'));
        return Hd2dEnemyRefinementScene.build(enemies, recipe, output, false);
    }

    static async build(seeds: any[], recipe: any, output: string, renderEvidence = true) {
        const fs = IEditorEnv.require('fs'), BufferClass = IEditorEnv.require('buffer').Buffer;
        fs.mkdirSync(output, { recursive: true });
        const textures: Record<string, Laya.Texture> = {};
        const shadowFrame = seeds[0].children.find((n: any) => n.name === 'ContactShadow').frame;
        for (const item of recipe.assets.filter((a: any) => a.category === 'enemies' || a.id === shadowFrame)) {
            const url = `enemyAuthoring/textures/${item.id}.png`;
            // 同一编辑器会话可以反复验收改稿；必须读取刚导入的源图，不能保存旧纹理缓存。
            Laya.loader.clearRes(url);
            const texture = await Laya.loader.load(url, Laya.Loader.IMAGE);
            if (!texture) throw new Error('怪物纹理加载失败:' + item.id);
            textures[item.id] = texture;
        }
        const create = (data: any): Laya.Sprite => {
            const node = new Laya.Sprite(); node.name = data.name;
            if (data.frame) node.texture = textures[data.frame];
            for (const prop of ['x', 'y', 'width', 'height', 'alpha', 'visible']) if (data[prop] !== undefined) (node as any)[prop] = data[prop];
            for (const child of data.children || []) node.addChild(create(child));
            return node;
        };
        const files: string[] = [], evidence: any[] = [];
        for (const data of seeds) {
            const root = create(data), file = `enemyAuthoring/prefabs/${data.name}.lh`;
            await IEditorEnv.CreateAssetUtil.createPrefab(root, file); files.push(file); root.destroy(true);
            const frames = data.children.filter((n: any) => n.name.startsWith('Frame'));
            for (let index = 0; renderEvidence && index < frames.length; index++) {
                const scene = new Laya.Scene(); scene.size(200, 220);
                scene.graphics.drawRect(0, 0, scene.width, scene.height, '#b7c88d');
                const pose = create({ name: data.name, width: 96, height: 96, children: [
                    data.children.find((n: any) => n.name === 'ContactShadow'), frames[index]
                ] });
                const frame = pose.getChildByName(frames[index].name) as Laya.Sprite;
                frame.visible = true;
                pose.scale(1.5, 1.5).pos(28, 16); scene.addChild(pose);
                const foot = 16 + data.children.find((n: any) => n.name === 'SortOrigin').y * 1.5;
                scene.graphics.drawLine(28, foot, 172, foot, '#365a7d', 1);
                const canvas = scene.drawToCanvas(scene.width, scene.height, 0, 0), name = `${data.name}-${index}.png`;
                fs.writeFileSync(output + '/' + name, BufferClass.from(canvas.source.toDataURL('image/png').split(',')[1], 'base64'));
                evidence.push({ kind: data.name, index, image: name }); scene.destroy(true);
            }
        }
        const scene = new Laya.Scene(); scene.name = '怪物逐帧与接地阴影';
        scene.size(960, Math.max(600, (Math.ceil(seeds.length / 5) - 1) * 270 + 220));
        scene.graphics.drawRect(0, 0, 960, 600, '#a7be7b');
        seeds.forEach((data, i) => { const node = create(data); node.pos(i % 5 * 192 + 32, Math.floor(i / 5) * 270 + 32).scale(1.4, 1.4); scene.addChild(node); });
        await IEditorEnv.CreateAssetUtil.createScene(scene, 'Hd2dProductionEnemies.ls'); scene.destroy(true);
        const frames = seeds.reduce((total, data) => total + data.children.filter((n: any) => n.name.startsWith('Frame')).length, 0);
        const report = { files, evidence, frames, samples: evidence.length, buildingsTouched: false };
        fs.writeFileSync(output + '/native-report.json', JSON.stringify(report, null, 2)); return report;
    }
}
