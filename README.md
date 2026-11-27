# ✂️ Logic Slice — Precision Geometry Game (v3.0.0)

A dark-neon mathematical geometry puzzle game where you drag across glowing shapes to slice them into exact target percentages across 15 progressive levels.

## ✨ Features

- **Exact Polygon Clipping**: Uses Sutherland–Hodgman half-plane clipping and the Shoelace area formula.
- **15 Levels & 3 Difficulty Tiers**: Progress from Novice (`±7%` tolerance) through Adept to Master (`±4%` tolerance) (`★ 0/45`).
- **Genuine Best-Accuracy Tracking**: Tracks and persists your exact best accuracy (`99.8%`) per level separately from star ratings.
- **Hint System (`💡`) & Live Guides**: Displays a temporary exact-cut hint line, live edge-intersection markers, cut angle (`°`), and a touch-friendly crosshair ring.
- **Accuracy Statistics (`📊`)**: Tracks Total Cuts, 3-Star Cuts, Average Best Accuracy, and Best Streak.
- **Themes & Audio**: 3 Neon Themes (Cyan, Crimson ICE, Solar Amber), laser spark particles, screen shake, and Web Audio SFX.

## 🚀 Run & Deploy

- **Local**: Open `index.html` in a browser or run `python3 -m http.server 8000`.
- **GitHub Pages**: Push to GitHub → **Settings → Pages → Deploy from branch (`main` / `/root`)**.

## ⚠️ Limitations

- All levels use convex polygons so single straight cuts always produce two clean halves.
