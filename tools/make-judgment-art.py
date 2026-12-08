"""Repaint only judgment and HUD label rectangles for the themed shop sets."""
import json
from pathlib import Path
from PIL import Image, ImageColor, ImageDraw, ImageFont, ImageOps

SKINS = Path(__file__).resolve().parents[1] / "assets" / "skins"
FONTS = Path("/usr/share/fonts/opentype/urw-base35")
S = 3
THEMES = {
    # silhouette, face, background, enamel, warm ink, ornament
    "leash-line": ("amp", "NimbusSansNarrow-Bold", "#2d2119", "#e7a35e", "#fff1d2", "vents"),
    "midnight-purr": ("ticket", "P052-BoldItalic", "#201b2b", "#d4b377", "#fff2cf", "record"),
    "alley-beats": ("tape", "NimbusSans-BoldItalic", "#252139", "#d48b83", "#fcead6", "reels"),
    "signal-pack": ("pulse", "NimbusMonoPS-Bold", "#102631", "#91e1d0", "#e6fff7", "matrix"),
    "mastery-beauceron": ("buckle", "C059-Bold", "#251a21", "#e3a966", "#fff0ce", "rivet"),
    "mastery-staffie": ("horn", "URWBookman-DemiItalic", "#301926", "#eebd83", "#fff1d9", "brass"),
    "mastery-corgi": ("leaf", "URWBookman-Demi", "#162a20", "#a9c890", "#eff8da", "stem"),
    "mastery-collie": ("alpine", "NimbusSansNarrow-Bold", "#182837", "#d5bb90", "#fff1d2", "peak"),
    "mastery-husky": ("kite", "URWGothic-DemiOblique", "#29203b", "#f2a9d1", "#fff0fa", "kite"),
    "mastery-beagle": ("diner", "URWGothic-Demi", "#401d2c", "#ffae91", "#fff1d8", "stars"),
    "mastery-swiss": ("crystal", "NimbusRoman-Bold", "#142940", "#b8ebe8", "#f2ffff", "frost"),
    "mastery-aussie": ("wave", "NimbusSans-BoldItalic", "#132c3b", "#97e2d9", "#e7fff8", "waves"),
    "mastery-malinois": ("industrial", "NimbusMonoPS-Bold", "#202425", "#efbd64", "#fff1c8", "hazard"),
}
PALETTE = ("#ffe29b", "#b7f4e3", "#c5e0ff", "#cfcaef", "#ffc89d", "#ff9d9e")
SHAPES = {
    "amp": [(3,24),(12,24),(12,14),(88,14),(88,24),(97,24),(97,76),(88,76),(88,86),(12,86),(12,76),(3,76)],
    "tape": [(5,19),(86,13),(98,31),(94,83),(15,88),(3,69)],
    "pulse": [(4,50),(12,17),(80,17),(94,26),(98,49),(90,83),(20,83),(8,73)],
    "buckle": [(3,35),(9,35),(9,16),(19,16),(19,9),(81,9),(81,16),(91,16),(91,35),(97,35),(97,65),(91,65),(91,84),(81,84),(81,91),(19,91),(19,84),(9,84),(9,65),(3,65)],
    "horn": [(3,77),(9,55),(3,20),(26,28),(45,17),(74,17),(94,8),(98,50),(94,92),(74,82),(45,82),(25,72)],
    "leaf": [(3,51),(14,30),(25,19),(47,11),(72,13),(89,24),(97,41),(90,64),(78,78),(57,88),(31,88),(13,74)],
    "alpine": [(4,34),(15,23),(24,9),(34,21),(74,21),(84,9),(96,36),(96,75),(85,87),(15,87),(4,74)],
    "kite": [(3,51),(11,20),(77,20),(88,8),(97,50),(87,91),(74,79),(14,80)],
    "crystal": [(2,50),(13,14),(27,21),(72,21),(88,12),(98,50),(88,89),(72,79),(26,79),(12,87)],
    "wave": [(2,57),(7,34),(16,19),(28,15),(49,20),(78,20),(88,11),(95,17),(98,45),(93,66),(85,81),(72,87),(52,81),(21,81),(8,92)],
    "industrial": [(4,31),(13,18),(73,18),(75,10),(91,10),(97,30),(97,63),(86,83),(27,83),(25,91),(10,91),(4,70)],
}

def blend(c1, c2, amount):
    a, b = (ImageColor.getrgb(c) if isinstance(c,str) else c for c in (c1,c2))
    return tuple(round(x+(y-x)*amount) for x,y in zip(a,b))

def sprite(size, theme, label, tint):
    w,h=size
    kind,face,base,accent,ink,motif=theme
    surface=Image.new("RGBA",(w*S,h*S))
    draw=ImageDraw.Draw(surface)
    def xy(x,y): return (round(x*w*S/100),round(y*h*S/100))
    def path(seq,color,width=1): draw.line([xy(x,y) for x,y in seq],fill=color,width=width*S,joint="curve")
    def polygon(seq,c): draw.polygon([xy(x,y) for x,y in seq],fill=c)
    def box(x0,y0,x1,y1): return (*xy(x0,y0),*xy(x1,y1))
    edge=blend(accent,tint,.42)
    inner=blend(base,accent,.19)
    light_plate=kind in ("diner","leaf")
    if kind=="ticket":
        # A jazz club marquee, two half-records and an open baseline.
        for cx in (12,88):
            for r in (3,5,7):
                draw.ellipse(box(cx-r,50-r*2.7,cx+r,50+r*2.7),outline=blend(base,edge,r/8),width=S)
        path([(22,73),(78,73)],edge)
        path([(30,83),(70,83)],blend(base,edge,.60))
    elif kind=="diner":
        draw.rounded_rectangle(box(3,10,97,90),radius=round(h*S*.29),fill=blend(accent,"#ffe7c0",.49),outline=edge,width=2*S)
        draw.rounded_rectangle(box(8,19,92,81),radius=round(h*S*.22),outline=blend(base,accent,.60),width=S)
        for cx in (7,93):
            for cy in (32,68):draw.ellipse(box(cx-1.6,cy-8,cx+1.6,cy+8),fill=edge)
    else:
        points=SHAPES[kind]
        if kind=="leaf":
            polygon(points,blend(accent,"#e8efb5",.24))
            path([*points,points[0]],edge,2)
            path([(8,51),(25,66),(49,72),(74,62),(92,44)],blend(base,edge,.72),2)
        elif kind=="pulse":
            polygon(points,blend(base,"#000000",.25))
            for x1,x2 in ((7,26),(74,93)):
                path([(x1,20),(x2,20)],edge,2)
                path([(x1,80),(x2,80)],edge,2)
            for x in range(29,73,4):
                path([(x,88),(x,93+(x%3))],blend(base,edge,.7))
        elif kind=="horn":
            polygon([(4,35),(22,18),(43,22),(77,22),(97,9),(97,91),(76,77),(43,77),(22,82),(4,68)],blend(base,edge,.22))
            path([(3,28),(22,23),(44,28),(76,28),(96,12)],edge,2)
            path([(3,72),(22,77),(44,72),(76,72),(96,88)],edge,2)
            path([(33,84),(66,84)],blend(base,edge,.55))
        elif kind=="alpine":
            polygon(points,inner)
            polygon([(4,34),(15,23),(24,9),(34,21),(74,21),(84,9),(96,36),(96,46),(84,28),(74,34),(30,34),(24,25),(13,42)],blend(base,edge,.69))
            path([(8,71),(15,87),(85,87),(92,71)],edge,2)
        elif kind=="kite":
            polygon(points,blend(base,accent,.25))
            polygon([(3,51),(11,20),(29,20),(16,69),(14,80)],blend(base,edge,.74))
            polygon([(73,20),(88,8),(97,50),(87,91),(78,80),(88,51)],blend(base,edge,.82))
            path([(10,86),(24,92),(34,88),(43,91)],edge)
        elif kind=="crystal":
            polygon(points,blend(base,edge,.23))
            polygon([(2,50),(13,14),(24,23),(18,50),(26,79),(12,87)],blend(base,edge,.63))
            polygon([(98,50),(88,12),(78,23),(83,50),(76,80),(88,89)],blend(base,edge,.63))
            path([(23,79),(48,85),(75,79)],edge,2)
        elif kind=="wave":
            polygon(points,blend(base,accent,.17))
            path([(2,59),(8,76),(19,80),(38,72),(58,81),(80,83),(91,69),(98,45)],edge,3)
            path([(11,90),(25,89),(38,83),(55,89),(78,91),(88,83)],blend(base,edge,.61))
        else:
            polygon(points,inner)
            path([*points,points[0]],edge,2)
            spine=[(50+(x-50)*.92,50+(y-50)*.79) for x,y in points]
            path([*spine,spine[0]],blend(base,accent,.46))
            if kind=="tape":
                path([(5,28),(17,28),(13,72),(4,71)],edge,2)
                path([(79,83),(94,76)],edge,2)
            if kind=="industrial":
                polygon([(4,31),(13,18),(22,18),(12,77),(4,70)],blend(base,edge,.65))
                polygon([(80,83),(86,83),(97,63),(97,30),(92,20)],blend(base,edge,.58))
    # Give every frame its own material or furnishing, not just a color swap.
    for sign in (-1,1):
        cx=50+sign*37
        if motif=="vents":
            for y in (41,50,59):path([(cx-3,y),(cx+3,y)],edge)
        elif motif in ("record","reels"):
            draw.ellipse(box(cx-3,33,cx+3,67),outline=edge,width=S)
            if motif=="record":draw.ellipse(box(cx-2,39,cx+2,61),outline=blend(base,tint,.58),width=S)
            draw.ellipse(box(cx-1,45,cx+1,55),fill=edge)
        elif motif=="matrix":
            for j in (-1,0,1):
                for i in (-1,1):draw.rectangle(box(cx+i*1.6-0.7,48+j*8,cx+i*1.6+0.7,53+j*8),fill=edge)
        elif motif=="rivet":
            for cy in (34,66):
                draw.ellipse(box(cx-1.6,cy-6,cx+1.6,cy+6),fill=edge)
                path([(cx-1,cy+2),(cx+1,cy-2)],blend(base,accent,.38))
        elif motif=="brass":
            for k in (-8,0,8):path([(cx-sign*3,50+k*.37),(cx+sign*3,50+k)],edge)
        elif motif=="stem":
            path([(cx-sign*3,66),(cx,49),(cx+sign*3,34)],edge)
            path([(cx-sign*2,60),(cx-sign*3,44),(cx+sign*1,49)],edge)
        elif motif=="peak":
            path([(cx-4,63),(cx-1,43),(cx+1,54),(cx+3,40),(cx+4,62)],edge)
        elif motif=="kite":
            path([(cx,34),(cx+4,50),(cx,66),(cx-4,50),(cx,34)],edge)
        elif motif=="stars":
            polygon([(cx,31),(cx+1.5,46),(cx+4,51),(cx+1.5,56),(cx,71),(cx-1.5,56),(cx-4,51),(cx-1.5,46)],edge)
        elif motif=="frost":
            path([(cx,31),(cx,69)],edge)
            path([(cx-3,42),(cx+3,58)],edge)
            path([(cx-3,58),(cx+3,42)],edge)
        elif motif=="waves":
            for k in (-7,7):path([(cx-4,55+k),(cx-2,47+k),(cx,43+k),(cx+2,48+k),(cx+4,44+k)],edge)
        elif motif=="hazard":
            for j in (-1,1):path([(cx-3,57+j*8),(cx+3,42+j*8)],edge,2)
    label=label if kind in ("ticket","leaf","horn","crystal") else label.upper()
    fsize=int(h*S*.53)
    while True:
        font=ImageFont.truetype(str(FONTS/(face+".otf")),fsize)
        if draw.textlength(label,font=font)<=w*S*.66 or fsize<=12:break
        fsize-=1
    _,a,_,b=draw.textbbox((0,0),label,font=font)
    y=(h*S-(b-a))//2
    if not light_plate:draw.text((w*S/2,y+2*S),label,anchor="mt",font=font,fill="#0b0910")
    draw.text((w*S/2,y),label,anchor="mt",font=font,fill=base if light_plate else blend(ink,tint,.19))
    return surface.resize(size,Image.Resampling.LANCZOS)

def repaint(skin_id,theme):
    folder=SKINS/skin_id
    manifest=json.loads((folder/"manifest.json").read_text())
    atlas=Image.open(folder/manifest["atlas"]).convert("RGBA")
    rows=[(label,ref,tone) for (label,ref),tone in zip(manifest["judgments"].items(),PALETTE)]
    rows.extend((label,ref,theme[3]) for label,ref in manifest["hud"].items())
    painted={}
    for label,ref,tint in rows:
        x,y,w,h=manifest["sprites"][ref]
        art=sprite((w,h),theme,label.title(),tint)
        atlas.paste(art,(x,y))
        painted[label]=art
    atlas.save(folder/manifest["atlas"],optimize=True)
    # Use the same art, scaled to the exact Shop card format.
    bg=Image.open(folder/manifest["background"].split("?")[0]).convert("RGB")
    cover=Image.new("RGB",(576,280),theme[2])
    shop=Image.blend(cover,ImageOps.fit(bg,cover.size,Image.Resampling.LANCZOS),.19)
    d=ImageDraw.Draw(shop)
    for k in range(10):
        d.rounded_rectangle((14+k,14+k,562-k,266-k),radius=23-k,outline=blend(theme[2],theme[3],.38-k*.025))
    for label,cy,w in (("combo",79,237),("Perfect",181,410)):
        src=painted[label]
        art=src.resize((w,round(src.height*w/src.width)),Image.Resampling.LANCZOS)
        shop.paste(art,((shop.width-w)//2,cy-art.height//2),art)
    shop.resize((288,140),Image.Resampling.LANCZOS).save(folder/"reward-hud.webp",quality=92,method=6)

if __name__=="__main__":
    for key,theme in THEMES.items():repaint(key,theme)
