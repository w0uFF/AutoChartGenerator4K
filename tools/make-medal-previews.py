"""Generate compact Campaign previews from the shipped reward sprite atlases."""
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / "assets" / "skins"
for name in ("classic-bars", "copper-signal", "vinyl-gold"):
    folder = ROOT / name
    skin = json.loads((folder / "manifest.json").read_text())
    atlas = Image.open(folder / skin["atlas"]).convert("RGBA")
    preview = Image.new("RGBA", (288, 140), "#171413")
    draw = ImageDraw.Draw(preview)

    def put(key, center, width, max_height):
        x, y, w, h = skin["sprites"][key]
        art = atlas.crop((x, y, x + w, y + h))
        scale = min(width / w, max_height / h)
        art = art.resize((round(w * scale), round(h * scale)), Image.Resampling.LANCZOS)
        preview.alpha_composite(art, (center[0] - art.width // 2, center[1] - art.height // 2))

    if name == "vinyl-gold":
        draw.rounded_rectangle((13, 12, 274, 128), radius=13, fill="#221b17", outline="#48392f", width=2)
        put(skin["hud"]["combo"], (144, 43), 146, 38)
        put(skin["judgments"]["Perfect"], (144, 92), 230, 46)
    else:
        for i in range(4):
            x = 35 + 55 * i
            draw.rectangle((x, 0, x + 54, 139), fill="#231d1c" if i % 2 else "#2b2321")
            draw.line((x, 0, x, 139), fill="#514138")
        draw.line((35, 115, 254, 115), fill="#836553", width=2)
        for i, y in enumerate((46, 74, 29, 59)):
            put(skin["tap"][i], (62 + i * 55, y), 44, 37)
            put(skin["idle"][i], (62 + i * 55, 115), 44, 30)
    preview.convert("RGB").save(folder / "reward-preview.webp", "WEBP", quality=88, method=6)
