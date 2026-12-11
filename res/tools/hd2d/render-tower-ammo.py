"""Redraw the approved tower ammo impacts and slow mark on transparent production canvases."""
from math import cos, pi, sin
from pathlib import Path
from PIL import Image, ImageColor, ImageDraw

ASSETS = Path(__file__).resolve().parents[2] / 'source/rendered2d/production/tower-ammo'
IMPACT_SIZE = 320  # Existing impact canvas, centered on the battle contact point.
MARK_SIZE = 96  # Full canvas sampled at the existing size of an overhead status mark.
SAMPLE = 3  # Supersampling for curved edges at mobile sprite sizes.


class Cel:
    def __init__(self, size):
        self.size = size
        self.image = Image.new('RGBA', (size*SAMPLE, size*SAMPLE))
        self.draw = ImageDraw.Draw(self.image)

    def points(self, pairs):
        return [(round(x*SAMPLE), round(y*SAMPLE)) for x, y in pairs]

    def polygon(self, points, fill, edge=None, width=1):
        self.draw.polygon(self.points(points), fill=fill, outline=edge, width=round(width*SAMPLE))

    def stroke(self, points, color, width):
        self.draw.line(self.points(points), fill=color, width=round(width*SAMPLE), joint='curve')

    def oval(self, x, y, rx, ry, fill, edge=None, width=1):
        self.draw.ellipse(self.points(((x-rx,y-ry),(x+rx,y+ry))),fill=fill,outline=edge,width=round(width*SAMPLE))

    def curve(self, start, segments):
        points = [start]
        for b, c, end in segments:
            a = points[-1]
            for step in range(1, 17):
                t = step / 16
                u = 1 - t
                points.append(tuple(u**3*a[i] + 3*u*u*t*b[i] + 3*u*t*t*c[i] + t**3*end[i] for i in range(2)))
        return points

    def save(self, filename):
        self.image.resize((self.size,self.size),Image.Resampling.LANCZOS).save(ASSETS / filename)


def color(rgb, alpha):
    return (*ImageColor.getrgb(rgb),round(255*alpha))


def cherry(cel, progress):
    center = IMPACT_SIZE / 2
    if progress < .6:
        streak = [(0,-13),(8,-4),(24,0),(8,4),(2,12),(-3,4),(-11,2),(-3,-2)]
        cel.polygon([(center+x,center+y) for x,y in streak],color('#fff0b1',1-progress/.6))
    fade = 1-.84*progress
    for dx,dy in ((25,-17),(32,10),(41,-1)):
        x = center + dx*(.45+progress)
        y = center + dy*(.35+progress)+6*progress**2
        cel.oval(x,y,4-2*progress,3-1.5*progress,color('#ec5965',fade),color('#8d303d',fade),1.2)


def walnut(cel, progress):
    center = IMPACT_SIZE / 2
    travel = 1-(1-progress)**2
    fade = 1-.87*progress**1.5
    for index in range(8):
        a = index*pi/4+.22
        dust = 12+40*travel
        cel.oval(center+cos(a)*dust,center+sin(a)*dust*.44,9+8*travel,3+4*travel,
                 color('#d79d58',.60*(1-progress)))
    for index in range(7):
        angle = index*2*pi/7+.42
        distance = (17+(62+5*(index%3))*travel)
        x = center+cos(angle)*distance
        y = center+sin(angle)*distance*.58-27*sin(pi*progress)
        spin = angle+.55*travel
        length = (9+index%3*2)*(1-.30*progress)
        shape = ((-1,-.20),(-.50,-.61),(.37,-.55),(1.08,.16),(.40,.34),(-.40,.10))
        points = [(x+length*(a*cos(spin)-b*sin(spin)),y+length*(a*sin(spin)+b*cos(spin))) for a,b in shape]
        cel.polygon(points,color('#bd773d',fade),color('#653a26',fade),1.6)
        cel.stroke(points[:4],color('#f6bc77',fade),1.45)


def okra(cel, progress):
    center = IMPACT_SIZE / 2
    travel = 1-(1-progress)**3
    fade = min(1,(1-progress)*2)
    gel = color('#9dc841',fade)
    edge = color('#4e7929',fade)
    gleam = color('#ebf99c',fade)
    rx, ry = 17+58*travel, 10+19*travel
    splash = []
    for index in range(20):
        angle = index*pi/10
        length = 1 if index%2 else .66
        splash.append((center+cos(angle)*rx*length,center+sin(angle)*ry*length))
    cel.polygon(splash,gel,edge,2)
    cel.stroke([(center-rx*.56,center),(center-rx*.24,center-ry*.32),
                (center+rx*.16,center-ry*.29),(center+rx*.39,center-ry*.07)],gleam,2.5)
    for index in range(7):
        angle = index*2*pi/7+.38
        x = center+cos(angle)*(27+(47+index%3*9)*travel)
        y = center+sin(angle)*(11+28*travel)-38*progress*(1-progress)
        cel.oval(x,y,6-3*progress,4-2*progress,gel,edge,1.4)
        cel.oval(x-1.2,y-1,1.4,1,gleam)


def slow_mark(cel):
    outline = cel.curve((48,8),[
        ((55,9),(58,23),(66,33)),((77,44),(85,53),(84,66)),
        ((83,80),(69,84),(48,84)),((25,84),(11,79),(11,64)),
        ((10,50),(20,42),(31,30)),((39,22),(41,8),(48,8)),
    ])
    cel.polygon(outline,'#a7ca50')
    shadow = cel.curve((15,62),[
        ((24,71),(40,75),(58,71)),((69,68),(76,64),(82,58)),
        ((89,85),(42,89),(25,79)),((17,76),(14,68),(15,62)),
    ])
    cel.polygon(shadow,'#619433')
    cel.stroke(outline,'#365023',5.7)
    cel.stroke(cel.curve((26,50), [((28,45),(32,41),(36,38))]),'#e2f494',6)
    chevron = [(33,54),(48,68),(64,54)]
    cel.stroke(chevron,'#527729',12.5)
    cel.stroke(chevron,'#f7ffd5',7.5)


if __name__ == '__main__':
    for artist, frames in ((cherry,5),(walnut,8),(okra,8)):
        for index in range(frames):
            canvas = Cel(IMPACT_SIZE)
            canvas_progress = index/frames
            artist(canvas, canvas_progress)
            canvas.save(f'fx_tower_{artist.__name__}_impact_{index+1}.png')
    mark = Cel(MARK_SIZE)
    slow_mark(mark)
    mark.save('fx_okra_slow_mark.png')
