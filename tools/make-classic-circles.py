"""Generate Classic Circles while retaining the legacy reward identifier."""
import json
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw

folder = Path(__file__).resolve().parents[1] / "assets" / "skins" / "copper-signal"
manifest_path = folder / "manifest.json"
skin = json.loads(manifest_path.read_text())
skin.update(name="Classic Circles", atlas="circles-atlas.png", holdAtlas="circles-holds.png",
            preview="reward-preview.webp", colors=["#69dfd0", "#d4a9ff", "#ffcb81", "#83bbff"],
            noteScale=.88)
atlas = Image.open(folder / "atlas.png").convert("RGBA")
holds = Image.open(folder / "hold-atlas.png").convert("RGBA")


def tile(image, rect, paint):
    x, y, w, h = rect
    size = 3
    frame = Image.new("RGBA", (w * size, h * size))
    painter = ImageDraw.Draw(frame)
    painter._scale = size
    paint(painter, w, h)
    image.paste(frame.resize((w, h), Image.Resampling.LANCZOS), (x, y))


def ring(p, cx, cy, r, fill, outline=None, width=1):
    s = p._scale
    p.ellipse(tuple(round(v * s) for v in (cx-r, cy-r, cx+r, cy+r)), fill, outline, width*s)


def color_mix(a, b, weight):
    return tuple(round(x+(y-x)*weight) for x, y in zip(a, b))


for i, color in enumerate(skin["colors"]):
    tint = ImageColor.getrgb(color)
    pale, dark = color_mix(tint, (255,255,255), .58), color_mix(tint, (22,20,24), .66)

    def disc(p, w, h):
        x, y = w / 2, h / 2
        ring(p, x, y, 52, "#15131b", pale, 3)
        ring(p, x, y, 46, tint)
        for radius in range(44, 5, -2):
            ring(p, x, y-2, radius, color_mix(tint, pale, (44-radius)/96))
        ring(p, x, y, 22, None, dark, 2)
        ring(p, x, y, 7, pale)

    def receptor(p, w, h, active=False):
        x, y = w / 2, h / 2
        ring(p, x, y, 50, color_mix(dark, tint, .28) if active else "#15131b", tint, 4)
        ring(p, x, y, 39, None, pale if active else dark, 2)
        if active:
            ring(p, x, y, 13, pale)

    for role, paint in (("tap", disc), ("idle", receptor),
                         ("pressed", lambda p,w,h: receptor(p,w,h,True)),
                         ("splash", lambda p,w,h: ring(p,w/2,h/2,58,None,(*tint,144),5))):
        tile(atlas, skin["sprites"][skin[role][i]], paint)
    tile(holds, skin["holdSprites"][skin["hold"]["head"][i]], disc)
    tile(holds, skin["holdSprites"][skin["hold"]["tail"][i]],
         lambda p,w,h: ring(p,w/2,h*.46,min(w,h)*.43,tint,pale,3))

    def stem(p,w,h):
        s = p._scale
        for frac, col in ((.33, dark), (.27, tint), (.17, pale), (.10, tint)):
            p.rectangle((round((.5-frac)*w*s),0,round((.5+frac)*w*s),h*s), fill=col)
    tile(holds, skin["holdSprites"][skin["hold"]["body"][i]], stem)

atlas.save(folder / skin["atlas"], optimize=True)
holds.save(folder / skin["holdAtlas"], optimize=True)
manifest_path.unlink()
manifest_path.write_text(json.dumps(skin, indent=2)+"\n")
