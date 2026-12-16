import { SeededRandom } from "../src/game/SeededRandom";

let passed = 0;
function ok(value: unknown, message = "assertion failed"): asserts value { if (!value) throw new Error(message); }
function equal(a: unknown, b: unknown) { ok(JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} != ${JSON.stringify(b)}`); }
function test(name: string, run: () => void) { run(); passed++; console.log("PASS", name); }

test("Integer sampling has stable full-width vectors", () => {
    for (const [range, expected] of [[2, [0, 0, 1, 1, 0]], [3, [0, 1, 1, 2, 0]], [7, [1, 2, 3, 4, 0]], [100, [23, 36, 50, 70, 5]]] as const) {
        const rng = new SeededRandom(1); equal(Array.from({ length: 5 }, () => rng.range(range)), expected);
    }
    const min = new SeededRandom(1), max = new SeededRandom(1), raw = new SeededRandom(1);
    for (let i = 0; i < 100; i++) { equal(min.range(1), 0); equal(max.range(0x100000000), raw.next()); }
});
test("Invalid ranges are rejected without consuming randomness", () => {
    for (const n of [NaN, Infinity, 0, -1, .5, 0x100000001]) {
        const rng = new SeededRandom(1); let rejected = false;
        try { rng.range(n); } catch { rejected = true; }
        ok(rejected); equal(rng.state, 1);
    }
});
test("The rejection boundary preserves equal-size buckets", () => {
    const limit = 4294967200, samples = [limit - 1, limit, 0xffffffff, 0, 42949672];
    const rng = new SeededRandom(1); let draws = 0;
    rng.next = () => { ok(draws < samples.length); return samples[draws++]; };
    equal(rng.range(100), 99); equal(draws, 1);
    equal(rng.range(100), 0); equal(draws, 4);
    equal(rng.range(100), 1); equal(draws, 5);
});
test("Fixed range sequences consume the same raw draws as the previous rejection policy", () => {
    const current = new SeededRandom(29), reference = new SeededRandom(29);
    for (let i = 0; i < 1000; i++) {
        const n = [2, 7, 100, 0x80000001, 0xffffffff][i % 5];
        const limit = Math.floor(0x100000000 / n) * n;
        let value: number; do { value = reference.next(); } while (value >= limit);
        const sampled = current.range(n); ok(sampled >= 0 && sampled < n); equal(current.state, reference.state);
    }
});
console.log(`${passed} seeded random tests passed`);
