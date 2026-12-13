"""Prepare JIN2's GOOD LUCK model for the dependency-free browser renderer.

Uses the original model/layout/sprites, not a replacement clover drawing.
Pass the original GOOD-LUCK directory as the first argument.
OpenCV is preferred. The Pillow/SciPy adapter makes the export reproducible
in environments where OpenCV cannot be installed; boundary sampling can vary
by a pixel between adapters. No Python is required to view the exported site.
"""
from __future__ import annotations

import base64
import importlib.util
import io
import json
from pathlib import Path
import sys
import types

import numpy as np
from PIL import Image, ImageDraw


def fallback_cv():
    from scipy.ndimage import distance_transform_edt, gaussian_filter

    class Adapter:
        IMREAD_UNCHANGED = -1
        LINE_AA = 16
        DIST_L2 = 2
        INTER_AREA = 3
        INTER_LINEAR = 1

        @staticmethod
        def imread(path, _):
            return np.asarray(Image.open(path).convert("RGBA"))[:, :, [2, 1, 0, 3]]

        @staticmethod
        def fillPoly(dst, contours, value, lineType=None, shift=0):
            scale = 4
            img = Image.new("L", (dst.shape[1] * scale, dst.shape[0] * scale))
            draw = ImageDraw.Draw(img)
            for contour in contours:
                points = [tuple(p * scale / (2 ** shift)) for p in contour]
                draw.polygon(points, fill=value)
            dst[:] = np.asarray(img.resize((dst.shape[1], dst.shape[0]), Image.Resampling.BOX))

        @staticmethod
        def polylines(dst, contours, closed, value, width, lineType=None, shift=0):
            scale = 4
            img = Image.new("L", (dst.shape[1] * scale, dst.shape[0] * scale))
            draw = ImageDraw.Draw(img)
            for contour in contours:
                points = [tuple(p * scale / (2 ** shift)) for p in contour]
                draw.line(points, fill=value, width=width * scale, joint="curve")
                radius = width * scale / 2
                for x, y in (points[0], points[-1]):
                    draw.ellipse((x-radius, y-radius, x+radius, y+radius), fill=value)
            dst[:] = np.asarray(img.resize((dst.shape[1], dst.shape[0]), Image.Resampling.BOX))

        @staticmethod
        def distanceTransform(a, *_):
            return distance_transform_edt(a).astype(np.float32)

        @staticmethod
        def GaussianBlur(a, _, sigma):
            return gaussian_filter(a, sigma=sigma, mode="mirror")

        @staticmethod
        def resize(a, size, interpolation=3):
            mode = Image.Resampling.BOX if interpolation == 3 else Image.Resampling.BILINEAR
            return np.asarray(Image.fromarray(a).resize(size, mode)).copy()

    return Adapter()


def png_url(array):
    output = io.BytesIO()
    Image.fromarray(array).save(output, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(output.getvalue()).decode()


def main():
    original = Path(sys.argv[1]).resolve()
    destination = Path(__file__).resolve().parent.parent / "assets" / "clover-data.js"
    try:
        import cv2
        backend = "opencv"
    except ImportError:
        cv2 = fallback_cv()
        sys.modules["cv2"] = cv2
        backend = "pillow-scipy"
    # Window code is never called. The source's geometry, layout and sprite
    # functions are evaluated unchanged, including its deterministic selection.
    sys.modules.setdefault("pygame", types.ModuleType("pygame"))
    spec = importlib.util.spec_from_file_location("jin2_original", original / "good_luck.py")
    model = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(model)
    w, h = model.W, model.H

    maps = []
    for side in (0, 1):
        pixels = np.zeros((h, w, 4), np.uint8)
        for row, j, idx, x, width, y, k in model.LAYOUT[side]:
            sprite = model.sprite(idx, k)
            sh, sw = sprite.shape
            x0, y0 = int(x + width / 2 - sw / 2), int(y - sh / 2)
            xl, yt, xr, yb = max(0, x0), max(0, y0), min(w, x0+sw), min(h, y0+sh)
            if xr <= xl or yb <= yt:
                continue
            src = sprite[yt-y0:yb-y0, xl-x0:xr-x0]
            value = np.round(src * 255).astype(np.uint8)
            region = pixels[yt:yb, xl:xr]
            replace = value > region[:, :, 0]
            start = .1 + ((row * 7919 + j * 104729 + side * 31) % 997) / 997 * (model.BUILD - .6)
            progress = np.arange(xl-x0, xr-x0) / max(sw, 1)
            if model.PHRASES[idx][0] in model.RTL:
                progress = 1-progress
            region[:, :, 0][replace] = value[replace]
            region[:, :, 1][replace] = round(start / model.BUILD * 255)
            progress = np.broadcast_to(np.round(progress * 255).astype(np.uint8), value.shape)
            region[:, :, 2][replace] = progress[replace]
            region[:, :, 3][replace] = 255
        maps.append(png_url(pixels))

    sides = []
    for end in (0, 1):
        layer = np.zeros((h, model.WD, 4), np.uint8)
        for row, y in enumerate(model.SIDE_ROWS):
            for tries in range(model.N):
                idx = (row * 17 + end * 41 + tries * 3) % model.N
                k = min(model._k, (model.WD-6) / model.SPRITES[idx].shape[1])
                if k >= model._k * .55:
                    break
            a = model.sprite(idx, k)
            sh, sw = a.shape
            x0, y0 = int(model.WD/2-sw/2), int(y-sh/2)
            if not (0 <= y0 and y0+sh <= h and x0 >= 0):
                continue
            start = .1 + ((row * 6007 + end * 911) % 997) / 997 * (model.BUILD-.6)
            region = layer[y0:y0+sh, x0:x0+sw]
            region[:, :, 0] = np.maximum(region[:, :, 0], np.round(a*255).astype(np.uint8))
            region[:, :, 1] = round(start / model.BUILD*255)
            region[:, :, 2] = np.round(np.arange(sw)[None, :] / sw * 255).astype(np.uint8)
            region[:, :, 3] = 255
        sides.append(png_url(layer))

    # R/G retain 16-bit depth; B is edge thickness; A is the silhouette.
    # Keep visible pixels opaque so browser image decoding preserves the data.
    depth = np.round(model.Z * 512).clip(0, 65535).astype(np.uint16)
    field = np.stack([depth >> 8, depth & 255,
                      np.round(model.smooth((model.RAD-.55)/.4)*255),
                      model.INSIDE.astype(np.uint8)*255], -1).astype(np.uint8)
    norm = np.sqrt(model.ZX**2 + model.ZY**2 + 1)
    normals = np.stack([-model.ZX/norm, model.ZY/norm, 1/norm], -1)
    normals = np.round((normals*.5+.5)*255).clip(0,255).astype(np.uint8)

    # Each side is a literal extrusion of the original scan-line endpoints.
    side_vertices = [[], []]
    for y, run in model.RUNS:
        for end, xe in ((0, int(run[0])), (1, int(run[-1]))):
            ze = max(float(model.Z[y, xe]), model.WALL*.8)
            zs = (-ze, ze) if end else (ze, -ze)
            quad = [(xe, y, zs[0], 0, y/h), (xe, y, zs[1], 1, y/h),
                    (xe, y+1.1, zs[1], 1, (y+1.1)/h), (xe, y+1.1, zs[0], 0, (y+1.1)/h)]
            for idx in (0,1,2,0,2,3):
                side_vertices[end].extend(quad[idx])
    side_mesh = [base64.b64encode(np.asarray(v,dtype='<f4').tobytes()).decode() for v in side_vertices]

    front = np.zeros((h,w,4),np.uint8)
    alpha = (model.texture(4, 0)[0] * 255).clip(0,255).astype(np.uint8)
    for i,c in enumerate((150,222,168)):
        front[:,:,i]=c
    front[:,:,3]=alpha
    fallback = png_url(front)
    payload = dict(width=w, height=h, phrases=model.N, backend=backend,
                   faces=maps, sides=sides, field=png_url(field), normals=png_url(normals),
                   sideMesh=side_mesh, glints=model.GLINTS.tolist(), fallback=fallback,
                   source="JIN2 · @jin_22ee · GOOD LUCK · 2026")
    destination.write_text("/* Derived from JIN2's GOOD LUCK. See licenses/JIN2-LICENSE.txt. */\nwindow.CLOVER_ART=" + json.dumps(payload,separators=(',',':')) + ";\n",encoding="utf-8")
    Image.fromarray(front).save(destination.with_name("clover-poster.png"))
    print(f"Exported {model.N} language sprites; {len(model.LAYOUT[0])} front phrases; backend {backend}")
    print(f"Browser artwork payload: {destination.stat().st_size:,} bytes")


if __name__ == '__main__':
    main()
