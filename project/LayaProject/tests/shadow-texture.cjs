// Laya.Texture.create 恢复旋转裁边后的几何，测试沿用实际图集的逻辑尺寸与偏移。
const frames = require('../../../res/atlases/frames.json').frames;
const textures = new Map();
module.exports = function texture(id) {
    if (!textures.has(id)) {
        const f = frames[id];
        textures.set(id, f ? {
            id, sourceWidth: f.sourceSize.w, sourceHeight: f.sourceSize.h,
            width: f.rotated ? f.rect.h : f.rect.w, height: f.rotated ? f.rect.w : f.rect.h,
            offsetX: f.trimOffset.x, offsetY: f.trimOffset.y, uv: [0,0,1,0,1,1,0,1]
        } : { id, width: 96, height: 96, sourceWidth: 96, sourceHeight: 96, offsetX: 0, offsetY: 0, uv: [0,0,1,0,1,1,0,1] });
    }
    return textures.get(id);
};
