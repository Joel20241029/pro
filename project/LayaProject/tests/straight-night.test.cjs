const { createLegacyHeroVillage } = require('./helpers/legacy-hero-village.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const read = file => require(path.join(process.env.DAIDAI_TEST_BUILD, file));
const { STRAIGHT_ROAD, STRAIGHT_ROAD_V1, STRAIGHT_ROAD_V2, STRAIGHT_ROAD_V3, STRAIGHT_ROAD_V4, STRAIGHT_ROAD_V5 } = read('config/StraightRoadConfig');
const { EXPANDED_DEFENSE, STRAIGHT_NIGHT, WAVE_RHYTHM } = read('config/DefenseConfig');
const { applyCommand } = read('game/VillageRules');
const { ENEMIES } = read('config/EnemyConfig');
const { enemyPoint, expandedRoad, shoulderRoad, spreadStraightRoad, straightRoad, straightRoadLane } = read('game/BattleRoad');
const { BattleSimulation } = read('game/BattleSimulation');
const { towerStats } = read('game/TowerStats');
const { generateWave } = read('game/WaveGenerator');
const { waveDifficulty } = read('game/WaveDifficulty');
const { GameLayout } = read('view/GameLayout');
const { layoutVillage, TOWER_VIEW, VillageNavigation } = read('view/VillageScene');

test('new battles sample both light levels without advancing gameplay RNG and old snapshots still validate', () => {
    const { createGame } = read('game/VillageRules');
    const { BATTLE_LIGHTING } = read('game/EnemySeed');
    const { validateState } = read('storage/StateValidation');
    const counts = new Map();
    for (let seed = 1; seed <= 256; seed++) {
        const initial = createGame(seed), state = structuredClone(initial);
        applyCommand(state, { type: 'NIGHT' });
        const lighting = state.night.mapLighting;
        counts.set(lighting, (counts.get(lighting) ?? 0) + 1);
        assert.deepEqual(state.rng, initial.rng);
        if (seed === 1) {
            validateState(state);
            assert.equal(new BattleSimulation(JSON.parse(JSON.stringify(state))).base.night.mapLighting, lighting);
            applyCommand(initial, { type: 'NIGHT' });
            assert.equal(initial.night.mapLighting, lighting);
            delete state.night.mapLighting;
            validateState(state);
            state.night.mapLighting = 'DUSK';
            assert.throws(() => validateState(state), /地图光照无效/);
        }
    }
    assert.equal(counts.size, 2);
    assert(counts.get(BATTLE_LIGHTING.day) > 90 && counts.get(BATTLE_LIGHTING.night) > 90);
});

test('six tower displays alternate right and left without moving battle pads or covering the gate signs', () => {
    const { centeredSixTowerRoad, sixTowerRoad } = read('game/BattleRoad');
    const { createGame } = read('game/VillageRules');
    const { WORLD_ART } = read('view/config/WorldArtConfig');
    const { BATTLE_PERSPECTIVE } = read('view/BattleProjection');
    const { COMPACT_VILLAGE } = read('view/config/HudConfig');
    const { STRAIGHT_ROAD_V6 } = read('config/StraightRoadConfig');
    const { validateState } = read('storage/StateValidation');
    const state = createGame(42);
    applyCommand(state, { type: 'NIGHT' });
    validateState(state);
    assert.equal(new BattleSimulation(state).road, centeredSixTowerRoad);
    assert.equal(state.towers.length, 6);
    const previous = structuredClone(state);
    previous.night.roadVersion = STRAIGHT_ROAD_V6;
    validateState(previous);
    assert.equal(new BattleSimulation(previous).road, sixTowerRoad);
    assert.deepEqual(centeredSixTowerRoad.pads.map(({x,y}) => [x,y]), [[184,288],[536,288],[184,504],[536,504],[184,720],[536,720]]);
    for (const [width, height] of [[320, 480], [320, 568], [360, 667], [390, 640], [390, 844], [430, 932]]) {
        const layout = new GameLayout({windowWidth: width, windowHeight: height, statusBarHeight: 20}, { width: 0 });
        layout.battlePerspective = true;
        const scene = layoutVillage(layout, centeredSixTowerRoad), old = layoutVillage(layout, spreadStraightRoad);
        const previousScene = layoutVillage(layout, sixTowerRoad);
        const [far, middle, near] = [0, 2, 4].map(index => scene.pads[index].y);
        const gapRatio = (middle - far) / (near - middle);
        assert(gapRatio >= TOWER_VIEW.centeredRows.farGapRatio - 1e-6 && gapRatio < .90);
        if (width / height <= 375 / 667) assert(scene.towerScale > .86);
        const farTowerTop = scene.pads[1].y + scene.towerFootOffset - TOWER_VIEW.hudClearance * scene.towerScales[1];
        assert(farTowerTop >= layout.mapTop + TOWER_VIEW.hudEdgePadding + TOWER_VIEW.centeredRows.topHudGap - 1e-6);
        assert(scene.labelsBelowLastRow);
        assert(!previousScene.labelsBelowLastRow);
        const labelBottom = near + scene.towerFootOffset + scene.straightLabelTopGap + TOWER_VIEW.straightLabels.normalHeight;
        const sign = WORLD_ART.friendshipSign;
        assert(labelBottom <= layout.gateY - sign.fenceGap - sign.height - sign.captionGap + 1e-6);
        assert.equal(scene.props.filter(p => p.id.startsWith('tower:')).length, 6);
        assert.deepEqual(scene.towerFacing, [1, -1, 1, -1, 1, -1]);
        assert(scene.towerScale > 0);
        assert(scene.towerScale <= old.towerScale * TOWER_VIEW.sixTowerScale * TOWER_VIEW.sixTowerDisplayBoost * COMPACT_VILLAGE.towerBoost + 1e-6);
        const navigation = new VillageNavigation(scene.props, scene.landscape, scene.bounds);
        assert(!navigation.walkable({ x: 360, y: layout.gateY }));
        for (let i = 0; i < scene.pads.length; i += 2) {
            assert.equal(previousScene.pads[i].y, previousScene.pads[i + 1].y);
            const offset = scene.pads[i].y - scene.pads[i + 1].y;
            assert(offset > scene.straightLabelHeight);
            assert(Math.abs(offset - TOWER_VIEW.centeredRows.stagger * scene.towerScale) < 1e-6);
            assert(scene.pads[i].x < scene.pads[i + 1].x);
            assert(scene.pads[i].y < previousScene.pads[i].y);
            if (!i) continue;
            assert(scene.pads[i - 2].y < scene.pads[i + 1].y);
            for (const index of [i, i + 1]) {
                const previousLabelBottom = scene.pads[index - 2].y + scene.towerFootOffset + scene.straightLabelTopGap + scene.straightLabelHeight;
                const nextTowerTop = scene.pads[index].y + scene.towerFootOffset - TOWER_VIEW.spreadLabelClearance.maximumRise * scene.towerScale * BATTLE_PERSPECTIVE.towerFactors[i / 2];
                assert(nextTowerTop >= previousLabelBottom + TOWER_VIEW.spreadLabelClearance.nextTowerGap - 1e-6);
            }
        }
    }
});

test('continuous full-width spawning keeps position and replays identically from the same snapshot', () => {
    const state = createLegacyHeroVillage(42);
    applyCommand(state, { type: 'NIGHT' });
    assert.equal(state.night.roadVersion, STRAIGHT_ROAD_V5);
    const battles = [new BattleSimulation(state), new BattleSimulation(JSON.parse(JSON.stringify(state)))];
    const used = new Set(), bins = new Set();
    for (let i = 0; i < 192; i++) {
        for (const battle of battles) battle.spawn('enemy_raider', 0, i);
        const [a, b] = battles.map(battle => battle.enemies.at(-1));
        const x = enemyPoint(a).x;
        assert.equal(x, enemyPoint(b).x);
        used.add(x);
        bins.add(Math.floor((a.roadLane + .5) * 12));
        for (const progress of [0, spreadStraightRoad.length / 2, spreadStraightRoad.length]) {
            const position = enemyPoint({ ...a, progress });
            assert.equal(position.x, x);
            const { left, right } = spreadStraightRoad.roadFootprintBounds(position.y, a.kind);
            assert(x >= left && x <= right);
        }
    }
    assert.equal(used.size, 192);
    assert.equal(bins.size, 12);
    const all = [...used];
    const width = STRAIGHT_ROAD.right - STRAIGHT_ROAD.left;
    for (let start = 0; start < all.length; start += 12) {
        const wavelet = all.slice(start, start + 12);
        assert(Math.max(...wavelet) - Math.min(...wavelet) > width / 2, `entrances ${start} to ${start + 11} should visibly fill the road`);
    }
    state.night.roadVersion = STRAIGHT_ROAD_V1;
    const previous = new BattleSimulation(state);
    for (let i = 0; i < 20; i++) {
        previous.spawn('enemy_raider', 0, i);
        assert.equal(previous.enemies.at(-1).roadLane, straightRoadLane(state.rng.world, state.day, i));
    }
});

test('the new road raises spawn and spreads rows without changing its width or wall', () => {
    assert.equal(spreadStraightRoad.pointAt(0).y, 198);
    assert.equal(shoulderRoad.pointAt(0).y, 230);
    assert.deepEqual(spreadStraightRoad.pointAt(spreadStraightRoad.length), shoulderRoad.pointAt(shoulderRoad.length));
    assert.deepEqual(spreadStraightRoad.roadFootprintBounds(300, 'enemy_raider'), shoulderRoad.roadFootprintBounds(300, 'enemy_raider'));
    assert.deepEqual(spreadStraightRoad.pads.map(p => p.y), [312, 312, 462, 462, 612, 612, 762, 762]);
    assert.deepEqual(spreadStraightRoad.pads.map(p => p.x), shoulderRoad.pads.map(p => p.x));
    for (const [width, height] of [[320, 568], [390, 844]]) {
        const layout = new GameLayout({ windowWidth: width, windowHeight: height, screenTop: 0, statusBarHeight: 20,
            safeArea: { top: 20, bottom: height, left: 0, right: width } },
        { width: 88, height: 32, top: 24, bottom: 56, left: width - 98, right: width - 10 });
        const scene = layoutVillage(layout, spreadStraightRoad);
        const { maximumRise, nextTowerGap } = TOWER_VIEW.spreadLabelClearance;
        for (let i = 2; i < scene.pads.length; i++) {
            const gap = scene.pads[i].y - scene.pads[i - 2].y;
            assert(gap + 1e-6 >= maximumRise * scene.towerScale + scene.straightLabelTopGap + scene.straightLabelHeight + nextTowerGap);
        }
    }
});

test('arrows cover the whole road, stone and ice retain blind spots, and tower footprints stay clear of the road', () => {
    const state = createLegacyHeroVillage(42);
    state.wave = generateWave(state, WAVE_RHYTHM.increasedHealth);
    const arrow = towerStats(state, 'ARROW', 1), stone = towerStats(state, 'STONE', 1), ice = towerStats(state, 'SLOW', 1);
    assert(arrow.range > stone.range && arrow.range > ice.range);
    assert(ice.slow > 0);
    const yStart = STRAIGHT_ROAD.entryY, yEnd = STRAIGHT_ROAD.wallY;
    const covered = (x, y, range) => shoulderRoad.pads.some(p => Math.hypot(x - p.x, y - p.y) <= range);
    for (let y = yStart; y <= yEnd; y += 4) {
        for (let x = STRAIGHT_ROAD.left; x <= STRAIGHT_ROAD.right; x += 3) {
            assert(covered(x, y, arrow.range), `arrow coverage ${x},${y}`);
        }
    }
    for (const range of [stone.range, ice.range]) {
        assert(covered(STRAIGHT_ROAD.center, shoulderRoad.pads[0].y, range));
        assert(!covered(STRAIGHT_ROAD.center, yStart, range));
    }
    const layout = new GameLayout({ windowWidth: 320, windowHeight: 568, screenTop: 0, statusBarHeight: 20,
        safeArea: { top: 20, bottom: 568, left: 0, right: 320 } }, { width: 88, height: 32, top: 24, bottom: 56, left: 222, right: 310 });
    const scene = layoutVillage(layout, shoulderRoad);
    const previous = layoutVillage(layout, straightRoad);
    assert(scene.towerScale > previous.towerScale);
    assert(scene.pads[2].y - scene.pads[0].y > previous.pads[2].y - previous.pads[0].y);
    const navigation = new VillageNavigation(scene.props, scene.landscape, scene.bounds);
    assert.equal(scene.pads.length, 8);
    const rowGap = scene.pads[2].y - scene.pads[0].y;
    assert(TOWER_VIEW.size * scene.towerScale + TOWER_VIEW.straightLabels.topGap + scene.straightLabelHeight < rowGap);
    for (let i = 0; i < scene.pads.length; i++) {
        const { x } = scene.pads[i];
        assert.equal(x, expandedRoad.pads[i].x + Math.sign(STRAIGHT_ROAD.center - x) * 8);
        assert.equal(shoulderRoad.pads[i].y, expandedRoad.pads[i].y);
        assert.equal(TOWER_VIEW.facing[i], Math.sign(STRAIGHT_ROAD.center - x));
        assert(navigation.walkable({x: STRAIGHT_ROAD.center, y: scene.pads[i].y}));
    }
});

test('a saved straight night retains its old tower ranges and health while newly started nights extend the field', () => {
    const state = createLegacyHeroVillage(11);
    state.wave = generateWave(state, WAVE_RHYTHM.straight);
    applyCommand(state, { type: 'NIGHT' });
    state.night.roadVersion = STRAIGHT_ROAD_V4;
    const before = structuredClone(state);
    before.night.roadVersion = STRAIGHT_ROAD_V2;
    const previous = structuredClone(state);
    previous.night.roadVersion = STRAIGHT_ROAD_V3;
    const [old, previousNight, current] = [before, previous, state].map(snapshot => new BattleSimulation(snapshot));
    assert.equal(old.road, straightRoad);
    assert.equal(previousNight.road, expandedRoad);
    assert.equal(current.road, shoulderRoad);
    for (const kind of ['ARROW', 'STONE', 'SLOW']) {
        assert.equal(towerStats(state, kind, 1).range, EXPANDED_DEFENSE.range[kind]);
        assert.equal(towerStats(previous, kind, 1).range, EXPANDED_DEFENSE.range[kind]);
        assert.notEqual(towerStats(before, kind, 1).range, EXPANDED_DEFENSE.range[kind]);
    }
    for (const sim of [old, previousNight, current]) {
        sim.spawn('enemy_raider', 0, 9);
        sim.spawn('enemy_chief', 0, 10);
    }
    assert.equal(old.enemies[0].maxHp, 47);
    assert.equal(current.enemies[0].maxHp, 61);
    assert.equal(previousNight.enemies[0].maxHp, current.enemies[0].maxHp);
    assert.equal(current.enemies[1].maxHp, old.enemies[1].maxHp);
});

test('new wall-approach nights keep the wave plan and skills while reducing all monster movement and hero attack', () => {
    const make = (rhythm, ids) => {
        const state = createLegacyHeroVillage(13);
        state.completed = state.legacy.bestNight = 29;
        state.day = 30;
        Object.assign(state, { deliveryUnlocked: true, songLeiUnlocked: true, zhaoUnlocked: true,
            ernanUnlocked: true, zhaiyiUnlocked: true, erbaiUnlocked: true });
        state.wave = generateWave(state, rhythm);
        applyCommand(state, { type: 'SET_HERO_TEAM', ids: ids.map(id => 'Hero:' + id) });
        applyCommand(state, { type: 'NIGHT' });
        delete state.night.paceRules;
        return new BattleSimulation(state);
    };
    for (const [team, actors] of [
        [['zhizhuo', 'songlei', 'delivery'], ['hero', 'songLei', 'delivery']],
        [['zhaoliang', 'ernan', 'zhaiyi'], ['zhao', 'ernan', 'zhaiyi']],
        [['erbai'], ['erbai']],
    ]) {
        const old = make(WAVE_RHYTHM.heroPressure, team), current = make(WAVE_RHYTHM.wallApproach, team);
        assert.deepEqual(current.base.wave, { ...old.base.wave, rhythm: WAVE_RHYTHM.wallApproach });
        assert.deepEqual(current.base.rng, old.base.rng);
        assert.equal(current.heroCombat, old.heroCombat);
        assert.equal(current.road, old.road);
        for (const key of actors) {
            assert(current[key].damage < old[key].damage, key);
            assert.equal(current[key].phase, old[key].phase);
        }
        for (const affix of ['NONE', 'FAST', 'STURDY', 'GROUP']) {
            old.base.wave.affix = current.base.wave.affix = affix;
            for (const [kind, spec] of Object.entries(ENEMIES)) {
                if (!spec.weight && !spec.boss) continue;
                // Spawn into the middle of the road as a summoned enemy would enter.
                old.spawn(kind, 85, 7);
                current.spawn(kind, 85, 7);
                const before = old.enemies.at(-1), after = current.enemies.at(-1);
                assert(Math.abs(after.speed / before.speed - .9) < 1e-12, kind);
                assert.equal(after.maxHp, spec.boss ? before.maxHp : Math.round(before.maxHp * 1.17), kind);
                assert.deepEqual(enemyPoint(after), enemyPoint(before));
            }
        }
    }
});

test('the saved V8 opening reaches higher crowd peaks and clears with opening defenses', () => {
    let peakTotal = 0;
    for (let seed = 1; seed <= 20; seed++) {
        const state = createLegacyHeroVillage(seed);
        state.wave = generateWave(state, WAVE_RHYTHM.sustainedCombat);
        assert.equal(state.wave.entries.length, 67);
        const plan = waveDifficulty(state.day, state.wave.rhythm);
        assert.equal(plan.bursts, STRAIGHT_NIGHT.earlyBatches);
        assert.equal(state.wave.entries.at(-1).tick, plan.spawnTicks);
        assert(state.wave.entries.some((entry, i, all) => i && entry.tick - all[i - 1].tick > plan.spawnTicks * .04));
        applyCommand(state, { type: 'NIGHT' });
        const battle = new BattleSimulation(state);
        let peak = 0;
        while (!battle.outcome && battle.tick < 4000) {
            battle.step();
            peak = Math.max(peak, battle.enemies.length);
        }
        assert.equal(battle.outcome, 'WIN', `seed ${seed}`);
        assert(battle.gate >= state.gate / 2, `seed ${seed} has room to survive`);
        peakTotal += peak;
    }
    assert(peakTotal / 20 > 7, 'opening crowd remains visible with stronger heroes');
    const state = createLegacyHeroVillage(7);
    state.day = 60;
    assert.equal(waveDifficulty(60, WAVE_RHYTHM.straight).bursts, STRAIGHT_NIGHT.denseBatches);
    assert(generateWave(state).entries.length > generateWave(state, WAVE_RHYTHM.fixed).entries.length);
});

test('slow siege retimes an identical queue, slows every enemy, and only adds ordinary health', () => {
    const [old, next] = [WAVE_RHYTHM.wallApproach, WAVE_RHYTHM.slowSiege].map(rhythm => {
        const state = createLegacyHeroVillage(14);
        state.wave = generateWave(state, rhythm);
        applyCommand(state, { type: 'NIGHT' });
        delete state.night.paceRules;
        return new BattleSimulation(state);
    });
    assert.equal(next.base.wave.entries.at(-1).tick, waveDifficulty(1, WAVE_RHYTHM.slowSiege).spawnTicks);
    assert(next.base.wave.entries.at(-1).tick > old.base.wave.entries.at(-1).tick);
    const lineup = battle => battle.base.wave.entries.map(({kind, appearanceSeed}) => ({kind, appearanceSeed}));
    assert.deepEqual(lineup(next), lineup(old));
    for (const [kind, spec] of Object.entries(ENEMIES)) {
        if (!spec.weight && !spec.boss) continue;
        old.spawn(kind, 95, 1);
        next.spawn(kind, 95, 1);
        const before = old.enemies.at(-1), after = next.enemies.at(-1);
        assert(Math.abs(after.speed / before.speed - .78) < 1e-12);
        assert.equal(after.maxHp, spec.boss ? before.maxHp : Math.round(before.maxHp * 1.15));
    }
    assert.equal(old.hero.damage, next.hero.damage);
    assert.deepEqual(towerStats(old.base, 'ARROW', 1), towerStats(next.base, 'ARROW', 1));
});

test('fixed hero damage stays constant across nights while ordinary health follows the new curve', () => {
    const { HERO_BASE_DAMAGE, HERO_FIELD } = read('config/HeroTeamConfig');
    const { HERO_UNIFIED_WALK } = read('config/HeroConfig');
    const { heroStrikeDamage } = read('game/HeroSortie');
    const { deliveryDamage, zhaoDamage } = read('game/DeliverySortie');
    const { ernanDamage } = read('game/ErnanSortie');
    const { zhaiyiDamage } = read('game/ZhaiyiSortie');
    const { erbaiDamage } = read('game/ErbaiSortie');
    const attacks = {
        'Hero:zhizhuo': heroStrikeDamage, 'Hero:delivery': deliveryDamage,
        'Hero:songlei': (day, rhythm) => heroStrikeDamage(day, rhythm, true, true),
        'Hero:zhaoliang': zhaoDamage, 'Hero:ernan': ernanDamage,
        'Hero:zhaiyi': zhaiyiDamage, 'Hero:erbai': erbaiDamage,
    };
    const fresh = WAVE_RHYTHM.sustainedCombat, old = WAVE_RHYTHM.slowSiege;
    for (const [id, damage] of Object.entries(attacks)) {
        for (const day of [1, 2, 8, 12, 24, 30, 36, 48, 60, 120]) {
            assert.equal(damage(day, fresh), HERO_BASE_DAMAGE[id], `${id}, night ${day}`);
            assert.equal(damage(day, WAVE_RHYTHM.highHealth), HERO_BASE_DAMAGE[id], `${id}, V9 night ${day}`);
            assert.equal(damage(day, WAVE_RHYTHM.doubleHealth), HERO_BASE_DAMAGE[id], `${id}, V10 night ${day}`);
            assert.equal(damage(day, WAVE_RHYTHM.increasedHealth), HERO_BASE_DAMAGE[id], `${id}, V11 night ${day}`);
        }
        assert(damage(60, old) > damage(1, old), `${id}, saved V7 damage still grows`);
    }
    for (const [day, scale] of [[1, 1.04], [12, 1.03], [18, .985], [30, 1.04], [36, .87], [60, .92]]) {
        const [before, after] = [old, fresh].map(rhythm => {
            const state = createLegacyHeroVillage(14);
            state.day = day;
            state.completed = state.legacy.bestNight = day - 1;
            state.wave = generateWave(state, rhythm);
            applyCommand(state, { type: 'NIGHT' });
            return new BattleSimulation(state);
        });
        assert.deepEqual(after.base.wave.entries, before.base.wave.entries);
        const { heroFieldRules: oldRules, ...oldSnapshot } = before.base.night;
        const { heroFieldRules: newRules, heroMovementRules, heroRepositionRules, heroDecisionRules, ...newSnapshot } = after.base.night;
        assert.notEqual(oldRules, newRules);
        assert.equal(heroMovementRules, HERO_UNIFIED_WALK);
        assert.equal(heroRepositionRules, HERO_FIELD.repositionRules);
        assert.equal(heroDecisionRules, HERO_FIELD.decisionRules);
        assert.deepEqual(newSnapshot, oldSnapshot);
        assert.deepEqual(towerStats(after.base, 'ARROW', 1), towerStats(before.base, 'ARROW', 1));
        for (const [kind, spec] of Object.entries(ENEMIES)) {
            if (!spec.weight && !spec.boss) continue;
            before.spawn(kind, 95, 1);
            after.spawn(kind, 95, 1);
            const a = before.enemies.at(-1), b = after.enemies.at(-1);
            assert.equal(b.maxHp, spec.boss ? a.maxHp : Math.round(a.maxHp * scale), `${kind}, night ${day}`);
            assert.equal(b.speed, a.speed);
        }
    }
});

test('V11 adds fifty percent to V10 for every enemy and actual summons, preserving older health rules', () => {
    const battles = [WAVE_RHYTHM.sustainedCombat, WAVE_RHYTHM.highHealth, WAVE_RHYTHM.doubleHealth,
        WAVE_RHYTHM.increasedHealth].map(rhythm => {
        const state = createLegacyHeroVillage(14);
        state.day = 12;
        state.completed = state.legacy.bestNight = 11;
        state.wave = generateWave(state, rhythm);
        applyCommand(state, { type: 'NIGHT' });
        return new BattleSimulation(state);
    });
    const [before, high, doubled, increased] = battles;
    for (const current of [high, doubled, increased]) {
        assert.deepEqual(current.base.wave.entries, before.base.wave.entries);
        assert.equal(current.hero.damage, before.hero.damage);
        for (const [kind, level] of [['ARROW', 1], ['STONE', 2], ['SLOW', 3]])
            assert.deepEqual(towerStats(current.base, kind, level), towerStats(before.base, kind, level));
    }
    const assertHealth = (old, fresh, scale) => {
        assert.equal(fresh.kind, old.kind);
        assert.equal(fresh.maxHp, Math.round(old.maxHp * scale), fresh.kind);
        assert.equal(fresh.hp, fresh.maxHp);
        assert.equal(fresh.speed, old.speed);
    };
    for (const kind of Object.keys(ENEMIES)) {
        if (!ENEMIES[kind].weight && !ENEMIES[kind].boss) continue;
        for (const battle of battles) battle.spawn(kind, 95, 1);
        assertHealth(before.enemies.at(-1), high.enemies.at(-1), 1.5);
        assertHealth(high.enemies.at(-1), doubled.enemies.at(-1), 2);
        assertHealth(doubled.enemies.at(-1), increased.enemies.at(-1), 1.5);
    }
    for (const battle of battles) {
        battle.base.wave.entries = [];
        battle.base.towers.forEach(t => { t.kind = null; t.level = 0; });
        battle.patrol = null;
        battle.enemies = battle.enemies.filter(e => e.kind === 'enemy_chief');
        // 首领生于路上，延迟已到，真实召唤分支应产出两只强化劫掠者。
        battle.enemies[0].born = -10000;
        battle.step();
    }
    const summons = battle => battle.enemies.filter(e => e.kind === 'enemy_raider');
    const [oldSummons, highSummons, doubledSummons, increasedSummons] = battles.map(summons);
    assert.deepEqual(battles.map(battle => summons(battle).length), [2, 2, 2, 2]);
    for (const [i, enemy] of highSummons.entries()) {
        assertHealth(oldSummons[i], enemy, 1.5);
        assertHealth(enemy, doubledSummons[i], 2);
        assertHealth(doubledSummons[i], increasedSummons[i], 1.5);
    }
});
