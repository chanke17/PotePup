#!/usr/bin/env python3
"""
PotePup V1 Four-Breed 1:1 Pure-Vector Layered SVG Extractor
-----------------------------------------------------------
Converts the four approved ChatGPT original breed illustrations
(golden, samoyed, husky, malamute) into 100% pure-vector, articulated,
multi-layer SVG skeletons stored in app/renderer/js/breed_vectors.js.

Strictly processes ONLY the four approved ChatGPT original drawings.
Zero raster images, zero base64 PNGs, zero external dependencies at runtime.
"""

import json
import os
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

REPO_ROOT = Path(__file__).resolve().parents[1]
OUT_JS = REPO_ROOT / "app" / "renderer" / "js" / "breed_vectors.js"
RAW_BREEDS_DIR = Path(os.environ.get("POTEPUP_RAW_BREEDS_DIR", REPO_ROOT / "assets" / "raw-breeds"))

SOURCES = {
    "golden": RAW_BREEDS_DIR / "01-golden.png",
    "samoyed": RAW_BREEDS_DIR / "02-samoyed.png",
    "husky": RAW_BREEDS_DIR / "03-husky.png",
    "malamute": RAW_BREEDS_DIR / "04-malamute.png",
}

DOG_SIZE = 416
WORK_SIZE = 832  # 2x supersampled working grid (0.5px precision in 416 space)
WS = WORK_SIZE / DOG_SIZE  # 2.0


def smooth_closed_contour(pts: np.ndarray, passes: int = 3) -> np.ndarray:
    """Periodic 3-tap binomial smoothing on closed 2D polygon (N, 2)."""
    p = pts.astype(np.float64).copy()
    if len(p) < 6:
        return p
    for _ in range(passes):
        p = 0.25 * np.roll(p, 1, axis=0) + 0.50 * p + 0.25 * np.roll(p, -1, axis=0)
    return p


def polygon_to_cubic_bezier_path(pts: np.ndarray, tension: float = 0.175) -> str:
    """Convert closed 2D polygon in 416 space into compact C1 cubic Bezier SVG path (.1f precision)."""
    n = len(pts)
    if n < 3:
        return ""
    parts = [f"M{pts[0, 0]:.1f},{pts[0, 1]:.1f}"]
    for i in range(n):
        p0 = pts[(i - 1) % n]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n]
        c1 = p1 + (p2 - p0) * tension
        c2 = p2 - (p3 - p1) * tension
        parts.append(f"C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}")
    parts.append("Z")
    return " ".join(parts)


def mask_to_svg_path(
    scalar_field: np.ndarray,
    threshold: float = 0.5,
    simplify_eps: float = 0.55,
    smooth_passes: int = 3,
    min_area_416: float = 5.0,
    blur_sigma_416: float = 0.65,
) -> str:
    """
    Extract smooth closed cubic Bezier SVG path(s) from an 832x832 float32 [0,1] field,
    returning coordinates in 416x416 space. Supports exterior rings and interior holes (evenodd).
    """
    h, w = scalar_field.shape
    field = scalar_field.astype(np.float32)
    if blur_sigma_416 > 0:
        field = cv2.GaussianBlur(field, (0, 0), sigmaX=blur_sigma_416 * WS * 0.55)
    up = cv2.resize(field, (w * 2, h * 2), interpolation=cv2.INTER_CUBIC)
    scale_to_416 = (w * 2) / float(DOG_SIZE)  # 4.0
    binary = (up >= threshold).astype(np.uint8) * 255
    contours, _ = cv2.findContours(binary, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)

    subpaths = []
    for cnt in contours:
        area_416 = cv2.contourArea(cnt) / (scale_to_416 * scale_to_416)
        if area_416 < min_area_416:
            continue
        pts = cnt.reshape(-1, 2).astype(np.float64) / scale_to_416
        pts = smooth_closed_contour(pts, passes=smooth_passes)
        poly = cv2.approxPolyDP(
            (pts * 100.0).astype(np.float32).reshape(-1, 1, 2),
            epsilon=simplify_eps * 100.0,
            closed=True,
        )
        pts_s = poly.reshape(-1, 2).astype(np.float64) / 100.0
        if len(pts_s) < 3:
            continue
        subpaths.append(polygon_to_cubic_bezier_path(pts_s, tension=0.175))
    return " ".join(subpaths)


def interp_curve_y(Y_416: np.ndarray, knots: list[tuple[float, float]]) -> np.ndarray:
    """Piecewise-linear x(y) curve from sorted (y, x) knots in 416 space."""
    ys = np.array([k[0] for k in knots], dtype=np.float32)
    xs = np.array([k[1] for k in knots], dtype=np.float32)
    return np.interp(Y_416, ys, xs)


def extract_silhouette(rgb: np.ndarray, luma: np.ndarray, close_radius_416: float = 5.0) -> tuple[np.ndarray, np.ndarray]:
    """
    Extract exact exterior foreground mask (fg_bool) and stroke-centerline-tucked fur silhouette (sil_f)
    so ZERO light/white fringe peeks outside the warm brown outer stroke on dark backgrounds.
    """
    bg_rgb = np.median(rgb[:20, :20].reshape(-1, 3), axis=0)
    dist_bg = np.sqrt(((rgb - bg_rgb) ** 2).sum(axis=2))
    base = (dist_bg > 15.0).astype(np.uint8)
    r_px = max(2, int(round(close_radius_416 * WS)))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r_px + 1, 2 * r_px + 1))
    dil = cv2.dilate(base, kernel)
    filled = ndimage.binary_fill_holes(dil > 0).astype(np.uint8)
    ero = cv2.erode(filled, kernel)
    fg_raw = ndimage.binary_fill_holes((ero > 0) | (base > 0))

    lbl, n = ndimage.label(fg_raw)
    sizes = [int((lbl == i).sum()) for i in range(1, n + 1)]
    fg = ndimage.binary_fill_holes(lbl == (int(np.argmax(sizes)) + 1))

    dist_in_416 = ndimage.distance_transform_edt(fg) / WS
    dark_ink = fg & (luma < 118.0)
    dist_to_ink_416 = ndimage.distance_transform_edt(~dark_ink) / WS

    # Tuck fur silhouette cleanly to the centerline of outer strokes (0 white halo on dark bg!)
    inward_req = np.where(dist_to_ink_416 <= 3.6, 1.85, 0.45)
    sil = (dist_in_416 > inward_req).astype(np.float32)
    return sil, fg


def filter_large_components(mask_bool: np.ndarray, min_area_416: float) -> np.ndarray:
    lbl, n = ndimage.label(mask_bool)
    if n == 0:
        return mask_bool
    out = np.zeros_like(mask_bool, dtype=bool)
    min_px = min_area_416 * WS * WS
    for i in range(1, n + 1):
        comp = lbl == i
        if comp.sum() >= min_px:
            out |= comp
    return out


def extract_breed(breed_id: str, cfg: dict) -> dict:
    src_path = SOURCES[breed_id]
    im = Image.open(src_path).convert("RGB").resize((WORK_SIZE, WORK_SIZE), Image.Resampling.LANCZOS)
    rgb = np.array(im, dtype=np.float32)
    luma = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]

    Y_px, X_px = np.mgrid[0:WORK_SIZE, 0:WORK_SIZE].astype(np.float32)
    X = X_px / WS
    Y = Y_px / WS

    sil_f, fg_bool = extract_silhouette(rgb, luma, close_radius_416=cfg["close_radius"])

    ink_hi = cfg["ink_hi"]
    ink_lo = cfg["ink_lo"]
    ink_prob = np.clip((ink_hi - luma) / max(ink_hi - ink_lo, 1.0), 0.0, 1.0)
    fg_pad = ndimage.binary_dilation(fg_bool, iterations=int(round(1.5 * WS)))
    ink_prob = np.where(fg_pad, ink_prob, 0.0)

    # Pink tongue mask
    tb = cfg["tongue_box"]
    pink_raw = (
        (X >= tb[0]) & (X <= tb[1]) & (Y >= tb[2]) & (Y <= tb[3])
        & (rgb[:, :, 0] > 188)
        & ((rgb[:, :, 0] - rgb[:, :, 1]) > 36)
        & (rgb[:, :, 1] < 192)
    )
    plbl, pn = ndimage.label(pink_raw)
    if pn > 0:
        psizes = [int((plbl == i).sum()) for i in range(1, pn + 1)]
        pink_mask = plbl == (int(np.argmax(psizes)) + 1)
    else:
        pink_mask = pink_raw
    ink_prob = np.where(pink_mask, 0.0, ink_prob)

    # Facial feature bounding boxes (computed early so coat masks NEVER catch eye/nose/mouth anti-aliasing!)
    le_c = cfg["left_eye"]
    re_c = cfg["right_eye"]
    no_c = cfg["nose"]
    mb = cfg["mouth_box"]

    leye_box = (X >= le_c["cx"] - 10) & (X <= le_c["cx"] + 10) & (Y >= le_c["cy"] - 10) & (Y <= le_c["cy"] + 10)
    reye_box = (X >= re_c["cx"] - 10) & (X <= re_c["cx"] + 10) & (Y >= re_c["cy"] - 10) & (Y <= re_c["cy"] + 10)
    nose_box = (X >= no_c["x0"]) & (X <= no_c["x1"]) & (Y >= no_c["y0"]) & (Y <= no_c["y1"])
    mouth_box = (X >= mb[0]) & (X <= mb[1]) & (Y >= mb[2]) & (Y <= mb[3])
    face_feats_mask = leye_box | reye_box | nose_box | mouth_box
    # Extra padded clean-face mask for Husky & Malamute white muzzle/eye zones (zero AA ghost rings!)
    face_no_coat_mask = (
        (((X - le_c["cx"]) ** 2 + (Y - le_c["cy"]) ** 2) <= 13.5 ** 2)
        | (((X - re_c["cx"]) ** 2 + (Y - re_c["cy"]) ** 2) <= 13.0 ** 2)
        | ((X >= no_c["x0"] - 4) & (X <= no_c["x1"] + 4) & (Y >= no_c["y0"] - 4) & (Y <= no_c["y1"] + 4))
        | ((X >= mb[0] - 4) & (X <= mb[1] + 4) & (Y >= mb[2] - 4) & (Y <= mb[3] + 6))
    )

    # =========================================================================
    # Breed-specific coat patches / watercolor shading / inner ear blush
    # =========================================================================
    coat_layers = {}
    if breed_id == "golden":
        valid_fur = fg_bool & (ink_prob < 0.15) & (~pink_mask)
        valid_fur = ndimage.binary_erosion(valid_fur, iterations=int(round(1.8 * WS)))
        _, idx = ndimage.distance_transform_edt(~valid_fur, return_indices=True)
        fur_filled = rgb[idx[0], idx[1]].copy()
        for c in range(3):
            fur_filled[:, :, c] = ndimage.gaussian_filter(fur_filled[:, :, c], sigma=3.2 * WS)
        b_ch = fur_filled[:, :, 2]
        coat_layers["mid"] = (b_ch < 185.0).astype(np.float32) * fg_bool
        coat_layers["deep"] = (b_ch < 171.0).astype(np.float32) * fg_bool
        coat_layers["hl"] = (b_ch > 199.0).astype(np.float32) * fg_bool
    elif breed_id == "samoyed":
        valid_fur = fg_bool & (ink_prob < 0.15) & (~pink_mask)
        valid_fur = ndimage.binary_erosion(valid_fur, iterations=int(round(1.8 * WS)))
        _, idx = ndimage.distance_transform_edt(~valid_fur, return_indices=True)
        fur_filled = rgb[idx[0], idx[1]].copy()
        for c in range(3):
            fur_filled[:, :, c] = ndimage.gaussian_filter(fur_filled[:, :, c], sigma=2.6 * WS)
        b_ch = fur_filled[:, :, 2]
        coat_layers["soft_shade"] = ((b_ch < 245.5) & (Y > 86.0) & (~face_no_coat_mask)).astype(np.float32) * fg_bool
        ear_blush = (
            (Y < 85.0) & (X > 195.0) & (X < 335.0)
            & (rgb[:, :, 0] > 225) & ((rgb[:, :, 0] - rgb[:, :, 1]) > 14) & ((rgb[:, :, 0] - rgb[:, :, 2]) > 22)
        )
        coat_layers["ear_inner"] = ndimage.binary_dilation(ear_blush, iterations=1).astype(np.float32)
    elif breed_id == "husky":
        # Strictly exclude dilated ink & facial feature AA halos before closing, and keep only real coat regions (>= 65 px^2)!
        near_stroke = ndimage.binary_dilation(ink_prob > 0.35, iterations=int(round(1.6 * WS)))
        coat_raw = (
            fg_bool & (~near_stroke) & (~face_no_coat_mask)
            & (luma > 105.0) & (luma < 175.0)
            & (np.abs(rgb[:, :, 0] - rgb[:, :, 2]) < 22.0)
        )
        coat_clean = filter_large_components(coat_raw, min_area_416=65.0)
        coat_clean = ndimage.binary_dilation(coat_clean, iterations=int(round(2.4 * WS))) & fg_bool & (~face_no_coat_mask)
        coat_clean = ndimage.binary_closing(coat_clean, iterations=int(round(1.4 * WS))) & fg_bool & (~face_no_coat_mask)
        coat_layers["coat_dark"] = coat_clean.astype(np.float32)
        ear_blush = (
            (Y < 86.0) & (X > 210.0) & (X < 336.0)
            & (rgb[:, :, 0] > 225) & ((rgb[:, :, 0] - rgb[:, :, 1]) > 12) & ((rgb[:, :, 0] - rgb[:, :, 2]) > 18)
        )
        coat_layers["ear_inner"] = ndimage.binary_dilation(ear_blush, iterations=1).astype(np.float32)
    elif breed_id == "malamute":
        near_stroke = ndimage.binary_dilation(ink_prob > 0.35, iterations=int(round(1.6 * WS)))
        coat_raw = (
            fg_bool & (~near_stroke) & (~face_no_coat_mask)
            & (luma > 102.0) & (luma < 175.0)
            & ((rgb[:, :, 0] - rgb[:, :, 2]) > 14.0)
        )
        coat_clean = filter_large_components(coat_raw, min_area_416=70.0)
        coat_clean = ndimage.binary_dilation(coat_clean, iterations=int(round(2.4 * WS))) & fg_bool & (~face_no_coat_mask)
        coat_clean = ndimage.binary_closing(coat_clean, iterations=int(round(1.4 * WS))) & fg_bool & (~face_no_coat_mask)
        coat_layers["coat_dark"] = coat_clean.astype(np.float32)
        ear_blush = (
            (Y < 86.0) & (X > 186.0) & (X < 344.0)
            & (rgb[:, :, 0] > 225) & ((rgb[:, :, 0] - rgb[:, :, 1]) > 14) & ((rgb[:, :, 0] - rgb[:, :, 2]) > 20)
        )
        coat_layers["ear_inner"] = ndimage.binary_dilation(ear_blush, iterations=1).astype(np.float32)

    # =========================================================================
    # Anatomical Bone Regions (Tail, Left Ear, Right Ear, Head, Legs, Body)
    # =========================================================================
    # 1) TAIL (L1 behind body): smooth rounded oval overlap tab strictly inside torso interior!
    x_rump = interp_curve_y(Y, cfg["rump_knots"])
    tb_y0, tb_y1 = cfg["tail_y_range"]
    to = cfg["tail_tab_oval"]  # (cx, cy, rx, ry)
    tail_tab = ((((X - to[0]) / to[2]) ** 2 + ((Y - to[1]) / to[3]) ** 2) <= 1.0) & fg_bool
    tail_sil = np.clip(
        sil_f * ((X < x_rump - 0.3) & (Y >= tb_y0) & (Y <= tb_y1)).astype(np.float32)
        + tail_tab.astype(np.float32),
        0.0,
        1.0,
    )
    tail_ink = ink_prob * ((X < x_rump - 2.0) & (Y >= tb_y0) & (Y <= tb_y1))

    # 2) EARS & HEAD
    ear_behind = cfg["ear_behind"]
    if breed_id == "golden":
        x_lear_sep = interp_curve_y(Y, [(40, 239), (90, 246), (145, 256)])
        x_lear_neck_guard = np.where(Y <= 128.0, 180.0, 206.0 + (Y - 128.0) * 1.15)
        lear_vis = (X <= x_lear_sep) & (X >= x_lear_neck_guard) & (Y >= 40) & (Y <= 150) & (X >= 184) & fg_bool
        lear_tab = (((X - 244.0) / 14.0) ** 2 + ((Y - 76.0) / 26.0) ** 2) <= 1.0
        lear_sil = np.clip(sil_f * (lear_vis | (lear_tab & fg_bool)).astype(np.float32), 0.0, 1.0)
        lear_ink = ink_prob * ((X <= x_lear_sep + 2.5) & (X >= x_lear_neck_guard) & (Y >= 40) & (Y <= 150) & (X >= 184))

        x_rear_sep = interp_curve_y(Y, [(20, 316), (60, 328), (118, 344)])
        rear_vis = (X >= x_rear_sep) & (Y >= 20) & (Y <= 116.5) & (X <= 376) & fg_bool
        rear_tab = (((X - 324.0) / 14.0) ** 2 + ((Y - 56.0) / 24.0) ** 2) <= 1.0
        rear_sil = np.clip(sil_f * (rear_vis | (rear_tab & fg_bool)).astype(np.float32), 0.0, 1.0)
        rear_ink = ink_prob * ((X >= x_rear_sep - 2.0) & (Y >= 20) & (Y <= 116.5) & (X <= 376))

        head_ell = (((X - 284.0) / 56.0) ** 2 + ((Y - 94.0) / 72.0) ** 2) <= 1.0
        head_core = ((Y <= 122) & fg_bool & (~lear_vis) & (~rear_vis)) | ((Y <= 168) & (X >= 224) & (X <= 346) & head_ell & fg_bool)
        head_sil = np.clip(sil_f * head_core.astype(np.float32), 0.0, 1.0)
        head_top_ink = ink_prob * (
            ((X >= x_lear_sep - 2.0) & (X <= x_rear_sep + 2.0) & (Y >= 14) & (Y <= 52))
            | ((X >= 256) & (X <= 284) & (Y >= 122) & (Y <= 142))
        )
    else:
        le_box = cfg["lear_box"]
        re_box = cfg["rear_box"]
        y_lear_cut = np.interp(X, [le_box["cut"][0][0], le_box["cut"][1][0]], [le_box["cut"][0][1], le_box["cut"][1][1]])
        y_rear_cut = np.interp(X, [re_box["cut"][0][0], re_box["cut"][1][0]], [re_box["cut"][0][1], re_box["cut"][1][1]])

        lear_vis = (X >= le_box["x0"]) & (X <= le_box["x1"]) & (Y >= le_box["y0"]) & (Y <= y_lear_cut) & fg_bool
        rear_vis = (X >= re_box["x0"]) & (X <= re_box["x1"]) & (Y >= re_box["y0"]) & (Y <= y_rear_cut) & fg_bool

        lt = le_box["tab"]
        rt = re_box["tab"]
        lear_tab = ((((X - lt[0]) / lt[2]) ** 2 + ((Y - lt[1]) / lt[3]) ** 2) <= 1.0) & fg_bool
        rear_tab = ((((X - rt[0]) / rt[2]) ** 2 + ((Y - rt[1]) / rt[3]) ** 2) <= 1.0) & fg_bool

        lear_sil = np.clip(sil_f * (lear_vis | lear_tab).astype(np.float32), 0.0, 1.0)
        rear_sil = np.clip(sil_f * (rear_vis | rear_tab).astype(np.float32), 0.0, 1.0)
        lear_ink = ink_prob * ((X >= le_box["x0"]) & (X <= le_box["x1"]) & (Y >= le_box["y0"]) & (Y <= y_lear_cut + 2.0))
        rear_ink = ink_prob * ((X >= re_box["x0"]) & (X <= re_box["x1"]) & (Y >= re_box["y0"]) & (Y <= y_rear_cut + 2.0))

        hc = cfg["head_cfg"]
        head_ell = (((X - hc["cx"]) / hc["rx"]) ** 2 + ((Y - hc["cy"]) / hc["ry"]) ** 2) <= 1.0
        head_core = fg_bool & (~lear_vis) & (~rear_vis) & (
            ((Y <= hc["y_full"]) & (X >= hc["x0"]) & (X <= hc["x1"]))
            | ((Y <= hc["y_max"]) & (X >= hc["x0"]) & (X <= hc["x1"]) & head_ell)
        )
        head_sil = np.clip(sil_f * head_core.astype(np.float32), 0.0, 1.0)
        y_head_ink_bot = interp_curve_y(X, hc["ink_bot_knots"])
        head_ink_zone = (
            (X >= hc["x0"]) & (X <= hc["x1"]) & (Y >= hc["y_ink_min"]) & (Y <= y_head_ink_bot)
            & (~((X >= le_box["x0"]) & (X <= le_box["x1"]) & (Y >= le_box["y0"]) & (Y <= y_lear_cut + 2.0)))
            & (~((X >= re_box["x0"]) & (X <= re_box["x1"]) & (Y >= re_box["y0"]) & (Y <= y_rear_cut + 2.0)))
        )
        head_top_ink = ink_prob * head_ink_zone

    # 3) EYES, NOSE, MOUTH, TONGUE (strictly removed from head_top_ink!)
    head_top_ink = np.where(face_feats_mask, 0.0, head_top_ink)

    leye_ink = ink_prob * leye_box
    reye_ink = ink_prob * reye_box
    leye_hl = (luma > 130.0) & (X >= le_c["cx"] - 6) & (X <= le_c["cx"] + 4) & (Y >= le_c["cy"] - 6) & (Y <= le_c["cy"] + 4)
    reye_hl = (luma > 130.0) & (X >= re_c["cx"] - 6) & (X <= re_c["cx"] + 4) & (Y >= re_c["cy"] - 6) & (Y <= re_c["cy"] + 4)

    nose_ink = ink_prob * nose_box
    nose_hl = (luma > 125.0) & (X >= no_c["x0"] + 2) & (X <= no_c["x1"] - 4) & (Y >= no_c["y0"] + 1) & (Y <= no_c["y1"] - 4)

    pink_dil = ndimage.binary_dilation(pink_mask, iterations=int(round(3.8 * WS)))
    smile_y_split = cfg["smile_y_split"]
    smile_zone = mouth_box & (~pink_dil | (Y < smile_y_split) | (X < tb[0] + 4))
    tongue_ink_zone = mouth_box & pink_dil & (Y >= smile_y_split - 1.5) & (X >= tb[0] - 2)
    tongue_fill_f = ndimage.binary_dilation(pink_mask, iterations=int(round(0.8 * WS))).astype(np.float32)
    mouth_smile_ink = ink_prob * smile_zone
    tongue_outline_ink = ink_prob * tongue_ink_zone

    # 4) FAR FRONT LEG & NEAR FRONT LEG
    lc = cfg["legs"]
    x_far_sep = interp_curve_y(Y, lc["far_sep_knots"])
    y_far_top = lc["far_y_top"]
    far_vis = fg_bool & (X >= x_far_sep) & (Y >= y_far_top) & (Y <= lc["far_y_bot"])
    fc = lc["far_cap"]
    far_cap = ((((X - fc[0]) / fc[2]) ** 2 + ((Y - fc[1]) / fc[3]) ** 2) <= 1.0) & fg_bool
    far_sil = np.clip(sil_f * (far_vis | far_cap).astype(np.float32), 0.0, 1.0)
    far_ink = ink_prob * ((X >= x_far_sep) & (Y >= y_far_top + 1.0) & (Y <= lc["far_y_bot"]))

    x_near_l = interp_curve_y(Y, lc["near_left_knots"])
    x_near_r = interp_curve_y(Y, lc["near_right_knots"])
    near_vis = fg_bool & (X >= x_near_l) & (X <= x_near_r) & (Y >= lc["near_y_top"]) & (Y <= lc["near_y_bot"])
    near_sil = np.clip(sil_f * near_vis.astype(np.float32), 0.0, 1.0)
    near_ink = ink_prob * ((X >= x_near_l - 0.5) & (X <= x_near_r + 1.0) & (Y >= lc["near_y_top"]) & (Y <= lc["near_y_bot"]))

    # 5) BODY / TORSO / RUMP (L3) — strictly tucked inside narrow neck column behind head!
    bc = cfg["body_cfg"]
    x_neck_l = interp_curve_y(Y, bc["neck_left_knots"])
    x_neck_r = interp_curve_y(Y, bc["neck_right_knots"])
    body_region = (
        fg_bool
        & (X >= x_rump - 2.0)
        & (Y >= bc["y_top"])
        & (X >= x_neck_l)
        & (X <= x_neck_r)
        & (~lear_vis)
        & (~rear_vis)
    )
    protruding_far = (X >= x_far_sep + 2.5) & (Y >= bc["trim_far_y"])
    protruding_near = (X >= x_near_l + 2.0) & (X <= x_near_r + 2.0) & (Y >= bc["trim_near_y"])
    body_sil = np.clip(sil_f * (body_region & (~protruding_far) & (~protruding_near)).astype(np.float32), 0.0, 1.0)

    assigned = (
        (tail_ink > 0.25)
        | (lear_ink > 0.25)
        | (rear_ink > 0.25)
        | (head_top_ink > 0.25)
        | (leye_ink > 0.25)
        | (reye_ink > 0.25)
        | (nose_ink > 0.25)
        | (mouth_smile_ink > 0.25)
        | (tongue_outline_ink > 0.25)
        | (far_ink > 0.25)
        | (near_ink > 0.25)
    )
    body_ink = np.where(assigned, 0.0, ink_prob) * (X >= x_rump - 2.2) * (Y >= bc["ink_y_min"])
    for box in bc.get("ink_exclude_boxes", []):
        bx0, bx1, by0, by1 = box
        body_ink = np.where((X >= bx0) & (X <= bx1) & (Y >= by0) & (Y <= by1), 0.0, body_ink)

    def clean_ink_path(field, min_a=5.5):
        return mask_to_svg_path(field, threshold=0.40, simplify_eps=0.42, smooth_passes=3, min_area_416=min_a, blur_sigma_416=0.55)

    p_tail_sil = mask_to_svg_path(tail_sil, 0.5, simplify_eps=0.65, smooth_passes=3, min_area_416=20)
    p_far_sil = mask_to_svg_path(far_sil, 0.5, simplify_eps=0.60, smooth_passes=3, min_area_416=20)
    p_body_sil = mask_to_svg_path(body_sil, 0.5, simplify_eps=0.65, smooth_passes=3, min_area_416=30)
    p_near_sil = mask_to_svg_path(near_sil, 0.5, simplify_eps=0.60, smooth_passes=3, min_area_416=20)
    p_lear_sil = mask_to_svg_path(lear_sil, 0.5, simplify_eps=0.55, smooth_passes=3, min_area_416=18)
    p_rear_sil = mask_to_svg_path(rear_sil, 0.5, simplify_eps=0.55, smooth_passes=3, min_area_416=18)
    p_head_sil = mask_to_svg_path(head_sil, 0.5, simplify_eps=0.60, smooth_passes=3, min_area_416=25)

    p_tail_ink = clean_ink_path(tail_ink, min_a=6.0)
    p_far_ink = clean_ink_path(far_ink, min_a=5.5)
    p_body_ink = clean_ink_path(body_ink, min_a=6.5)
    p_near_ink = clean_ink_path(near_ink, min_a=5.5)
    p_lear_ink = clean_ink_path(lear_ink, min_a=7.0)
    p_rear_ink = clean_ink_path(rear_ink, min_a=7.0)
    p_head_ink = clean_ink_path(head_top_ink, min_a=7.0)

    p_leye = mask_to_svg_path(leye_ink, 0.45, simplify_eps=0.30, smooth_passes=2, min_area_416=4.0, blur_sigma_416=0.45)
    p_reye = mask_to_svg_path(reye_ink, 0.45, simplify_eps=0.30, smooth_passes=2, min_area_416=4.0, blur_sigma_416=0.45)
    p_leye_hl = mask_to_svg_path(leye_hl.astype(np.float32), 0.45, simplify_eps=0.22, smooth_passes=2, min_area_416=1.2, blur_sigma_416=0.35)
    p_reye_hl = mask_to_svg_path(reye_hl.astype(np.float32), 0.45, simplify_eps=0.22, smooth_passes=2, min_area_416=1.2, blur_sigma_416=0.35)
    p_nose = mask_to_svg_path(nose_ink, 0.45, simplify_eps=0.32, smooth_passes=2, min_area_416=4.0, blur_sigma_416=0.45)
    p_nose_hl = mask_to_svg_path(nose_hl.astype(np.float32), 0.45, simplify_eps=0.22, smooth_passes=2, min_area_416=1.2, blur_sigma_416=0.35)
    p_mouth = mask_to_svg_path(mouth_smile_ink, 0.44, simplify_eps=0.34, smooth_passes=2, min_area_416=3.5, blur_sigma_416=0.50)
    p_tongue_fill = mask_to_svg_path(tongue_fill_f, 0.50, simplify_eps=0.34, smooth_passes=3, min_area_416=6.0, blur_sigma_416=0.55)
    p_tongue_ink = mask_to_svg_path(tongue_outline_ink, 0.44, simplify_eps=0.34, smooth_passes=2, min_area_416=3.0, blur_sigma_416=0.50)

    def trace_part_coat(part_sil: np.ndarray, is_ear: bool = False) -> list[dict]:
        r_mask = part_sil > 0.35
        items = []
        if breed_id == "golden":
            for key, fill_col, op in [
                ("mid", "#F7CB9B", 0.36),
                ("deep", "#EFBA82", 0.30),
                ("hl", "#FFF5E8", 0.48),
            ]:
                d = mask_to_svg_path(coat_layers[key] * r_mask, 0.5, simplify_eps=1.35, smooth_passes=4, min_area_416=35, blur_sigma_416=1.5)
                if d:
                    items.append({"d": d, "fill": fill_col, "opacity": op, "soft": True})
        elif breed_id == "samoyed":
            if is_ear:
                d_ear = mask_to_svg_path(coat_layers["ear_inner"] * r_mask, 0.5, simplify_eps=0.55, smooth_passes=3, min_area_416=12, blur_sigma_416=0.5)
                if d_ear:
                    items.append({"d": d_ear, "fill": "#FAD7C8", "opacity": 0.92, "soft": False})
            else:
                d_sh = mask_to_svg_path(coat_layers["soft_shade"] * r_mask, 0.5, simplify_eps=1.4, smooth_passes=4, min_area_416=45, blur_sigma_416=1.5)
                if d_sh:
                    items.append({"d": d_sh, "fill": "#F7E9DA", "opacity": 0.68, "soft": True})
        elif breed_id == "husky":
            mask_coat = coat_layers["coat_dark"] * r_mask
            if is_ear:
                mask_coat = np.clip(mask_coat + ((Y > 56) & r_mask).astype(np.float32), 0.0, 1.0)
            d_c = mask_to_svg_path(mask_coat, 0.5, simplify_eps=0.62, smooth_passes=3, min_area_416=35, blur_sigma_416=0.50)
            if d_c:
                items.append({"d": d_c, "fill": "#888081", "opacity": 1.0, "soft": False})
            if is_ear:
                d_ear = mask_to_svg_path(coat_layers["ear_inner"] * r_mask, 0.5, simplify_eps=0.50, smooth_passes=3, min_area_416=10, blur_sigma_416=0.45)
                if d_ear:
                    items.append({"d": d_ear, "fill": "#FBD6CE", "opacity": 0.95, "soft": False})
        elif breed_id == "malamute":
            mask_coat = coat_layers["coat_dark"] * r_mask
            if is_ear:
                mask_coat = np.clip(mask_coat + ((Y > 54) & r_mask).astype(np.float32), 0.0, 1.0)
            d_c = mask_to_svg_path(mask_coat, 0.5, simplify_eps=0.65, smooth_passes=3, min_area_416=38, blur_sigma_416=0.50)
            if d_c:
                items.append({"d": d_c, "fill": "#9A7B6D", "opacity": 1.0, "soft": False})
            if is_ear:
                d_ear = mask_to_svg_path(coat_layers["ear_inner"] * r_mask, 0.5, simplify_eps=0.50, smooth_passes=3, min_area_416=10, blur_sigma_416=0.45)
                if d_ear:
                    items.append({"d": d_ear, "fill": "#FBD2C6", "opacity": 0.95, "soft": False})
        return items

    return {
        "id": breed_id,
        "ink": cfg["ink_hex"],
        "earBehindHead": ear_behind,
        "baseGrad": cfg["base_grad"],
        "headMaskY": cfg["head_mask_y"],
        "nearMaskY": cfg["near_mask_y"],
        "innerChestBridge": cfg["inner_chest_bridge"],
        "mouth": cfg["mouth_geom"],
        "parts": {
            "tail": {"sil": p_tail_sil, "coat": trace_part_coat(tail_sil), "ink": p_tail_ink},
            "farLeg": {"sil": p_far_sil, "coat": trace_part_coat(far_sil), "ink": p_far_ink},
            "body": {"sil": p_body_sil, "coat": trace_part_coat(body_sil), "ink": p_body_ink},
            "nearLeg": {"sil": p_near_sil, "coat": trace_part_coat(near_sil), "ink": p_near_ink},
            "leftEar": {"sil": p_lear_sil, "coat": trace_part_coat(lear_sil, is_ear=True), "ink": p_lear_ink},
            "rightEar": {"sil": p_rear_sil, "coat": trace_part_coat(rear_sil, is_ear=True), "ink": p_rear_ink},
            "head": {"sil": p_head_sil, "coat": trace_part_coat(head_sil), "ink": p_head_ink},
        },
        "face": {
            "leye": p_leye,
            "leyeHl": p_leye_hl,
            "reye": p_reye,
            "reyeHl": p_reye_hl,
            "nose": p_nose,
            "noseHl": p_nose_hl,
            "mouth": p_mouth,
            "tongueFill": p_tongue_fill,
            "tongueInk": p_tongue_ink,
        },
    }


BREED_CONFIGS = {
    "golden": {
        "close_radius": 3.2,
        "ink_hi": 148.0,
        "ink_lo": 78.0,
        "ink_hex": "#4A3424",
        "ear_behind": False,
        "base_grad": ["#FFF0DC", "#FEE6C8", "#FCDCB6"],
        "head_mask_y": [132, 166],
        "near_mask_y": [264, 296],
        "inner_chest_bridge": "M264,258 L334,252 L332,324 Q306,342 262,334 Z",
        "rump_knots": [(180, 126), (250, 108), (288, 92), (325, 92), (350, 96)],
        "tail_y_range": (170, 338),
        "tail_tab_oval": (104.0, 294.0, 14.0, 22.0),
        "tongue_box": (292, 326, 98, 132),
        "smile_y_split": 106.0,
        "left_eye": {"cx": 268.5, "cy": 74.4},
        "right_eye": {"cx": 309.3, "cy": 59.9},
        "nose": {"x0": 290, "x1": 316, "y0": 77, "y1": 97},
        "mouth_box": (270, 332, 91, 132),
        "mouth_geom": {
            "lx": 276.8, "ly": 104.2,
            "mx": 296.5, "my": 112.4,
            "rx": 314.8, "ry": 104.2,
            "tipX": 324.8, "tipY": 96.4,
            "tonguePivotX": 309.5, "tonguePivotY": 106.0,
            "lipCoverColors": ["#FEEAD0", "#FEE6C8", "#FDE1BF"],
        },
        "legs": {
            "far_sep_knots": [(260, 316), (300, 306), (332, 298), (360, 298)],
            "far_y_top": 266.0,
            "far_y_bot": 360.0,
            "far_cap": (324, 266, 18, 22),
            "near_left_knots": [(260, 232), (315, 238), (360, 246), (390, 250)],
            "near_right_knots": [(260, 290), (335, 290), (362, 314), (390, 316)],
            "near_y_top": 262.0,
            "near_y_bot": 388.0,
        },
        "body_cfg": {
            "y_top": 108.0,
            "neck_left_knots": [(108, 244), (140, 224), (175, 196), (260, 0)],
            "neck_right_knots": [(108, 336), (142, 348), (200, 416)],
            "trim_far_y": 290.0,
            "trim_near_y": 352.0,
            "ink_y_min": 116.5,
            "ink_exclude_boxes": [(208, 226, 130, 144)],
        },
    },
    "samoyed": {
        "close_radius": 3.5,
        "ink_hi": 145.0,
        "ink_lo": 78.0,
        "ink_hex": "#543820",
        "ear_behind": True,
        "base_grad": ["#FFFFFF", "#FEFDFB", "#FDF9F3"],
        "head_mask_y": [142, 176],
        "near_mask_y": [266, 298],
        "inner_chest_bridge": "M256,262 L338,256 L336,332 Q308,350 256,342 Z",
        "rump_knots": [(120, 178), (175, 170), (208, 144), (244, 112), (282, 88), (324, 78)],
        "tail_y_range": (118, 326),
        "tail_tab_oval": (128.0, 266.0, 16.0, 26.0),
        "lear_box": {"x0": 196, "x1": 258, "y0": 18, "cut": [(196, 86), (258, 56)], "tab": (228, 76, 18, 20)},
        "rear_box": {"x0": 270, "x1": 334, "y0": 2, "cut": [(270, 44), (334, 62)], "tab": (300, 56, 20, 20)},
        "head_cfg": {
            "cx": 278.0, "cy": 106.0, "rx": 88.0, "ry": 74.0,
            "x0": 182.0, "x1": 380.0, "y_full": 134.0, "y_max": 176.0,
            "y_ink_min": 28.0,
            "ink_bot_knots": [(182, 136), (218, 152), (260, 160), (318, 162), (378, 148)],
        },
        "tongue_box": (288, 324, 108, 142),
        "smile_y_split": 118.0,
        "left_eye": {"cx": 266.2, "cy": 88.8},
        "right_eye": {"cx": 306.4, "cy": 75.2},
        "nose": {"x0": 287, "x1": 312, "y0": 89, "y1": 108},
        "mouth_box": (266, 329, 93, 142),
        "mouth_geom": {
            "lx": 271.5, "ly": 114.8,
            "mx": 292.5, "my": 124.2,
            "rx": 310.8, "ry": 115.2,
            "tipX": 320.2, "tipY": 107.8,
            "tonguePivotX": 305.5, "tonguePivotY": 117.5,
            "lipCoverColors": ["#FEFDFB", "#FEFDFB", "#FDFBF7"],
        },
        "legs": {
            "far_sep_knots": [(262, 314), (300, 304), (330, 294), (362, 292)],
            "far_y_top": 268.0,
            "far_y_bot": 362.0,
            "far_cap": (324, 270, 18, 22),
            "near_left_knots": [(260, 228), (312, 234), (355, 246), (390, 250)],
            "near_right_knots": [(260, 292), (332, 292), (362, 314), (390, 316)],
            "near_y_top": 264.0,
            "near_y_bot": 388.0,
        },
        "body_cfg": {
            "y_top": 138.0,
            "neck_left_knots": [(138, 204), (154, 186), (178, 166), (215, 0)],
            "neck_right_knots": [(138, 344), (166, 356), (205, 416)],
            "trim_far_y": 292.0,
            "trim_near_y": 352.0,
            "ink_y_min": 148.0,
            "ink_exclude_boxes": [(184, 198, 138, 150)],
        },
    },
    "husky": {
        "close_radius": 3.2,
        "ink_hi": 114.0,
        "ink_lo": 66.0,
        "ink_hex": "#523927",
        "ear_behind": True,
        "base_grad": ["#FFFFFF", "#FEFAF7", "#FAF5F0"],
        "head_mask_y": [146, 178],
        "near_mask_y": [268, 300],
        "inner_chest_bridge": "M258,266 L330,260 L328,334 Q300,348 258,340 Z",
        "rump_knots": [(155, 152), (200, 150), (244, 134), (278, 108), (312, 102), (348, 110)],
        "tail_y_range": (154, 346),
        "tail_tab_oval": (115.0, 304.0, 12.0, 20.0),
        "lear_box": {"x0": 212, "x1": 264, "y0": 14, "cut": [(212, 92), (264, 62)], "tab": (238, 82, 18, 20)},
        "rear_box": {"x0": 276, "x1": 338, "y0": 4, "cut": [(276, 52), (338, 72)], "tab": (306, 66, 20, 20)},
        "head_cfg": {
            "cx": 284.0, "cy": 106.0, "rx": 78.0, "ry": 66.0,
            "x0": 200.0, "x1": 364.0, "y_full": 138.0, "y_max": 176.0,
            "y_ink_min": 42.0,
            "ink_bot_knots": [(200, 148), (235, 162), (282, 164), (330, 158), (364, 142)],
        },
        "tongue_box": (292, 326, 120, 156),
        "smile_y_split": 131.0,
        "left_eye": {"cx": 273.4, "cy": 99.1},
        "right_eye": {"cx": 314.7, "cy": 89.5},
        "nose": {"x0": 295, "x1": 318, "y0": 103, "y1": 121},
        "mouth_box": (272, 332, 108, 156),
        "mouth_geom": {
            "lx": 276.6, "ly": 125.6,
            "mx": 296.8, "my": 134.8,
            "rx": 314.5, "ry": 127.0,
            "tipX": 324.4, "tipY": 120.4,
            "tonguePivotX": 309.0, "tonguePivotY": 130.0,
            "lipCoverColors": ["#FEFAF7", "#FEFAF7", "#FCF8F4"],
        },
        "legs": {
            "far_sep_knots": [(264, 306), (308, 298), (344, 290), (376, 290)],
            "far_y_top": 266.0,
            "far_y_bot": 374.0,
            "far_cap": (316, 268, 17, 22),
            "near_left_knots": [(264, 238), (318, 240), (358, 243), (394, 244)],
            "near_right_knots": [(264, 286), (342, 286), (370, 308), (394, 308)],
            "near_y_top": 266.0,
            "near_y_bot": 394.0,
        },
        "body_cfg": {
            "y_top": 138.0,
            "neck_left_knots": [(138, 242), (168, 224), (200, 188), (240, 0)],
            "neck_right_knots": [(138, 332), (168, 342), (215, 416)],
            "trim_far_y": 296.0,
            "trim_near_y": 360.0,
            "ink_y_min": 150.0,
            "ink_exclude_boxes": [],
        },
    },
    "malamute": {
        "close_radius": 3.2,
        "ink_hi": 112.0,
        "ink_lo": 64.0,
        "ink_hex": "#593925",
        "ear_behind": True,
        "base_grad": ["#FFFBF5", "#FEF6ED", "#FBF0E4"],
        "head_mask_y": [158, 192],
        "near_mask_y": [270, 304],
        "inner_chest_bridge": "M256,272 L348,266 L346,348 Q314,364 256,356 Z",
        "rump_knots": [(80, 174), (146, 168), (174, 158), (206, 128), (246, 94), (288, 76), (312, 72)],
        "tail_y_range": (76, 306),
        "tail_tab_oval": (136.0, 240.0, 15.0, 22.0),
        "lear_box": {"x0": 186, "x1": 248, "y0": 24, "cut": [(186, 92), (248, 66)], "tab": (218, 82, 20, 20)},
        "rear_box": {"x0": 272, "x1": 346, "y0": 4, "cut": [(272, 48), (346, 68)], "tab": (308, 62, 22, 22)},
        "head_cfg": {
            "cx": 280.0, "cy": 118.0, "rx": 102.0, "ry": 78.0,
            "x0": 170.0, "x1": 388.0, "y_full": 152.0, "y_max": 194.0,
            "y_ink_min": 32.0,
            "ink_bot_knots": [(170, 152), (205, 174), (255, 188), (315, 190), (355, 176), (388, 156)],
        },
        "tongue_box": (290, 326, 120, 156),
        "smile_y_split": 131.0,
        "left_eye": {"cx": 268.5, "cy": 98.8},
        "right_eye": {"cx": 310.3, "cy": 87.1},
        "nose": {"x0": 290, "x1": 317, "y0": 99, "y1": 120},
        "mouth_box": (268, 334, 105, 156),
        "mouth_geom": {
            "lx": 273.0, "ly": 125.6,
            "mx": 295.5, "my": 134.8,
            "rx": 314.8, "ry": 126.4,
            "tipX": 325.8, "tipY": 119.6,
            "tonguePivotX": 308.5, "tonguePivotY": 129.8,
            "lipCoverColors": ["#FEF6ED", "#FEF6ED", "#FCF3E9"],
        },
        "legs": {
            "far_sep_knots": [(270, 322), (316, 312), (350, 304), (384, 304)],
            "far_y_top": 272.0,
            "far_y_bot": 382.0,
            "far_cap": (334, 274, 20, 24),
            "near_left_knots": [(266, 232), (318, 234), (358, 236), (396, 236)],
            "near_right_knots": [(266, 298), (344, 298), (370, 320), (396, 320)],
            "near_y_top": 268.0,
            "near_y_bot": 396.0,
        },
        "body_cfg": {
            "y_top": 136.0,
            "neck_left_knots": [(136, 206), (154, 188), (174, 170), (192, 148), (220, 0)],
            "neck_right_knots": [(136, 338), (168, 354), (224, 416)],
            "trim_far_y": 300.0,
            "trim_near_y": 362.0,
            "ink_y_min": 156.0,
            "ink_exclude_boxes": [(164, 182, 152, 172)],
        },
    },
}


def main():
    packs = {}
    for bid in ["golden", "samoyed", "husky", "malamute"]:
        print(f"[Extract] Vectorizing {bid} from {SOURCES[bid].name}...")
        packs[bid] = extract_breed(bid, BREED_CONFIGS[bid])
        size_kb = len(json.dumps(packs[bid], separators=(",", ":"))) / 1024.0
        print(f"  -> {bid}: {size_kb:.1f} KB pure vector JSON")

    js_out = (
        "/* PotePup V1 Approved 4-Breed 1:1 Pure-Vector Layered Skeleton Packs\n"
        " * Generated by scripts/extract_four_breeds_svg.py\n"
        " * 100% Pure SVG Bezier paths (no embedded bitmaps, no external assets)\n"
        " */\n"
        "(function (global) {\n"
        "  \"use strict\";\n"
        "  global.PotePup = global.PotePup || {};\n"
        "  global.PotePup.BREED_VECTORS = "
        + json.dumps(packs, separators=(",", ":"))
        + ";\n"
        "})(window);\n"
    )
    OUT_JS.write_text(js_out, encoding="utf-8")
    print(f"[Done] Wrote {OUT_JS} ({len(js_out) / 1024.0:.1f} KB total)")


if __name__ == "__main__":
    main()
