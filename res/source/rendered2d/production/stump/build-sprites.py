"""Pack the whole-cell stump poses and screen mud masks used by the night atlas."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
import json

ROOT=Path(__file__).parent
SOURCE=ROOT/'source'
SPRITES=ROOT/'sprites'
EFFECTS=ROOT/'effects'
SPRITES.mkdir(exist_ok=True)
EFFECTS.mkdir(exist_ok=True)
R=Image.Resampling.LANCZOS
PIVOT=(96,172)
SIZE=192

def cell_opaque_body(cell):
    matte=cell.getchannel('A')
    thresh=matte.point(lambda alpha:255 if alpha>=95 else 0)
    pt=(cell.width//2,cell.height//2)
    assert thresh.getpixel(pt)==255
    ImageDraw.floodfill(thresh,pt,127)
    body=thresh.point(lambda alpha:255 if alpha==127 else 0)
    allowed=np.array(body.filter(ImageFilter.MaxFilter(3)),dtype=np.uint16)
    clean=np.array(matte,dtype=np.uint16)*allowed//255
    cell.putalpha(Image.fromarray(clean.astype(np.uint8)))
    return cell,body.getbbox(),np.array(body)

def cells(name):
    source=Image.open(SOURCE/name).convert('RGBA')
    assert source.size==(1536,1024), source.size
    return [cell_opaque_body(source.crop((x*512,y*512,(x+1)*512,(y+1)*512))) for y in range(2) for x in range(3)]

def center_trunk(region,bounds):
    _,top,_,bottom=bounds
    height=bottom-top
    band=region[round(top+height*.34):round(top+height*.54)]
    weights=band.sum(axis=0)
    return float(np.average(np.arange(len(weights)),weights=weights))

def register(cell,bounds,center,ratio,lead_root):
    left,top,right,bottom=bounds
    area=(max(0,left-2),max(0,top-2),min(512,right+2),min(512,bottom+2))
    frame=cell.crop(area)
    frame=frame.resize((round(frame.width*ratio),round(frame.height*ratio)),R)
    body=Image.new('RGBA',(SIZE,SIZE))
    body.alpha_composite(frame,(round(PIVOT[0]-(center-area[0])*ratio),round(PIVOT[1]-(bottom-lead_root-area[1])*ratio)))
    visible=body.getchannel('A').point(lambda alpha:255 if alpha>55 else 0).getbbox()
    assert min(visible[:2])>=4 and max(visible[2:])<=SIZE-4, visible
    return body,visible

walk=cells('walk-sheet.png')
cast=cells('cast-sheet.png')
widest=max(bounds[2]-bounds[0] for _,bounds,_ in [*walk,*cast])
ratio=165/widest
tracks={
    'walk':(walk,[f'enemy_stump_walk_{i:02}' for i in range(6)]),
    'cast':(cast,['enemy_stump_cast_'+name for name in ('idle','brace','dig','release','sweep','settle')])
}
frames={}
for action,(sheet,names) in tracks.items():
    for i,(cell,bounds,mask) in enumerate(sheet):
        center=center_trunk(mask,bounds)
        # The first contact projects the reaching root in front of the planted support, keeping the trunk steady.
        lead_root=24 if action=='walk' and i==0 else 0
        body,visible=register(cell,bounds,center,ratio,lead_root)
        key=names[i]
        body.save(SPRITES/(key+'.png'),optimize=True)
        frames[key]={'source':action+'-sheet.png','slot':i+1,'bounds':visible,'center':round(center,2),'foot':bounds[3]-lead_root}

sheet=Image.open(SOURCE/'approved-mud.png').convert('RGBA')
effects={}
for i,label in enumerate(('left','center','right')):
    slot=sheet.crop((i*sheet.width//3,0,(i+1)*sheet.width//3,sheet.height))
    slot.putalpha(slot.getchannel('A').point(lambda a:0 if a<44 else a))
    mask=slot.crop(slot.getbbox())
    max_width=320 if label!='center' else 240
    mask=mask.resize((max_width,round(mask.height*max_width/mask.width)),R)
    out=Image.new('RGBA',(mask.width+8,mask.height+8))
    out.alpha_composite(mask,(4,4))
    key='fx_stump_mud_'+label
    out.save(EFFECTS/(key+'.png'),optimize=True)
    effects[key]={'width':out.width,'height':out.height,'pivot':{'x':out.width/2,'y':out.height/2}}

meta={'canvas':SIZE,'foot':PIVOT,'mapSize':180,'walk':tracks['walk'][1],'cast':tracks['cast'][1],'effects':effects}
(ROOT/'animation.json').write_text(json.dumps(meta,indent=2)+'\n')
(ROOT/'registration.json').write_text(json.dumps(frames,indent=2)+'\n')
