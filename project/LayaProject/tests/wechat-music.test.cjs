const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const root=process.env.DAIDAI_TEST_BUILD;
if(!root)throw new Error('Set DAIDAI_TEST_BUILD to compiled project under Downloads');
const {WechatMusic}=require(path.join(root,'platform/WechatMusic.js'));
test('patrol wind loops once per airborne interval and yields to the single landing thump', () => {
    const {music, calls, tracks, events} = setup();
    music.setEnabled(true); music.setBattle(true); music.setPatrolFlight(true); music.patrolLanding();
    assert.equal(calls.created, 0);
    music.interact();
    for (let i = 0; i < 20; i++) music.setPatrolFlight(true);
    const wind = tracks[1];
    assert.equal(wind.src, 'resources/music/patrol_flight.mp3');
    assert.equal(wind.loop, true); assert.equal(wind.played.length, 1);
    music.setPatrolFlight(false); music.setPatrolFlight(false);
    assert.equal(wind.stops, 1);
    music.setPatrolFlight(true);
    music.patrolLanding(); music.setPatrolFlight(false);
    const thump = tracks[2];
    assert.equal(wind.stops, 2); assert.equal(wind.played.length, 2);
    assert.equal(thump.src, 'resources/music/patrol_landing.mp3');
    assert.equal(thump.loop, false); assert.equal(thump.played.length, 1);
    music.setPatrolFlight(true); music.setEnabled(false); music.setEnabled(true); music.setPatrolFlight(true);
    assert.equal(wind.stops, 3); assert.equal(wind.played.length, 3);
    music.interact(); music.setPatrolFlight(true);
    events.begin.forEach(fn => fn()); events.end.forEach(fn => fn());
    music.setPatrolFlight(true); music.patrolLanding();
    assert.equal(wind.stops, 4); assert.equal(wind.played.length, 4); assert.equal(thump.played.length, 1);
    music.interact(); music.setPatrolFlight(true); music.suspend(); music.setPatrolFlight(true);
    assert.equal(wind.stops, 5); assert.equal(wind.played.length, 5);
    music.destroy();
    assert.equal(calls.destroy, 3);
});
function setup(){
 const events={begin:new Set(),end:new Set()}, calls={created:0,play:0,pause:0,destroy:0,problems:0}, tracks=[];
 global.wx={createInnerAudioContext(){
  calls.created++;
  const audio={src:'',loop:false,autoplay:true,volume:1,played:[],stops:0,
   play(){calls.play++;this.played.push(this.src);},pause(){calls.pause++;},stop(){this.stops++;},destroy(){calls.destroy++;},onError(fn){this.error=fn;}};
  tracks.push(audio);return audio;
 },
 onAudioInterruptionBegin:fn=>events.begin.add(fn),offAudioInterruptionBegin:fn=>events.begin.delete(fn),onAudioInterruptionEnd:fn=>events.end.add(fn),offAudioInterruptionEnd:fn=>events.end.delete(fn)};
 const music=new WechatMusic(()=>calls.problems++);
 return{music,calls,tracks,events};
}
test('returning to the village releases only combat audio and starts it again on demand', () => {
    const { music, calls, tracks } = setup();
    music.setEnabled(true); music.interact(); music.click();
    music.setBattle(true); music.setPatrolFlight(true);
    music.setBattle(false); music.releaseNightSounds(); music.releaseNightSounds();
    assert.equal(calls.created, 3);
    assert.equal(calls.destroy, 1);
    tracks[2].error({ errMsg: 'late flight callback' });
    assert.equal(calls.problems, 0);
    music.setBattle(true); music.setPatrolFlight(true);
    assert.equal(calls.created, 4);
    music.destroy();
    assert.equal(calls.destroy, 4);
});
test('hero draw sounds use the music setting and stop when the draw is skipped, left, or suspended', () => {
 const {music,tracks,calls,events}=setup();
 music.heroDrawSound('flush');
 assert.equal(calls.created,0);
 music.setEnabled(true);music.interact();
 music.heroDrawSound('flush');music.heroDrawSound('pop');music.heroDrawSound('reveal');
 const cues=tracks.slice(1);
 for(const [index,name] of ['flush','pop','reveal'].entries()){
  assert.deepEqual(cues[index].played,[`resources/music/hero_draw_${name}.mp3`]);
  assert.equal(cues[index].loop,false);
 }
 music.heroDrawSound(null);
 assert.deepEqual(cues.map(track=>track.stops),[1,1,1]);
 events.begin.forEach(fn=>fn());
 music.heroDrawSound('pop');
 events.end.forEach(fn=>fn());
 music.heroDrawSound('reveal');
 assert.deepEqual(cues.map(track=>track.played.length),[1,1,1]);
 music.interact();music.heroDrawSound('flush');music.setEnabled(false);
 assert.deepEqual(cues.map(track=>track.stops),[4,3,3]);
 assert.deepEqual(cues.map(track=>track.played.length),[2,1,1]);
 music.destroy();assert.equal(calls.destroy,4);
});
test('521 spin and result cues are one-shots that stop on panel exit, mute and interruption', () => {
 const {music,tracks,calls,events}=setup();
 music.laohuSound('spin');
 assert.equal(calls.created,0);
 music.setEnabled(true);music.interact();
 music.laohuSound('spin');music.laohuSound(null);music.laohuSound('jackpot');
 music.laohuSound(null);music.laohuSound('spin');music.laohuSound(null);music.laohuSound('miss');
 const [spin,jackpot,miss]=tracks.slice(1);
 for (const [track,name,count] of [[spin,'spin',2],[jackpot,'jackpot',1],[miss,'miss',1]]) {
  assert.equal(track.src,`resources/activity/game521_${name}.mp3`);
  assert.equal(track.loop,false);assert.equal(track.played.length,count);assert(track.stops>0||name==='miss');
 }
 events.begin.forEach(fn=>fn());events.end.forEach(fn=>fn());music.laohuSound('miss');
 assert.equal(miss.stops,1);assert.equal(miss.played.length,1);
 music.interact();music.laohuSound('miss');music.setEnabled(false);music.laohuSound('miss');
 assert.equal(miss.stops,3);assert.equal(miss.played.length,2);
 music.destroy();assert.equal(calls.destroy,4);
});
test('gesture starts one looping context without requiring unsupported global audio options',()=>{
 const {music,calls,tracks}=setup();music.setEnabled(true);assert.equal(calls.play,0);music.interact();music.interact();
 assert.equal(calls.created,1);assert.equal(calls.play,1);const audio=tracks[0];
 assert.equal(audio.src,'resources/music/village_loop.mp3');assert.equal(audio.loop,true);assert.equal(audio.autoplay,false);assert.equal(audio.volume,.3);
 music.setEnabled(false);assert.equal(calls.pause,1);music.interact();assert.equal(calls.play,1);music.setEnabled(true);assert.equal(calls.play,1);music.interact();assert.equal(calls.play,2);assert.equal(calls.created,1);music.destroy();
});
test('background pauses playback and waits for next gesture to resume',()=>{
 const {music,calls}=setup();music.setEnabled(true);music.interact();music.suspend();assert.equal(calls.pause,1);assert.equal(calls.play,1);
 music.setEnabled(true);assert.equal(calls.play,1);music.interact();assert.equal(calls.play,2);music.destroy();
});
test('system interruption pauses and waits for a new gesture after ending',()=>{
 const {music,calls,events}=setup();music.setEnabled(true);music.interact();events.begin.forEach(fn=>fn());music.interact();assert.equal(calls.play,1);
 events.end.forEach(fn=>fn());assert.equal(calls.play,1);music.interact();assert.equal(calls.play,2);music.destroy();assert.equal(events.begin.size+events.end.size,0);
});
test('errors notify once, never retry per frame, explicit off/on replaces failed context',()=>{
 const {music,calls,tracks}=setup();music.setEnabled(true);music.interact();tracks[0].error({errMsg:'decoder failure'});tracks[0].error({errMsg:'decoder failure'});
 for(let i=0;i<60;i++)music.interact();assert.equal(calls.problems,1);assert.equal(calls.play,1);
 music.setEnabled(false);music.setEnabled(true);assert.equal(calls.destroy,1);music.interact();assert.equal(calls.created,2);assert.equal(calls.play,2);
 tracks[0].error({errMsg:'late failure of old context'});assert.equal(calls.problems,1);music.destroy();
});
test('destroy is idempotent and ignores late errors and interaction',()=>{
 const {music,calls,events,tracks}=setup();music.setEnabled(true);music.interact();music.destroy();music.destroy();tracks[0].error({errMsg:'late'});music.interact();
 assert.equal(calls.destroy,1);assert.equal(calls.problems,0);assert.equal(calls.play,1);assert.equal(events.begin.size+events.end.size,0);
});
test('synchronous native failure is isolated, disabled music ignores late errors',()=>{
 const {music,calls,tracks}=setup();const create=wx.createInnerAudioContext;wx.createInnerAudioContext=()=>{throw new Error('native create failed');};
 music.setEnabled(true);music.interact();music.interact();assert.equal(calls.problems,1);wx.createInnerAudioContext=create;
 music.setEnabled(false);music.setEnabled(true);music.interact();assert.equal(calls.play,1);music.setEnabled(false);tracks[0].error({errMsg:'late while off'});assert.equal(calls.problems,1);music.destroy();
});
test('battle switches once on the current BGM; a suspended switch only changes the source',()=>{
 const {music,calls,tracks}=setup();music.setEnabled(true);music.interact();
 const [bgm]=tracks;music.setBattle(true);
 assert.equal(bgm.src,'resources/music/battle_loop.mp3');assert.equal(bgm.volume,.25);assert.equal(bgm.stops,1);
 for(let i=0;i<60;i++)music.setBattle(true);
 assert.deepEqual(bgm.played,['resources/music/village_loop.mp3','resources/music/battle_loop.mp3']);
 music.suspend();music.setBattle(false);
 assert.equal(bgm.src,'resources/music/village_loop.mp3');assert.equal(bgm.volume,.3);assert.equal(calls.play,2);assert.equal(bgm.stops,1);
 music.interact();assert.equal(bgm.played[2],'resources/music/village_loop.mp3');assert.equal(calls.created,1);music.destroy();
});
test('clicks reuse one short context and stay silent until a gesture after mute, hide, or interruption',()=>{
 const {music,calls,tracks,events}=setup();music.setBattle(true);music.setEnabled(true);music.click();assert.equal(calls.created,0);
 music.interact();music.click();music.click();music.click();
 const [bgm,click]=tracks;
 assert.equal(bgm.played[0],'resources/music/battle_loop.mp3');assert.equal(calls.created,2);
 assert.equal(click.src,'resources/music/ui_click.mp3');assert.equal(click.volume,.35);
 assert.equal(click.loop,false);assert.equal(click.autoplay,false);assert.equal(click.played.length,3);assert.equal(click.stops,2);
 music.setEnabled(false);music.click();music.setEnabled(true);music.click();assert.equal(click.stops,3);assert.equal(click.played.length,3);
 music.interact();music.click();music.suspend();music.click();assert.equal(click.played.length,4);assert.equal(click.stops,5);
 music.interact();music.click();events.begin.forEach(fn=>fn());music.interact();music.click();
 events.end.forEach(fn=>fn());music.click();assert.equal(click.played.length,5);assert.equal(click.stops,7);
 music.interact();music.click();assert.equal(click.played.length,6);assert.equal(calls.created,2);
 music.destroy();music.click();assert.equal(calls.destroy,2);assert.equal(click.played.length,6);
});
test('an SFX error suspends both tracks and stale errors cannot interrupt the replacements',()=>{
 const {music,calls,tracks}=setup();music.setEnabled(true);music.interact();music.click();
 const [oldBgm,oldClick]=tracks;
 oldClick.error({errMsg:'bad SFX'});oldBgm.error({errMsg:'also failed'});
 assert.equal(calls.problems,1);assert.equal(calls.pause,1);assert.equal(oldClick.stops,1);
 music.interact();music.click();assert.equal(calls.play,2);
 music.setEnabled(false);music.setEnabled(true);music.interact();music.click();
 assert.equal(calls.created,4);assert.equal(calls.destroy,2);
 oldBgm.error({errMsg:'old BGM'});oldClick.error({errMsg:'old SFX'});
 music.click();assert.equal(calls.problems,1);assert.equal(calls.play,5);
 music.destroy();tracks[3].error({errMsg:'old SFX after destroy'});assert.equal(calls.problems,1);
});
test('tower volleys reuse one short SFX, throttle dense fire and stop for mute, background and interruption',()=>{
 const {music,calls,tracks,events}=setup(),originalNow=Date.now;let clock=1000;Date.now=()=>clock;
 try {
  music.setEnabled(true);music.interact();music.towerShot();assert.equal(calls.created,1);
  music.setBattle(true);music.towerShot();const shot=tracks[1];
  assert.equal(shot.src,'resources/music/tower_fire.mp3');assert.equal(shot.loop,false);assert.equal(shot.volume,.22);assert.equal(shot.played.length,1);
  for(let i=0;i<15;i++)music.towerShot();assert.equal(shot.played.length,1);
  clock+=119;music.towerShot();assert.equal(shot.played.length,1);clock++;music.towerShot();assert.equal(shot.played.length,2);
  music.suspend();clock+=1000;music.towerShot();assert.equal(shot.played.length,2);
  music.interact();music.towerShot();assert.equal(shot.played.length,3);
  events.begin.forEach(fn=>fn());clock+=1000;music.towerShot();events.end.forEach(fn=>fn());music.towerShot();assert.equal(shot.played.length,3);
  music.interact();music.towerShot();assert.equal(shot.played.length,4);
  music.setEnabled(false);clock+=1000;music.towerShot();assert.equal(shot.played.length,4);assert.equal(calls.created,2);
  music.destroy();assert.equal(calls.destroy,2);music.towerShot();assert.equal(shot.played.length,4);
 } finally {Date.now=originalNow;}
});
test('enemy defeat reuses one cue, includes the final impact after battle music, and obeys audio lifecycle',()=>{
 const {music,calls,tracks,events}=setup(),originalNow=Date.now;
 let clock=1000;Date.now=()=>clock;
 try {
  music.setEnabled(true);music.enemyDefeat();assert.equal(calls.created,0);
  music.interact();music.setBattle(true);music.towerShot();music.enemyDefeat();music.enemyDefeat();
  const defeat=tracks[2];assert.equal(defeat.src,'resources/music/enemy_defeat.mp3');
  assert.equal(defeat.loop,false);assert.equal(defeat.played.length,1);
  music.setBattle(false);clock+=449;music.enemyDefeat();assert.equal(defeat.played.length,1);
  clock++;music.enemyDefeat();assert.equal(defeat.played.length,2);
  events.begin.forEach(fn=>fn());clock+=1000;music.enemyDefeat();events.end.forEach(fn=>fn());
  music.enemyDefeat();assert.equal(defeat.played.length,2);assert(defeat.stops>=2);
  music.interact();music.enemyDefeat();music.setEnabled(false);clock+=1000;music.enemyDefeat();
  assert.equal(defeat.played.length,3);assert.equal(calls.created,3);
  music.destroy();assert.equal(calls.destroy,3);
 } finally {Date.now=originalNow;}
});
test('delivery board takes over one looping context and restores the village theme on exit', () => {
 const {music,tracks,calls,events}=setup();
 music.setEnabled(true);music.interact();
 const audio=tracks[0], village=audio.src;
 music.setExpress(true);
 assert.equal(audio.src,'resources/activity/express_kuaiban.mp3');
 assert.equal(audio.loop,true);
 const started=calls.play;
 music.setExpress(true);
 assert.equal(calls.play,started);
 events.begin.forEach(fn=>fn());
 assert.equal(calls.pause,1);
 events.end.forEach(fn=>fn());
 music.interact();
 assert.equal(audio.src,'resources/activity/express_kuaiban.mp3');
 music.setExpress(false);
 assert.equal(audio.src,village);
 assert.equal(calls.created,1);
 music.destroy();
});

test('电疗三种放电音按需创建，关闭、打断、静音和销毁都不残留', () => {
    const { music, tracks, calls, events } = setup();
    const keys = ['low', 'hit', 'hot'];
    music.clinicSound('low');
    assert.equal(calls.created, 0);
    music.setEnabled(true);
    music.interact();
    for (const key of keys) music.clinicSound(key);
    music.clinicSound(null);
    const effects = tracks.slice(1);
    assert.equal(effects.length, keys.length);
    effects.forEach((track, i) => {
        assert.equal(track.src, 'resources/activity/clinic_' + keys[i] + '.mp3');
        assert.equal(track.loop, false);
        assert.equal(track.stops, 1);
    });
    music.clinicSound('hit');
    events.begin.forEach(fn => fn());
    events.end.forEach(fn => fn());
    music.clinicSound('hit');
    assert.equal(effects[1].played.length, 2);
    music.interact();
    music.setEnabled(false);
    music.clinicSound('hot');
    assert.equal(effects[2].played.length, 1);
    music.destroy();
    assert.equal(calls.destroy, keys.length + 1);
});

test('吃腰子短音按需创建，关闭、打断、静音和销毁都不残留', () => {
    const { music, tracks, calls, events } = setup();
    const keys = ['wood', 'bite', 'chew', 'flick', 'oops', 'gold'];
    music.bbqSound('wood');
    assert.equal(calls.created, 0);
    music.setEnabled(true);
    music.interact();
    for (const key of keys) music.bbqSound(key);
    music.bbqSound(null);
    const effects = tracks.slice(1);
    assert.equal(effects.length, keys.length);
    effects.forEach((track, i) => {
        assert.equal(track.src, 'resources/activity/bbq_' + keys[i] + '.mp3');
        assert.equal(track.loop, false);
        assert.equal(track.stops, 1);
    });
    music.bbqSound('bite');
    events.begin.forEach(fn => fn());
    events.end.forEach(fn => fn());
    music.bbqSound('bite');
    assert.equal(effects[1].played.length, 2);
    music.interact();
    music.setEnabled(false);
    music.bbqSound('gold');
    assert.equal(effects[5].played.length, 1);
    music.destroy();
    assert.equal(calls.destroy, keys.length + 1);
});

test('the prologue waits for the desk tap, resumes a single track, then returns to the day loop', () => {
    const { music, tracks, calls } = setup();
    music.setEnabled(true);
    music.setPrologue(true);
    assert.equal(calls.play, 0);
    music.interact();
    const bgm = tracks[0];
    assert.equal(bgm.loop, false);
    assert.equal(bgm.src, 'resources/music/first_summer.mp3');
    music.suspend();
    assert(music.prologuePaused);
    music.interact();
    assert.equal(bgm.played.length, 2);
    assert.equal(calls.created, 1);
    music.setPrologue(false);
    assert.equal(bgm.loop, true);
    assert.equal(bgm.src, 'resources/music/village_loop.mp3');
    music.setPrologue(true);
    assert.equal(bgm.played.length, 3);
    music.setEnabled(false);
    music.interact();
    assert.equal(music.prologuePaused, false);
    music.setPrologue(false);
    assert.equal(bgm.played.length, 3);
    music.destroy();
});

test('收币复用黄金串声音，活动关闭和战斗释放不会截断，后台和静音不播放', () => {
    const { music, tracks, calls, events } = setup();
    music.coinArrival();
    assert.equal(calls.created, 0);
    music.setEnabled(true);
    music.interact();
    music.coinArrival();
    const coin = tracks[1];
    assert.equal(coin.src, 'resources/activity/bbq_gold.mp3');
    assert.equal(coin.loop, false);
    music.bbqSound('gold');
    assert.equal(tracks[2].src, coin.src);
    music.bbqSound(null);
    music.releaseNightSounds();
    assert.equal(coin.stops, 0);
    events.begin.forEach(fn => fn());
    music.coinArrival();
    assert.equal(coin.played.length, 1);
    events.end.forEach(fn => fn());
    music.interact();
    music.coinArrival();
    assert.equal(coin.played.length, 2);
    music.setEnabled(false);
    music.coinArrival();
    assert.equal(coin.played.length, 2);
    music.destroy();
    assert.equal(calls.created, calls.destroy);
});

test('dung roll and burst use separate one-shots, throttle collisions and release both tracks', () => {
    const {music, calls, tracks} = setup();
    music.setEnabled(true); music.setBattle(true); music.interact();
    music.dungSound(false);
    for (let i=0; i<12; i++) music.dungSound(true);
    assert.deepEqual(tracks.slice(1).map(t => t.src), ['resources/music/dung_roll.mp3','resources/music/dung_splat.mp3']);
    assert(tracks.slice(1).every(t => t.played.length === 1 && !t.loop));
    music.suspend(); music.dungSound(false);
    assert(tracks.slice(1).every(t => t.stops === 1 && t.played.length === 1));
    music.releaseNightSounds();
    assert.equal(calls.destroy, 2);
    music.destroy();
});
