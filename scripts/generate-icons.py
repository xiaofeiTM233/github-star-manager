"""从 assets/icon-source.png 生成 public/icon-*.png，用法：python scripts/generate-icons.py"""

import os

from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, 'assets', 'icon-source.png')
OUT_DIR = os.path.join(ROOT, 'public')
SIZES = (16, 32, 48, 128)

# 小尺寸缩放后会发糊，轻微锐化让星形边缘站住；48 以上本身足够清晰，不再锐化
SHARPEN = {16: 90, 32: 90, 48: 0, 128: 0}


def load_content():
    source = Image.open(SOURCE).convert('RGBA')
    alpha = source.getchannel('A').point(lambda value: 255 if value > 0 else 0)
    # 裁掉透明边距，圆角方块要铺满整个图标，否则浏览器按外层尺寸放大时会显得缩在左上角
    return source.crop(alpha.getbbox())


def render(content, pixels):
    glyph = content.resize((pixels, pixels), Image.LANCZOS)
    if SHARPEN.get(pixels):
        glyph = glyph.filter(
            ImageFilter.UnsharpMask(radius=pixels * 0.06, percent=SHARPEN[pixels], threshold=0)
        )
    return glyph


def main():
    content = load_content()
    for pixels in SIZES:
        render(content, pixels).save(os.path.join(OUT_DIR, f'icon-{pixels}.png'))


if __name__ == '__main__':
    main()
