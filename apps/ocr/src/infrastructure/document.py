from contextlib import closing
from dataclasses import dataclass
from io import BytesIO

import pypdfium2 as pdfium
from PIL import Image, ImageOps

MAX_EDGE = 2400
MAX_IMAGE_PIXELS = 40_000_000
IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}


class DocumentError(ValueError):
    pass


@dataclass
class DocumentPage:
    image: Image.Image
    number: int
    pages: int


def open_page(data: bytes, number: int) -> DocumentPage:
    if data.startswith(b"%PDF-"):
        try:
            with pdfium.PdfDocument(data) as document:
                pages = len(document)
                if not 1 <= number <= pages:
                    raise DocumentError(f"ページ番号は1〜{pages}を指定してください。")
                with closing(document[number - 1]) as page:
                    width, height = page.get_size()
                    if min(width, height) <= 0:
                        raise DocumentError("PDF のページサイズを読み取れません。")
                    scale = min(2.5, MAX_EDGE / max(width, height))
                    with closing(page.render(scale=scale)) as bitmap:
                        return DocumentPage(
                            bitmap.to_pil().convert("RGB"), number, pages
                        )
        except pdfium.PdfiumError:
            raise DocumentError(
                "読み取れる、パスワードなしの PDF を選んでください。"
            ) from None

    try:
        with Image.open(BytesIO(data)) as image:
            if image.format not in IMAGE_FORMATS:
                raise DocumentError("PNG、JPEG、WebP、PDF に対応しています。")
            if image.width * image.height > MAX_IMAGE_PIXELS:
                raise DocumentError("画像は4,000万画素以下にしてください。")
            page_image = ImageOps.exif_transpose(image).convert("RGBA")
            page_image.thumbnail((MAX_EDGE, MAX_EDGE))
            background = Image.new("RGB", page_image.size, "white")
            background.paste(page_image, mask=page_image.getchannel("A"))
            return DocumentPage(background, 1, 1)
    except (OSError, Image.DecompressionBombError):
        raise DocumentError(
            "画像を読み取れません。PNG、JPEG、WebP、PDF を選んでください。"
        ) from None
