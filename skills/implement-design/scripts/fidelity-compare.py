#!/usr/bin/env python3
"""Side-by-side design|build stitch and accent colour sampling.

Local working tool for design-fidelity evaluation. Stitch design (left) and
build (right) into one PNG and inspect it at full size. Sample fills at given
coordinates (left, centre, right along a span for gradients) and exit non-zero
when a pair differs beyond --tolerance.

PR bodies still embed app shots only — do not paste these composites into GitHub.
Stdlib only (no Pillow).
"""

from __future__ import annotations

import argparse
import json
import re
import struct
import sys
import zlib
from pathlib import Path
from typing import Iterable, Sequence

DEFAULT_TOLERANCE = 18.0
PNG_SIG = b"\x89PNG\r\n\x1a\n"


Rgb = tuple[int, int, int]


class PngError(ValueError):
    pass


def parse_rgb(text: str) -> Rgb:
    text = text.strip()
    if text.startswith("#"):
        h = text[1:]
        if len(h) == 3:
            h = "".join(ch * 2 for ch in h)
        if len(h) != 6:
            raise ValueError(f"bad hex colour: {text}")
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    m = re.fullmatch(r"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)", text)
    if m:
        return int(m.group(1)), int(m.group(2)), int(m.group(3))
    raise ValueError(f"bad colour: {text}")


def format_rgb(rgb: Sequence[int]) -> str:
    return f"rgb({int(rgb[0])}, {int(rgb[1])}, {int(rgb[2])})"


def colour_distance(a: Sequence[int], b: Sequence[int]) -> float:
    return (sum((int(a[i]) - int(b[i])) ** 2 for i in range(3))) ** 0.5


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def _read_chunks(data: bytes) -> list[tuple[bytes, bytes]]:
    if not data.startswith(PNG_SIG):
        raise PngError("not a PNG")
    pos = len(PNG_SIG)
    chunks: list[tuple[bytes, bytes]] = []
    while pos + 12 <= len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        tag = data[pos + 4 : pos + 8]
        start = pos + 8
        end = start + length
        if end + 4 > len(data):
            raise PngError("truncated PNG chunk")
        payload = data[start:end]
        crc = struct.unpack(">I", data[end : end + 4])[0]
        expect = zlib.crc32(tag + payload) & 0xFFFFFFFF
        if crc != expect:
            raise PngError(f"bad PNG CRC in {tag!r}")
        chunks.append((tag, payload))
        pos = end + 4
        if tag == b"IEND":
            break
    return chunks


def load_png(path: Path) -> tuple[int, int, list[Rgb]]:
    """Return (width, height, RGB pixels row-major). Alpha is composited on white."""
    chunks = _read_chunks(Path(path).read_bytes())
    if not chunks or chunks[0][0] != b"IHDR":
        raise PngError("missing IHDR")
    w, h, bit_depth, color_type, compression, filt, interlace = struct.unpack(
        ">IIBBBBB", chunks[0][1]
    )
    if compression != 0 or filt != 0:
        raise PngError("unsupported PNG compression/filter method")
    if interlace != 0:
        raise PngError("interlaced PNG is not supported")
    if bit_depth != 8:
        raise PngError(f"unsupported PNG bit depth {bit_depth}")
    if color_type not in (0, 2, 4, 6):
        raise PngError(f"unsupported PNG colour type {color_type}")
    idat = b"".join(payload for tag, payload in chunks if tag == b"IDAT")
    raw = zlib.decompress(idat)
    channels = {0: 1, 2: 3, 4: 2, 6: 4}[color_type]
    stride = w * channels
    expected = (stride + 1) * h
    if len(raw) < expected:
        raise PngError("decompressed PNG is short")
    prev = bytearray(stride)
    pixels: list[Rgb] = []
    offset = 0
    for _ in range(h):
        ftype = raw[offset]
        offset += 1
        row = bytearray(raw[offset : offset + stride])
        offset += stride
        if ftype == 1:
            for i in range(stride):
                left = row[i - channels] if i >= channels else 0
                row[i] = (row[i] + left) & 255
        elif ftype == 2:
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 255
        elif ftype == 3:
            for i in range(stride):
                left = row[i - channels] if i >= channels else 0
                row[i] = (row[i] + ((left + prev[i]) // 2)) & 255
        elif ftype == 4:
            for i in range(stride):
                left = row[i - channels] if i >= channels else 0
                up = prev[i]
                ul = prev[i - channels] if i >= channels else 0
                row[i] = (row[i] + _paeth(left, up, ul)) & 255
        elif ftype != 0:
            raise PngError(f"unsupported PNG filter {ftype}")
        prev = bytearray(row)
        if color_type == 2:
            for i in range(0, stride, 3):
                pixels.append((row[i], row[i + 1], row[i + 2]))
        elif color_type == 6:
            for i in range(0, stride, 4):
                r, g, b, a = row[i], row[i + 1], row[i + 2], row[i + 3]
                pixels.append(
                    (
                        (r * a + 255 * (255 - a) + 127) // 255,
                        (g * a + 255 * (255 - a) + 127) // 255,
                        (b * a + 255 * (255 - a) + 127) // 255,
                    )
                )
        elif color_type == 0:
            for v in row:
                pixels.append((v, v, v))
        else:  # gray + alpha
            for i in range(0, stride, 2):
                v, a = row[i], row[i + 1]
                pixels.append(
                    ((v * a + 255 * (255 - a) + 127) // 255,) * 3
                )
    return w, h, pixels


def write_png(path: Path, width: int, height: int, pixels: Sequence[Rgb]) -> None:
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        base = y * width
        for x in range(width):
            r, g, b = pixels[base + x]
            raw.extend((r & 255, g & 255, b & 255))

    def chunk(tag: bytes, payload: bytes) -> bytes:
        crc = zlib.crc32(tag + payload) & 0xFFFFFFFF
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png = PNG_SIG + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(
        b"IEND", b""
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)


def crop_top(width: int, height: int, pixels: Sequence[Rgb], chrome_top: int) -> tuple[int, int, list[Rgb]]:
    top = min(max(0, chrome_top), max(0, height - 1))
    if top <= 0:
        return width, height, list(pixels)
    return width, height - top, list(pixels[top * width :])


def resize_to_height(width: int, height: int, pixels: Sequence[Rgb], new_height: int) -> tuple[int, int, list[Rgb]]:
    if height == new_height:
        return width, height, list(pixels)
    ratio = new_height / height
    new_width = max(1, int(round(width * ratio)))
    out: list[Rgb] = []
    for y in range(new_height):
        src_y = min(height - 1, int(y * height / new_height))
        row = src_y * width
        for x in range(new_width):
            src_x = min(width - 1, int(x * width / new_width))
            out.append(pixels[row + src_x])
    return new_width, new_height, out


def stitch_side_by_side(
    left: tuple[int, int, Sequence[Rgb]],
    right: tuple[int, int, Sequence[Rgb]],
    *,
    gap: int = 8,
    label_h: int = 28,
) -> tuple[int, int, list[Rgb]]:
    height = max(left[1], right[1])
    lw, lh, lp = resize_to_height(*left, height)
    rw, rh, rp = resize_to_height(*right, height)
    width = lw + gap + rw
    bg: Rgb = (18, 18, 20)
    left_bar: Rgb = (40, 90, 160)
    right_bar: Rgb = (40, 140, 90)
    out: list[Rgb] = []
    for y in range(label_h + height):
        for x in range(width):
            if y < label_h:
                out.append(left_bar if x < lw else right_bar if x >= lw + gap else bg)
            elif x < lw:
                out.append(lp[(y - label_h) * lw + x])
            elif x < lw + gap:
                out.append(bg)
            else:
                out.append(rp[(y - label_h) * rw + (x - lw - gap)])
    return width, label_h + height, out


def _to_index(value: float, size: int, *, normalised: bool) -> int:
    if normalised:
        return min(size - 1, max(0, int(round(value * (size - 1)))))
    return min(size - 1, max(0, int(round(value))))


def sample_points(
    width: int,
    height: int,
    pixels: Sequence[Rgb],
    points: Iterable[tuple[float, float]],
) -> list[Rgb]:
    """Sample at normalised (x, y) in 0..1, or absolute pixels if either coord is > 1."""
    out: list[Rgb] = []
    for x, y in points:
        normalised = 0 <= x <= 1 and 0 <= y <= 1
        ix = _to_index(x, width, normalised=normalised)
        iy = _to_index(y, height, normalised=normalised)
        out.append(pixels[iy * width + ix])
    return out


def sample_gradient_span(
    width: int,
    height: int,
    pixels: Sequence[Rgb],
    *,
    y: float,
    x0: float,
    x1: float,
) -> list[Rgb]:
    mid = (x0 + x1) / 2
    return sample_points(width, height, pixels, [(x0, y), (mid, y), (x1, y)])


def compare_samples(
    design_samples: Sequence[Sequence[int]],
    build_samples: Sequence[Sequence[int]],
    *,
    tolerance: float = DEFAULT_TOLERANCE,
) -> dict:
    if len(design_samples) != len(build_samples):
        raise ValueError("design and build sample counts differ")
    pairs = []
    max_delta = 0.0
    ok = True
    for i, (design, build) in enumerate(zip(design_samples, build_samples)):
        delta = colour_distance(design, build)
        max_delta = max(max_delta, delta)
        match = delta <= tolerance
        ok = ok and match
        pairs.append(
            {
                "point": i,
                "design": format_rgb(design),
                "build": format_rgb(build),
                "delta": round(delta, 2),
                "status": "matches" if match else f"differs: Δ={delta:.1f}",
            }
        )
    return {
        "ok": ok,
        "tolerance": tolerance,
        "max_delta": round(max_delta, 2),
        "samples": pairs,
        "status": "matches" if ok else f"differs: max Δ={max_delta:.1f}",
    }


def run_compare(
    *,
    design_path: Path,
    build_path: Path,
    out_path: Path | None,
    design_points: list[tuple[float, float]] | None,
    build_points: list[tuple[float, float]] | None,
    design_span: tuple[float, float, float] | None,
    build_span: tuple[float, float, float] | None,
    app_chrome_top: int,
    tolerance: float,
) -> dict:
    dw, dh, dp = load_png(design_path)
    bw, bh, bp = load_png(build_path)
    bw, bh, bp = crop_top(bw, bh, bp, app_chrome_top)

    design_samples: list[Rgb] | None = None
    build_samples: list[Rgb] | None = None
    if design_span is not None:
        y, x0, x1 = design_span
        design_samples = sample_gradient_span(dw, dh, dp, y=y, x0=x0, x1=x1)
    elif design_points:
        design_samples = sample_points(dw, dh, dp, design_points)

    if build_span is not None:
        y, x0, x1 = build_span
        build_samples = sample_gradient_span(bw, bh, bp, y=y, x0=x0, x1=x1)
    elif build_points:
        build_samples = sample_points(bw, bh, bp, build_points)

    if (design_samples is None) ^ (build_samples is None):
        raise ValueError("sample flags must be given for both design and build")

    if design_samples is not None and build_samples is not None:
        result = compare_samples(design_samples, build_samples, tolerance=tolerance)
    else:
        result = {
            "ok": True,
            "tolerance": tolerance,
            "max_delta": None,
            "samples": [],
            "status": "not checked",
        }

    result["design"] = str(design_path)
    result["build"] = str(build_path)
    result["design_size"] = [dw, dh]
    result["build_size"] = [bw, bh]

    if out_path is not None:
        sw, sh, sp = stitch_side_by_side((dw, dh, dp), (bw, bh, bp))
        write_png(out_path, sw, sh, sp)
        result["side_by_side"] = str(out_path)
        result["side_by_side_size"] = [sw, sh]

    return result


def _parse_point(text: str) -> tuple[float, float]:
    parts = text.split(",")
    if len(parts) != 2:
        raise argparse.ArgumentTypeError("point must be x,y")
    return float(parts[0]), float(parts[1])


def _parse_span(text: str) -> tuple[float, float, float]:
    parts = text.split(",")
    if len(parts) != 3:
        raise argparse.ArgumentTypeError("span must be y,x0,x1 (normalised 0..1 or px)")
    return float(parts[0]), float(parts[1]), float(parts[2])


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--design", required=True, type=Path, help="Design / preview PNG (left)")
    parser.add_argument("--build", required=True, type=Path, help="Implemented-app PNG (right)")
    parser.add_argument("--out", type=Path, help="Write design|build side-by-side PNG")
    parser.add_argument(
        "--design-point",
        action="append",
        type=_parse_point,
        default=[],
        dest="design_points",
        help="Design sample x,y (0..1 or px). Repeatable.",
    )
    parser.add_argument(
        "--build-point",
        action="append",
        type=_parse_point,
        default=[],
        dest="build_points",
        help="Build sample x,y after chrome crop (0..1 or px). Repeatable.",
    )
    parser.add_argument(
        "--design-span",
        type=_parse_span,
        help="Design gradient span y,x0,x1 — samples left, centre, right",
    )
    parser.add_argument(
        "--build-span",
        type=_parse_span,
        help="Build gradient span y,x0,x1 (coords after --app-chrome-top crop)",
    )
    parser.add_argument(
        "--span",
        type=_parse_span,
        help="Shorthand: same y,x0,x1 on design and cropped build (aligned layouts only)",
    )
    parser.add_argument(
        "--point",
        action="append",
        type=_parse_point,
        default=[],
        dest="shared_points",
        help="Shorthand: same x,y on design and cropped build. Repeatable.",
    )
    parser.add_argument(
        "--app-chrome-top",
        type=int,
        default=0,
        help="Pixels to crop from the top of headed app shots (address bar)",
    )
    parser.add_argument("--tolerance", type=float, default=DEFAULT_TOLERANCE)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(list(argv) if argv is not None else None)

    design_span = args.design_span or args.span
    build_span = args.build_span or args.span
    design_points = args.design_points or args.shared_points
    build_points = args.build_points or args.shared_points
    if not args.out and not (design_span or design_points):
        parser.error("need --out (stitch) and/or sample flags (--design-span / --design-point / --span / --point)")
    if (bool(design_span or design_points)) != (bool(build_span or build_points)):
        parser.error("sample flags must cover both design and build")

    try:
        result = run_compare(
            design_path=args.design,
            build_path=args.build,
            out_path=args.out,
            design_points=design_points or None,
            build_points=build_points or None,
            design_span=design_span,
            build_span=build_span,
            app_chrome_top=args.app_chrome_top,
            tolerance=args.tolerance,
        )
    except (OSError, PngError, ValueError) as exc:
        print(f"fidelity-compare: {exc}", file=sys.stderr)
        return 2

    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print(result["status"])
        for sample in result["samples"]:
            print(
                f"  [{sample['point']}] design={sample['design']}  build={sample['build']}  "
                f"Δ={sample['delta']}  {sample['status']}"
            )
        if result.get("side_by_side"):
            print(f"side-by-side: {result['side_by_side']}")

    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
