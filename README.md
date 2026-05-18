# Reticule

EVE Frontier-inspired HUD layout editor. Drag-and-drop dashboard widgets (capacitor, fuel, hull/armour/shield, speed, compass, event stream) onto a screen-wide canvas with a centred focus box. Toggle between **edit mode** (full borders, controls, dropdowns) and **preview mode** (clean reticule, just the widgets).

## Run

```sh
npm install
npm run dev
```

Vite serves on `http://localhost:5173`.

## Stack

Vanilla HTML/CSS/JS — no framework. Vite is only the dev server / bundler. Styles use CSS container queries so widgets scale with their item size.

## Files

- `index.html` — page skeleton (background, screen canvas, focus box, crosshair, toolbar).
- `styles.css` — tokens, item content per type, reticule frame, edit/view mode rules.
- `app.js` — single IIFE: item-type registry, drag with tear-out resistance, swept resize, focus-box symmetric resize with compaction.

## Behaviour notes

- **Items** carry `data-type` (one of 11 widgets), `data-focus` (in/out of the focus box), and `data-locked`. They have a delete (`×`), lock, and corner resize handle in edit mode.
- **Focus box** is centred and symmetrically resizable; locked items inside it tear out only after the cursor is pulled ~80 px past the box edge.
- **Crosshair** is a fixed centrepiece (cross / dot / brackets) and never moves.
- **Event Stream** has `requiresFlight: true` and is hidden in preview mode.
