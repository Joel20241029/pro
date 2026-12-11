import array
import math
import random
import sys
import wave
from pathlib import Path

rate = 44100
bpm = 104
beat = 60 / bpm
beat_count = 8
frame_count = round(beat_count * beat * rate)
rng = random.Random(521104)
mix = [0.0] * frame_count

# Pairs of bamboo plates have short, inharmonic resonances.
large_plate = [
    (505, 0.31, 0.031), (889, 0.51, 0.047), (1486, 0.25, 0.028),
    (2229, 0.19, 0.018), (3271, 0.14, 0.012), (4903, 0.09, 0.008)
]
small_plate = [
    (954, 0.22, 0.021), (1588, 0.47, 0.028), (2519, 0.30, 0.019),
    (3727, 0.21, 0.011), (5059, 0.12, 0.008), (6721, 0.07, 0.005)
]

def strike(position, strength, large):
    lead = 0.015
    start = round((lead + position * beat) * rate)
    duration = 0.165 if large else 0.11
    count = round(duration * rate)
    pitch_shift = rng.uniform(0.96, 1.04)
    modes = large_plate if large else small_plate
    sound = [0.0] * count
    for frequency, level, decay in modes:
        step = math.tau * frequency * pitch_shift * rng.uniform(0.98, 1.02) / rate
        damping = math.exp(-1 / (decay * rate))
        phase = rng.uniform(-0.7, 0.7)
        envelope = level * rng.uniform(0.86, 1.14)
        for frame in range(count):
            sound[frame] += math.sin(phase + step * frame) * envelope
            envelope *= damping

    previous = 0.0
    noise_level = 0.32 if large else 0.52
    secondary_contact = round(rng.uniform(0.003, 0.006) * rate)
    for frame in range(count):
        time = frame / rate
        noise = rng.uniform(-1, 1)
        edge = 0.74 * noise - 0.45 * previous
        previous = noise
        sound[frame] += edge * noise_level * math.exp(-time / 0.0043)
        if frame >= secondary_contact:
            sound[frame] += 0.19 * sound[frame - secondary_contact] * math.exp(
                -(frame - secondary_contact) / (0.019 * rate)
            )
        attack = min(1.0, time / 0.00055)
        release = min(1.0, (duration - time) / 0.020)
        sound[frame] *= attack * release * strength

    reflections = [(0, 1.0), (round(rate * 0.0163), 0.065), (round(rate * 0.0319), 0.034)]
    for offset, gain in reflections:
        for frame, value in enumerate(sound):
            mix[(start + offset + frame) % frame_count] += value * gain

# Firm large-board downbeats with lighter jingles and a small roll in the reply.
for position, velocity in [(0, 1.00), (1.49, 0.64), (2.02, 0.86), (4, 0.96),
                           (5.51, 0.68), (6.01, 0.85), (7.03, 0.52)]:
    strike(position, velocity, large=True)

for position, velocity in [(0.51, 0.51), (0.76, 0.35), (1.03, 0.64), (1.76, 0.33),
                           (2.51, 0.55), (2.77, 0.33), (3.05, 0.61), (3.51, 0.42),
                           (4.52, 0.48), (4.77, 0.32), (5.03, 0.62), (5.77, 0.36),
                           (6.48, 0.45), (6.65, 0.34), (6.82, 0.52), (7.48, 0.37)]:
    strike(position, velocity, large=False)

peak = max(abs(value) for value in mix)
scale = 32767 * 0.69 / peak
pcm = array.array('h', (round(value * scale) for value in mix))
assert pcm[0] == pcm[-1] == 0
with wave.open(str(Path(sys.argv[1])), 'wb') as output:
    output.setnchannels(1)
    output.setsampwidth(2)
    output.setframerate(rate)
    output.writeframes(pcm.tobytes())
print(f'{frame_count / rate:.3f} s at {bpm} BPM, {frame_count} samples')
