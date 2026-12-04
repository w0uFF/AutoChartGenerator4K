"""Stage the pinned game and runtime dependencies into the Android app."""
from pathlib import Path
import re
import shutil
import sys

web = Path(sys.argv[1]).resolve()
main = Path(__file__).resolve().parent / "app" / "src" / "main"
dest = main / "assets" / "web"
if dest.exists():
    shutil.rmtree(dest)
dest.mkdir(parents=True)
html = (web / "index.html").read_bytes()
shutil.copy2(web / "index.html", dest)
shutil.copy2(web / "style.css", dest)
shutil.copytree(web / "assets", dest / "assets")
shutil.copytree(web / "licenses", dest / "licenses", dirs_exist_ok=True) if (web / "licenses").is_dir() else None
shutil.copytree(web / "runtime", dest / "runtime",
                ignore=lambda _path, names: {name for name in names if name.startswith("game-")})
game = re.findall(rb'src="(runtime/game-[\w.-]+\.js)"', html)
if len(game) != 1:
    raise SystemExit("Expected one game runtime in index.html")
runtime = game[0].decode("ascii")
shutil.copy2(web / runtime, dest / runtime)
for rel in re.findall(rb'(?:src|href)="((?:runtime|assets)/[^"?]+)', html):
    if not (dest / rel.decode()).is_file():
        raise SystemExit(f"Entry point references missing asset: {rel!r}")

rows = [f"{file.relative_to(dest).as_posix()}\t{file.stat().st_size}" for file in sorted(dest.rglob("*")) if file.is_file()]
(main / "assets" / "bundled-files.tsv").write_text("\n".join(rows) + "\n")
mark = main / "res" / "drawable" / "wuffbeat_mark.webp"
mark.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(dest / "assets" / "wuffbeat" / "mark.webp", mark)
print(f"Staged {runtime}, {len(rows)} bundled files.")
