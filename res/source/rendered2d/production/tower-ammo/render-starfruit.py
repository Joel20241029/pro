"""从已确认的绘制参数生成杨桃弹整果、切面和厚边母图。"""

from math import cos, pi, sin, tau
from pathlib import Path
from PIL import Image, ImageDraw

SS = 4
LANCZOS = Image.Resampling.LANCZOS

def ellipse(d, x, y, rx, ry, fill=None, outline=None, width=1):
    d.ellipse((x-rx, y-ry, x+rx, y+ry), fill=fill, outline=outline, width=width)

def cubic(start, segments, steps=16):
    pts = [start]
    for b, c, e in segments:
        a = pts[-1]
        for i in range(1, steps+1):
            t = i/steps
            u = 1-t
            pts.append(tuple(u**3*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t**3*e[k] for k in (0,1)))
    return pts

def quad(start, corner, end, t):
    return tuple((1-t)**2*start[k]+2*(1-t)*t*corner[k]+t*t*end[k] for k in (0,1))

def round_poly(points, rounding=.19):
    out = []
    for i, p in enumerate(points):
        a, b = points[i-1], points[(i+1) % len(points)]
        start = tuple(p[j]+(a[j]-p[j])*rounding for j in (0,1))
        end = tuple(p[j]+(b[j]-p[j])*rounding for j in (0,1))
        out.extend(quad(start,p,end,j/10) for j in range(11))
    return out

def sample_image(size):
    return Image.new('RGBA', (size[0]*SS, size[1]*SS))

def scaled(pts):
    return [(round(x*SS),round(y*SS)) for x,y in pts]

def shape(d, start, segments, fill, edge=None, weight=2):
    ps = scaled(cubic(start,segments))
    if fill: d.polygon(ps,fill=fill)
    if edge: d.line(ps,fill=edge,width=round(weight*SS),joint='curve')

def finish(im):
    return im.resize((im.width//SS,im.height//SS),LANCZOS)

def yellow_fruit():
    im = sample_image((150,98)); d = ImageDraw.Draw(im)
    start = (20,52)
    outline = [
        ((13,45),(25,35),(33,29)), ((43,23),(52,20),(59,21)),
        ((81,13),(113,23),(124,29)), ((131,33),(137,40),(139,45)),
        ((145,51),(137,59),(131,64)), ((128,72),(113,80),(92,80)),
        ((70,89),(52,82),(35,79)), ((23,75),(14,63),(20,52)),
    ]
    shape(d,start,outline,'#e9a03b')
    shape(d,(19,58),[
        ((43,70),(89,69),(131,56)),((133,66),(124,73),(112,76)),
        ((82,88),(45,86),(27,75)),((23,70),(19,64),(19,58)),
    ],'#be782c')
    shape(d,(28,44),[
        ((41,26),(70,21),(88,23)),((111,23),(128,32),(135,42)),
        ((111,34),(95,33),(74,33)),((58,32),(34,40),(28,44)),
    ],'#fbd76a')
    shape(d,(21,52),[
        ((51,36),(98,36),(136,45)),((129,51),(122,51),(110,54)),
        ((76,47),(41,49),(22,56)),((20,55),(20,54),(21,52)),
    ],'#f9ca52')
    shape(d,(22,56),[
        ((55,47),(99,50),(134,48)),((132,58),(127,61),(115,63)),
        ((82,70),(45,63),(22,60)),((22,59),(21,58),(22,56)),
    ],'#eaaa3d')
    shape(d,(24,67),[
        ((53,71),(90,73),(119,65)),((116,72),(103,77),(92,78)),
        ((65,82),(36,78),(24,70)),((23,69),(23,68),(24,67)),
    ],'#d59b47')
    shape(d,(30,38),[
        ((47,27),(71,24),(88,25)),((106,24),(119,28),(128,33)),
    ],None,'#7c9137',2.5)
    shape(d,(22,52),[
        ((51,39),(91,38),(133,44)),
    ],None,'#8d8e33',3.1)
    shape(d,(23,67),[
        ((53,71),(86,73),(123,64)),
    ],None,'#898539',3.2)
    shape(d,(35,38),[
        ((45,33),(53,30),(60,30)), ((67,30),(70,31),(72,32)),
    ],None,'#fff3a4',3.2)
    shape(d,(38,49),[
        ((48,47),(58,46),(63,46)),
    ],None,'#fff2a1',2.3)
    shape(d,start,outline,None,'#604126',3.4)
    shape(d,(22,55),[
        ((16,53),(10,45),(9,45)),((5,43),(5,48),(8,53)),((11,59),(17,59),(22,55)),
    ],'#8a883d','#5b512a',2.35)
    done=finish(im)
    return done.crop(done.getchannel('A').getbbox())

def star_outline(out=57, inner=32, center=64):
    pts=[(center+(out if i%2==0 else inner)*cos(-pi/2+i*tau/10),
          center+(out if i%2==0 else inner)*sin(-pi/2+i*tau/10)) for i in range(10)]
    return round_poly(pts,.23)

def wheel_art():
    face=sample_image((128,128)); base=sample_image((128,128)); d=ImageDraw.Draw(face)
    outline=star_outline()
    d.polygon(scaled(outline),fill='#94a64e')
    d.polygon(scaled(star_outline(52,29.8)),fill='#d5d266')
    d.polygon(scaled(star_outline(47.5,27.1)),fill='#ffd973')
    d.polygon(scaled(star_outline(41.3,25.6)),fill='#f9be49')
    d.polygon(scaled(star_outline(32,23)),fill='#fbd267')
    ellipse(d,64*SS,64*SS,14*SS,13*SS,fill='#ffda7e')
    for i in range(5):
        a=-pi/2+i*tau/5
        ux,uy=cos(a),sin(a)
        px,py=-uy,ux
        streak=[(64+ux*11+px*1.7,64+uy*11+py*1.7),
                (64+ux*35+px*3.3,64+uy*35+py*3.3),
                (64+ux*42,64+uy*42),
                (64+ux*30-px*2.8,64+uy*30-py*2.8)]
        d.polygon(scaled(streak),fill='#ffeb96')
        sx,sy=64+ux*8.2,64+uy*8.2
        d.ellipse((round((sx-1.5)*SS),round((sy-2.1)*SS),round((sx+1.5)*SS),round((sy+2.1)*SS)),fill='#937050')
    d.line(scaled(outline+[outline[0]]),fill='#5c532d',width=round(3.2*SS),joint='curve')
    shadow=ImageDraw.Draw(base)
    shadow.polygon(scaled(outline),fill='#826634',outline='#4e4028',width=round(3.3*SS))
    shadow.polygon(scaled(star_outline(54,30)),fill='#c88e40')
    return finish(face),finish(base)

if __name__ == "__main__":
    output = Path(__file__).parent
    fruit = yellow_fruit()
    fruit.thumbnail((116, 116), LANCZOS)
    canvas = Image.new("RGBA", (128, 128))
    canvas.alpha_composite(fruit, ((128 - fruit.width) // 2, (128 - fruit.height) // 2))
    canvas.save(output / "fx_tower_starfruit.png")
    face, rind = wheel_art()
    face.save(output / "fx_starfruit_wheel.png")
    rind.save(output / "fx_starfruit_wheel_rind.png")
