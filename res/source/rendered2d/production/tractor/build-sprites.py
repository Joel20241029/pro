"""Prepare the registered frontal sprite and displacement-driven tire tread phases."""
from pathlib import Path
import json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
LZ = Image.Resampling.LANCZOS
SIZE = 384
FOOT = (192, 344)
FRAMES = 6
for output in ("frames", "layers"):
    (ROOT / output).mkdir(exist_ok=True)
raw = Image.open(ROOT / "source/front-master.png").convert("RGBA")
assert raw.size == (1254, 1254)
rgba = np.asarray(raw, dtype=np.float32).copy()
excess = rgba[:, :, 1] - np.maximum(rgba[:, :, 0], rgba[:, :, 2])
key = np.clip((104 - excess) / 76, 0, 1)
rgba[:, :, 1] = np.where(key == 1, rgba[:, :, 1],
    np.clip((rgba[:, :, 1] - 250 * (1 - key)) / np.maximum(key, .03), 0, 255))
rgba[:, :, 3] *= key
rgba[rgba[:, :, 3] == 0, :3] = 0
body = Image.fromarray(rgba.astype("uint8"))
bounds = body.getchannel("A").point(lambda value: 255 if value >= 12 else 0).getbbox()
scale = 316 / (bounds[3] - bounds[1])

def registered(image):
    crop = image.crop(bounds)
    size = tuple(round(n * scale) for n in crop.size)
    image = Image.new("RGBA", (SIZE, SIZE))
    image.alpha_composite(crop.resize(size, LZ), (FOOT[0] - size[0] // 2, FOOT[1] - size[1]))
    return image

# Stay inside the original painted rubber and behind the axle, lights and front fenders.
rear_left = [(220,698),(250,687),(288,704),(321,721),(342,753),(355,795),(357,833),(349,870),
    (327,891),(297,902),(274,932),(268,988),(269,1085),(253,1095),(228,1074),(214,1041),
    (202,1005),(199,965),(198,932),(198,895),(198,844),(203,807),(200,765),(207,727)]
rear_right = [(1245-x,y) for x,y in rear_left]
front_left = [(301,922),(323,910),(353,910),(386,916),(406,931),(415,957),(420,992),
    (421,1035),(421,1080),(419,1128),(416,1166),(403,1192),(379,1199),(321,1199),
    (299,1188),(287,1159),(284,1118),(284,1074),(285,1032),(287,994),(293,946)]
front_right = [(1249-x,y) for x,y in front_left]
wheel_profiles = {
    "rear-left": (rear_left, 282., 718., 100., 99., 41.),
    "rear-right": (rear_right, 963., 718., 100., 99., 41.),
    "front-left": (front_left, 353., 930., 75., 77., 34.),
    "front-right": (front_right, 896., 930., 75., 77., 34.),
}
yy,xx = np.indices((raw.height,raw.width), dtype=np.float32)

def wheel_layer(profile, frame, profile_name):
    points,cx,cy,radius,pitch,chevron = profile
    mask = Image.new("L", raw.size)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    m = np.asarray(mask.filter(ImageFilter.GaussianBlur(5.8)), dtype=np.float32)
    edge = np.abs((xx-cx)/radius)
    arc = ((yy-cy) + edge*chevron - frame*pitch/FRAMES)/pitch
    groove = arc % 1
    ridge = np.clip((groove-.21)*14,0,1) * np.clip((.64-groove)*13,0,1)
    upper_lip = np.exp(-((groove-.235)*29)**2)
    deep_cut = np.exp(-((groove-.068)*15)**2)
    curvature = np.maximum(0, 1-edge**1.64)
    bottom = np.clip((yy-cy)/max(1, max(y for _,y in points)-cy),0,1)
    dust = 2.6*np.sin(xx*.126+yy*.149) + 2*np.sin(xx*.058-yy*.103)
    tone = curvature*15 + ridge*37 + upper_lip*15 - deep_cut*9 - bottom*11 + dust
    out = np.empty((raw.height,raw.width,4),dtype=np.uint8)
    for j,(dark,scale) in enumerate(((52,1.17),(40,.95),(33,.76))):
        out[:,:,j] = np.clip(dark+tone*scale,0,255)
    out[:,:,3] = np.clip(m * .98 * key,0,255)
    out[out[:,:,3]==0,:3]=0
    plane = Image.fromarray(out)
    return plane

registered(body).save(ROOT/"layers"/"tractor-body.png")
ids=[]
for phase in range(FRAMES):
    frame = body.copy()
    for name,profile in wheel_profiles.items():
        overlay=wheel_layer(profile,phase,name)
        registered(overlay).save(ROOT/"layers"/f"{name}-{phase:02d}.png")
        frame.alpha_composite(overlay)
    identifier=f"enemy_tractor_drive_{phase:02d}"
    ids.append(identifier)
    registered(frame).save(ROOT/"frames"/(identifier+".png"),optimize=True)

(ROOT/"rig.json").write_text(json.dumps({
    "canvas": SIZE,"foot": FOOT,"frames": ids,"wheelCount": len(wheel_profiles),
    "phase": "positive_y_tread_by_world_distance",
    "rawWheelMasks": {k: data[0] for k,data in wheel_profiles.items()}
}, indent=2)+"\n")

proof=Image.new("RGBA", (260,260), "#323844")
demo=[]
for identifier in ids:
    frame=proof.copy()
    frame.alpha_composite(Image.open(ROOT/"frames"/(identifier+".png")).resize((240,240),LZ),(10,8))
    demo.append(frame.convert("RGB"))
demo[0].save(ROOT.parent/"突突老田-轮胎循环.gif",save_all=True,append_images=demo[1:],
             duration=[150]*FRAMES,loop=0,optimize=True)
