# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Go with Wails 3 on macOS, interface written as a plain web page (HTML, CSS, JavaScript without a framework). The same page later runs in the browser, served by a small server (Go + SQLite). Decisions 8 and 71 in docs/INTENZIONI.md.

## Users
- First: a film and digital photographer working on a Mac, with photos also on an external APFS disk. Job: take the frames of an outing, a roll or a project, spread them out, find the series, and get them out in order for posts, publications and photobooks.
- Later: a small group of photographers on their own server, with a shared archive; personal and shared walls. The app is free software.
- Not on the phone: a free canvas does not work there.

## Product Purpose
A wall where photos are spread like prints, gathered into colored frames, and turned into numbered series. Apple Freeform has no labels, no groups and no numbers, so in the end everything is done by hand. Success: from a few hundred frames to an exported, numbered series without leaving the app and without touching an original.

## Positioning
The order of a series comes from where the prints sit inside a frame: left to right, top to bottom, with the number visible on each print while you move it. Free canvases (Freeform, PureRef, BeeRef, Aperture's Light Table) keep order elsewhere or not at all; ordered tools (Lightroom, Capture One) keep it in a list and lose it. The wall makes the visible arrangement the order that gets exported.

## Operating Context
- Photos come from Finder folders (dragged in) and from Archivista, the author's cataloguing app, which writes keywords into XMP sidecars next to each photo; the wall reads those words as labels and never writes to sidecars.
- The exported folder (`mare-01.jpg`, `mare-02.jpg`…) is opened afterwards in any page layout or graphics app.
- Archivista will also have its own "Tavola della raccolta" to look at one collection; Parete is for composing series from many sources.
- Typical session: a few hundred JPEG, TIFF (heavy film scans, 16 bit) and HEIC files.

## Capabilities and Constraints
- Decisions in docs/INTENZIONI.md; flow in docs/PERCORSO.md.
- List of walls inside the app; photos stay where they are; small copies (thumbnail and large preview) prepared in a cache; the page never loads originals.
- JPEG, TIFF, HEIC only (no RAW). A few hundred photos per wall.
- Colored frames = series; order from position; a print can be duplicated to sit in two series.
- Own colored labels with names, plus read-only words from Archivista; filter by word or color.
- Export a frame: identical copy or reduced JPEG for posts (long side chosen), into a new folder, files named `<frame>-01.jpg`; optional A4 contact sheet PDF.
- Missing disk: prints stay visible from the cache with a mark; export asks to reconnect.
- Order rule and proposals N30-N37 of docs/PERCORSO.md: approved (21/12), some refined later in docs/INTENZIONI.md. Open points: docs/SPEC.md §14 and STATO.md.
- Terminology (Italian UI): parete (wall), riquadro (frame), stampa (print), etichetta (label), serie, Esporta.

## Brand Commitments
- Name: Parete. Licence AGPL-3.0.
- Interface language: Italian first. Short, direct texts; no jargon.

## Evidence on Hand
No real photos in this repository (the author's archive is private). Tests use freely licensed stand-in photographs; do not present them as the author's work.

## Product Principles
1. The photos lead: chrome recedes, the prints are the content.
2. What you see is the order you export.
3. Originals are never touched; every output is a copy.
4. Free like a table of prints, precise like a contact sheet.
5. Every drag has a keyboard alternative.

## Accessibility & Inclusion
WCAG 2.2 AA: dragging alternatives (2.5.7), labels named not only by color (1.4.1), VoiceOver reads "frame Mare, photo 3 of 12", reduced motion respected.
