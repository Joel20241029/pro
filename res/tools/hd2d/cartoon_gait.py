"""Articulate limbs from the same drawing, so faces and equipment stay consistent throughout a walk."""
from dataclasses import dataclass
import math

from PIL import Image, ImageChops, ImageDraw


@dataclass(frozen=True)
class Limb:
    joint: tuple[float, float]
    outline: tuple[tuple[float, float], ...]
    side: int


def footfall(phase, stance):
    """One stride. The supporting foot rolls back, then the free foot clears the ground."""
    t = phase % 1
    if t < stance:
        return 1 - 2 * t / stance, 0
    swing = (t - stance) / (1 - stance)
    return -1 + 2 * (swing * swing * (3 - 2 * swing)), math.sin(swing * math.pi)


def make_limb(image, limb):
    part = image.copy()
    mask = Image.new("L", image.size)
    ImageDraw.Draw(mask).polygon(limb.outline, fill=255)
    part.putalpha(ImageChops.multiply(image.getchannel("A"), mask))
    return part, mask


def bend(part, joint, angle, stretch=1):
    """Rotate and extend from the shoulder or hip, keeping the joint fixed on the body."""
    x, y = joint
    angle = math.radians(angle)
    cosine, sine = math.cos(angle), math.sin(angle)
    a, b, d, e = cosine, sine, -sine / stretch, cosine / stretch
    return part.transform(part.size, Image.Transform.AFFINE, (a, b, x-a*x-b*y, d, e, y-d*x-e*y), Image.Resampling.BICUBIC)


def separated(image, limbs):
    model = []
    torso = image.copy()
    remaining = image.getchannel("A")
    for limb in limbs:
        part, mask = make_limb(image, limb)
        # Keep a small overlap at the joint. Rotating the cutout must never open a gap in the sleeve or waist.
        x, y = limb.joint
        join = image.height * .027
        ImageDraw.Draw(mask).ellipse((x-join, y-join, x+join, y+join), fill=0)
        remaining = ImageChops.subtract(remaining, mask)
        model.append((part, limb))
    torso.putalpha(remaining)
    return torso, model


def pad(image, margin):
    canvas = Image.new("RGBA", (image.width + 2*margin, image.height + 2*margin))
    canvas.alpha_composite(image, (margin, margin))
    return canvas


def articulated_foot(part, joint, angle, neutral_sole, ahead, lift, height):
    """Move only the leg. Limit toe travel in projection while the attached torso stays put."""
    turned = bend(part, joint, angle)
    visible = turned.getchannel("A").point(lambda a: 255 if a >= 128 else 0).getbbox()
    if visible is None or visible[3] <= joint[1] + 1:
        return turned
    # A passing foot lifts smoothly; the active support stays in a narrow ground band shared with the contact shadow.
    target = neutral_sole + height * (.011 * ahead - .050 * lift)
    length = visible[3] - joint[1]
    return bend(turned, joint, 0, max(.56, min(1.20, (target - joint[1]) / length)))


def villager(image, direction, phase):
    """Left hip and right shoulder share a phase, as do right hip and left shoulder."""
    w, h = image.size
    profile = direction in ("left", "right")
    screen = -1 if direction == "left" else 1
    body = lambda x, y: (x*w, y*h)
    limb = lambda x, y, points, side: Limb(body(x, y), tuple(body(px, py) for px, py in points), side)
    if profile:
        # At this camera angle the far limbs are partly hidden by the tunic.
        legs = [limb(.50,.84, ((0,.91),(.38,.88),(.61,.87),(1,.91),(1,1.0),(0,1.0)), 1)]
        # Profile hands are on the visible side. Keep the shirt cuff tied to the arm.
        if direction == "left":
            arms = [limb(.57,.654, ((.51,.65),(.62,.65),(.71,.76),(.74,.86),(.53,.89),(.44,.80)), 1)]
        else:
            arms = [limb(.43,.654, ((.49,.65),(.38,.65),(.29,.76),(.26,.86),(.47,.89),(.56,.80)), 1)]
    else:
        legs = [
            limb(.39,.84, ((.21,.89),(.42,.86),(.50,.88),(.50,1),(.15,1)), -1),
            limb(.61,.84, ((.79,.89),(.58,.86),(.50,.88),(.50,1),(.85,1)), 1),
        ]
        arms = [
            limb(.32,.65, ((.29,.62),(.37,.68),(.34,.83),(.19,.89),(0,.81),(.11,.68)), -1),
            limb(.68,.65, ((.71,.62),(.63,.68),(.66,.83),(.81,.89),(1,.81),(.89,.68)), 1),
        ]
    torso, parts = separated(image, [*legs, *arms])
    margin = round(h*.10)
    torso = pad(torso, margin)
    draw_order = []
    for i, (part, ref) in enumerate(parts):
        arm = i >= len(legs)
        for side in ((-1, 1) if profile else (ref.side,)):
            limb_phase = phase + (.5 if (side > 0) != arm else 0)
            ahead, lift = footfall(limb_phase, .64)
            if profile:
                strength = 17 if arm else 19
                angle = -screen * ahead * strength
            elif arm:
                angle = ref.side * ahead * 7
            else:
                angle = -ref.side * ahead * 4
            depth = -1 if direction == "up" and not profile else 1
            joint = (ref.joint[0]+margin, ref.joint[1]+margin)
            padded = pad(part, margin)
            moved = (bend(padded, joint, angle, 1 + depth * ahead * .095) if arm else
                     articulated_foot(padded, joint, angle, part.getbbox()[3]+margin, depth*ahead, lift, h))
            if profile and side < 0:
                moved.putalpha(moved.getchannel("A").point(lambda a: round(a*.94)))
            draw_order.append((moved, 0 if profile and side < 0 else 2 if arm else 1))
    frame = Image.new("RGBA", torso.size)
    for part, order in draw_order:
        if order < 2:
            frame.alpha_composite(part)
    frame.alpha_composite(torso)
    for part, order in draw_order:
        if order == 2:
            frame.alpha_composite(part)
    return frame
