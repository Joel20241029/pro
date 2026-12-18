// 本游戏的最高成功防守波数，十进制整数。改 key 会形成新榜，不能用于开发清档。
const SCORE_KEY = 'daidai_best_defended_waves_v1';

// 连续挑战的击杀和阵容同写，旧波数榜原样保留，两个口径不互相覆盖。
const ENDLESS_KEY = 'daidai_best_endless_kills_v1';
function parseScore(list, key = SCORE_KEY) {
    if (!Array.isArray(list)) throw new Error('成绩格式异常');
    const record = list.find(item => item.key === key);
    if (!record) return null; // 官方 KV 缺 key 表示尚未提交；读取失败不会走这里。
    if (key === ENDLESS_KEY) {
        const entry = JSON.parse(record.value);
        if (!Number.isSafeInteger(entry.kills) || entry.kills < 1 || typeof entry.team !== 'string' || !entry.team || entry.team.length > 64) throw new Error('无尽成绩格式异常');
        return entry.kills;
    }
    if (typeof record.value !== 'string' || !/^(0|[1-9]\d*)$/.test(record.value)) throw new Error('成绩格式异常');
    const score = Number(record.value);
    if (!Number.isSafeInteger(score)) throw new Error('成绩超出有效范围');
    return score;
}

function rankFriends(data, key = SCORE_KEY) {
    const rows = [];
    let invalid = 0;
    for (const friend of data) {
        try {
            const score = parseScore(friend.KVDataList,key);
            if (score !== null && score > 0) rows.push({ ...(key === ENDLESS_KEY ? {team:JSON.parse(friend.KVDataList.find(item=>item.key===key).value).team} : {}), nickname: friend.nickname, avatarUrl: friend.avatarUrl, score, order: rows.length });
        } catch (error) { invalid++; } // 损坏成绩明确计数并展示，不将其降成 0 分。
    }
    rows.sort((a, b) => b.score - a.score || a.order - b.order);
    rows.forEach((row, i) => row.rank = i && row.score === rows[i - 1].score ? rows[i - 1].rank : i + 1);
    return { rows, invalid };
}

/** 独立于面板生命周期的串行读 max 写；读取失败不覆盖云端未知高分。
 * 同一会话合并新纪录；无循环重试，失败后仅新纪录/用户刷新再次请求。
 * 微信 KV 无原子 max：双设备同时写的服务端原子性不在此接口能力内。
 */
function createScoreStore(api, key = SCORE_KEY) {
    let team;
    let desired = 0, busy = false, value = null, waiters = [];
    function request(score, done, heroes) {
        if (!Number.isSafeInteger(score) || score < 0) throw new Error('本地成绩无效');
        const increased = score > desired;
        if (key===ENDLESS_KEY && increased) {
            if (!heroes || typeof heroes!=='string' || heroes.length>64) throw new Error('阵容无效');
            team=heroes;
        }
        desired = Math.max(desired, score);
        if (done) waiters.push(done);
        if (!busy && (increased || done)) run();
    }
    function run() {
        busy = true;
        let attempt = desired;
        const finish = error => {
            busy = false;
            if (!error && desired > attempt) { run(); return; }
            const callbacks = waiters; waiters = [];
            if (error) console.warn('[好友榜] 成绩同步失败', error.errMsg || error.message);
            callbacks.forEach(done => done(error, value));
        };
        try {
            api.getUserCloudStorage({ keyList: [key],
                success(result) {
                    try { value = parseScore(result.KVDataList,key); }
                    catch (error) { finish(error); return; }
                    attempt = desired;
                    const target = Math.max(value === null ? 0 : value, attempt);
                    if (target === 0 || target === value) { finish(null); return; }
                    try { api.setUserCloudStorage({ KVDataList: [{ key, value: key===ENDLESS_KEY ? JSON.stringify({kills:target,team}) : String(target) }], success() { value = target; finish(null); }, fail: finish }); }
                    catch (error) { finish(error); }
                }, fail: finish
            });
        } catch (error) { finish(error); }
    }
    return { request };
}
module.exports = { ENDLESS_KEY, SCORE_KEY, parseScore, rankFriends, createScoreStore };
