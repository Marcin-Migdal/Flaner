# Grid library for moving and resizing dashboard widgets

Research for #384 (part of #363), 2026-12-23. No product code ships with this document.

Claims are marked where it matters: **measured** (this research, see [How it was measured](#how-it-was-measured)), **source** (linked documentation, code or registry), **inference** (my reading of the two).

## Recommendation

**Use `react-grid-layout` 3.1 (RGL), loaded only in edit mode. Outside edit mode, draw the saved layout with plain CSS grid.**

- It does the hard part: collisions, pushing neighbours away, closing gaps, size limits, a layout per column count. The layout is a plain array that our state owns, which suits React and Firestore.
- It is the only widely used candidate with a hook that decides which sizes a resize may land on (`constrainSize`). That is what "size variants" need.
- It adds about 33 kB gzip to the `core` total and nothing to the entry, as long as it is a lazy chunk.

**We have to write four things ourselves**, because RGL 3.1 lacks them:

1. **Long press on touch.** By default a swipe over a widget drags it instead of scrolling the page. A throwaway shim of about 20 lines fixed that in Chromium. It has not been tried on a real phone.
2. **Moving by keyboard.** Only resizing has keys.
3. **Screen-reader announcements** of moves and resizes.
4. **Our own resize handle.** The built-in one has fixed English labels, and its arrow keys get stuck when only certain sizes are allowed.

Give every widget in edit mode a small menu with "move" and "size" actions. It covers items 2 and part of 4, and WCAG 2.2 needs it whichever library we choose ([Keyboard, screen readers and WCAG](#keyboard-screen-readers-and-wcag)).

**Gate:** the edit-mode prototype (#390) must try the long press on a real Android phone and an iPhone. If the shim fails there, try `@dnd-grid/react`, a small RGL derivative with the missing pieces built in. Its layout format is almost the same, so switching stays cheap.

## Comparison

| | react-grid-layout 3.1.0 | gridstack 14.1.1 | Own grid on `@dnd-kit/core` 6.3.1 | @dnd-grid/react 1.4.0 |
| --- | --- | --- | --- | --- |
| Swipe over a widget scrolls the page (measured) | No by default; yes with a drag handle or our shim | Yes | Yes, with a `TouchSensor` delay | Yes |
| Long press, then drag (measured) | With our shim | Yes, fixed 300 ms | Yes, configurable | Yes, configurable |
| Resize by touch (measured) | Yes, starts at once | Yes, after 300 ms | Must be written | Yes, starts at once |
| Move by keyboard | No | No | Sensor exists; grid steps must be written | Yes (measured) |
| Resize by keyboard | Yes (measured) | No | Must be written | Code exists; not tested |
| Screen-reader announcements | No | No | Yes, translatable | Yes, translatable |
| Minimum and maximum size per widget | Yes | Yes | Must be written | Yes |
| Only certain sizes allowed | Yes, `constrainSize` | No option found | Must be written | Yes, also per widget |
| Snapping, pushing neighbours, closing gaps | Yes | Yes | Must be written | Yes |
| Different column counts | Yes, one layout per breakpoint | Yes, recalculated from breakpoints | Must be written | Yes |
| React | Controlled component | DOM library with a React wrapper | Hooks | Controlled component |
| Gzip added (measured) | 32.2 kB + 0.6 kB CSS | 27.6 kB, or 30.6 kB with the React wrapper, + 1.4 kB CSS | 13.8 kB, plus our code | 39.8 kB without zod, 130.7 kB with it |
| Licence | MIT | MIT | MIT | MIT |
| Weekly downloads | 6.7 M | 1.1 M | 47.2 M | 1.1 k |

Downloads are from the [npm downloads API](https://api.npmjs.org/downloads/point/last-week/react-grid-layout) for 15 to 21 December 2026; versions and licences are from the npm registry.

## react-grid-layout

**Touch.** RGL drags through `react-draggable`, which calls `preventDefault()` on `touchstart` unless `allowMobileScroll` is set ([react-draggable README](https://github.com/react-grid-layout/react-draggable#readme)). So the widget under the finger moves and the page does not scroll (measured). There is no delay option: [`DragConfig`](https://github.com/react-grid-layout/react-grid-layout/blob/3.1.0/src/core/types.ts#L193) has only a distance threshold. A pull request for a touch delay, open since 2021, was closed in November 2026 in favour of a 3.0 plan ([#1607](https://github.com/react-grid-layout/react-grid-layout/pull/1607)). The plan describes it ([RFC 0003](https://github.com/react-grid-layout/react-grid-layout/blob/master/rfcs/0003-v2.1-engine-and-extension-points.md)), but 3.1.0 does not contain it.

Two ways around it, both measured in Chromium with an emulated phone:

- **A drag handle** (`dragConfig.handle`): dragging starts at once on the handle, and swiping anywhere else scrolls. No extra code, but it is not how Android widgets feel.
- **A long-press shim:** hold back `touchstart`, replay it after 300 ms if the finger stayed within 10 px, and block scrolling from then on. A swipe scrolled the page, and a long press dragged the widget.

The RFC warns that a browser may decide who owns the scroll on the first `touchmove`, and that this needs a check by hand on iOS Safari and Android Chrome. That applies to our shim too.

**Keyboard.** Version 3.1.0 made resize handles focusable, with `role="slider"` and arrow keys ([changelog](https://github.com/react-grid-layout/react-grid-layout/blob/3.1.0/CHANGELOG.md)). Three limits:

- Moving has no keys. The RFC plans them; the release does not have them.
- The labels are English constants ([`GridItem.tsx`](https://github.com/react-grid-layout/react-grid-layout/blob/3.1.0/src/react/components/GridItem.tsx#L138)), for example "Resize southeast". That breaks our translation rule. A custom `handleComponent` replaces the built-in handle, together with its label and keys.
- With only 1x1, 2x1, 2x2 and 4x2 allowed, pressing the right arrow on a 2x1 widget did nothing (measured). One key press asks for 3x1, which snaps back to 2x1.

A move action can use `moveElement` and `verticalCompactor` from `react-grid-layout/core`. Two cautions. The 2.4 changelog announced that 3.0 would remove `moveElement`; 3.1.0 still exports it. And moving a widget down by one row often changes nothing, because closing gaps pulls it back up (measured). "Move down" therefore has to mean "swap with the widget below".

**Sizes.** Each item takes `minW`, `maxW`, `minH` and `maxH`. On top of that, a [`LayoutConstraint`](https://github.com/react-grid-layout/react-grid-layout/blob/3.1.0/src/core/types.ts#L149) can replace the proposed width and height. A constraint that picks the nearest allowed size worked with touch: stretching a 2x1 widget sideways produced 4x2, and the neighbours moved out of the way (measured).

**Columns.** `ResponsiveGridLayout` keeps a separate layout per breakpoint and generates a missing one from the nearest saved one ([README](https://github.com/react-grid-layout/react-grid-layout/blob/3.1.0/README.md)).

**React 19 and maintenance.** The peer range is `react >= 16.3.0`, and the README states React 18+ and `StrictMode` support. It ran under React 19.3.1 in `StrictMode` with no console errors (measured). The project is active, with no open issues on 2026-12-23. It is also mostly one person's work: the top contributor has 798 commits and the next has 14. **Version 3.0.0 is a week old and 3.1.0 is six days old**, so pin the exact version and read the changelog before upgrading.

## gridstack

It has the best touch behaviour of the widely used libraries. Since 13.3.0 a drag or resize starts after a 300 ms hold, so a swipe scrolls ([changelog](https://github.com/gridstack/gridstack.js/blob/v14.1.1/doc/CHANGES.md)); this worked in the test. The delay is a [constant](https://github.com/gridstack/gridstack.js/blob/v14.1.1/src/dd-touch.ts#L29) and also applies to resize handles; making it configurable is an open request ([#3490](https://github.com/gridstack/gridstack.js/issues/3490)).

It loses on three points:

- **No keyboard support.** The request is open ([#3092](https://github.com/gridstack/gridstack.js/issues/3092)), no widget or handle received focus in the test, and the drag code listens only for Escape.
- **No way to allow only certain sizes.** Widgets have minimum and maximum limits; I found no counterpart to `constrainSize` in its types.
- **It owns the DOM.** The React wrapper renders widgets through portals into elements gridstack creates, so the layout lives in the library and not in our state. The wrapper was rewritten in 13.0.0 (July 2026) and has an open bug where an options change during a drag restores an old position ([#3474](https://github.com/gridstack/gridstack.js/issues/3474)).

## Own grid on dnd-kit

`@dnd-kit/core` gives good input handling. `TouchSensor` has a delay and a tolerance ([docs](https://dndkit.com/legacy/api-documentation/sensors/touch/)), there is a keyboard sensor, and announcements can be translated ([accessibility guide](https://dndkit.com/legacy/guides/accessibility/)). The repo already uses all of this except the touch delay in `SortableList` (Budget settings).

Everything that makes it a dashboard is missing: resizing, converting pixels to cells, collisions, pushing neighbours, closing gaps, limits, column counts and the preview. A middle road is to take only the layout maths from `react-grid-layout/core`. That costs at most 13.8 + 8.2 kB instead of 32.2 kB, but we would still write and maintain all of the interaction code to save about 10 kB in a lazy chunk. Not worth it (inference).

The version we have is also the old line: 6.3.1 is from December 2024, and its documentation now sits under "Legacy". The successor, `@dnd-kit/react`, is at 0.5.4 and measures 34.1 kB. `core` does not use dnd-kit today and it is not a shared federation module, so its size would be new there.

## Other candidates

- **[`@dnd-grid/react`](https://github.com/mblode/dnd-grid) 1.4.0** is derived from RGL and is the closest match on features. Swipe, long press, touch resize, allowed sizes, keyboard moves and announcements ("Moved a to column 2, row 1.") all worked under React 19 (measured). The risk is adoption: 17 stars, 1.1 k downloads a week, one main author, first published in December 2025. It also needs the older `react-draggable` 4 and imports zod at runtime. Our repo has zod, so the real cost lies between 39.8 and 130.7 kB. In my test bundle it needed a global `process`, which I defined by hand and did not trace. This is the fallback, not the first choice.
- **[`@snapgridjs/react`](https://github.com/eleung/snapgrid) 0.13.0** combines RGL's layout maths with the new dnd-kit. It documents keyboard dragging, but it is seven months old, has 44 stars and measures 48.9 kB. Not tested further.
- **`interactjs` 1.10.29** (29.4 kB) and **`react-rnd` 10.5.6** (13.9 kB) provide dragging and resizing without a dashboard layout.
- **`swapy`** is GPL-3.0 with no release since January 2025. **`muuri`** has had no release since 2021.

## Keyboard, screen readers and WCAG

WCAG 2.2 success criterion [2.5.7 Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) (level AA) requires that anything done by dragging can also be done with single taps or clicks. Keyboard support alone does not satisfy it. No candidate provides such controls, so we need them in any case.

One menu per widget can cover all of it: move up, down, left and right, and choose a size by name. It works by tap, keyboard and screen reader, its labels go through our translations, and a live region of our own announces the result. Nobody tested any candidate with a real screen reader here.

## Bundle size and loading only in edit mode

The `core` budget is 38 kB for the entry and 716 kB in total (`packages/core/project.json`).

- **Entry: unaffected** if the edit mode is behind `React.lazy` / `import()`.
- **Total: grows by about 33 kB**, because the script counts every JS and CSS file in `dist`, lazy ones included. Expect a reviewed budget increase. I could not read the exact headroom: the CI log hides the numbers when the check passes. Applying the script's gzip method to the files served on `flaner-dev.vercel.app` gave 35.7 kB for the entry and 734.3 kB in total. That is over the budget that CI passes, so the deployed files are not the same bytes CI measures, and I did not find out why. Run `npx nx run core:bundle-size` before planning the increase.
- **The service worker still downloads it.** `injectManifest.globPatterns` in `packages/core/vite.config.ts` precaches every JS and CSS file, so "lazy" saves start-up time but not data.

**View mode does not need the library.** A saved layout maps directly to CSS grid (`grid-column: x+1 / span w`, `grid-row: y+1 / span h`, `gap` equal to RGL's margin). RGL's own position function and the CSS grid formula agreed within 0.5 px at widths of 343, 375 and 1180 px (measured). Two consequences:

- Every column count must have a complete saved layout, or a small function of ours must create it, because RGL's generator is not loaded in view mode.
- Entering edit mode swaps the container and remounts the widgets. Their data should come from the TanStack Query cache, not from local state (inference). The prototype should check for flicker.

## What this rules out for the size system

- **No free pixel sizes.** Every size is a whole number of columns and rows, and row height is fixed per screen width. A widget cannot grow with its content; long content scrolls or is cut inside it.
- **Variants are cell sizes.** Define each one as an allowed width and height, or a range of them, per column count. RGL can snap to such a list. The widget picks its look from its current cell size.
- **No size that fits only one screen.** A variant four columns wide needs a stated equivalent on a phone with fewer columns. Widths above the column count are clamped.
- **No single layout for all screens.** Position and size are saved per column count, so keep the number of column counts small, for example phone, tablet and desktop.
- **No permanent gaps by default.** Vertical compaction pulls widgets up. Free placement is possible (`noCompactor`), but it is a decision for the whole grid, not for one widget.
- **No size reachable only by stretching.** Each allowed size also needs a name in the size menu, which argues for a short list.
- **No tiny widgets with controls on every edge.** One corner handle and one menu button, each comfortable to touch, must fit in the smallest variant on a 375 px phone.

It does not rule out minimum and maximum sizes, variants that stretch within a range, different lists per widget, or fixed widgets (`static`).

## How it was measured

- **Size:** esbuild, minified ESM, target `chrome89`, React external, gzip level 9, in a temporary directory outside the repo. Our Vite build will differ slightly. The RGL figure covers `GridLayout`, `ResponsiveGridLayout` and `useContainerWidth`.
- **Behaviour:** Chromium 156 (headless) through Playwright, with a 375x667 touch viewport and real touch input sent through the DevTools protocol, React 19.3.1 in `StrictMode`, five widgets on four columns. Each gesture ran once or twice per library, so this shows whether something works, not how reliable or smooth it is.

**Not verified:** any real phone, iOS Safari, Firefox, screen readers, drag smoothness with our real widgets, behaviour under our Content Security Policy, and a build inside our Vite and Module Federation setup.
