# PROTOTYPE: dashboard edit mode (throwaway)

Answers wayfinder ticket #391: how does editing the Start dashboard feel on a phone and on a desktop?
Never merged; lives on `prototype/dashboard-edit-mode`.

Run: `npm install --no-workspaces && npm start`, then open the printed address (a phone on the same Wi-Fi can use the LAN one).
`npm run build` writes one self-contained `dist/index.html`.

It is standalone, not mounted in `HomeView`, so that it opens on a phone without signing in. The page scrolls the window, as Flaner does.

Three ways to grab a widget (`#a`, `#b`, `#c`):

- **A, hold:** hold any widget to move it, as on an Android home screen. Holding outside edit mode also enters it.
- **B, grip:** each widget has a grip that drags at once; a swipe anywhere else scrolls.
- **C, select:** tap a widget to select it; the selected one drags at once, and its actions sit in the bar at the top.

Shared: free placement on `react-grid-layout` 3.1, corner stretching that switches the size variant, move by keyboard or arrow buttons, undo, cancel, quick actions strip.
State is in memory only.
