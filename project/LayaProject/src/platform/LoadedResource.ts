/** 释放独占的原图页或元数据。调用方须先断开显示节点和子帧，Loader 只清除同一对象。 */
export function releaseLoadedResource(url: string, resource: unknown) {
    // 微信渲染器的批次缓存还可能持有 Bitmap 引用。这里的图页各自独占，须显式释放 GPU 纹理。
    if (resource instanceof Laya.Texture && Laya.loader.getRes(url, Laya.Loader.IMAGE) === resource) resource.disposeBitmap();
    Laya.loader.clearRes(url, resource);
}
