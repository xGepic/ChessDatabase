---
name: Chess Database
description: A personal chess database for one club player; the Owner's own games, reviewed on a wooden demonstration board in a warm analysis room, in the Owner's three-colour palette of brown, cream and dark green.
colors:
  brand-brown: "#3b2a20"
  brand-cream: "#efe6d8"
  brand-green: "#173b2c"
  shell: "#1d1815"
  ground: "#2a231e"
  sunken: "#302823"
  panel: "#3a3029"
  panel-hover: "#443931"
  raised: "#4e4238"
  topbar: "rgba(32, 26, 22, .88)"
  edge: "rgba(239, 230, 216, .07)"
  rule: "rgba(239, 230, 216, .08)"
  rule-strong: "rgba(239, 230, 216, .16)"
  control-fill: "rgba(239, 230, 216, .075)"
  control-fill-hover: "rgba(239, 230, 216, .12)"
  chalk: "#efe6d8"
  chalk-2: "#cdc1b1"
  chalk-3: "#b0a292"
  square-light: "#efe6d8"
  select: "#173b2c"
  select-ink: "#efe6d8"
  select-edge: "rgba(111, 181, 146, .38)"
  primary: "#1f4d3a"
  primary-hover: "#265c45"
  accent: "#6fb592"
  engine: "#8cc7a8"
  engine-arrow: "#1f6b4a"
  good: "#8fc29a"
  mark-great: "#8fc29a"
  mark-best: "#cbbda8"
  mark-inaccuracy: "#ecc65a"
  mark-mistake: "#e38a4c"
  mark-blunder: "#e85a3f"
  mark-blunder-ink: "#f27c62"
  danger: "#f27c62"
  graph-white: "#d9cdb9"
  score-drawn: "#8a7a69"
typography:
  display-number:
    fontFamily: "Manrope, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  headline:
    fontFamily: "Manrope, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 750
    lineHeight: 1.3
    letterSpacing: "-0.012em"
  title:
    fontFamily: "Manrope, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "15.5px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.012em"
  body:
    fontFamily: "Manrope, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.5
    fontFeature: "tnum"
  control:
    fontFamily: "Manrope, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: 600
    lineHeight: "20px"
  label:
    fontFamily: "Manrope, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 650
    lineHeight: 1.5
  move:
    fontFamily: "Manrope, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: "20px"
    fontFeature: "tnum"
  coordinate:
    fontFamily: "Manrope, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 700
  code:
    fontFamily: "Cascadia Mono, Cascadia Code, Consolas, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 500
rounded:
  board: "4px"
  small: "6px"
  control: "8px"
  panel: "12px"
  dialog: "16px"
  pill: "999px"
  round: "50%"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  gutter: "24px"
  side: "28px"
components:
  button:
    backgroundColor: "{colors.control-fill}"
    textColor: "{colors.chalk}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "6px 14px"
  button-hover:
    backgroundColor: "{colors.control-fill-hover}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.select-ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "6px 14px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.chalk-2}"
    rounded: "{rounded.control}"
    padding: "6px 10px"
  button-danger:
    backgroundColor: "{colors.control-fill}"
    textColor: "{colors.danger}"
    rounded: "{rounded.control}"
    padding: "6px 14px"
  icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.chalk-2}"
    rounded: "{rounded.control}"
    width: "36px"
    height: "34px"
  input:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.control}"
    padding: "7px 10px"
  segmented:
    backgroundColor: "{colors.sunken}"
    rounded: "{rounded.control}"
    padding: "3px"
  segmented-option:
    backgroundColor: "transparent"
    textColor: "{colors.chalk-2}"
    rounded: "{rounded.small}"
    padding: "4px 12px"
  segmented-option-on:
    backgroundColor: "{colors.select}"
    textColor: "{colors.select-ink}"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.panel}"
  menu:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.control}"
    padding: "4px"
  menu-item-active:
    backgroundColor: "{colors.select}"
    textColor: "{colors.select-ink}"
    rounded: "{rounded.small}"
    padding: "7px 12px"
  dialog:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.dialog}"
  shell-bar:
    backgroundColor: "{colors.topbar}"
    height: "60px"
    padding: "0 28px"
  shell-rail:
    backgroundColor: "rgba(239, 230, 216, .045)"
    rounded: "{rounded.pill}"
    padding: "4px"
  shell-tab:
    textColor: "{colors.chalk-2}"
    rounded: "{rounded.pill}"
    padding: "6px 14px"
  shell-tab-active:
    backgroundColor: "{colors.chalk}"
    textColor: "{colors.shell}"
  panel-tab:
    textColor: "{colors.chalk-3}"
    rounded: "{rounded.small}"
    padding: "8px 12px 11px"
  panel-tab-active:
    textColor: "{colors.chalk}"
  scoresheet-move:
    textColor: "{colors.chalk}"
    typography: "{typography.move}"
    rounded: "{rounded.small}"
    padding: "3px 8px"
  scoresheet-move-current:
    backgroundColor: "{colors.select}"
    textColor: "{colors.select-ink}"
  player-title:
    backgroundColor: "{colors.select}"
    textColor: "{colors.select-ink}"
    rounded: "{rounded.pill}"
    padding: "1px 6px"
  tag:
    backgroundColor: "rgba(239, 230, 216, .08)"
    textColor: "{colors.chalk}"
    rounded: "{rounded.pill}"
    padding: "1px 2px 1px 8px"
  engine-switch:
    backgroundColor: "{colors.sunken}"
    rounded: "{rounded.pill}"
    width: "40px"
    height: "22px"
  engine-switch-on:
    backgroundColor: "{colors.engine}"
  board-frame:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
    padding: "16px 16px 4px"
  material-strip:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.control}"
    padding: "6px 14px"
  board-tools:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.control}"
    padding: "4px"
  accuracy-box-white:
    backgroundColor: "{colors.chalk}"
    textColor: "{colors.shell}"
    rounded: "{rounded.control}"
    padding: "7px 12px"
  accuracy-box-black:
    backgroundColor: "{colors.shell}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.control}"
    padding: "7px 12px"
---

# Design System: Chess Database

## Overview

**Creative North Star: "The Analysis Room"**

The Owner's game hangs on the wall of the club's analysis room: a big wooden demonstration board, talked through and marked up after the round. The room has been refitted. The board and the cream-on-brown talk-through are unchanged, and the panels around them now lift off the wall, with modern rounded controls. The whole world is still built from the Owner's three pinned colours. Brown #3B2A20 and cream #EFE6D8 are mixed into a warm grey-brown family for the room. Cream is the text. Dark green #173B2C is the felt of selection: the current move, the chosen segment, a player's title. Every other value is derived from those three, apart from the functional marks.

The interface is dense and built for one experienced user at a large monitor in a dim room. The board is always the largest element on the review screen and is sized from the viewport. Panels sit on a darker ground. Each has a 1px cream-alpha edge, a faint inner top highlight and a soft two-layer shadow, so it reads as a lifted tile, not a ruled box. Inside a panel, heads, rows and lists are still divided by thin cream-alpha rules. One typeface, Manrope, carries every word and every number. Tabular figures keep evaluations, Elo, dates and move numbers in columns. A mono appears only where the text is code: PGN, FEN, file paths.

It refuses three looks: the grey analysis-site panel look, ChessBase's toolbar clutter, and now also the flat, ruled spreadsheet look the previous version slid toward. Tools sit as quiet icon buttons in one row under the board, not as a ribbon.

**Key Characteristics:**
- The Owner's three colours (brown #3B2A20, cream #EFE6D8, dark green #173B2C) are the source of every token.
- Warm grey-brown neutrals mixed from the brown and the cream, from a near-black shell up to a raised menu tone; rules and edges are cream at low alpha.
- Panels lift off the ground: 1px cream edge, inner top highlight, soft two-layer shadow, 12px corners.
- Dark green fills with cream ink for current and chosen; primary actions one step lighter (#1f4d3a) with a green-alpha edge.
- Mint for everything the engine says; great, best and a yellow, orange, red ramp for how good or bad a move was.
- Manrope for every word and number, tabular figures throughout; Cascadia Mono only for code-like text.
- Rounded, modern controls: 8px buttons and inputs on sunken wells, pill rails and tags, a sunken segmented track.
- A translucent, blurred 60px top bar with an authored brand mark and one pill rail of sections.

## Colors

The Owner's three-colour palette, warmed into a grey-brown room, with every other value derived from it.

### Brand Palette (pinned by the Owner)
- **Brand Brown** (brand-brown): the room's colour. The neutrals are this brown mixed with the cream, and the wooden board and the brand mark's shadows carry it.
- **Brand Cream** (brand-cream): the primary text, the active section pill, the white share of every bar, and the hairline rules and edges at 7-16% alpha.
- **Brand Green** (brand-green): the selection fill. Its lifted tones (primary, primary-hover, accent, select-edge, engine-arrow) keep the same hue.

### Primary
- **Deep Green** (select): fill only, always with cream ink (select-ink). Current scoresheet move, the chosen segment of a segmented control, annotation symbol "on", picker and context-menu highlight, position-editor palette "on", and the Opponent's title pill (GM, IM). Each carries a 1px Select Edge (select-edge, accent at 38%) as a border or inset ring, so the dark fill holds its shape on the panel.
- **Primary Green** (primary): the one main action in a view, one step lighter than Deep Green so a button reads as pressable, with cream ink, a Select Edge border and a faint inner highlight. Hover goes to primary-hover and the border to Light Green. Also the text-selection highlight.
- **Light Green** (accent): the same hue lifted for lines and text: the focus outline and input focus ring, the active panel tab's underline, link underline on hover, link-button, tree-move and classified-move hover text, checkbox and progress accents, the current marker on the eval graph, the caret and the "Missed Win" label. At low alpha it tints picked rows (10%), the explore bar (10% fill, 40% border) and the current classified row (14%).

### Secondary
- **Mint** (engine): everything the engine contributes in the interface. The big eval figure, engine line scores, engine moves in variations and best lines, the engine switch when on, chart lines and points, and the dashed outline on a Repertoire deviation.
- **Forest Green** (engine-arrow): the engine's best-move arrow on the board (opacity 0.85), dark enough to hold on the wooden squares.

### Tertiary
- **Classification Marks** (mark-great, mark-best, mark-inaccuracy, mark-mistake, mark-blunder): sage for a great move, a quiet cream for the Engine's own move, then a warm yellow, an orange and a hot red for how bad. Applied as the move's text colour with a 2px underline in the scoresheet, as round badges on the corner of the square the move went to, as dots in the classified list and eval graph, and as counts in the Game summary.
- **Blunder Ink** (mark-blunder-ink): the blunder red lightened so red text keeps 4.5:1 on the lifted panels. The fill red (mark-blunder) stays for dots, badges, bars and the check glow.
- **Sage** (good): success and positive verdicts: saved status, board notes, won share in score bars, tablebase wins, won outcomes, right answers in Training (12% fill behind).
- **Danger Red** (danger): red as text only: errors, destructive buttons' text, tablebase losses, lost outcomes, wrong answers in Training, the weakest phase. Same value as Blunder Ink. Red fills (the lost share in score bars, blunder dots and badges, the tag remove hover) and tinted backgrounds at 9-12% use the fill red (mark-blunder).

### Neutral
- **Shell** (shell): the darkest brown-grey: the black share of the eval bar, black colour dots, the Black accuracy box, ink on the cream section pill and on mark badges.
- **Top Bar** (topbar): the shell bar, translucent at 88% over a 14px blur.
- **Ground** (ground): the page background, darker than the panels so they lift.
- **Sunken** (sunken): input wells, the segmented track, the engine switch track, the idle eval bar, best-line wells, the black area of the eval graph.
- **Panel** (panel), **Panel Hover** (panel-hover), **Raised** (raised): panels, board frames and dialogs; then hover on list rows and open menu triggers; then menus, pickers and tooltips.
- **Edge**, **Rule**, **Strong Rule** (cream at 7%, 8%, 16%): the edge around every panel and control; dividers inside panels; menu, picker and tooltip borders, hovered control borders and scrollbar thumbs. Table row dividers sit just below at 5.5%.
- **Control Fill** (control-fill, control-fill-hover): the default button's cream wash at 7.5%, 12% on hover.
- **Cream**, **Cream 2**, **Cream 3** (chalk, chalk-2, chalk-3): primary text; secondary text, form labels, quiet tool icons; tertiary text, table headers, move numbers, placeholders, coordinates, axis ticks.
- **Graph White** (graph-white) and **Drawn** (score-drawn): White's area in the eval graph and the drawn share in score bars.
- **Light Square** (square-light): backs the promotion choices. The board itself is the Lichess wood4 image, not drawn colour.

### Named Rules
**The Three Colours Rule.** Every colour is Brand Brown, Brand Cream or Brand Green, or a mix derived from them. The only exceptions are the functional marks: engine, good and the classification marks.

**The One Meaning Rule.** Deep Green (with Light Green for its lines) means "current or chosen", Mint means "the engine says", the classification marks mean "how good or bad". Never use one for another's job.

**The Cream Hairline Rule.** Rules, edges and control fills are cream at low alpha (5.5-16%), never a solid brown, so they stay correct on every surface they cross.

## Typography

**UI Font:** Manrope, self-hosted variable (200-800, latin and latin-ext), with Segoe UI Variable Text, Segoe UI and system-ui as fallbacks
**Code Font:** Cascadia Mono (with Cascadia Code, Consolas, ui-monospace)

**Character:** A geometric, slightly warm grotesque used across the whole weight range: 500 for body, 600-700 for controls and titles, 750-800 for headings and the big figures. One face carries the interface and the notation, so moves and evaluations read in the same voice as the words around them.

### Hierarchy
- **Display number** (800, 28px, line-height 1, -0.02em): the live engine eval in Mint. Related figures use the same treatment: Accuracy boxes (24px), Highlights figures (24px), stat tiles (30px, -0.03em), the head-to-head score (34px).
- **Headline** (750, 21px, 1.3): the page-level panel heading.
- **Title** (700, 15.5px, 1.3): panel headings. Headings are balanced and tracked -0.012em.
- **Body** (500, 14px, 1.5): default text, tabular figures on.
- **Control** (600, 13.5px on 20px): buttons, shell sections, form labels. Primary buttons and the active section go 700.
- **Label** (650, 12.5px): table headers in Cream 3; hints, field errors, sheet metadata and filter labels at 12.5px. 12px for chart ticks and assessment meta.
- **Move** (600, 14px on 20px): scoresheet moves; variations 13px in Mint. The current move goes 800.
- **Coordinate** (700, 14px): board coordinates, outside the squares, in Cream 3.
- **Code** (Cascadia Mono, 13px): PGN paste box, FEN, engine paths in Settings. Nothing else.
- **Brand** (750, 15px, -0.01em): the app name beside the mark.

### Named Rules
**The Tabular Rule.** Every number (eval, Elo, dates, move numbers, results, scores, ECO codes) is in Manrope with tabular figures; the body sets `tnum` globally and number cells repeat it. Never switch a number to a mono to align it.

**The Code Only Mono Rule.** Cascadia Mono is reserved for text that is code: PGN, FEN, file paths. Moves, numbers and coordinates are not code.

**The No Uppercase Rule.** No letter-spaced uppercase labels; hierarchy comes from weight and Cream 2/3.

## Layout

The app is a sticky 60px top bar (brand mark and name, then the pill rail of sections; 28px gap and side padding) over a page with 24px top, 28px side and 36px bottom padding; at phone width the page pads 12px, the brand name hides behind its mark and the rail scrolls with its far edge faded out.

The review screen is a three-column grid with 20px gaps: the board column, a 320px scoresheet panel, and a side column (min 320px). The board is a square computed from the viewport (`max(360px, min(100vh - 262px, 100vw - 840px, 860px))`), so it is always the largest element; when the Game Analysis strip shows, its 44px is taken from the board height. Under the board, 12px apart, sit the material strip and one row of tool buttons; when the column is narrower than 740px the tools drop their names and keep their icons. The scoresheet is sticky (top 84px) and scrolls internally. The side column stacks the Engine panel, the tablebase and a tabbed panel (Game Analysis, Opening Tree, Details) with 16px between.

Below 1180px the side column drops under the board and becomes an auto-fit grid of 320px columns; below 760px everything is one column and the scoresheet stops being sticky. Training uses the same viewport-sized board beside a 320-460px panel.

List screens cap at 1100px (1280px wide variant), centred; forms at 600px. Statistics and Dossiers lay out separate lifted tiles with 16px gaps: Statistics two across (four from 1760px, Highlights two wide), Dossiers a 320-420px column beside a wide one, collapsing to one column below 1100px.

Spacing runs on 4px steps, used mostly as 4, 8, 12, 16, 20, 24 and 28. Panel heads pad 16px 20px 14px; panel bodies 12px 20px 18px; feet 14px 20px; table cells 11px 16px with 20px at the row ends.

## Elevation & Depth

Lifted. Panels are the main surface and they sit above a darker ground, so depth is a mix of tone and soft shadow. The shell is darkest. The ground sits under panels and sunken wells sit inside them; raised menus float above everything. Every panel carries a 1px Edge, a 5% cream inner top highlight and a two-layer shadow: a tight 1-3px contact shadow and a wide, soft, negatively spread drop. Floating things (menus, pickers, context menus, chart tooltips, the dialog, promotion choices) use a deeper pop shadow. Shadows are a warm near-black (rgb 12, 8, 6), never neutral grey. The top bar is translucent with a backdrop blur, and the dialog backdrop dims the screen to 55% with a 4px blur. Inside a panel nothing lifts: the board frame inside the review panel, tabbed tools and tool rows drop their own chrome.

### Shadow Vocabulary
- **Panel** (`box-shadow: inset 0 1px 0 rgba(239, 230, 216, .05), 0 1px 3px rgba(12, 8, 6, .4), 0 16px 40px -18px rgba(12, 8, 6, .85)`): every panel and the board's frame.
- **Pop** (`box-shadow: 0 6px 16px rgba(12, 8, 6, .35), 0 28px 64px -16px rgba(12, 8, 6, .7)`): menus, pickers, context menu, chart tooltip, the dialog, promotion choices.
- **Primary press** (`box-shadow: inset 0 1px 0 rgba(239, 230, 216, .08), 0 1px 2px rgba(12, 8, 6, .3)`): the primary button only.
- **Select edge** (`box-shadow: inset 0 0 0 1px rgba(111, 181, 146, .38)`): an edge, not elevation, on the current move and title pills.

### Named Rules
**The Lifted Panel Rule.** A panel lifts off the ground with Edge, inner highlight and the Panel shadow. A panel nested inside another panel, or a tool inside a tab, drops all three.

**The Flat Surface Rule.** Surfaces are flat colour: no gradients, grain or glass. The two exceptions are the translucent blurred top bar and the dialog backdrop blur. The board's chessground marks (move dots, check glow) and the phone rail's fade-out mask are drawing, not surface.

## Shapes

Soft, modern corners on a four-step scale. Panels, the board's frame and promotion choices are 12px. Buttons, inputs, selects, the segmented track, menus, the material strip, tool row, explore and play bars and Accuracy boxes are 8px. Small things inside them are 6px: segments, menu items, scoresheet move chips, annotation symbols, the eval graph, chart tooltips. The one dialog is 16px. The board and the eval bar keep a tight 4px. Full rounding (999px or 50%) is for the section rail and its pills, tags, title pills, the engine switch and its knob, score bars, colour dots, mark dots and move badges. Icons are authored strokes on a 20x20 grid, 1.6 stroke, round caps and joins, shown at 18px in the current text colour. Disclosures and the select open with a drawn chevron, never the browser's triangle.

## Components

### Buttons
- **Shape:** rounded (8px), 6px 14px, 13.5px at 600, 7px icon gap.
- **Default:** a 7.5% cream wash with a 1px Edge, cream text. Hover goes to 12% with a Strong Rule border; active presses to scale .97; disabled at 42% opacity.
- **Primary:** Primary Green, cream ink at 700, Select Edge border and the primary press shadow. Hover goes to primary-hover with a Light Green border.
- **Quiet:** transparent, Cream 2 text, 6px 10px; hover washes 7% cream and brightens to Cream. Used for most tool actions.
- **Icon button:** 36x34, transparent, Cream 2 icon; hover washes 8% cream.
- **Danger:** default button with Danger Red text; hover border and wash in the fill red.
- **Focus:** 2px Light Green outline, 2px offset, on every focusable element.
- Transitions run 160ms on background, border and colour, 120ms on the press, with `cubic-bezier(.16, 1, .3, 1)`.

### Segmented Control
A sunken track (8px, 3px padding, 1px Edge) holding transparent 6px segments in Cream 2. The chosen segment fills Deep Green with cream ink at 700 and a Select Edge border. Used for Opening Tree sources, Game Analysis and Training options, the position editor and similar choices of a few.

### Chips (Tags and Titles)
- **Tag:** an 8% cream pill with an Edge, 12.5px at 600, and a small remove button whose hover fills the blunder red with shell ink.
- **Player title:** a Deep Green pill with cream ink, 10.5px at 800, a Select Edge ring, left of the Opponent's name.

### Cards / Containers (Panels)
- **Corner Style:** 12px.
- **Background:** Panel, flat.
- **Shadow Strategy:** the Panel shadow (see Elevation).
- **Border:** 1px Edge; heads and feet are separated by a 1px Rule.
- **Internal Padding:** head 16px 20px 14px, body 12px 20px 18px, foot 14px 20px.

### Inputs / Fields
- **Style:** a Sunken well, 1px cream border at 11%, 8px, 7px 10px. Hover border goes to 22%. Placeholders Cream 3.
- **Select:** the same well with a drawn Cream 2 chevron, 32px right padding; options on Panel.
- **Focus:** border turns Light Green with a 3px Light Green ring at 28%.
- **Error:** a 12.5px Danger Red message beneath.

### Menus and Dialog
Pickers, context menus and the export menu are Raised, 8px, with a Strong Rule border, the Pop shadow and 4px padding; items are 6px, and the highlighted one fills Deep Green with cream ink. The opening dialog is a Panel at 16px with a Strong Rule border and the Pop shadow, over a dimmed and blurred backdrop, and rises 8px over 180ms as it opens.

### Navigation
- **Top bar:** 60px, translucent shell at 88% over a 14px blur and 1.2 saturation, 1px Edge beneath, sticky.
- **Brand mark:** a 26px rounded square in Primary Green holding a two-by-two of cream squares, the dark two at 18%: a corner of a board.
- **Section rail:** one pill (4px padding, 4.5% cream wash, Edge) of 13.5px links at 600 in Cream 2, 6px 14px. Hover washes 7% and goes Cream; the current section fills Cream with shell ink at 700.
- **Panel tabs:** transparent, Cream 3 at 650; hover washes 5%; active goes Cream at 750 with a 2px rounded Light Green underline inset 10px.

### Scoresheet
Numbered rows on a 40px / 1fr / 1fr grid. The current move is a 6px Deep Green chip with cream ink at 800 and a Select Edge ring. Classified moves take their mark colour (Blunder Ink for blunders) with a 2px underline offset 4px. Variations indent 48px in 13px, their moves in Mint with Cream 3 parentheses; comments indent the same in Cream 2. Above, the player plates (title pill, name, Elo in Cream 3, the Owner's Elo in Cream), then event, round, date and the 800-weight result, the opening and any deviation. Below, the annotation card for the current move.

### Engine Panel
A head with the on/off switch (a 40x22 sunken pill that fills Mint when on, its knob sliding over 220ms), the title, depth in Cream 2 and the 28px Mint eval. Lines are ruled rows with a 56px score column in Mint at 800 and ellipsised moves.

### Board
Chessground on the Lichess wood4 board image with the Maestro piece set, 4px radius. On the review screen the board hangs in a lifted Panel frame (12px, Panel shadow, 16px 16px 4px padding) that also holds the 12px eval bar beside it; coordinates sit outside the squares (14px, 700, Cream 3). The last move is a 50% golden tint, the selected square a 60% green tint, move targets are Deep Green dots at 45%, check is a red radial glow. The engine's best move is one Forest Green arrow (chessground brush `engine`: opacity 0.85, line width 11). The classification of the move on the board is a round badge on the corner of its target square, in the mark colour with shell ink, popping in over 180ms after a 120ms delay.

### Evaluation Bar
A 12px, 4px-rounded bar beside the board: shell for Black, cream for White, rising from White's side over 450ms. A stored Game Analysis value shows White's share in Cream 2; idle is sunken and empty. The score sits vertically at the end of the leading side.

### Material Strip and Tool Row
Under the board: an 8px Panel strip (Edge, no shadow, 44px tall) with White's extra pieces left and Black's right, each with its lead in points; black pieces get a cream halo. Below it, an 8px Panel tool row of quiet buttons and icon buttons with 1px Rule dividers between groups.

### Game Summary
Both players side by side: colour dot and name, then Accuracy in an 8px box (cream with shell ink for White, shell with cream ink and a Strong Rule ring for Black, 24px at 800), the estimated Game rating, then one row per classification with a round mark badge and the counts in the mark colour (zero counts in Cream 3 at 400). Below it, the meaning of the marks folds away behind a drawn-chevron disclosure.

### Annotation Card
At the foot of the scoresheet, above a Rule: a 12.5px Cream 2 head naming the move, a comment textarea, and the annotation symbols (32x28, 6px, 800, a 5% cream wash; "on" filled Deep Green with cream ink) folded behind a quiet "Symbols" toggle whose chevron rotates 180deg over 200ms.

### Classified Moves List
Ruled rows: a 9px mark dot, the move (Light Green on hover), the classification in Cream 2, the engine's best move in Mint, and a one-line reason beneath in Cream 2. The current row takes a 14% Light Green tint. Each row's small pill Copy button stays hidden until the row is hovered, focused or current, and is always visible on touch devices.

### Motion
One authored moment: when a screen opens, its panels settle in once, rising 6px from transparent over 420ms with `cubic-bezier(.16, 1, .3, 1)`, the second and third columns or tiles 40ms and 80ms behind. Everything else is state feedback (120-220ms) and the 450ms eval bar. Under `prefers-reduced-motion: reduce` every transition and animation is zeroed.

## Do's and Don'ts

### Do:
- **Do** derive any new colour from the Owner's three: brown #3B2A20, cream #EFE6D8, dark green #173B2C.
- **Do** keep the board the largest element on any screen that shows it, sized from the viewport.
- **Do** lift top-level panels with the Edge, the inner highlight and the Panel shadow (12px corners), and drop all three when a panel nests inside another.
- **Do** use Deep Green (select) only as a fill for current or chosen, always with cream ink and a Select Edge; use Primary Green for the main action and Light Green for thin lines, focus and hover text.
- **Do** use Mint (engine) for anything the engine produced, and nothing else.
- **Do** set every word and number in Manrope with tabular figures; use Cascadia Mono only for PGN, FEN and paths.
- **Do** draw rules, edges and control washes in cream at low alpha (5.5-16%).
- **Do** use Blunder Ink (#f27c62) for red text on panels and the fill red (#e85a3f) only for dots, badges, bars and glows.
- **Do** give dense modules (Statistics, Dossiers) their own lifted tiles with 16px gaps.
- **Do** draw new icons on the 20x20 grid with a 1.6 round-capped stroke, in currentColor.

### Don't:
- **Don't** use gradients, grain or glass on surfaces; the only translucency is the blurred top bar and the dialog backdrop.
- **Don't** use neutral grey or black shadows; shadows are warm near-black and come only from the Panel, Pop and primary press vocabularies.
- **Don't** use Deep Green for text or thin lines on brown; it does not read. Use Light Green.
- **Don't** introduce a hue outside the three brand colours and the functional marks (engine, good, the classification marks).
- **Don't** set numbers, moves or coordinates in a monospace.
- **Don't** build toolbars or ribbons; tools are quiet icon buttons in one row.
- **Don't** use letter-spaced uppercase labels or small headings above headings.
- **Don't** use icon fonts or emoji glyphs as icons.
- **Don't** show a board without its frame and outside coordinates.
- **Don't** add motion beyond the one settle-in moment and state feedback, and never ignore reduced motion.
