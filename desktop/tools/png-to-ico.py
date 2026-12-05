"""Convert tools/app-icon.png into app/app.ico with the standard Windows sizes."""
from pathlib import Path
from PIL import Image

here = Path(__file__).resolve().parent
src = here / "app-icon.png"
dst = here.parent / "app" / "app.ico"

sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
img = Image.open(src).convert("RGBA")
img.save(dst, format="ICO", sizes=sizes)
print(f"wrote {dst} from {src} at sizes {', '.join(str(s[0]) for s in sizes)}")
