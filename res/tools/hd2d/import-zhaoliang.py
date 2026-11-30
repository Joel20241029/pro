"""Register the full Zhao Liang cels from the reviewed cartoon masters."""
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PRODUCTION = ROOT / "source/rendered2d/production/zhaoliang"
SOURCE = PRODUCTION / "masters"
FRAMES = PRODUCTION / "frames"
RECIPE = ROOT / "source/asset_recipe.json"
# All directions use one height and ground anchor, with a chair-centered floor point.
CANVAS = (156, 160)
ANCHOR = (78, 148)
BODY_HEIGHT = 133


def cells(name, columns, rows):
    sheet = Image.open(SOURCE / name).convert("RGB")
    for row in range(rows):
        for col in range(columns):
            image = sheet.crop((round(col * sheet.width / columns), round(row * sheet.height / rows),
                                round((col + 1) * sheet.width / columns), round((row + 1) * sheet.height / rows)))
            rgb = np.asarray(image, dtype=np.int16)
            y, x = np.where((rgb.max(2) - rgb.min(2) > 24) | (rgb.max(2) < 210))
            assert min(x.min(), y.min(), image.width-1-x.max(), image.height-1-y.max()) > 2
            sprite = image.convert("RGBA")
            sprite.putalpha(Image.fromarray(np.clip((251 - rgb.min(2)) * 12, 0, 255).astype("uint8")))
            yield sprite.crop((x.min() - 2, y.min() - 2, x.max() + 3, y.max() + 3))


def emit(name, sprite, group="characters", pivot=ANCHOR):
    target = FRAMES / f"{name}.png"
    sprite.save(target)
    content_hash = sha256(target.read_bytes()).hexdigest()
    w, h = sprite.size
    rect = {"x": 0, "y": 0, "w": w, "h": h}
    folder = "characters" if group == "characters" else "ui/icons"
    return {
        "id": name, "label": name, "category": group, "categoryLabel": "X教授赵靓",
        "path": f"runtime/{folder}/{name}.png", "width": w, "height": h,
        "pivot": {"x": pivot[0], "y": pivot[1]}, "sourceSheet": target.relative_to(ROOT).as_posix(),
        "sourceRect": rect, "sourceCropWithinCell": rect, "nineSlice": None, "mapping": "zhaoliang",
        "animation": None, "fitPadding": 0, "resizeMode": "stretch", "sampling": "Lanczos",
        "runtime": True, "usage": "赵靓全身轮椅姿态和守夜准备肖像", "bundle": "base",
        "provenance": {"sourceHash": content_hash, "outputHash": content_hash, "fullCanvas": True}
    }


def normalized(cel, ratio):
    pose = cel.resize((round(cel.width * ratio), round(cel.height * ratio)), Image.Resampling.LANCZOS)
    solid = pose.getchannel("A").point(lambda a: 255 if a > 160 else 0).getbbox()
    canvas = Image.new("RGBA", CANVAS)
    canvas.alpha_composite(pose, (round(ANCHOR[0] - (solid[0] + solid[2]) / 2), ANCHOR[1] - solid[3]))
    return canvas


def main():
    FRAMES.mkdir(parents=True, exist_ok=True)
    entries = []
    ordinary = {"down": next(cells("front.png", 2, 2)), "up": next(cells("back.png", 1, 1))}
    for direction, cel in ordinary.items():
        entries.append(emit(f"hero_zhaoliang_{direction}_idle", normalized(cel, BODY_HEIGHT / cel.height)))
    for direction in ("left", "right"):
        rolls = list(cells(f"{direction}.png", 2, 2))
        ratio = BODY_HEIGHT / np.median([cel.height for cel in rolls])
        for i, cel in enumerate(rolls):
            entries.append(emit(f"hero_zhaoliang_{direction}_roll_0{i}", normalized(cel, ratio)))
    for i, cel in enumerate(cells("attack.png", 2, 2)):
        if i > 0:
            entries.append(emit(f"hero_zhaoliang_right_attack_0{i}", normalized(cel, ratio)))
    portrait = ordinary["down"]
    portrait.thumbnail((142, 180), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (142, 180))
    canvas.alpha_composite(portrait, ((142 - portrait.width) // 2, (180 - portrait.height) // 2))
    entries.append(emit("zhaoliang_portrait", canvas, "ui/icons", (0, 0)))
    recipe = json.loads(RECIPE.read_text())
    recipe["assets"] = [asset for asset in recipe["assets"] if asset.get("mapping") != "zhaoliang"] + entries
    RECIPE.write_text(json.dumps(recipe, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
