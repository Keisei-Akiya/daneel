---
version: alpha
name: Daneel
description: Minimal, responsive chat demo with Solarized themes.
colors:
  primary: "#268bd2"
  solarized:
    base03: "#002b36"
    base02: "#073642"
    base01: "#586e75"
    base00: "#657b83"
    base0: "#839496"
    base1: "#93a1a1"
    base2: "#eee8d5"
    base3: "#fdf6e3"
    yellow: "#b58900"
    orange: "#cb4b16"
    red: "#dc322f"
    magenta: "#d33682"
    violet: "#6c71c4"
    blue: "#268bd2"
    cyan: "#2aa198"
    green: "#859900"
  light:
    background: "#fdf6e3"
    surface: "#eee8d5"
    secondary-surface: "#eee8d5"
    text: "#002b36"
    secondary-text: "#073642"
    muted-text: "#586e75"
    metadata-text: "#002b36"
    border: "#93a1a1"
    action: "#268bd2"
    action-text: "#fdf6e3"
    action-hover: "#073642"
    success: "#859900"
    error: "#dc322f"
    warning: "#cb4b16"
    glass-surface: "rgba(238,232,213,.38)"
    glass-border: "rgba(101,123,131,.42)"
  dark:
    background: "#002b36"
    surface: "#073642"
    secondary-surface: "#586e75"
    text: "#fdf6e3"
    secondary-text: "#eee8d5"
    muted-text: "#93a1a1"
    metadata-text: "#93a1a1"
    border: "#586e75"
    action: "#268bd2"
    action-text: "#002b36"
    action-hover: "#2aa198"
    success: "#859900"
    error: "#dc322f"
    warning: "#cb4b16"
    glass-surface: "rgba(7,54,66,.38)"
    glass-border: "rgba(147,161,161,.3)"
  backdrop: "rgba(0,0,0,.32)"
typography:
  heading:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontSize: 28px
    fontWeight: 500
    lineHeight: 1.2
  body:
    fontFamily: 'Arial, system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif'
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
  small:
    fontFamily: 'Arial, system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif'
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  mono:
    fontFamily: 'ui-monospace, "SFMono-Regular", Menlo, monospace'
    fontSize: 16px
    fontWeight: 400
rounded:
  sm: 8px
  md: 12px
  lg: 16px
  pill: 9999px
spacing:
  '1': 4px
  '2': 8px
  '3': 12px
  '4': 16px
  '5': 20px
  '6': 24px
  '8': 32px
motion:
  drawer:
    duration: 220ms
    timingFunction: ease
  backdrop:
    duration: 220ms
    timingFunction: ease
components:
  menu-button:
    backgroundColor: "{colors.light.glass-surface}"
    textColor: "{colors.light.text}"
    rounded: "{rounded.md}"
    size: 44px
    shadow: "0 1px 5px rgba(0,0,0,.16)"
  drawer:
    shadow-light: "0 10px 30px rgba(0,43,54,.08)"
    shadow-dark: "0 12px 34px rgba(0,0,0,.2)"
    backdrop-blur: 14px
    backdrop-saturation: 110%
  primary-action:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.light.action-text}"
    rounded: "{rounded.md}"
    padding: 8px
  composer:
    backgroundColor: "{colors.light.glass-surface}"
    rounded: "{rounded.lg}"
    padding: 12px
---

## Overview

Daneel is a compact chat-interface demo. The persistent chat view has no title header or conversation title. Its only always-visible navigation control is a two-line menu button fixed at the upper-left safe-area inset. Keep the interface quiet and functional. Retain labels, icons, and explanatory text only when they identify a control, support navigation, or explain a result. The standalone reference mock is `@docs/design/index.html`.

Use a restrained serif for product and page headings, with a system sans-serif stack for controls and conversation text. Keep content left-aligned, with whitespace and a quiet hierarchy. Operational controls use inline SVG icons, accessible names, and visible keyboard focus. Keep the demo nature clear in the page title and concise result labels.

## Colors

Use the Solarized Light and Solarized Dark values above as paired themes. The blue action accent is the deliberate UI emphasis. Plugin output may use the other Solarized chromatic colors. Do not introduce off-palette colors for ordinary UI surfaces or text. Text, icons, and focus indicators remain opaque. Use text-grade colors for labels and metadata, not weaker structural tones.

The menu button, drawer, and composer use the theme-specific translucent surface tokens. The surface alpha is 38%, allowing the Solarized surface to blend with the flat page background. Keep text contrast readable over both themes. Do not place translucency behind text in a way that reduces legibility. When reduced transparency is requested, use the opaque theme surface and disable backdrop blur. The drawer backdrop uses the defined dimming color.

## Typography

Use the serif heading stack for product and page headings. Use the system sans-serif stack for controls and conversation text. Body text is 16px with 1.6 line height. Supporting text uses 14px with 1.5 line height. The mock also defines a monospace stack for technical text; apply it only where that content requires it. Keep labels and metadata readable in both themes.

## Layout

Use one drawer pattern at desktop and mobile widths. Start with the drawer hidden. Activating the menu button or beginning a rightward swipe at the left edge opens it over the conversation. The drawer width is `min(320px, 88vw)`. Dim the remaining screen. A backdrop tap, Escape, or a leftward swipe beginning inside the drawer closes it. Keep vertical scrolling independent of horizontal swipe recognition.

On iPhone-sized layouts, account for safe-area insets. Keep chat, slash suggestions, image input, the plus button, theme settings, and history usable. The composer and message log remain centered within their content widths; reduce their horizontal gutters on narrow screens.

## Elevation & Depth

Use the theme-specific drawer shadow values and the matching glass-border colors on the translucent drawer and composer. The menu button uses its defined restrained shadow. Apply the defined 14px backdrop blur with 110% saturation to the drawer and composer where supported. Avoid gradients and decorative surface effects. Use borders, surface shifts, and spacing to distinguish structure.

## Shapes

Use the defined 8px, 12px, and 16px corner radii for small, medium, and large controls and surfaces. Use pill-shaped corners for compact parameter fields. Keep the menu button at 44px square and its inline icon at 24px.

## Motion & Micro-interaction

Drawer and backdrop transitions use 220ms ease. Disable those transitions when `prefers-reduced-motion: reduce` is active. Respect `prefers-reduced-transparency: reduce` by replacing translucent surfaces with opaque theme surfaces and disabling blur.

## Components

The two-line menu button opens the navigation drawer. Expose its expanded state and controlled drawer relationship. When the drawer opens, move focus into it and keep keyboard focus within it. On dismissal, return focus to the menu button. The backdrop is a separate close control.

The settings gear in the drawer footer opens a dedicated settings view. Theme selection is not part of chat. Provide labeled, keyboard-operable Solarized Light and Solarized Dark choices. On first visit, follow `prefers-color-scheme`. Persist an explicit choice in local storage and prefer it over later system preference changes.

Ordinary chat is the default. The plus button opens optional functions. Show slash suggestions only while a slash command is being entered. `/image name:` accepts a name and creates a named image card. The plus-button image flow uses the same card. A selected image may be previewed locally in the page and is not uploaded. History reopens a conversation. The drawer provides navigation at every viewport width.

The mock connects to no remote AI, image, search, or upload service. Keep this clear in the page title and concise function labels. Preserve accessible names, keyboard focus, responsive layout, and contrast in both themes.

## Do's and Don'ts

- Keep the chat chrome free of a persistent header and conversation title.
- Use color, borders, surface shifts, and spacing together to communicate state. Do not rely on color alone.
- Keep text, icons, and focus indicators fully opaque.
- Do not add gradients or decorative surface effects.
- Do not suggest that image files are uploaded or that remote AI, search, or image services are connected.
