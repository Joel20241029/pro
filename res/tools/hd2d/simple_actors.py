"""Extract the two static figures shared by the population icon and launcher."""
from PIL import Image


def grid_edges(projection, cells, label):
    projection = list(projection)
    length = len(projection)
    edges = [0]
    for i in range(1, cells):
        expected = length * i / cells
        radius = max(4, round(length / cells * .27))
        cuts = [p for p in range(round(expected) - radius, round(expected) + radius)
                if p > edges[-1] + radius and max(projection[p-2:p+3]) == 0]
        if not cuts:
            raise ValueError(f"No transparent gutter near {label} divider {i} ({expected:.0f})")
        edges.append(min(cuts, key=lambda p: abs(p - expected)))
    return [*edges, length]


class SimpleActors:
    def __init__(self, masters, chroma):
        self.masters = masters / "simple"
        self.chroma = chroma
        self.poses = {}
        self.load("regular-idle", 4, 4, ("blue-down/idle", None, "red-down/idle", None, *([None] * 12)))

    def load(self, board, columns, rows, names):
        path = self.masters / f"{board}.png"
        with Image.open(path) as original:
            image = self.chroma(original)
        alpha = image.getchannel("A").point(lambda value: 255 if value >= 72 else 0)
        w, h = image.size
        yy = grid_edges(alpha.getprojection()[1], rows, board)
        for row, (top, bottom) in enumerate(zip(yy, yy[1:])):
            xx = grid_edges(alpha.crop((0, top, w, bottom)).getprojection()[0], columns, f"{board}, row {row + 1}")
            for col, (left, right) in enumerate(zip(xx, xx[1:])):
                key = names[row * columns + col]
                if key is None:
                    continue
                bounds = (left, top, right, bottom)
                cut = image.crop(bounds)
                bbox = alpha.crop(bounds).getbbox()
                if not bbox or bbox[0] < 2 or bbox[1] < 2 or bbox[2] > cut.width - 2 or bbox[3] > cut.height - 2:
                    raise ValueError(f"Incomplete drawing at {board} {row + 1}:{col + 1}, {bbox}")
                cut.putalpha(cut.getchannel("A").point(lambda value: 0 if value < 72 else value))
                self.poses[key] = (cut.crop(bbox), path)
