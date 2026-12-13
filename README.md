# good luck, love.

A small personal midterms website. Dark olive-black, pale sage, a Geist Serif
message, sharp buttons, and JIN2's multilingual four-leaf clover adapted to WebGL.

## Open it

Double-click `index.html` and open it in a current Chrome, Edge, Firefox or Safari.
No Python, npm, server, API key, or build step is needed to view the site.
Keep the files and folders together. A separate `good-luck.html` download bundles
the page, scripts, styles and artwork in one file for easier opening and sharing.

The two Geist fonts load online from the pinned `geist@1.10.0` package's
framework-independent CSS exports on UNPKG. The page has readable system-font
fallbacks if the connection is unavailable; the clover artwork works offline.

## Interactions

- **a little extra luck** changes the encouragement and replays the typing reveal.
- The square **pause/play** button controls the animation.
- Selecting **a little luck.** at the top restores the first message and replays it.
- A device preference for reduced motion starts with a completed, still clover.
- If WebGL 2 is unavailable, the original-text clover poster stays visible.

## Artwork and fonts

The clover is adapted from **GOOD LUCK**, JIN2 (@jin_22ee), 2026:
https://github.com/JIN2-ASCII/-JIN2-ASCII/tree/main/GOOD-LUCK

It uses the original heart outline, four leaf angles, curved stem, phrase sprites
in 77 languages, justified front/back layout, depth profile, side lettering,
green-glass shading equations, ten-second turn, and three-second typing reveal.
This is a live browser-rendered model, not a recorded video or a substitute
Unicode clover symbol. Generated artwork data is in `assets/clover-data.js`.

To preserve the original multilingual art, the phrase sprites retain JIN2's
lettering. Geist Mono is used for ASCII marks, controls and small text; Geist
Serif sets the main message. Applying another font to those original sprites
would require regenerating them and would change their appearance.

The browser uses GPU depth testing and texture interpolation, so antialiasing,
glow and fine edge shading differ slightly from the Python window. The included
export was prepared with the Pillow/SciPy fallback; the export script prefers
OpenCV when available. That fallback can change boundary sampling by a pixel.

JIN2's original personal-use terms are preserved in `licenses/JIN2-LICENSE.txt`.
This adaptation does not change those terms or claim ownership of the artwork.
Geist is by Vercel and its font designers, under the SIL Open Font License:
https://github.com/vercel/geist-font

## Edit or host it

- Message and visible copy: `index.html`.
- Colors, type and layout: `styles.css`.
- Encouragement messages and animation: `clover.js`.
- The site is static and can be hosted as these files. No backend is needed.

To regenerate artwork from the original repository (development only), install
NumPy, Pillow, and OpenCV. If OpenCV is unavailable, install SciPy instead. Run:

```sh
python tools/build_artwork.py /path/to/original/GOOD-LUCK
```

## Validation

The JavaScript passed Node syntax checking. Real OpenGL ES 3 shader compilation,
linking, original texture decoding and rendering at five animation times were
checked with a surfaceless Mesa/EGL context. DOM-state checks cover play/pause,
encouragement, replay, background visibility, reduced motion and the image
fallback. A full browser and font-loading check could not run in this workspace;
test once in your browser before sharing it with your partner.
