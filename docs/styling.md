---
title: Styling
description: Style custom:map-card with CSS ::part() hooks for the card, map, buttons and markers, and see how it lays out in right-to-left languages.
section: Configuration
nav_order: 14
---
# Styling

## CSS parts

`custom:map-card` exposes standard CSS Shadow Parts so themes or stylesheets can style the card, map, action buttons, and markers without piercing shadow roots:

- Card & controls: `::part(card)`, `::part(map)`, `::part(button)`
- All markers: `::part(marker)`, `::part(picture)`, `::part(icon)`, `::part(label)`, `::part(badge)`
- Specific entity (replacing `.` with `-`): `::part(marker-person-alice)`, `::part(picture-person-alice)`, `::part(icon-person-alice)`, `::part(label-person-alice)`, `::part(badge-person-alice)`

```css
map-card::part(marker-person-alice) {
  border-width: 3px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
}
```

## RTL layout

Right-to-left (RTL) Home Assistant languages (such as Arabic and Hebrew) are detected automatically: zoom controls and map action buttons move to the top-right edge, the layer control moves to the top-left edge, and entity badges mirror to the top-left corner.
