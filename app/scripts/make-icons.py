"""由 docs/logo/source.png（浮光）產生網站、Android、iPhone 的所有圖示。

用法：python3 app/scripts/make-icons.py（需要 Pillow 與 numpy）
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "app"
BG = (10, 20, 35)

# 把圖形從純色底分離成透明圖層，再裁到圖形邊界
src = np.asarray(Image.open(ROOT / "docs/logo/source.png").convert("RGB")).astype(np.float32)
bg = np.array(BG, np.float32)
alpha = np.clip((src[..., 0] - 24) / 180, 0, 1)
a = np.maximum(alpha, 1e-3)[..., None]
rgb = np.clip((src - bg * (1 - a)) / a, 0, 255)
mark = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), "RGBA")
mark = mark.crop(mark.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox())


def place(size, width, color=None):
    """透明畫布，圖形寬度佔 width，置中。"""
    w = round(size * width)
    m = mark.resize((w, round(w * mark.height / mark.width)), Image.LANCZOS)
    if color:
        solid = Image.new("RGBA", m.size, color + (0,))
        solid.putalpha(m.getchannel("A"))
        m = solid
    out = Image.new("RGBA", (size, size), (color or BG) + (0,))
    out.paste(m, ((size - m.width) // 2, (size - m.height) // 2))
    return out


def solid(size, width):
    out = Image.new("RGBA", (size, size), BG + (255,))
    out.alpha_composite(place(size, width))
    return out.convert("RGB")


solid(1024, 0.80).save(APP / "assets/icon.png")
solid(256, 0.84).save(APP / "assets/logo.png")
solid(48, 0.90).save(APP / "assets/favicon.png")
solid(180, 0.80).save(APP / "public/apple-touch-icon.png")
solid(192, 0.80).save(APP / "public/icon-192.png")
solid(512, 0.80).save(APP / "public/icon-512.png")
# maskable 與 Android 自適應圖示會被裁成圓形，圖形要留在安全範圍內
solid(512, 0.72).save(APP / "public/icon-maskable-512.png")
place(1024, 0.55).save(APP / "assets/android-icon-foreground.png")
place(432, 0.55, (255, 255, 255)).save(APP / "assets/android-icon-monochrome.png")
Image.new("RGB", (1024, 1024), BG).save(APP / "assets/android-icon-background.png")
place(1024, 0.55).save(APP / "assets/splash-icon.png")
