import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

// ImageGen 原始透明三格图。尺寸 2172×724，每个格子为一个可独立编辑的道具。
// 从此处改裁切和命名，运行 node recipe.mjs 更新两份配方，再按项目流程同步图集。
const root = fileURLToPath(new URL("../../../../", import.meta.url));
// 韩达夜晚形态参照 hero_handa_pink_down_hover_0 单独绘制。月牙和角色仅合成在道具图中，村庄不加载守夜分包。
const folder = "source/rendered2d/production/village-goods/";
const icons = [
    ["icon_village_horn", "智卓的大喇叭"],
    ["icon_monster_incense", "徐超的引怪香"],
    ["icon_favor_envelope", "二百的关系红包"],
    ["icon_handa_night", "韩达夜里不是人", "handa-night.png"]
];
for (const file of ["source/asset_recipe.json", "source/rendered2d/production_recipe.json"]) {
    const recipe = JSON.parse(readFileSync(root + file, "utf8"));
    icons.forEach(([id, label, standalone], index) => {
        const source = folder + (standalone ?? "goods.png");
        const sourceHash = createHash("sha256").update(readFileSync(root + source)).digest("hex");
        const cell = standalone ? { x: 0, y: 0, w: 1254, h: 1254 } : { x: index * 724, y: 0, w: 724, h: 724 };
        const asset = { id, label, category:"ui/icons", categoryLabel:"村庄消耗品", path:"runtime/ui/icons/"+id+".png",
            width:96, height:96, pivot:{ x:48, y:96 }, sourceSheet:source, sourceRect:cell,
            sourceCropWithinCell:{ ...cell, x:0 }, nineSlice:null, mapping:"village-goods", animation:null,
            fitPadding:4, resizeMode:"contain", sampling:"Lanczos", runtime:true, usage:"消耗品商城、背包及每日任务", bundle:"base",
            provenance:{ source, sourceHash, tool:"ImageGen", masterRect:cell } };
        const slot = recipe.assets.findIndex(a => a.id === id);
        if (slot === -1) recipe.assets.push(asset);
        else recipe.assets[slot] = asset;
    });
    writeFileSync(root + file, JSON.stringify(recipe, null, 2) + "\n");
}
