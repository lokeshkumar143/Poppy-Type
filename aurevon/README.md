# Poppy Type — Aurevon & Letterbloom

**Where Every Word Finds Its Bloom.**

Poppy Type is a frontend-only interactive botanical typography and photo-to-art web application built with React 18, TypeScript, Vite, Tailwind CSS 3, and the HTML5 2D Canvas, SVG, IndexedDB, and MediaRecorder APIs.

## Experiences

- **Aurevon**: Cinematic floral doorway entrance with a single-video 3D door-opening transition, local botanical fallback, overlay navigation, and returning-visitor skip/replay preferences.
- **Letterbloom (Type Mode)**: Real-time generative botanical typography where stems weave over and under Playfair Display letters and bloom into poppies (4 petal arrangements), seed pods, and feathery leaves. Includes cursor lean, 120 ms boil, butterflies, planted poppies, 10 palettes, 6 composition styles, Undo/Redo history, and PNG/SVG export.
- **Bloom Portrait Studio**: 100% browser-local photo-to-botanical artwork studio with 6 transformation styles (*Floral Double Exposure*, *Poppy Dream*, *Pressed Memories*, *Watercolor Bloom*, *Midnight Garden*, *Editorial Bloom*), subject-aware masking (`FaceDetector` + saliency/alpha-cutout mask), before/after split slider & side-by-side comparison, "Photo + Words" Letterbloom integration, and high-res PNG/JPEG export.
- **Poster Studio**: Multi-layer composition editor (Botanical, Text, and Photo layers with transform, lock, visibility, duplicate, reorder, and Undo/Redo) across 8 layout presets (*Square Social*, *Portrait Poster*, *Landscape Poster*, *Instagram Story*, *Mobile Wallpaper*, *Desktop Wallpaper*, *A4 Print Poster*, *Custom*) and 7 looping motion presets, with PNG, JPEG, SVG, MP4/WebM (`MediaRecorder`), and PNG-frames `.zip` export.
- **Discover**: Curated editorial botanical gallery with one-click remixing.
- **My Garden**: Local IndexedDB v2 Blob library for saving, searching, filtering, sorting, renaming, duplicating, reopening, downloading at full resolution, and deleting creations—no backend or login required.

## Installation & Development

Requires **Node.js 20+** (tested on Node 25.9.0 with native TypeScript test execution).

```bash
npm ci
npm run dev
```

## Testing & Production Build

```bash
npm test
npm run build
npm run preview
```

- `npm test`: Runs unit tests in `tests/*.test.ts` via `node --test`.
- `npm run build`: Runs `tsc` type-checking followed by `vite build` into `dist/`.
- `npm run preview`: Serves the production `dist/` bundle locally for static-host verification.

## Browser Compatibility & Local Privacy

- **Modern Browsers**: Tested in Google Chrome. Supports modern Chromium (Chrome/Edge), Firefox, and Safari.
- **Optional APIs**:
  - `FaceDetector`: Used for face-box protection in Bloom Portrait Studio when available; gracefully falls back to deterministic Sobel-edge + center-weighted saliency & alpha-cutout masking.
  - `MediaRecorder`: MP4 (`avc1`) vs WebM (`vp9`) video export depends on the host browser's supported codecs.
  - `Web Share API`: Used for native sharing where supported, falling back to file download + clipboard copy.
- **Privacy & Storage**: All uploaded photographs and saved creations remain locally on your device in `IndexedDB` (`poppy_type_db` v2) and `localStorage` (`poppy_type_prefs_v1`). Clearing browser site data removes saved creations.

## Static Deployment

Deploy the `dist/` directory produced by `npm run build` to any static host (Vercel, Netlify, Cloudflare Pages, or GitHub Pages):

- **Build command**: `npm run build`
- **Output directory**: `dist`
- **SPA / Hash routing**: Hash-based routes (`#intro`, `#type`, `#poster`, `#portrait`, `#discover`, `#garden`) work on any static file server without custom rewrite rules.
