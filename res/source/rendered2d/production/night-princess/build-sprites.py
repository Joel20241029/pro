from pathlib import Path
from math import cos, sin, pi
from PIL import Image, ImageDraw, ImageFilter
import json
import numpy as np

ROOT = Path(__file__).parent
R = Image.Resampling.LANCZOS
CANVAS = 192
PIVOT = (96, 172)
HEIGHT = 158
SOURCE = ROOT/'source'
SPRITES = ROOT/'sprites'
EFFECTS = ROOT/'effects'
SPRITES.mkdir(exist_ok=True)
EFFECTS.mkdir(exist_ok=True)

def connected(raw):
    cell = raw.convert('RGBA')
    alpha = cell.getchannel('A')
    mask = alpha.point(lambda v:255 if v>=92 else 0)
    origin=(cell.width//2,cell.height//2)
    assert mask.getpixel(origin) == 255, 'Expected subject over cell center'
    ImageDraw.floodfill(mask,origin,127)
    core = mask.point(lambda v:255 if v==127 else 0)
    local = np.array(core.filter(ImageFilter.MaxFilter(3)),dtype=np.uint16)
    alpha = np.array(alpha,dtype=np.uint16)
    clean = alpha*local//255
    # Keep the true contour, excluding floating low-alpha pixels outside the body.
    cell.putalpha(Image.fromarray(clean.astype(np.uint8)))
    return cell,core.getbbox(),np.array(core)

def cells(source):
    sheet = Image.open(SOURCE/source)
    assert sheet.size == (1536,1024)
    return [connected(sheet.crop((j*512,i*512,(j+1)*512,(i+1)*512))) for i in range(2) for j in range(3)]

def row_center(mask, y0, y1):
    mass = mask[y0:y1, :].sum(axis=0)
    return float(np.average(np.arange(len(mass)),weights=mass))

def register(source, box, center_x, foot_y, ratio, name):
    x0,y0,x1,y1=box
    margin=(max(0,x0-2),max(0,y0-2),min(512,x1+2),min(512,y1+2))
    art=source.crop(margin)
    art=art.resize((round(art.width*ratio),round(art.height*ratio)),R)
    shift=(round(PIVOT[0]-(center_x-margin[0])*ratio),round(PIVOT[1]-(foot_y-margin[1])*ratio))
    dest=Image.new('RGBA',(CANVAS,CANVAS))
    dest.alpha_composite(art,shift)
    bounds=dest.getchannel('A').point(lambda a:255 if a>=83 else 0).getbbox()
    assert bounds is not None and min(bounds[:2])>=5 and max(bounds[2:])<=CANVAS-5, (name,bounds)
    path=SPRITES/f'{name}.png'
    dest.save(path,optimize=True)
    return path.name,bounds

def path_emblem(source, icon_size, frame_size):
    icon=source.crop(source.getbbox())
    icon.thumbnail((icon_size,icon_size),R)
    surface=Image.new('RGBA',(frame_size,frame_size))
    surface.alpha_composite(icon,((frame_size-icon.width)//2,(frame_size-icon.height)//2))
    return surface

def write_effects():
    source = Image.open(SOURCE/'kiss-reference.png').convert('RGBA')
    kiss = path_emblem(source,84,96)
    kiss.save(EFFECTS/'kiss_projectile.png',optimize=True)
    surface=Image.new('RGBA',(192,192))
    draw=ImageDraw.Draw(surface)
    draw.ellipse((10,34,181,157),fill=(255,231,210,248),outline='#9f3c55',width=7)
    icon=path_emblem(source,138,192)
    surface.alpha_composite(icon)
    surface.resize((96,96),R).save(EFFECTS/'charm_status.png',optimize=True)
    for i in range(5):
        frame=Image.new('RGBA',(192,192))
        brush=ImageDraw.Draw(frame)
        u=i/4
        radius=round(22+63*u)
        alpha=round(236*(1-u*.89))
        brush.ellipse((96-radius,96-radius*.70,96+radius,96+radius*.70),outline=(255,151,181,alpha),width=max(2,6-i))
        for j,angle in enumerate([-.92,.021,.91,2.05,3.32,4.54]):
            x=96+radius*cos(angle)
            y=96+radius*.82*sin(angle)
            k=(5 if j%2 else 8)*(1-u*.66)
            brush.polygon([(x,y-1.42*k),(x+.65*k,y),(x,y+1.42*k),(x-.65*k,y)],fill=(255,228,192,alpha))
        frame.resize((96,96),R).save(EFFECTS/f'charm_hit_{i:02}.png',optimize=True)

cast=cells('cast-sheet.png')
walk_sources={
    sheet: cells(sheet)
    for sheet in ['walk-sheet-final.png','walk-passing-options.png']
}
# The two forward sole frames have opposed arm swings; the last slot restores the missing left passing phase.
walk_slots=[('walk-sheet-final.png',1),('walk-sheet-final.png',2),('walk-sheet-final.png',3),
            ('walk-sheet-final.png',6),('walk-sheet-final.png',5),('walk-passing-options.png',3)]
walk=[walk_sources[sheet][slot-1] for sheet,slot in walk_slots]
ratio=HEIGHT/(cast[0][1][3]-cast[0][1][1])
# Registration keeps one ratio for both sheets, and keys the torso root to center rather than a moving hand.
cast_root=[]
for _,bounds,mask in cast:
    top,bottom=bounds[1],bounds[3]
    shoe_x = np.where(mask[bottom-38:bottom,:].max(axis=0))[0]
    cast_root.append(float((shoe_x[0]+shoe_x[-1]+1)/2))

names=['idle','windup','pucker','release','follow','recover']
cast_files=[]
walk_files=[]
measurements={}
for index,(cell,bounds,mask) in enumerate(cast):
    anchor=cast_root[index]
    file,visible=register(cell,bounds,anchor,bounds[3],ratio,f'princess_cast_{names[index]}')
    cast_files.append(file)
    measurements[file]={'visible':visible,'sourceAnchor':[round(anchor,2),bounds[3]],'sourceFrame':index+1}

for index,(cell,bounds,mask) in enumerate(walk):
    y0,y1=bounds[1],bounds[3]
    center=row_center(mask,y0+round((y1-y0)*.37),y0+round((y1-y0)*.46))
    # Keep the chest centered without normalizing the left-right body shift out of the gait.
    if index%3==1:
        center+=(-1.5 if index<3 else 1.5)
    file,visible=register(cell,bounds,center,y1,ratio,f'princess_walk_{index:02}')
    walk_files.append(file)
    sheet,slot=walk_slots[index]
    measurements[file]={'visible':visible,'sourceAnchor':[round(center,2),y1],'sourceSheet':sheet,'sourceFrame':slot}

write_effects()
meta={'canvas':[CANVAS,CANVAS],'footPivot':list(PIVOT),'designDisplaySize':160,
      'facing':'down','shadow':'Use the game ground shadow under the foot pivot.',
      'walk':{'frames':walk_files,'frameMs':[150,185,165,150,185,165],'loop':True},
      'cast':{'frames':cast_files,'frameMs':[170,165,220,110,150,230],'releaseFrame':3,
              'releaseOrigin':[92,60],'loop':False},
      'effects':{'projectile':'kiss_projectile.png','status':'charm_status.png',
                 'hitFrames':[f'charm_hit_{i:02}.png' for i in range(5)]}}
(ROOT/'animation.json').write_text(json.dumps(meta,indent=2)+'\n')
(ROOT/'registration.json').write_text(json.dumps(measurements,indent=2)+'\n')
