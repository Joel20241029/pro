"""Render the authored bitmap frames and baked UI seals for 1.0.34 with Pillow."""
import argparse
from math import cos, pi, sin
from pathlib import Path

from PIL import Image, ImageDraw

SCALE = 3
EXTENT = 80
CONTACT = (40, 40)


class Canvas:
    def __init__(self, width, height):
        self.size = (width, height)
        self.image = Image.new("RGBA", (width * SCALE, height * SCALE))
        self.ink = ImageDraw.Draw(self.image)

    @staticmethod
    def coords(values):
        return tuple(round(v * SCALE) for v in values)

    def ellipse(self, x, y, rx, ry, color, edge=None, weight=1):
        self.ink.ellipse(self.coords((x - rx, y - ry, x + rx, y + ry)), color, edge, round(weight * SCALE))

    def line(self, points, color, weight):
        self.ink.line([self.coords(xy) for xy in points], color, round(weight * SCALE), joint="curve")

    def polygon(self, points, color):
        self.ink.polygon([self.coords(xy) for xy in points], color)

    def pill(self, box, radius, color, edge=None, weight=1):
        self.ink.rounded_rectangle(self.coords(box), round(radius * SCALE), color, edge, round(weight * SCALE))

    def save(self, path):
        self.image.resize(self.size, Image.Resampling.LANCZOS).save(path, optimize=True)


def star(canvas, x, y, radius, angle, rays, color):
    angles = [angle + i * pi / rays for i in range(rays * 2)]
    canvas.polygon([(x + cos(a) * radius * (1 if i % 2 == 0 else .26),
                     y + sin(a) * radius * (1 if i % 2 == 0 else .26)) for i, a in enumerate(angles)], color)


def arrow(canvas, frame):
    x, y = CONTACT
    power = (230, 255, 205, 140, 72)[frame]
    radius = (13, 22, 26, 31, 35)[frame]
    for angle, scale in ((-.43, 1), (.47, .85), (-1.22, .62), (1.18, .65), (pi, .62)):
        length = radius * scale
        a = (x + cos(angle) * length, y + sin(angle) * length)
        b = (x + cos(angle) * (length - 8), y + sin(angle) * (length - 8))
        canvas.line((a, b), (242, 146, 42, power), 2.5)
        if frame < 3:
            canvas.ellipse(*b, 1.6, 1.6, (255, 227, 117, power))
    if frame < 4:
        star(canvas, x, y, (12, 18, 13, 7)[frame], .2, 5, (250, 163, 54, power))
        star(canvas, x, y, (9, 14, 10, 5)[frame], .2, 5, (255, 240, 178, power))
        canvas.ellipse(x, y, 2.5, 2.5, (255, 253, 218, power))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    for frame in range(5):
        canvas = Canvas(EXTENT, EXTENT)
        arrow(canvas, frame)
        canvas.save(args.output / f"fx_impact_arrow_{frame + 1}.png")


if __name__ == "__main__":
    main()
