/** 在Laya原生编辑器实例化、动画抽样并保存七类建筑与十类怪物预制体。 */
@IEditorEnv.regClass()
export class Hd2dProductionScene {
    /** 只编辑现有ARROW预制体的弩组，不重建其他建筑/怪物；保存与截图均由原生Laya完成。 */
    static async refineArrows(output: string) {
        const fs = IEditorEnv.require('fs'), BufferClass = IEditorEnv.require('buffer').Buffer;
        fs.mkdirSync(output, { recursive: true });
        const file = 'buildingAuthoring/prefabs/ARROW.lh';
        const prefab = await Laya.loader.load(file, Laya.Loader.HIERARCHY) as Laya.Prefab;
        const root = prefab.create() as Laya.Sprite;
        const scene = new Laya.Scene(); scene.size(1920, 380); scene.graphics.drawRect(0, 0, 1920, 380, '#a7be7b');
        const checks: any[] = [];
        for (let i = 0; i < root.numChildren; i++) {
            const variant = root.getChildAt(i) as Laya.Sprite, body = variant.getChildByName('Body') as Laya.Sprite;
            const weapon = body.getChildByName('Weapon') as Laya.Sprite;
            for (const name of ['FacingRight', 'FacingLeft']) {
                const facing = weapon.getChildByName(name) as Laya.Sprite;
                facing.pos(40, 44); facing.anchorX = .5; facing.anchorY = 1; facing.scale(1.3, 1.3);
            }
            const anim = weapon.getComponent(Laya.AnimatorClip2D); anim.gotoAndStop(.35);
            if (weapon.rotation === 0) throw new Error('放大后弩机未播放原攻击动画');
            anim.gotoAndStop(1);
            checks.push({ variant: variant.name, scale: 1.3, rotation: weapon.rotation });
        }
        await IEditorEnv.CreateAssetUtil.createPrefab(root, file);
        // 同一原生实例分别绘制左右方向和全部12档，验证双弩、支架接点、发射口变换。
        while (root.numChildren) {
            const variant = root.getChildAt(0) as Laya.Sprite;
            variant.visible = true; variant.pos(scene.numChildren * 160 + 16, 10); scene.addChild(variant);
        }
        const save = (name: string) => { const canvas = scene.drawToCanvas(1920, 380, 0, 0); fs.writeFileSync(output + '/' + name, BufferClass.from(canvas.source.toDataURL('image/png').split(',')[1], 'base64')); };
        for (const direction of ['Right', 'Left']) {
            for (let i = 0; i < scene.numChildren; i++) {
                const weapon = (scene.getChildAt(i).getChildByName('Body') as Laya.Sprite).getChildByName('Weapon') as Laya.Sprite;
                (weapon.getChildByName('FacingRight') as Laya.Sprite).visible = direction === 'Right';
                (weapon.getChildByName('FacingLeft') as Laya.Sprite).visible = direction === 'Left';
            }
            save('箭塔12档_' + direction + '.png');
        }
        scene.destroy(true); root.destroy(true);
        fs.writeFileSync(output + '/arrow-report.json', JSON.stringify({ file, checks }, null, 2));
        return { file, variants: checks.length, output };
    }
    static async build(seeds: any, _recipe: any, output: string) {
        const fs = IEditorEnv.require('fs'), BufferClass = IEditorEnv.require('buffer').Buffer;
        fs.mkdirSync(output, { recursive: true });
        const upgrade = await Laya.loader.load('buildingAuthoring/animations/upgrade.mc') as Laya.AnimationClip2D;
        const attack = await Laya.loader.load('buildingAuthoring/animations/attack.mc') as Laya.AnimationClip2D;
        const textures: Record<string, Laya.Texture> = {};
        // 农田和伐木场的编辑器底图只存在于布局，按保存的节点树取图，避免运行配方更新后丢层。
        for (const [family, roots] of [['buildingAuthoring', seeds.buildings], ['enemyAuthoring', seeds.enemies]] as [string, any[]][]) {
            const pending = roots.slice();
            while (pending.length) {
                const item = pending.pop();
                if (item.children) pending.push(...item.children);
                if (!item.frame || textures[item.frame]) continue;
                const texture = await Laya.loader.load(`${family}/textures/${item.frame}.png`, Laya.Loader.IMAGE);
                if (!texture) throw new Error('高清制作纹理加载失败 ' + item.frame);
                textures[item.frame] = texture;
            }
        }
        const create = (data: any): Laya.Sprite => {
            const node = new Laya.Sprite(); node.name = data.name;
            if (data.frame) node.texture = textures[data.frame];
            for (const prop of ['x', 'y', 'width', 'height', 'anchorX', 'anchorY', 'scaleX', 'scaleY', 'rotation', 'alpha', 'visible']) if (data[prop] !== undefined) (node as any)[prop] = data[prop];
            for (const child of data.children || []) node.addChild(create(child));
            if (data.clip) { const animator = node.addComponent(Laya.AnimatorClip2D); animator.autoPlay = false; animator.clip = data.clip === 'upgrade' ? upgrade : attack; animator.gotoAndStop(1); }
            return node;
        };
        const prefabs: string[] = [];
        for (const [family, values] of [['buildingAuthoring', seeds.buildings], ['enemyAuthoring', seeds.enemies]] as [string, any[]][]) for (const data of values) {
            const root = create(data), file = `${family}/prefabs/${data.name}.lh`;
            await IEditorEnv.CreateAssetUtil.createPrefab(root, file); prefabs.push(file); root.destroy(true);
        }
        const scene = new Laya.Scene(); scene.name = '高清完整建筑等级验收'; scene.size(1920, 1370);
        scene.graphics.drawRect(0, 0, 1920, 1370, '#a7be7b');
        const text = (value: string, x: number, y: number) => { const t = new Laya.Text(); t.text = value; t.fontSize = 16; t.color = '#38271d'; t.align = 'center'; t.pos(x, y).size(160, 24); scene.addChild(t); };
        const animationChecks: any[] = [], bounds: any[] = [];
        let row = 0;
        for (const data of seeds.buildings) for (const rooms of data.name === 'HOUSE' ? [1, 2, 3] : [1]) {
            for (let stage = 1; stage <= 12; stage++) {
                const variant = data.children.find((v: any) => v.name === `${data.name}_${stage}_${rooms}`), node = create(variant);
                node.visible = true; node.pos((stage - 1) * 160 + 16, row * 150 + 4); scene.addChild(node);
                text(`${data.name} ${stage}/${rooms}`, (stage - 1) * 160, row * 150 + 128);
                const body = node.getChildByName('Body') as Laya.Sprite;
                const b = body.getSelfBounds(new Laya.Rectangle(), true); bounds.push({ name: node.name, x: b.x, y: b.y, width: b.width, height: b.height });
                if (stage === 1 && ['ARROW', 'STONE', 'SLOW'].includes(data.name)) {
                    const weapon = body.getChildByName('Weapon') as Laya.Sprite, animator = weapon.getComponent(Laya.AnimatorClip2D);
                    animator.gotoAndStop(0); const start = weapon.rotation; animator.gotoAndStop(.35); const middle = weapon.rotation; animator.gotoAndStop(1);
                    if (start === middle || weapon.rotation !== 0 || body.rotation !== 0) throw new Error('塔动画/静止主体不正确:' + data.name);
                    animationChecks.push({ name: data.name, start, middle, end: weapon.rotation, bodyRotation: body.rotation });
                }
            }
            row++;
        }
        await IEditorEnv.CreateAssetUtil.createScene(scene, 'Hd2dProductionBuildings.ls');
        const save = (node: Laya.Sprite, w: number, h: number, name: string) => {
            const canvas = node.drawToCanvas(w, h, 0, 0);
            fs.writeFileSync(output + '/' + name, BufferClass.from(canvas.source.toDataURL('image/png').split(',')[1], 'base64'));
        };
        save(scene, 1920, 1370, '建筑108变体.png'); scene.destroy(true);
        // 沿用每排五只和原行距，给最后一排留足完整画布。
        const enemyHeight = Math.ceil(seeds.enemies.length / 5) * 270 + 60;
        const enemies = new Laya.Scene(); enemies.size(960, enemyHeight); enemies.graphics.drawRect(0, 0, 960, enemyHeight, '#a7be7b');
        const enemyNodes: Laya.Sprite[] = seeds.enemies.map((data: any, i: number) => { const node = create(data); node.pos(i % 5 * 192 + 32, Math.floor(i / 5) * 270 + 32).scale(1.4, 1.4); enemies.addChild(node); return node; });
        const enemyFrames = enemyNodes.map((node: Laya.Sprite) => Array.from({ length: node.numChildren }, (_, i) => node.getChildAt(i) as Laya.Sprite).filter(n => n.name.startsWith('Frame')));
        for (let frame = 0; frame < Math.max(...enemyFrames.map(frames => frames.length)); frame++) {
            for (const frames of enemyFrames) frames.forEach((node, i) => node.visible = i === frame % frames.length);
            save(enemies, 960, enemyHeight, `怪物帧_${frame}.png`);
        }
        await IEditorEnv.CreateAssetUtil.createScene(enemies, 'Hd2dProductionEnemies.ls'); enemies.destroy(true);
        return { prefabs, buildingVariants: bounds.length, enemyKinds: enemyNodes.length, animationChecks, bounds };
    }
}
