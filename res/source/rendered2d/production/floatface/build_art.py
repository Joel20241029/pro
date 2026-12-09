"""Slice, register, pack and preview the 歪门脸 external art assets."""
from __future__ import annotations
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent
SRC, OUT, WORK = ROOT / "source", ROOT / "frames", ROOT / "work"
LZ = Image.Resampling.LANCZOS
OUT.mkdir(exist_ok=True)
WORK.mkdir(exist_ok=True)
FACE_SIZE, FACE_PIVOT = (384, 384), (192, 350)
FX_SIZE, FX_PIVOT = (352, 306), (176, 245)
FACE_POSES = ("rest", "target", "windup", "release", "recoil", "settle")
records = {}

def frame(name, image, anchor):
    assert image.mode == "RGBA" and image.getchannel("A").getbbox(), name
    assert image.getchannel("A").getextrema()[0] == 0, name
    image.save(OUT / (name + ".png"), optimize=True)
    records[name] = {"file": "frames/" + name + ".png", "size": image.size, "anchorPx": anchor}
    return name

def chroma(raw):
    src = np.asarray(raw.convert("RGBA"), dtype=np.float32)
    excess = src[:, :, 1] - np.maximum(src[:, :, 0], src[:, :, 2])
    low, high = 29, 103
    a = np.clip((high - excess) / (high - low), 0, 1)
    old_a = src[:, :, 3] / 255
    green = src[:, :, 1]
    green = np.where(a < 1, (green - 250 * (1 - a)) / np.maximum(a, .03), green)
    src[:, :, 1] = np.clip(green, 0, 255)
    src[:, :, 3] = 255 * a * old_a
    src[src[:, :, 3] == 0, :3] = 0
    return Image.fromarray(src.astype("uint8"))

def box(im, threshold=16):
    return im.getchannel("A").point(lambda i: 255 if i >= threshold else 0).getbbox()

def slot(im, col, row, columns, rows):
    w, h = im.size
    return im.crop((round(w * col / columns), round(h * row / rows),
                    round(w * (col + 1) / columns), round(h * (row + 1) / rows)))

def on_canvas(content, size, anchor, scale, fx_anchor=None):
    canvas = Image.new("RGBA", size)
    sprite = content.resize(tuple(max(1, round(n * scale)) for n in content.size), LZ)
    source_anchor = fx_anchor or (content.width / 2, content.height)
    loc = tuple(round(to - point * scale) for to, point in zip(anchor, source_anchor))
    canvas.alpha_composite(sprite, loc)
    return canvas

raw = chroma(Image.open(SRC / "boss-front-grid.png"))
parts = []
for i in range(6):
    piece = slot(raw, i % 3, i // 3, 3, 2)
    crop = box(piece)
    assert crop and crop[0] > 1 and crop[1] > 1 and crop[2] < piece.width - 1 and crop[3] < piece.height - 1, (i, crop, piece.size)
    parts.append(piece.crop(crop))
scale = min(331 / max(im.width for im in parts), 300 / max(im.height for im in parts))
cast = []
for pose, piece in zip(FACE_POSES, parts):
    name = "floatface_cast_" + pose
    cast.append(frame(name, on_canvas(piece, FACE_SIZE, FACE_PIVOT, scale), FACE_PIVOT))
idle = []
for i, offset in enumerate((0, -9, -15, -15, -9, 0)):
    rate = (1, .995, .994, 1, 1.001, 1.002)[i]
    name = f"floatface_hover_{i:02}"
    idle.append(frame(name, on_canvas(parts[0], FACE_SIZE, (192, 350 + offset), scale * rate), FACE_PIVOT))

effects = Image.open(SRC / "teleport-grid.png").convert("RGBA")
teleport = {}
for row, (action, ground) in enumerate((("vanish", (317, 318, 322, 322)), ("arrive", (753, 755, 755, 754)))):
    teleport[action] = []
    for col, axis_y in enumerate(ground):
        piece = slot(effects, col, row, 4, 2)
        # Remove isolated almost transparent noise but keep the transparent feathered edges.
        piece.putalpha(piece.getchannel("A").point(lambda v: max(0, round((v - 9) * 255 / 246))))
        crop = box(piece, 3)
        assert crop, (row, col)
        sprite = piece.crop(crop)
        axis_x = piece.width * .5 - crop[0]
        axis_y -= round(row * effects.height / 2) + crop[1]
        name = f"floatface_{action}_{col:02}"
        teleport[action].append(frame(name, on_canvas(sprite, FX_SIZE, FX_PIVOT, .72, (axis_x, axis_y)), FX_PIVOT))

def drawing(size):
    return Image.new("RGBA", size)

# The mark is separate from either portal so the active unit stays identifiable at every stage.
mark = drawing((136, 136))
shape = [(68, 30), (94, 67), (68, 105), (42, 67), (68, 30)]
pen = ImageDraw.Draw(mark)
pen.line(shape, fill=(30, 193, 175, 195), width=16, joint="curve")
soft = mark.filter(ImageFilter.GaussianBlur(8))
pen.line(shape, fill=(6, 80, 74, 250), width=12, joint="curve")
pen.line(shape, fill=(128, 249, 220, 255), width=8, joint="curve")
pen.line(shape, fill=(228, 255, 235, 255), width=3, joint="curve")
soft.alpha_composite(mark)
frame("floatface_target_mark", soft, (68, 105))
shadow = drawing((176, 80))
ImageDraw.Draw(shadow).ellipse((26, 29, 150, 51), fill=(44, 32, 37, 149))
frame("floatface_shadow", shadow.filter(ImageFilter.GaussianBlur(7)), (88, 40))

# Footprints are preserved in each sprite; trim only for the packed atlas.
atlas_width = 2048
atlas = drawing((atlas_width, atlas_width))
x = y = 2
row_height = 0
atlas_frames = {}
for name, entry in records.items():
    image = Image.open(ROOT / entry["file"])
    bounds = image.getchannel("A").getbbox()
    cropped = image.crop(bounds)
    if x + cropped.width + 2 >= atlas_width:
        x, y, row_height = 2, y + row_height + 4, 0
    assert y + cropped.height + 2 < atlas.height
    atlas.alpha_composite(cropped, (x, y))
    atlas_frames[name] = {
        "frame": {"x": x, "y": y, "w": cropped.width, "h": cropped.height},
        "rotated": False, "trimmed": True,
        "spriteSourceSize": dict(zip(("x", "y", "w", "h"), (*bounds[:2], *cropped.size))),
        "sourceSize": dict(zip(("w", "h"), image.size)),
        "pivot": {"x": entry["anchorPx"][0] / image.width, "y": entry["anchorPx"][1] / image.height},
    }
    x += cropped.width + 4
    row_height = max(row_height, cropped.height)
atlas_height = 1 << (y + row_height + 2 - 1).bit_length()
atlas = atlas.crop((0, 0, atlas_width, atlas_height))
atlas.save(ROOT / "floatface-atlas.png", optimize=True)
(ROOT / "floatface-atlas.json").write_text(json.dumps({
    "frames": atlas_frames,
    "meta": {"image": "floatface-atlas.png", "format": "RGBA8888", "size": {"w": atlas.width, "h": atlas.height}, "scale": "1"},
}, indent=2) + "\n")
(ROOT / "animation.json").write_text(json.dumps({
    "name": "歪门脸",
    "facing": "front",
    "animations": {
        "hover": {"frames": idle, "frameMs": [150] * 6, "loop": True},
        "cast": {"frames": cast, "frameMs": [100, 330, 160, 100, 110, 140], "loop": False, "releaseFrame": 3},
        "vanish": {"frames": teleport["vanish"], "frameMs": [100, 125, 120, 75], "loop": False},
        "arrive": {"frames": teleport["arrive"], "frameMs": [90, 110, 195, 175], "loop": False},
    },
    "sprites": records,
}, ensure_ascii=False, indent=2) + "\n")

font = ImageFont.truetype("/System/Library/Fonts/Hiragino Sans GB.ttc", 22)
board = Image.new("RGBA", (1076, 667), "#262c36")
draw = ImageDraw.Draw(board)
draw.text((24, 12), "歪门脸 · 正面施法帧", font=font, fill="#f0e6d8")
for i, (name, label) in enumerate(zip(cast, ("待机","点名","蓄力","出手","收招","回稳"))):
    x, y = 23 + i * 175, 53
    draw.rounded_rectangle((x, y, x + 158, y + 199), radius=13, fill="#3b414c")
    board.alpha_composite(Image.open(OUT / (name + ".png")).resize((151, 151), LZ), (x + 4, y + 10))
    draw.text((x + 54, y + 166), label, font=font, fill="#f0e6d8")
for row, (action, label) in enumerate((("vanish", "消失 · 向内收"), ("arrive", "出现 · 向外散"))):
    y = 278 + row * 175
    draw.text((23, y), label, font=font, fill="#98f2e4")
    for col, name in enumerate(teleport[action]):
        x = 173 + col * 220
        draw.rounded_rectangle((x, y, x + 200, y + 155), radius=13, fill="#343e47")
        image = Image.open(OUT / (name + ".png"))
        image.thumbnail((173, 142), LZ)
        board.alpha_composite(image, (x + 13, y + 5))
board.convert("RGB").save(ROOT / "歪门脸-动作与特效帧.png", optimize=True)
print(f"{len(records)} sprites, {atlas.size} atlas")
