/** 只保存村内四类预制体。几何、碰撞标记和已有升级片段沿用原生资产。 */
export class VillageMotionWorkshop {
    @IEditor.menu('App/tool/RefineVillageBuildingMotion')
    static async save() {
        const fs = IEditor.require('fs'), path = IEditor.require('path');
        // 制作工程仍用四档田块的首帧作定位，沿用裁片工具的同一组矩形，不混入游戏配方。
        const tiers: number[][][] = JSON.parse(fs.readFileSync(path.resolve(Editor.projectPath, '../../source/rendered2d/farm-pockets.json'), 'utf8'));
        const crops: Record<string, number[]> = {};
        tiers.forEach((plots, tier) => plots.forEach((rect, plot) => crops[`farm_crop_${tier}_${plot}_0`] = rect));
        const report = await Editor.scene.runScript('VillageMotionScene.save', crops);
        console.log('VILLAGE_MOTION_NATIVE_SAVED', JSON.stringify(report));
        return report;
    }
}
