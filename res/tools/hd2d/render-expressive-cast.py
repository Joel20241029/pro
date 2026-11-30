#!/usr/bin/env python3
"""Bake the approved 2D cast from directional paintings and foot/contact rigs."""
from pathlib import Path
from dataclasses import dataclass
import argparse
import json
import math
import re

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

HERE = Path(__file__).resolve().parent
ROLES = ('blue','straw','red','jade','elite_male','elite_female','elder','child','baby','zhizhuo','delivery','songlei')
DIRECTIONS = ('down','left','right','up')
HEROES = ('zhizhuo','delivery','songlei')
PATROL_SKINS = {'patrol':'patrol_walk', 'patrol_shuffle':'patrol_walk_shuffle', 'patrol_waddle':'patrol_walk_waddle'}
PATROL_SOURCE = 'source/rendered2d/production/cartoon-v1/masters/simple/patrol-idle.png'
INK = '#482a1b'
# Twelve complete drawings across contact, weight acceptance, passing and push-off.
WALK_FRAMES = 12
WALK_STRIDE = .245  # Full cycle as a fraction of the unscaled painted height.
STANCE_END = .625  # Leave the back toe down during transfer onto the next foot.
# The order is far/near in profile and screen-left/screen-right from front/back.
# Zero is the character's left, so a turn preserves the supporting leg.
ANATOMICAL_SIDES = {'up':(0,1),'down':(1,0),'left':(1,0),'right':(0,1)}
# Shoulder height, profile reach behind centre, sleeve and trim sampled from the
# four-view costume plates. The same measurements are used at rest and in motion.
ARM_STYLE = {
    'blue':(.643,.032,'#3377b2','#f6e7bf'), 'straw':(.626,.045,'#efad27','#f9e6bc'),
    'red':(.632,.064,'#b7392b','#f3e1c1'), 'jade':(.633,.042,'#6ead89','#f6e9c8'),
    'elite_male':(.629,.055,'#965634','#efdbb4'), 'elite_female':(.628,.059,'#915a78','#ead7b9'),
    'child':(.629,.066,'#c97139','#f3d9b0'), 'zhizhuo':(.630,.101,'#ad4930','#edce9d'),
    'delivery':(.643,.077,'#2367a9','#263c62'), 'songlei':(.640,.069,'#eee0c4','#e3cdb0'),
    'patrol':(.616,.0,'#ffe6ac','#e8ba83'), 'patrol_shuffle':(.609,.0,'#4d9a91','#f1d9a8'),
    'patrol_waddle':(.624,.0,'#d96953','#f5e1ad'),
}
STEP_BODY_HEIGHT = (0.,.012,.009,-.001,-.009,-.006)
# The authored profiles use a wider free-hand arc and a smaller
# carried-item arc. Fractions are relative to painted body height.
PROFILE_ARM_REACH = .107
PROFILE_HERO_FREE_REACH = .148
PROFILE_CARRY_REACH = .116
PROFILE_SWING_FOOT_CLEARANCE = .061
# Keep the carried object readable when its silhouette crosses the coat.
PROFILE_WALK_PROP_SCALE = 1.18
# Complete seated and mounted cels pivot at the existing chair/tyre contact.
SEATED_ROCK_ANGLES = (0.,2.12,3.,2.12,0.,-2.12,-3.,-2.12)
RIDE_TILT_ANGLES = (0.,1.45,0.,-1.45)
# Scheme follows the existing garments in the approved paintings. Leg layers are attached below the unchanged shorts/coat.
COLORS = {
    'blue':('#223648','#f2d49b','#7e5034'), 'straw':('#6c442a','#f7d299','#805133'),
    'red':('#eed2a5','#fad5ae','#815433'), 'jade':('#3e5638','#f4d3ab','#795236'),
    'elite_male':('#e67c91','#f4be93','#8e5838'), 'elite_female':('#6f375a','#f1c49a','#78492b'),
    'child':('#a73b29','#f8c194','#834d30'), 'zhizhuo':('#e84527','#f3b58a','#79472f'),
    'delivery':('#155baf','#155baf','#41403b'), 'songlei':('#e895a4','#f0c197','#276954'),
    'patrol':('#f3bf86','#f3bf86','#74462a'), 'patrol_shuffle':('#efbd87','#efbd87','#74462a'),
    'patrol_waddle':('#f3bf96','#f3bf96','#74462a'),
}
# The top of the sock/ankle after the garment hem, measured as a fraction of the full drawing height.
ANKLE = {'blue':.855,'straw':.861,'red':.858,'jade':.858,'elite_male':.857,'elite_female':.865,'child':.858,
         'zhizhuo':.832,'delivery':.866,'songlei':.868,
         'patrol':.864,'patrol_shuffle':.872,'patrol_waddle':.877}


def no_background(cell, chroma):
    rgb = np.array(cell.convert('RGB'), dtype=np.int16)
    r,g,b=rgb.transpose(2,0,1)
    if chroma:
        opaque = ~((r-g>93)&(b-g>83)&(r>142)&(b>135))
        # Only touch mixed pixels on the key boundary; never erode the violet wardrobe or the speech-free face.
        saturated_edge=(r-g>36)&(b-g>28)&(b>r-58)
        for _ in range(2):
            eroded=np.asarray(Image.fromarray(np.uint8(opaque)*255).filter(ImageFilter.MinFilter(3)))>0
            opaque &= eroded | ~saturated_edge
    else:
        # The cut follows the enclosed ink silhouette. Warm paper and the horizontal contact shadow stay outside.
        base = ((r<159)|(g<126)|(b<89)) & ((r+g+b)<564)
        enclosed = Image.fromarray(np.uint8(base)*255).filter(ImageFilter.MaxFilter(3))
        flood = Image.new('L',(cell.width+2,cell.height+2))
        flood.paste(enclosed,(1,1))
        ImageDraw.floodfill(flood,(0,0),128)
        opaque = np.asarray(flood)[1:-1,1:-1] !=128
        # Closing the outline for the flood can catch a pixel of the paper.
        # Remove warm paper only at the silhouette boundary.
        paper=(r>226)&(g>208)&(b>177)&(r>=g)&(g>=b)
        eroded=np.asarray(Image.fromarray(np.uint8(opaque)*255).filter(ImageFilter.MinFilter(3)))>0
        opaque &= eroded | ~paper
    result = cell.convert('RGBA')
    result.putalpha(Image.fromarray(np.uint8(opaque)*255))
    box=result.getbbox()
    if not box or box[0] < 1 or box[1] < 1 or box[2] > cell.width-1 or box[3] > cell.height-1:
        raise ValueError(f'drawing missing or at crop border: {cell.size}, {box}')
    return result.crop(box)


def load_plates(masters):
    front = Image.open(masters/'front.png')
    poses = {}
    for idx, role in enumerate(ROLES):
        col,row=idx%4,idx//4
        x0,x1=(0,362,724,1086,1448)[col:col+2]
        top,bottom = [(9,314),(367,663),(718,1009)][row]
        poses[role,'down']=no_background(front.crop((x0+8,top,x1-8,bottom)),False)
    for name, roles, xedges, yedges in [
        ('villagers',ROLES[:4],(0,455,842,1312),(0,305,604,890,1199)),
        ('residents',('elite_male','elite_female','child'),(0,520,905,1448),(0,357,711,1086)),
        ('heroes',HEROES,(0,480,920,1448),(0,351,709,1086))]:
        board=Image.open(masters/(name+'.png'))
        for i,role in enumerate(roles):
            for j,direction in enumerate(DIRECTIONS[1:]):
                bounds=xedges[j],yedges[i],xedges[j+1],yedges[i+1]
                poses[role,direction]=no_background(board.crop(bounds),True)
    board=Image.open(masters/'scooter.png')
    rides={d:no_background(board.crop((a,0,b,board.height)),True) for d,a,b in [('down',0,887),('up',887,1774)]}
    return poses, rides


def blank(size):
    return Image.new('RGBA',size)


def crop_mask(image, box):
    cut = image.crop(box)
    bounds = cut.getbbox()
    return cut.crop(bounds), (box[0]+bounds[0],box[1]+bounds[1])


def tint(part,factor):
    dark = ImageEnhance.Brightness(part.convert('RGB')).enhance(factor).convert('RGBA')
    dark.putalpha(part.getchannel('A'))
    return dark


def finish_shoe_contour(shoe, cut):
    """Round and ink the new toe edge where the occluding shoe was removed."""
    w,h=shoe.size
    alpha=shoe.getchannel('A')
    shape=Image.new('L',shoe.size)
    ImageDraw.Draw(shape).rounded_rectangle((0,0,w-1,h-1),radius=max(3,round(h*.20)),fill=255)
    shaped=ImageChops.multiply(alpha,shape)
    edge=ImageChops.subtract(shaped,shaped.filter(ImageFilter.MinFilter(5)))
    cap=Image.new('L',shoe.size)
    x1,x2=(0,round(w*.31)) if cut=='left' else (round(w*.69),w-1)
    ImageDraw.Draw(cap).rectangle((x1,0,x2,h-1),fill=255)
    result=Image.composite(Image.new('RGBA',shoe.size,INK),shoe,ImageChops.multiply(edge,cap))
    result.putalpha(shaped)
    return result


def rounded_link(draw, points, width, ink, fill):
    width=max(3,round(width))
    draw.line(points, fill=ink, width=width, joint='curve')
    for x,y in points:
        r=width/2
        draw.ellipse((x-r,y-r,x+r,y+r),fill=ink)
    core=max(1,width-6)
    draw.line(points, fill=fill, width=core, joint='curve')
    for x,y in points:
        r=core/2
        draw.ellipse((x-r,y-r,x+r,y+r),fill=fill)


def footfall(phase):
    """One continuous step. The active sole backs up by exactly the map advance."""
    t = phase % 1
    if t <= STANCE_END:
        travel = STANCE_END / 2 - t
        heel_roll = 13 * max(0, 1 - t / .125)
        toe_roll = 23 * max(0, (t - .43) / (STANCE_END - .43))
        return travel, 0., heel_roll - toe_roll
    q = (t - STANCE_END) / (1 - STANCE_END)
    travel = STANCE_END * (q * q * (3 - 2 * q) - .5)
    return travel, math.sin(math.pi * q), -23 * (1 - q) + 13 * q


@dataclass(frozen=True)
class Shoe:
    pixels: Image.Image
    x: float
    y: float


class Body:
    def __init__(self, art, role, facing):
        self.role,self.facing=role,facing
        self.art=art
        self.w,self.h=art.size
        self.profile=facing in ('left','right')
        self.sign=-1 if facing=='left' else 1
        self.margin=round(self.h*.41)
        self.canvas=(self.w+self.margin*2,self.h+self.margin*2)
        # Center the character on their weight-bearing hips, not on protruding hair or accessories.
        sole_row=round(self.h*.933)
        lo,_,hi,_=art.getchannel('A').crop((0,sole_row,self.w,self.h)).getbbox()
        self.center=(lo+hi)/2
        if role=='delivery' and facing=='down':
            # The bag reaches the sole scan line in the front drawing.
            # Register this one view on the blue jacket's central zipper.
            self.center-=self.h*.052
        self.ground=self.margin+self.h
        if role in ('elder','baby'):
            return
        hem=round(self.h*ANKLE[role]); self.hem=hem
        self.upper=art.copy(); self.upper.paste(0,(0,hem,self.w,self.h))
        self.shoes=[]
        if self.profile:
            # In the side paintings the far shoe peeks out on the toe side.
            # Isolate the near shoe before posing either leg so that peek is never duplicated.
            pixels, (x,y)=crop_mask(art,(0,round(self.h*.904),self.w,self.h))
            reveal={'blue':.055,'straw':.06,'red':.125,'jade':.045,'elite_male':.16,
                    'elite_female':.185,'child':.19,'zhizhuo':.18,'delivery':.19,'songlei':.215}[role]
            edge=max(1,round(pixels.width*reveal))
            pixels=pixels.crop((edge if self.sign<0 else 0,0,pixels.width if self.sign<0 else pixels.width-edge,pixels.height))
            pixels=finish_shoe_contour(pixels,facing)
            if self.sign<0: x+=edge
            self.shoes=[Shoe(tint(pixels,.83),x+self.margin,y+self.margin),Shoe(pixels,x+self.margin,y+self.margin)]
        else:
            mid=round(self.center)
            for a,b in ((0,mid),(mid,self.w)):
                pixels,(x,y)=crop_mask(art,(a,round(self.h*.903),b,self.h))
                if role=='delivery' and facing=='down' and a==mid:
                    # The front portrait's bag overlaps the outside of the right shoe.
                    shoe_limit=round(self.w*.712)
                    pixels=finish_shoe_contour(pixels.crop((0,0,shoe_limit-x,pixels.height)),'right')
                self.shoes.append(Shoe(pixels,x+self.margin,y+self.margin))
        if role=='delivery':
            # Remove paper trapped inside the dark run of the uniform's shoe
            # cut. Restrict the color key to the two shoe tiles.
            for shoe in self.shoes:
                rgba=np.array(shoe.pixels)
                r,g,b,_=rgba.transpose(2,0,1)
                paper=(r>171)&(g>136)&(b>106)&(r>=g)&(g>=b)
                rgba[paper,:3]=[57,46,42]
                shoe.pixels.paste(Image.fromarray(rgba))
        self.torso=self.paint_torso()

    def paint_torso(self):
        h,w,c=self.h,self.w,self.center
        shoulder,profile,sleeve,_=ARM_STYLE[self.role]
        bounds=Image.new('L',self.art.size,255)
        contour=ImageDraw.Draw(bounds)
        if self.profile:
            # The old hand is painted over the coat in the model sheet.
            # Restore the coat behind it and trim any old hand outline.
            u=lambda d:c+self.sign*h*d
            stitch=Image.new('L',self.art.size)
            ImageDraw.Draw(stitch).polygon([
                (u(-profile-.09),h*(shoulder-.017)),(u(-profile+.038),h*(shoulder-.022)),
                (u(-profile+.076),h*.711),(u(-profile+.073),h*.810),
                (u(-profile+.025),h*.850),(u(-profile-.093),h*.831)
            ],fill=255)
            color=Image.new('RGBA',self.art.size,sleeve)
            cover=ImageChops.multiply(stitch,self.upper.getchannel('A'))
            torso=Image.composite(color,self.upper,cover)
            edge=.168 if self.role in ('straw','elite_male','zhizhuo') else .139
            rear=0 if self.sign>0 else w-1
            seam=[(u(-edge*.82),h*(shoulder-.024)),(u(-edge),h*.712),
                  (u(-edge),h*.806),(u(-edge*.89),h*.845)]
            contour.polygon([(rear,h*(shoulder-.024)),*seam,(rear,h*.845)],fill=0)
            detail=blank(self.art.size)
            ink=ImageDraw.Draw(detail)
            # Restore garment details where the original sleeve covered them.
            # These marks stay on the torso in every pose.
            if self.role=='straw':
                belt=[(u(-edge),h*.725),(u(.083),h*.736),(u(.083),h*.781),(u(-edge),h*.770)]
                ink.polygon(belt,fill='#784120',outline='#532a15',width=max(2,round(h*.008)))
                ink.line([(u(-edge),h*.734),(u(.080),h*.744)],fill='#b16e40',width=max(2,round(h*.007)))
            if self.role in ('blue','jade'):
                ink.line([(u(-edge),h*.797),(u(.068),h*.809)],fill='#f5e7c5',width=max(2,round(h*.012)))
            ink.line(seam,fill=INK,width=max(2,round(h*.010)),joint='curve')
            detail.putalpha(ImageChops.multiply(detail.getchannel('A'),torso.getchannel('A')))
            torso.alpha_composite(detail)
        else:
            torso=self.upper.copy()
            # Preserve the shoulder slope and the full lower garment. Trim at
            # the inner sleeve seam so the articulated arms tuck underneath.
            wide=self.role in ('straw','elite_male')
            for side in (-1,1):
                x=lambda v:c+side*h*(v+(.023 if wide else 0))
                outside=0 if side<0 else w-1
                if self.role=='delivery':
                    # The front sheet shows a hand and a bag against the
                    # blue uniform. Follow the uniform seam from the collar
                    # to the shorts so neither old hand stays in the cel.
                    seam=(.084,.101,.119,.116,.128) if side==1 else (.111,.135,.141,.147,.152)
                    contour.polygon([(outside,h*.595),
                                     *[(x(edge),h*y) for edge,y in zip(seam,(.595,.637,.725,.790,.880))],
                                     (outside,h*.880)],fill=0)
                    continue
                if self.role in PATROL_SKINS:
                    contour.polygon([(outside,h*.543),(x(.143),h*.543),
                                     (x(.152),h*.626),(x(.155),h*.726),
                                     (x(.179),h*.766),(outside,h*.766)],fill=0)
                    continue
                edge_start=.619 if self.role=='elite_female' else .599
                contour.polygon([(outside,h*edge_start),(x(.133),h*edge_start),
                                 (x(.154),h*.659),(x(.173),h*.754),
                                 (x(.187),h*.843),(outside,h*.843)],fill=0)
                if self.role=='songlei':
                    contour.rectangle((min(outside,x(.249)),h*.505,max(outside,x(.249)),h*.599),fill=0)
        torso.putalpha(ImageChops.multiply(torso.getchannel('A'),bounds))
        return torso

    def neutral(self):
        f=blank(self.canvas); f.alpha_composite(self.art,(self.margin,self.margin)); return f

    def solid_arm(self,f,shoulder,hand,near,bend,tool=None):
        h=self.h
        # Keep sleeve, wrist and hand connected in one silhouette. The palm
        # covers the prop's grip, and the elbow bends opposite the arm swing.
        sx,sy=shoulder; hx,hy=hand
        ex=sx+(hx-sx)*.49+bend
        ey=sy+(hy-sy)*.49+h*.012
        _,_,sleeve,cuff=ARM_STYLE[self.role]
        skin='#f5bb91' if near else '#d69873'
        d=ImageDraw.Draw(f)
        cuff_at=(ex+(hx-ex)*.66,ey+(hy-ey)*.66)
        if self.role in PATROL_SKINS:
            rounded_link(d,[shoulder,(ex,ey),cuff_at],h*.106,INK,skin)
            if self.role!='patrol':
                rounded_link(d,[shoulder,(ex,ey)],h*.106,INK,sleeve)
        else:
            rounded_link(d,[shoulder,(ex,ey),cuff_at],h*.106,INK,sleeve)
            rounded_link(d,[(ex+(hx-ex)*.46,ey+(hy-ey)*.46),cuff_at],h*.093,INK,cuff)
        if tool:
            self.draw_tool(f,hand,tool)
        radius=h*(.049 if near else .042)
        d.ellipse((hx-radius,hy-radius*.88,hx+radius,hy+radius*.88),
                  fill=skin,outline=INK,width=max(2,round(h*.009)))
        d.arc((hx-radius*.70,hy-radius*.72,hx+radius*.73,hy+radius*.53),198,296,
              fill='#ffd5ae',width=max(1,round(h*.005)))
        d.arc((hx-radius*.21,hy-radius*.32,hx+radius*.73,hy+radius*.41),102,207,
              fill='#cc8a69',width=max(1,round(h*.005)))

    def draw_tool(self,f,hand,tool):
        role, angle, scale = tool
        h=self.h*scale; cx,cy=hand
        if role=='delivery':
            s=h*.085; d=ImageDraw.Draw(f)
            d.arc((cx-s*.52,cy-s*.25,cx+s*.52,cy+s*.65),175,369,fill=INK,width=max(2,round(h*.009)))
            d.polygon([(cx-s*.45,cy+s*.41),(cx+s*.45,cy+s*.41),(cx+s*.70,cy+s*1.42),(cx-s*.62,cy+s*1.42)],fill='#ecb87c',outline=INK,width=max(2,round(h*.008)))
            d.line((cx-s*.38,cy+s*.98,cx+s*.42,cy+s*.98),fill='#ba5632',width=max(2,round(h*.008)))
            return
        radians=math.radians(angle)
        endpoint=lambda x,y:(cx+x*math.cos(radians)-y*math.sin(radians),cy+x*math.sin(radians)+y*math.cos(radians))
        d=ImageDraw.Draw(f)
        if role=='zhizhuo':
            rounded_link(d,[endpoint(0,h*.022),endpoint(0,-h*.063)],h*.054,INK,'#667b35')
            rounded_link(d,[endpoint(0,-h*.058),endpoint(0,-h*.103)],h*.032,INK,'#758844')
            d.line((endpoint(-h*.017,-h*.016),endpoint(-h*.017,-h*.055)),fill='#c4cf78',width=max(2,round(h*.008)))
        else:
            rounded_link(d,[endpoint(0,h*.026),endpoint(0,-h*.107)],h*.045,'#173b32','#468264')
            d.line((endpoint(-h*.018,-h*.068),endpoint(h*.018,-h*.068)),fill='#f8bf51',width=max(2,round(h*.014)))
            d.line((endpoint(-h*.014,-h*.097),endpoint(h*.014,-h*.097)),fill='#81b99b',width=max(2,round(h*.010)))

    def arm_pose(self, phase, lean, bob, attack):
        h,m=self.h,self.margin
        c=m+self.center+lean
        shoulder,profile,_,_=ARM_STYLE[self.role]
        poses=[]
        for slot,side in enumerate(ANATOMICAL_SIDES[self.facing]):
            near=not self.profile or slot==1
            pulse=0 if phase is None else -math.cos((phase+side*.5)*math.tau)
            carries=self.role in ('zhizhuo','songlei') or (self.role=='delivery' and side==0)
            profile_walk=self.profile and phase is not None
            if self.profile:
                outward=self.sign
                root=(c+h*outward*(-profile+(.060 if not near else 0)),m+h*(shoulder-(.016 if not near else 0))+bob)
                radius=.052 if self.role not in HEROES else .040
                if profile_walk:
                    # The opposite foot leads the swing. Use the leg poses'
                    # own phase so hand and foot cannot drift into a same-side stride.
                    same_foot=footfall(phase+side*.5)[0]
                    other_foot=footfall(phase+(1-side)*.5)[0]
                    pulse=(other_foot-same_foot)/STANCE_END
                    radius=PROFILE_HERO_FREE_REACH if self.role in HEROES else PROFILE_ARM_REACH
                    if carries:
                        radius=PROFILE_CARRY_REACH
                hand=(root[0]+h*outward*(pulse*radius-.007),m+h*(.799-.020*abs(pulse)-(.023 if not near else 0))+bob)
                bend=-outward*h*.015
            else:
                outward=2*slot-1
                broad=.022 if self.role in ('straw','elite_male') else 0
                support=.115 if self.role=='delivery' else .137
                root=(c+outward*h*(support+broad),m+h*shoulder+bob)
                hand=(c+outward*h*(.221+broad-.010*abs(pulse)),
                      m+h*(.794+(.036 if self.facing=='down' else -.031)*pulse)+bob)
                bend=outward*h*.013
            prop_pitch=outward*(24-pulse*13)
            if profile_walk:
                prop_pitch=outward*(42-pulse*24)
            if attack:
                lead,reach,rise,angle,drop=attack
                if side==lead:
                    if self.profile and not near and reach>.10:
                        reach=max(.223,reach)
                    hand=(hand[0]+reach*outward*h,hand[1]+rise*h)
                    prop_pitch=angle*outward
                else:
                    back=-.026 if self.profile and near else .012
                    hand=(hand[0]+back*outward*h,hand[1]-.026*h)
                if drop:
                    carries=False
            tool=(self.role,prop_pitch,PROFILE_WALK_PROP_SCALE if profile_walk else 1.) if carries else None
            poses.append((root,hand,near,bend,tool,side))
        return poses

    def gait(self, i=None, *, body_shift=None, attack=None, stride=None):
        f=blank(self.canvas)
        h,m=self.h,self.margin
        phase=0 if i is None else i/WALK_FRAMES
        # Shift body weight after contact; crop and scale stay fixed.
        bob=0 if i is None else round(h*STEP_BODY_HEIGHT[i%6])
        view_depth=1 if self.facing=='down' else -1
        lean=0 if i is None or self.profile else round(view_depth*h*.013*math.sin(phase*math.tau))
        if body_shift:
            lean,bob=body_shift
        clothing,skin,_=COLORS[self.role]
        leg_color=skin if self.role=='zhizhuo' else clothing
        legs=[]
        foot_metrics=[]
        for k,shoe in enumerate(self.shoes):
            side=ANATOMICAL_SIDES[self.facing][k]
            travel,lift,roll=(0.,0.,0.) if i is None else footfall(phase+side*.5)
            # An existing clip may supply its complete stride in master pixels.
            # Match that distance before rasterizing the planted foot.
            travel*=h*WALK_STRIDE if stride is None else stride
            hip=shoe.x+shoe.pixels.width/2
            if self.profile:
                far=k==0
                hip+=self.sign*h*(.012 if far else -.017)
                dx=self.sign*(travel+h*(.020 if far else -.015))
                dy=-h*(lift*PROFILE_SWING_FOOT_CLEARANCE+(.022 if far else 0))
            else:
                dx=0
                # The floor projects around the existing anchor; leave the
                # closest contact within the original canvas on every role.
                dy=view_depth*travel-h*(.044*lift+(.015 if i is not None else 0))
            px,py=round(shoe.x+dx),round(shoe.y+dy)
            sw,sh=shoe.pixels.size
            bottom=py+sh
            shoe_center=px+shoe.pixels.width/2
            ankle_x=shoe_center-self.sign*sw*.13 if self.profile else shoe_center
            ankle_y=py+max(3,sh*.46)
            hip_y=self.hem+m+bob-h*.034
            foot=shoe.pixels
            pad=0
            if self.profile and roll:
                # A heel-first landing and toe-off rotate around the contact
                # point, and the ankle follows the same transform as the shoe.
                anchor_x=shoe_center-self.sign*sw*.42*(1 if roll>0 else -1)
                theta=math.radians(self.sign*roll)
                ax,ay=ankle_x-anchor_x,ankle_y-bottom
                ankle_x=anchor_x+ax*math.cos(theta)+ay*math.sin(theta)
                ankle_y=bottom-ax*math.sin(theta)+ay*math.cos(theta)
                pad=math.ceil(sw*.4)
                tile=blank((sw+pad*2,sh+pad*2))
                tile.alpha_composite(foot,(pad,pad))
                foot=tile.rotate(self.sign*roll,Image.Resampling.BICUBIC,
                                 center=(pad+anchor_x-px,pad+sh))
                # Trace the actual painted sole when rolling the shoe. A
                # rectangular cutout can put the outline below the pivot.
                visible=foot.getchannel('A').point(lambda a:255 if a>=128 else 0).getbbox()
                correction=pad+sh-visible[3]
                ankle_y+=correction
                py+=correction
            hip+=lean
            # The knee leads the lifted leg. All frames including rest use
            # the same width, cloth color and hip attachment for this leg.
            knee_x=hip+(ankle_x-hip)*.46+(self.sign*h*.032*lift if self.profile else 0)
            knee_y=hip_y+(ankle_y-hip_y)*.43
            width=max(h*.061,min(h*.093,sw*.60))
            segment=blank(self.canvas)
            rounded_link(ImageDraw.Draw(segment),[(hip,hip_y),(knee_x,knee_y),(ankle_x,ankle_y)],
                         width,INK,leg_color)
            if self.profile and k==0: segment=tint(segment,.87)
            segment.alpha_composite(foot,(px-pad,py-pad))
            legs.append((bottom,segment))
            foot_metrics.append({'lift':round(lift,3),'sole':bottom,'x':shoe_center,
                                 'travel':travel,'roll':roll,'width':width,'side':side})
        # A complete far leg is occluded by the complete near leg, including
        # both insteps. The near pants cannot be overwritten by far shoe pixels.
        if not self.profile: legs.sort(key=lambda leg:leg[0])
        for _,segment in legs: f.alpha_composite(segment)
        arms=self.arm_pose(None if i is None else phase,lean,bob,attack)
        for root,hand,near,bend,tool,_ in arms:
            if not near: self.solid_arm(f,root,hand,near,bend,tool)
        f.alpha_composite(self.torso,(m+lean,m+bob))
        for root,hand,near,bend,tool,_ in arms:
            if near: self.solid_arm(f,root,hand,near,bend,tool)
        return f,foot_metrics,arms

    def hero_attack(self, action, i):
        h,m=self.h,self.margin
        if self.role=='delivery':
            # Prepare, release and let the throwing arm settle after the
            # separate airborne bag is created.
            reach,rise,drift,weight,angle={
                'windup':(-.063,-.115,-.027,.012,-26),
                'throw':(.218,-.115,.034,-.008,72),
                'recover':(.072,-.035,.012,.004,27),
            }[action]
            lead=0  # Xu Yong throws with the same hand that holds the bag.
        else:
            # Both melee clips contact on phases 1 and 2. The second swing
            # draws a different arc with the other hand at a frontal angle.
            reach,rise,drift,weight,angle=[
                (-.035,-.125,-.020,.013,-40),
                (.152,-.068,.026,.011,105),
                (.116,-.114,.022,.016,67),
                (.018,-.035,.004,.003,24),
            ][i]
            if self.role=='songlei':
                angle+=18
                rise-=.017
            lead=1 if i in (0,1) else 0
        side=self.sign if self.profile else 2*ANATOMICAL_SIDES[self.facing].index(lead)-1
        if not self.profile:
            # Depth is foreshortened head-on. Keep the hand in front of its
            # shoulder rather than reaching the same profile distance sideways.
            reach*=.61
            if i in (1,2) or action=='throw':
                rise+=.036 if self.facing=='down' else -.021
        shift=(round(drift*h*side),round(weight*h))
        return self.gait(body_shift=shift,attack=(lead,reach,rise,angle,
                         self.role=='delivery' and action!='windup'))


def render_frame(img, body, baseline, size, target_height, *, point=None):
    w,h=size; x,y=baseline
    factor=target_height/body.h
    # One scale for the complete direction and every frame. Nothing is re-fit frame by frame.
    tile=img.resize((round(img.width*factor),round(img.height*factor)),Image.Resampling.LANCZOS)
    out=blank(size)
    ax,ay=point or (body.margin+body.center,body.ground)
    out.alpha_composite(tile,(round(x-ax*factor),round(y-ay*factor)))
    box=out.getchannel('A').point(lambda z:255 if z>=16 else 0).getbbox()
    if not box or min(box[0],box[1],w-box[2],h-box[3])<1:
        raise ValueError(f'actor reaches canvas boundary: {body.role} {body.facing} {box}, {size}')
    return out


def tight_height(frame):
    return frame['rect']['w' if frame.get('rotated') else 'h']


def define_frames(recipe,old):
    actors={}
    for a in recipe['assets']:
        key=a['id']; frame=old.get(key)
        if not a['runtime'] or not frame: continue
        m=re.fullmatch(r'(portrait_)?hd_(blue|straw|red|jade|elite_male|elite_female|child)_(down|left|right|up)_(idle|\d+)',key)
        h=re.fullmatch(r'hero_(zhizhuo|delivery|songlei)_(down|left|right|up)_(idle|walk_\d+|attack_\d+|windup|throw|recover|ride)',key)
        if m:
            portrait,role,direction,i=m.groups(); actors[key] = (role,direction,'portrait' if portrait else 'idle' if i=='idle' else 'walk',int(i) if i.isdigit() else 0)
        elif h:
            role,direction,action=h.groups(); action,_,raw=action.partition('_'); actors[key]=(role,direction,action,int(raw or 0))
        elif key in ('zhizhuo_portrait','delivery_portrait','songlei_portrait'):
            actors[key]=(key.removesuffix('_portrait'),'down','portrait',0)
        elif key in ('hd_elder_chair','portrait_hd_elder_down_idle'):
            actors[key]=('elder','down','portrait' if key.startswith('portrait') else 'idle',0)
        elif re.fullmatch(r'(portrait_)?hd_baby_idle_[123]',key):
            actors[key]=('baby','down','portrait' if key.startswith('portrait') else 'breath',int(key[-1])-1)
    for key,(role,direction,action,i) in list(actors.items()):
        if action!='walk' or i!=0:
            continue
        for j in range(1,WALK_FRAMES):
            actors[key[:-1]+str(j)]=(role,direction,'walk',j)
    for direction in DIRECTIONS:
        for i in (2,3):
            actors[f'hero_songlei_{direction}_attack_{i}']=('songlei',direction,'attack',i)
    for i in (1,2,5,6):
        actors[f'hd_elder_chair_rock_{i}']=('elder','down','rock',i)
    for direction in ('down','up'):
        for i in (1,3):
            actors[f'hero_delivery_{direction}_ride_{i}']=('delivery',direction,'ride',i)
    for role,prefix in PATROL_SKINS.items():
        for i in range(WALK_FRAMES):
            actors[f'{prefix}_{i}']=(role,'up','walk',i)
        actors[f'{prefix}_idle']=(role,'up','idle',0)
    return actors


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--work',type=Path,required=True)
    p.add_argument('--root',type=Path,required=True)
    p.add_argument('--anchor-data',type=Path,required=True)
    p.add_argument('--masters',type=Path,required=True)
    args=p.parse_args(); work,root=args.work,args.root
    poses,rides=load_plates(args.masters)
    patrol_board=Image.open(root/PATROL_SOURCE)
    for i,role in enumerate(PATROL_SKINS):
        left,right=(i*patrol_board.width//3,(i+1)*patrol_board.width//3)
        poses[role,'up']=no_background(patrol_board.crop((left,patrol_board.height//2,right,patrol_board.height)),True)
    data=json.loads(args.anchor_data.read_text()); old=data['frames']
    recipe=json.loads((root/'source/asset_recipe.json').read_text())
    actors=define_frames(recipe,old)
    bodies={key:Body(image,*key) for key,image in poses.items()}
    work.joinpath('frames').mkdir(exist_ok=True)
    records={}
    for key,(role,direction,action,i) in actors.items():
        body=bodies[role,direction]
        frame=old.get(key)
        if role in PATROL_SKINS:
            # Original patrol canvas was 96×96 with the foot pivot at (48,93).
            # Supersample by 50% like the rest of the cast, using the old
            # normalized pivot and the same painted height for idle and walk.
            frame={'sourceSize':{'w':96,'h':96},'pivot':{'x':48,'y':93}}
        elif frame is None:
            base='hd_elder_chair' if action=='rock' else key.rsplit('_',1)[0]
            frame=old[base if action in ('ride','rock') else base+'_0']
        size=tuple(round(frame['sourceSize'][d]*(1 if action=='portrait' else 1.5)) for d in ('w','h'))
        pivot=tuple(frame['pivot'][axis]*(1 if action=='portrait' else 1.5) for axis in ('x','y'))
        # All four directions of a model use the same approved height relative to the existing logical sprite.
        raw_contact=(size[0]/2,pivot[1]); foot_metrics=None; arms=[]
        if action=='portrait':
            target=min(size[1]*.91, size[0]*.93*body.h/body.w)
            raw_contact=(size[0]/2,(size[1]+target)/2-1)
            img=body.neutral()
        elif action=='ride':
            body=Body(rides[direction],'elder',direction)
            target=tight_height(frame)*1.5-3
            img=body.neutral().rotate(RIDE_TILT_ANGLES[i],Image.Resampling.BICUBIC,
                                      center=(body.margin+body.center,body.ground))
        elif role in PATROL_SKINS:
            # Back-view stride extends below the spot between the feet.
            # Leave that space above the old near-bottom atlas pivot.
            raw_contact=(size[0]/2,pivot[1]-6)
            target=pivot[1]*.90
            img,foot_metrics,arms=body.gait(i if action=='walk' else None)
        else:
            neutral=(f'hero_{role}_down_idle' if role in HEROES else
                     {'elder':'hd_elder_chair','baby':'hd_baby_idle_1'}.get(role,f'hd_{role}_down_idle'))
            target=(tight_height(old[neutral])-2)*1.5
            if action=='walk':
                img,foot_metrics,arms=body.gait(i)
            elif action in ('attack','windup','throw','recover'):
                img,foot_metrics,arms=body.hero_attack(action,i)
            elif action=='breath':
                img=body.neutral()
                # The enclosed fabric under the chin breathes. Cradle rim, face and feet are untouched.
                mx,my=body.margin+body.w*.5,body.margin+body.h*.64
                mask=Image.new('L',body.canvas)
                ImageDraw.Draw(mask).ellipse((mx-body.w*.25,my-body.h*.08,mx+body.w*.25,my+body.h*.08),fill=255)
                delta=(2,0,-2)[i]; rising=img.transform(img.size,Image.Transform.AFFINE,(1,0,0,0,1,delta),Image.Resampling.BICUBIC)
                img=Image.composite(rising,img,mask.filter(ImageFilter.GaussianBlur(2)))
            elif action=='rock':
                img=body.neutral().rotate(SEATED_ROCK_ANGLES[i],Image.Resampling.BICUBIC,
                                          center=(body.margin+body.center,body.ground))
            else:
                if role in ('elder','baby'):
                    img=body.neutral()
                else:
                    img,foot_metrics,arms=body.gait()
        out=render_frame(img,body,raw_contact,size,target)
        out.save(work/'frames'/f'{key}.png',optimize=True)
        records[key]={'role':role,'direction':direction,'action':action,'size':size,'pivot':pivot,
                      'paintedHeight':round(target,2),'feet':foot_metrics,
                      'stridePixels':target*WALK_STRIDE if action=='walk' else None,
                      'grips':{str(side):[(hand[0]-body.center-body.margin)*target/body.h,
                                         (hand[1]-body.ground)*target/body.h]
                               for _,hand,_,_,_,side in arms}}
    (work/'frames.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
    print(f'{len(records)} RGBA frames')


if __name__=='__main__': main()
