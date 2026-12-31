---
title: Card options
description: Reference for every card-level option of custom:map-card, grouped by what it controls.
section: Configuration
nav_order: 6
---
# Card options

Every option that goes at the top level of the card, grouped by what it controls. Options for a single entity are on the [Entities](entities.md) page.

```yaml
type: custom:map-card
title: Home
zoom: 14
focus_entity: zone.home
entities:
  - zone.home
  - person.alice
```

## View and focus

| name | Default | note |
|------|---------|------|
| `x` | | Latitude of the map centre. Not used when `focus_entity` has a location. |
| `y` | | Longitude of the map centre. Not used when `focus_entity` has a location. |
| `focus_entity` | | Entity to centre the map on. Goes before `x`/`y`. While it has no location, the map uses `x`/`y`, or fits the entities if those are not set. |
| `zoom` | 12 | The zoom level when `x`/`y` or `focus_entity` is set. When the map fits the entities instead, a `zoom` you set is the closest it will zoom in. |
| `focus_follow` | none | `none`, `refocus`, `contains`, or `zoom`. `zoom` keeps the map centered on `focus_entity` / `[x, y]` and adjusts only the zoom level to fit tracked entities. Some people call this the `Autofit` feature. When active, a pause/resume button appears below the zoom controls to manually pause and resume auto-fit. |
| `focus_follow_pause` | 0 | Number of seconds to suspend `focus_follow` after the user pans (mouse down/drag) or zooms the map. `0` disables pausing. |
| `focus_include_history` | false | When `true`, `focus_follow` and the Reset Focus button include loaded history trace points in the fit bounds (when `focus_entity` or `x`/`y` is set, Reset Focus centers on that location at `zoom` instead). |
| `focus_history_toggle` | false | Show a button under Reset Focus that switches the fit between entities only and entities plus their history trace points, without editing the card. Starts from `focus_include_history`. |
| `focus_radius` | 0 | Optional max distance in meters from `focus_entity` / `[x, y]`; entities further away are excluded from fit bounds (`0` disables). |

When neither `x`/`y` nor `focus_entity` is set, the map fits all entities, leaving out those with [`focus_on_fit: false`](entities.md#position-and-focus).

## Entities

| name | Default | note |
|------|---------|------|
| `entities` | [] | Array of entities (or wildcard patterns like `person.*`), shown as markers. Each entry is an entity id or an object with [entity options](entities.md). |
| `filter` | | Optional `{ include: [...], exclude: [...] }` entity filter supporting glob wildcards (`*`, `?`) and `/regex/` patterns with per-rule entity options. See [Wildcards and filters](dynamic-entities.md#wildcards-and-filters). |
| `geo_location_sources` | [] | Array of Home Assistant `geo_location` sources to display dynamically (e.g. `blitzortung` or `all`), matching the built-in map card. Entries can also be objects `{ source: ..., ...entityOptions }` to style matched markers. See [Geo location sources](dynamic-entities.md#geo-location-sources). |
| `conditions` | [] | Optional visibility conditions evaluated per entity (matching Home Assistant's built-in map card: `state`, `numeric_state`, `user`, `screen`, `time`, `and`, `or`, `not`). See [Conditions](dynamic-entities.md#conditions). |
| `cluster_markers` | false | Enable marker clustering to group nearby entities together. Click the group icon button to toggle clustering on/off. See [Clustering](markers.md#clustering). |
| `spread_markers` | false | Draw markers that share a spot apart from each other, on a ring around it, each with a slim line to a dot at its real position, so none hide behind another and no tap is needed. See [Spreading markers](markers.md#spreading-markers). |

## History

| name | Default | note |
|------|---------|------|
| `history_start` | | Date: `2022-03-01T12:00:00Z` <br/>Time code: `5 hours ago` <br/>Entity: `input_number.example_number` <br/>See [History](history.md). |
| `history_end` | `now` | Date: `2022-03-01T12:00:00Z` <br/>Time code: `5 hours ago` <br/>Entity: `input_number.example_number` <br/>See [History](history.md). |
| `history_date_selection` | false | Link with an `energy-date-selection` card on the page for an interactive date range picker. See [Date picker](history.md#date-picker). |
| `history_color_gradient` | | Default time-based color gradient for history paths (inherited by entities unless overridden). See [Color gradient](history.md#color-gradient). |

## Base map

| name | Default | note |
|------|---------|------|
| `vector_style` | `ha` (when `tile_layer_url` is unset) | Vector/MVT MapLibre style: `ha` (Home Assistant's native `/static/map/{light,dark}.json`), a style JSON URL, `{ light, dark }` URLs, or `false` to use raster `tile_layer_url` instead. Automatically falls back to `tile_layer_url` on devices without WebGL2 or if the style cannot be loaded. See [Vector styles](base-map.md#vector-styles). |
| `map_style` | `default` | Built-in vector cartography preset (`default`, `colorful`, `natural`, `muted`, `gray`, `toner`, `neon`) or custom style adjustments (`{ base, colors, colors_dark, recolor, layers, text }`), matching Home Assistant's built-in map card. See [Style presets and recoloring](base-map.md#style-presets-and-recoloring). |
| `tile_layer_url` | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | Override the base map with a raster tile source (disables default `vector_style`, or acts as raster fallback when `vector_style` is also set). Supports [templates](templates.md), e.g. `https://tile.example.com/{{ states('sensor.test') }}/{z}/{x}/{y}.png`. |
| `tile_layer_attribution` | `&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>` | The map attribution for `tile_layer_url`. Supports [templates](templates.md). |
| `tile_layer_options` | {} | The `options` for the default [TileLayer](https://leafletjs.com/reference.html#tilelayer). |
| `theme_mode` | auto | `auto`, `light` or `dark`. |
| `map_options` | {} | The `options` for the [Leaflet Map](https://leafletjs.com/reference.html#map). Set `crs: simple` for [non-geographic maps](base-map.md#non-geographic-maps). |

## Overlay layers

| name | Default | note |
|------|---------|------|
| `wms` | [] | WMS layers, see [Layers](layers.md). |
| `tile_layers` | [] | Raster tile layers, see [Layers](layers.md). |
| `vector_layers` | [] | Vector (MapLibre GL / MVT) overlay layers. Can be combined with `tile_layers`, `wms`, and `layer_control`. See [Vector layers](layers.md#vector-layers). |
| `geojson` | [] | Card-level GeoJSON layers (from an HA `entity` or external/local `url`). See [Card-level layers](geojson.md#card-level-layers). |
| `layer_control` | false | Show a Leaflet layer control to toggle `tile_layers`, `wms`, and `vector_layers` overlays on/off (also enabled automatically when any overlay specifies `name`). |

## Card and controls

| name | Default | note |
|------|---------|------|
| `title` | | If empty, don't show a title. |
| `card_size` | 5 | The Home Assistant card size, or `auto` for a responsive `1:1` square card. In Sections views, the card exposes `getGridOptions()` (full-width, 4 rows default, min 6×2) and fills its grid cell height automatically. |
| `aspect_ratio` | | Responsive aspect ratio for non-grid views (e.g. `16:9`, `4:3`, `50%`, or `1.5`). Ignored in Sections (`grid`) and `panel` layouts where Home Assistant controls card height. |
| `scale_ruler` | false | Show a distance scale bar on the map matching Home Assistant's unit system (`km` / `mi`). Can also be an object `{ metric, imperial, max_width, position }`. |
| `plugins` | [] | An array of plugin definitions, see [Plugins](plugins.md). |
| `debug` | false | Enable debug messages in the browser console. |
