# Daniel Navarro Delgado | Professional Website

Personal portfolio website presenting my experience at the intersection of finance, enterprise technology and applied artificial intelligence.

## Live website

- [Spanish version](https://danielnavarro1600.github.io)
- [English version](https://danielnavarro1600.github.io/en/)

## Overview

This is a lightweight, bilingual single-page website built without a framework or build process. The Spanish page (`index.html`) and the English page (`en/index.html`) share the same structure and differ only in their text; all styling lives in `assets/site.css` and all interactivity in `assets/site.js`, `assets/journey.js` and `assets/demos.js`, so a design change is made once and reaches both languages. Any content change has to be made in both pages. The site can be opened locally and deployed directly to GitHub Pages.

The website tells one story, from source data to decision, and lets the visitor touch it: a valley where a river of data turns into tables, integrations, a cube and a chart; a small planning model to play with; and case studies with something to try in each one.

Sections and anchors:

| Anchor | Section |
| --- | --- |
| `#hero` | Who I am, over a valley drawn in real time |
| `#skills` | What I do, in four steps: source, integration, model, decision |
| `#model` | A working planning model of a made-up company |
| `#projects` | Two case studies plus shorter internal, outreach and personal work |
| `#experience` | Career timeline |
| `#tools` | Every tool, linked to the project, role or certification that backs it |
| `#certifications` | Certifications month by month, with filters (34 entries, three tracks) |
| `#education` | Degrees and languages |
| `#approach` | How I work |
| `#contact` | Email and professional links |

Features:

- Spanish and English versions, linked by an EN / ES switch and `hreflang` alternates
- Light and dark themes with no flash on reload, following the system preference until the visitor chooses
- A WebGL valley written without libraries: sunset in the light theme, moonlit night in the dark one. It pauses off screen, lowers its resolution on slower devices and leaves a still image where there is no WebGL
- A planning simulator: four levers, a profit bridge that always adds up, traceable figures and a mismatch to hunt down
- A 30-second summary (`/#30s`) that can be copied, and a hero that greets the recipient (`/?para=Company`, `/en/?for=Company`)
- A search over the page's own content (`/` or Ctrl/Cmd+K), with nothing sent anywhere
- Filterable certification index whose counts and monthly chart are derived from the DOM
- A one-minute showreel in each language, in landscape and portrait: a single unbroken shot of thousands of gold beads that only form a face, a figure or a staircase when the camera reaches the right angle. The animation engine and the music are original code in `tools/showreel/`. It opens in an accessible modal and only downloads when played
- An explorable 3D world, "The valley of data", in both languages: a sunset valley where each structure is a real part of my work, with a guided tour, free exploration and a text fallback. A Night button (or the N key) turns the sunset into a starry night lit by lanterns and the river of light; by default the valley follows the visitor's clock (night from 21:00 to 07:00). Clicking or tapping a building flies the camera there. A Sound button (or the M key) adds a generated ambience (wind, water, crickets at night and a bell at each place), off by default
- Full keyboard navigation, visible focus states and AA contrast in both themes
- Motion that respects `prefers-reduced-motion`, and a full reading version without JavaScript
- Readable print stylesheet
- Metadata and structured data for search engines and social previews, plus `robots.txt` and `sitemap.xml`
- A bilingual 404 page that leads back to both versions

## Technologies

- HTML5
- CSS3
- Vanilla JavaScript
- WebGL 1 (own shaders, no library) for the valley on the main page
- Inline SVG icons (no icon library)
- Three.js r149, vendored, only for the 3D world
- Self-hosted fonts (Instrument Serif, Manrope, JetBrains Mono; SIL Open Font License)
- GitHub Pages

## Project structure

```text
danielnavarro1600.github.io/
├── .github/workflows/static.yml
├── 404.html              (bilingual "page not found")
├── AGENTS.md
├── CLAUDE.md
├── README.md
├── robots.txt
├── sitemap.xml           (the four public pages, with hreflang)
├── assets/
│   ├── fonts.css         (@font-face for the self-hosted fonts)
│   ├── fonts/            (woff2 files and their OFL licences)
│   ├── site.css          (all styles, shared by both pages)
│   ├── site.js           (navigation, theme, dialogs, search and certifications)
│   ├── journey.js        (the valley and the river of particles, in WebGL)
│   ├── demos.js          (planning model, timing race and maturity heatmap)
│   ├── world.css         (3D world interface)
│   ├── world.js          (3D world: landscape, places, light and rendering)
│   ├── world-sound.js    (3D world: generated ambience and music)
│   ├── world-bird.js     (3D world: paper bird, flock, sparks and rings)
│   ├── world-play.js     (3D world: everything the visitor does)
│   ├── world-boot.js     (3D world: downloads the engine with progress, then the rest)
│   └── vendor/
│       ├── three.min.js  (Three.js r149)
│       └── three-LICENSE.txt
├── cv/
│   ├── cv-daniel-navarro-delgado.pdf
│   ├── cv-daniel-navarro-delgado-en.pdf
│   └── daniel-navarro-delgado.vcf  (contact card: “Save contact”)
├── en/
│   ├── explore/
│   │   └── index.html    (3D world, English)
│   └── index.html        (English page)
├── explora/
│   └── index.html        (3D world, Spanish)
├── img/
│   ├── favicon.png
│   ├── foto-perfil.jpg   (original portrait, used in the structured data)
│   ├── foto-perfil-300.webp, -400.webp, -528.webp  (previous portrait crops, no longer used)
│   ├── retrato-320.webp, -472.webp  (portrait cut out on a transparent background)
│   ├── valle-atardecer.webp, valle-noche.webp  (still valley, sunset and night; `-movil` for phones)
│   ├── og-image.jpg      (social preview, Spanish)
│   ├── og-image-en.jpg   (social preview, English)
│   ├── showreel-poster.webp, showreel-poster-en.webp            (showreel posters)
│   └── showreel-poster-vertical.webp, showreel-poster-vertical-en.webp
├── tools/
│   └── showreel/         (source that generates the showreel; not loaded by any page)
├── video/
│   ├── showreel.mp4      (1-minute showreel, Spanish, 1080p)
│   ├── showreel-720.mp4  (light version for small screens)
│   ├── showreel-vertical.mp4  (vertical version for phones)
│   ├── showreel-en.mp4   (1-minute showreel, English, 1080p)
│   ├── showreel-en-720.mp4
│   └── showreel-vertical-en.mp4
└── index.html            (Spanish page)
```

## Run locally

No installation or package manager is required.

1. Download or clone the repository.
2. Open `index.html` (Spanish) or `en/index.html` (English) in a web browser. The 3D world is `explora/index.html` (Spanish) or `en/explore/index.html` (English).

On Windows PowerShell, from the project folder:

```powershell
Start-Process .\index.html
```

## Development approach

The project intentionally uses a simple setup:

- No `package.json`
- No external JavaScript framework
- No compilation or build step
- No environment variables

Before making substantial changes, create a Git branch or a backup copy of the files you will touch. Review and test each change locally, in both languages, before publishing it.

## External resources

The site loads nothing from third parties. The fonts are self-hosted in `assets/fonts/` and declared in `assets/fonts.css`, with their licences alongside. The 3D world also uses Three.js, which is stored in the repository (`assets/vendor/`) rather than loaded from a CDN. Icons are inline SVG defined in a sprite at the top of each page's `<body>`, and all images (profile photo, favicon and social preview) are hosted locally in `img/`. The whole site therefore works offline.

## Deployment

The website is designed for static hosting with GitHub Pages. Publishing is handled from the repository that serves the live site.

## Potential improvements

- Add automated checks only if the project grows beyond the current static setup

## Author

Daniel Navarro Delgado

- [LinkedIn](https://www.linkedin.com/in/daniel-navarro-delgado)
- [GitHub](https://github.com/danielnavarro1600)
- [Website](https://danielnavarro1600.github.io)

## License

This repository contains a personal portfolio. Unless a license is added explicitly, the source code and content should not be assumed to be available for reuse.
