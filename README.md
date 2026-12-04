<div align="center">

# 🥐 Pixel Patisserie 🧁

*Every sprite we bake for the game, fresh out of the oven.*

**[See the menu →](https://thecosmickitchen.github.io/pixel-patisserie/)**

</div>

---

## Our Menu

| | Treat | File |
|:-:|---|---|
| <img src="Art/Sprites/oven8.png" width="96" alt="Oven"> | **Oven #8** | [`Art/Sprites/oven8.png`](Art/Sprites/oven8.png) |

## Rotating Specials

| Treat | File |
|---|---|
| **[First Animation #2](https://thecosmickitchen.github.io/pixel-patisserie/#Animations/First%20Animation/First%20Animation%202)** · 106 frames | [`Art/Animations/First Animation/First Animation 2.ase`](<Art/Animations/First Animation/First Animation 2.ase>) |
| **[Puzzle Tile Background](https://thecosmickitchen.github.io/pixel-patisserie/#Animations/Puzzle%20Tile%20Background/Puzzle%20Tile%20Background)** · 6 frames | [`Art/Animations/Puzzle Tile Background/Puzzle Tile Background.ase`](<Art/Animations/Puzzle Tile Background/Puzzle Tile Background.ase>) |

*GitHub can't preview LibreSprite files, so click through to see them on the menu.*

## Adding a new treat

```
Art/
├── Sprites/                      ← everything here goes under "Our Menu"
│   ├── oven8.png                    a sprite with no group
│   └── Kitchen/                     a group: shows as a "Kitchen" heading on the menu
│       ├── mixer.png
│       └── Utensils/                groups can nest: "Kitchen · Utensils"
│           └── spoon.ase
└── Animations/                   ← everything here goes under "Rotating Specials"
    ├── Puzzle Tile Background/      one folder per animation…
    │   └── Puzzle Tile Background.ase   …holding a LibreSprite file
    └── Desserts/                    a group, same as in Sprites/
        └── Whisk/                   …or holding exported frames, played in filename order
            ├── whisk1.png              (numbers sort properly: 2 before 10)
            ├── whisk2.png
            └── …
```

- **Sprites:** put the image or LibreSprite file in `Art/Sprites/`. Put it in a subfolder to group it: each folder becomes a heading on the menu, and nested folders read like "Kitchen · Utensils".
- **Animations:** give each animation its own folder in `Art/Animations/`. The folder holds either one LibreSprite file (`.ase`/`.aseprite`) or numbered PNG frames. Any folders *above* an animation's own folder are its group, the same as for sprites.
- **LibreSprite files** need no export. The menu reads them directly: visible layers are combined as LibreSprite shows them, frames keep the timings set in LibreSprite, and tags become buttons that play just that loop. Exported PNG frames play at 8 frames a second.
- Files anywhere else in `Art/` still show up, using the older rules (a loose image is a sprite, a folder of images is an animation).

Push, and it shows up on the menu by itself. Click any item for its own page with zoom and a download of the current frame as a PNG (plus the original file for LibreSprite art). Animations also get play/pause, frame stepping, a speed slider and a filmstrip. The tables here in the README are updated by hand.

Every item's page also has:
- **Tiling:** show it as a 3×3 or 5×5 grid, with optional tile edges, to check that a background repeats without seams. Anything with "tile", "background", "bg", "pattern" or "texture" in its path starts tiled.
- **Palette swap:** every colour the art uses, most used first. Click a colour to try a replacement (it changes in every frame at once), or hover over one to see where it's used. A recoloured frame downloads as a PNG, and "Copy the swaps" copies a list like `#ffffff → #eb9aab` to paste into LibreSprite or a message. Swaps are just for trying things out; they aren't saved.

## Opening the shop (GitHub Pages)

Settings → Pages → *Deploy from a branch* → `main` / `(root)`. The menu is `index.html`.

## Art on the other sites

The Puzz, The Muze and the Cosmic Kitchen hub don't keep copies of this art. They link to PNGs in [`exports/`](exports), which the **Export art** Action rebuilds on every push that touches `Art/`. So when you save over a sprite here and push, every site that uses it updates within a few minutes. You don't need to do anything else.

[`exports.json`](exports.json) lists what gets exported: each output file, the art it comes from, and which frame. Frames count from 1, like LibreSprite does. Some examples of the options:

```json
"the-puzz/puzz-logo.png":   { "from": "Art/The Puzz Logo.ase" },
"the-puzz/tile-dark.png":   { "from": "Art/Animations/Puzzle Tile Background/Puzzle Tile Background.ase", "frame": 6 },
"hub/synth-still.png":      { "from": "Art/Synth sprites/Synth.ase", "frame": 5, "crop": true },
"hub/synth-anim.png":       { "from": "Art/Synth Animation2/Synth Animation2.ase", "strip": true },
"the-puzz/yarn-ball-{n}.png": { "from": "Art/Yarn Balls/yarn balls.ase", "each": true }
```

- `crop` trims the empty border; `strip` puts every frame side by side in one row (for CSS animations); `each` writes one file per frame.
- **Renaming or moving** an art file? Update its `from` path in `exports.json`, or the Action fails (a red ✗ on the commit) and the sites keep the previous version.
- A site that wants new art: add a line here, push, then link it from the site at `https://thecosmickitchen.github.io/pixel-patisserie/exports/…`.
- To run it yourself: `node tools/export.mjs` (Node 18 or newer, nothing to install).
