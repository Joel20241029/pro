/** 发布纹理尺寸，单位为像素，不是场景显示尺寸。
 * 其他纹理按720逻辑宽覆盖1440物理宽，最大升级缩放后再留5%余量。
 * 2026-11-13核对全部108建筑布局及人物/怪物入口；见 doc/tech/33_纹理尺寸与包体优化.md。
 * 只缩规范化后的完整画布，不重新fit主体；修改场景最大尺寸时须重查本表，不能改母版或玩法。
 */
export const runtimeTextureSizes = {
    // 三人定稿与宋磊按脸和身体对齐。以宋磊 184 像素站高为共同比例尺，马、曹的原画布分别按 1 倍和 2.25 倍注册。
    // 只影响世界立绘及其镜像、复制体的显示大小，避免低发际角色按含发高度拉大脸和躯干。
    // 智卓定稿从下巴到鞋底约 57 像素，按宋磊的 69 像素折算站高 184 × 57 / 69 ≈ 152。只校准整人显示比例。
    // 按两人审定正面站高标定整套动作，骑行和变身不随道具外接框重新缩放。
    standingReference: { hero_delivery_down_idle: 184, hero_handa_down_idle: 186,
        hero_zhizhuo_down_idle: 152, hero_maguocheng_down_idle: 184, hero_caodazhuang_down_idle: 184 * 2.25 },
    // 0194 发布档。原画与摆放单位保持不变，只调整运行采样，短命中保留第 3 格作为爆心。
    // 侧栏实际宽 122，主圆钮宽 172，图腾基准宽 68，传送门基准宽 130。
    presentationScale(id) {
        if (id.startsWith('hud_side_')) return 160 / 216;
        if (id === 'button_heart_round') return 256 / 384;
        if (/^fx_(impact_arrow|tower_(walnut|okra)_impact)_3$/.test(id)) return 192 / 320;
        if (/^floatface_(vanish|arrive)_/.test(id)) return 220 / 352;
        if (id.startsWith('fx_mengzhaoyi_totem_')) return 96 / 144;
        if (id.startsWith('bbq_ernan_')) return .8;
        if (/^prologue_(soft_|mist_|arm_|thumb_|scenery_fog$)/.test(id)) return .75;
    },
    // 首领交付图从 384 整幅采样至 320。歪门脸悬浮和施法必须同档，传送特效和 96 单位场景布局保持原样。
    bossCels: { enemy_floatface_walk: 320, enemy_floatface_cast: 320, enemy_tractor_walk: 320 },
    // 世界英雄以二百的 96 像素正面有效高度为采样参照。每套动作按同一比例缩整张原画布。
    // 二百、二楠已达到目标，沿用原图。独立立绘、特效与载具不经过此表。
    heroCels: { zhizhuo: 17 / 24, zhaoliang: 3 / 4,
        // 旭勇、韩达共用 308×280 原画布，半采样后足点 (77,129)，立绘和活动图单独按各自尺寸导出。
        delivery: 1 / 2, handa: 1 / 2,
        // 宋磊黑发定稿整帧 342×252，站高 184 减半至 92，脚点 (85.5,117)。三向同采样，保留实显比例。
        songlei: 1 / 2,
        // 明波整幅 256 像素缩为 160，约 154 像素的身体缩为约 96，三种动作共用。
        // 孟昭易共用 256×240 的脚点画布，五分之八采样后有效身高约 93 像素。
        // 马国成全动作共用 200×220 母画布，五分之三采样后站姿有效高度约 98 像素。
        // 翟毅第五版全动作按 304×252 的一半入图集，152×126 的脚点为 (76,113)，保持审定站高。
        zhaiyi: 1 / 2,
        // 徐超审定画布 288×244，三方向整帧减半为 144×122，掌心与落脚点同步换算，不影响战斗时序。
        xuchao: 1 / 2, telang: 3 / 4, mingbo: 5 / 8, mengzhaoyi: 5 / 8, maguocheng: 3 / 5,
        // 曹大壮定稿 480×424 整帧缩为 120×106，站高约 90 像素，行走与投掷共用 (60, 100) 足点。
        caodazhuang: 1 / 4,
        // 四辈儿定稿 432×468 整帧采样为 120×130，站高约 95 像素，走路和两种施法共用 (60, 120) 足点。
        sibeier: 5 / 18,
        // 二姐按定稿站高 362 采样至约 96，三向全动作共用 112×104 画布和 (56,96) 脚点。
        erjie: 1 / 4 },
    // 箭塔主体和双向弩机按1.0.49发布宽高各减半，显示尺寸仍取原生预制体。
    buildingParts: {
        hd_arrow_body_0: 120, hd_arrow_body_1: 128, hd_arrow_body_2: 128, hd_arrow_body_3: 128,
        hd_part_bow_left: 96, hd_part_bow_right: 96, hd_stone_body_0: 240, hd_slow_body_0: 240,
        // 村内主体和独占配件取1.0.48发布宽度的一半，编辑器显示尺寸继续用各自的128单位布局。
        hd_house_body_0: 128, hd_house_body_1: 128, hd_house_body_2: 128, hd_house_body_3: 128,
        hd_farm_body_0: 128, hd_farm_body_1: 128, hd_farm_body_2: 128, hd_farm_body_3: 128,
        hd_gate_body_0: 128, hd_gate_body_1: 128, hd_gate_body_2: 128, hd_gate_body_3: 128,
        hd_logging_body_0: 120, hd_logging_body_1: 120, hd_logging_body_2: 120, hd_logging_body_3: 120,
        hd_part_sling: 144, hd_part_crystals: 112, hd_part_rivet: 48, hd_part_banner: 96,
        hd_part_foundation: 64, hd_part_crest: 112, hd_part_wheel: 80, hd_part_lantern: 40,
        hd_part_grain: 48, hd_part_brace: 80,
        hd_house_wing_0: 72, hd_house_wing_1: 72, hd_house_wing_2: 72, hd_house_wing_3: 72,
        hd_gate_doors_0: 80, hd_gate_doors_1: 80, hd_gate_doors_2: 80, hd_gate_doors_3: 80,
        building_hearth_lit: 96, hearth_burn_2: 96, hearth_burn_3: 96, hearth_burn_4: 96
    }
};
