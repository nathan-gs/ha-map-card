---
title: Full config
description: Single-page reference listing every configuration directive, default and option table of custom:map-card.
section: Configuration
nav_order: 5
---
# Full config

Every configuration directive of `custom:map-card` on a single page, as in the original single-file README. For focused guides and explanations, use the topic pages under **Configuration**. For copy-pasteable setups, see [Examples](examples.md).

## Card options

| name | Default | note |
|------|---------|------|
| `x` | | Latitude of the map centre. |
| `y` | | Longitude of the map centre. |
| `history_start` | | Date: `2022-03-01T12:00:00Z` <br/>Time code: `5 hours ago` <br/>Entity: `input_number.example_number` <br/>See [History](history.md). |
| `history_end` | `now` | Date: `2022-03-01T12:00:00Z` <br/>Time code: `5 hours ago` <br/>Entity: `input_number.example_number` <br/>See [History](history.md). |
| `history_color_gradient` | | Default time-based color gradient for history paths (inherited by entities unless overridden). See [Color gradient](history.md#color-gradient). |
| `focus_entity` | | Entity to centre the map on. Goes before `x`/`y`, which are used while it has no location. Map fits all markers if neither gives a location. |
| `title` | | If empty, don't show a title. |
| `zoom` | 12 | The zoom level when `x`/`y` or `focus_entity` is set. When fitting entities instead, `zoom` is the closest it will zoom in. |
| `card_size` | 5 | The Home Assistant card size, or `auto` for a responsive `1:1` square card. In Sections views, the card exposes `getGridOptions()` (full-width, 4 rows default, min 6×2) and fills its grid cell height automatically. |
| `aspect_ratio` | | Responsive aspect ratio for non-grid views (e.g. `16:9`, `4:3`, `50%`, or `1.5`). Ignored in Sections (`grid`) and `panel` layouts where Home Assistant controls card height. |
| `entities` | [] | Array of entities (or wildcard patterns like `person.*`), shown as markers. Each entry is an entity id or an object with [entity options](#entity-options). |
| `filter` | | Optional `{ include: [...], exclude: [...] }` entity filter supporting glob wildcards (`*`, `?`) and `/regex/` patterns with per-rule entity options. See [Wildcards and filters](dynamic-entities.md#wildcards-and-filters). |
| `geo_location_sources` | [] | Array of Home Assistant `geo_location` sources to display dynamically (e.g. `blitzortung` or `all`). Entries can also be objects `{ source: ..., ...entityOptions }` to style matched markers. See [Geo location sources](dynamic-entities.md#geo-location-sources). |
| `conditions` | [] | Optional visibility conditions evaluated per entity (`state`, `numeric_state`, `user`, `screen`, `time`, `and`, `or`, `not`). See [Conditions](dynamic-entities.md#conditions). |
| `wms` | [] | WMS layers, see [WMS and tile_layers options](#wms-and-tile_layers-options). |
| `geojson` | [] | Card-level GeoJSON layers (from an HA `entity` or external/local `url`). See [Card-level GeoJSON options](#card-level-geojson-options). |
| `tile_layers` | [] | Raster tile layers, see [WMS and tile_layers options](#wms-and-tile_layers-options). |
| `vector_layers` | [] | Vector (MapLibre GL / MVT) overlay layers. Can be combined with `tile_layers`, `wms`, and `layer_control`. See [Vector layers options](#vector-layers-options). |
| `vector_style` | `ha` (when `tile_layer_url` is unset) | Vector/MVT MapLibre style: `ha` (Home Assistant's native `/static/map/{light,dark}.json`), a style JSON URL, `{ light, dark }` URLs, an inline MapLibre style spec, or `false` to use raster `tile_layer_url` instead. Automatically falls back to `tile_layer_url` on devices without WebGL2 or if the style cannot be loaded. See [Vector styles](base-map.md#vector-styles). |
| `map_style` | `default` | Built-in vector cartography preset (`default`, `colorful`, `natural`, `muted`, `gray`, `toner`, `neon`) or custom style adjustments (`{ base, colors, colors_dark, recolor, layers, text }`). See [Style presets and recoloring](base-map.md#style-presets-and-recoloring). |
| `tile_layer_url` | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | Override the base map with a raster tile source (disables default `vector_style`, or acts as raster fallback when `vector_style` is also set). Supports [templates](templates.md). |
| `tile_layer_attribution` | `&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>` | The map attribution for `tile_layer_url`. Supports [templates](templates.md). |
| `tile_layer_options` | {} | The `options` for the default [TileLayer](https://leafletjs.com/reference.html#tilelayer). |
| `history_date_selection` | false | Link with an `energy-date-selection` card on the page for an interactive date range picker. See [Date picker](history.md#date-picker). |
| `theme_mode` | auto | `auto`, `light` or `dark`. |
| `focus_follow` | none | `none`, `refocus`, `contains`, or `zoom`. `zoom` keeps the map centered on `focus_entity` / `[x, y]` and adjusts only the zoom level to fit tracked entities. |
| `focus_follow_pause` | 0 | Number of seconds to suspend `focus_follow` after the user pans (mouse down/drag) or zooms the map. `0` disables pausing. |
| `focus_include_history` | false | When `true`, `focus_follow` and the Reset Focus button include loaded history trace points in the fit bounds. |
| `focus_history_toggle` | false | Show a button under Reset Focus that switches the fit between entities only and entities plus their history trace points. Starts from `focus_include_history`. |
| `focus_radius` | 0 | Optional max distance in meters from `focus_entity` / `[x, y]`; entities further away are excluded from fit bounds (`0` disables). |
| `map_options` | {} | The `options` for the [Leaflet Map](https://leafletjs.com/reference.html#map). Set `crs: simple` for [non-geographic maps](base-map.md#non-geographic-maps). |
| `cluster_markers` | false | Enable marker clustering to group nearby entities together. Click the group icon button to toggle clustering on/off. |
| `spread_markers` | false | Draw markers that share a spot apart from each other, on a ring around it, each with a slim line to a dot at its real position. |
| `layer_control` | false | Show a Leaflet layer control to toggle `tile_layers`, `wms`, and `vector_layers` overlays on/off (also enabled automatically when any overlay specifies `name`). |
| `scale_ruler` | false | Show a distance scale bar on the map matching Home Assistant's unit system (`km` / `mi`). Can also be an object `{ metric, imperial, max_width, position }`. |
| `debug` | false | Enable debug messages in the browser console. |
| `plugins` | [] | An array of plugin definitions, see [Plugin options](#plugin-options). |

## Entity options

| name | Default | note |
|------|---------|------|
| `entity` | | The entity id. |
| `display` | `marker` | `icon`, `state`, `attribute`, `marker` or `pill`. See [Place pill](place-pill.md). |
| `picture` | | Custom picture for the marker. Supports [templates](templates.md) (with `entity` bound to the entity ID). |
| `icon` | | Custom icon when `display` is `icon`, e.g. `mdi:cake`. Supports [templates](templates.md). |
| `label` | | Custom text label (overrides auto-generated initials). On picture markers, `label` / `prefix` / `suffix` overlay the photo; auto-generated initials do not. |
| `attribute` | | Attribute to show when `display` is `attribute`, e.g. `speed`. |
| `prefix` | | Optional prefix for a value when `display` is `attribute`. |
| `suffix` | | Optional suffix for a value when `display` is `attribute`. |
| `size` | 48 | Size of the icon. |
| `color` | Random Color | Can be `red`, `rgb(255,0,0)`, `rgba(255,0,0,0.1)`, `#ff0000`, `var(--red-color)`. |
| `css` | `text-align: center; font-size: 60%;` | CSS for the marker (only for `state` and `marker`). |
| `z_index_offset` | 1 | z-index offset when markers overlap. |
| `heading_attribute` | | Entity attribute (in degrees) used to rotate the marker icon/picture (e.g. `direction`, `course`, `bearing`). |
| `heading_offset` | 0 | Optional offset in degrees added to `heading_attribute`. |
| `pill_callout_min_zoom` | 15 | Only for `display: pill`. Map zoom at/above which the pill is drawn as an offset callout with a leader line. |
| `fixed_x` | | Latitude of a fixed marker. With `fixed_y`, ignores the entity's latitude/longitude attributes. |
| `fixed_y` | | Longitude of a fixed marker. |
| `fallback_x` | | Latitude to use when the entity's latitude/longitude is missing. |
| `fallback_y` | | Longitude to use when the entity's latitude/longitude is missing. |
| `position_update_threshold` | 10 | Distance threshold in meters before marker position updates. |
| `focus_on_fit` | true | If `false`, excluded when the map fits entities on screen. |
| `ignore_if_unavailable` | false | When `true`, silently skip this entity if missing or unavailable instead of displaying a warning. |
| `history_start` | | Inherited from card if not set. Date, time code, or entity / `{ entity, suffix }`. See [History](history.md). |
| `history_end` | `now` | Inherited from card if not set. Date, time code, or entity / `{ entity, suffix }`. See [History](history.md). |
| `history_line_color` | Entity color | Color of the history path. |
| `history_color_gradient` | | Time-based color gradient (overrides `history_line_color`). Array, `{ "HH:MM": color }`, or `{ mode, colors }` / `{ mode, stops }`. |
| `history_show_lines` | true | Show the path line. |
| `history_show_dots` | true | Show dots on the path. |
| `history_line_width` | 3 | Width of the path in pixels, or in meters on the map (e.g. `0.14 m`). |
| `gradual_opacity` | | Gradually distributes opacity across history path segments. |
| `use_base_entity_only` | false | When `true`, loads history only for the entity itself, ignoring linked `device_trackers` on a `person`. |
| `tap_action` | `{"action": "more-info"}` | `more-info`, `toggle`, `perform-action` (`perform_action`, optional `target` and `data`), `navigate` (`navigation_path`), `url` (`url_path`), `assist`, `fire-dom-event`, or `none`. |
| `conditions` | [] | Per-entity visibility conditions (`state`, `numeric_state`, `user`, `screen`, `time`, `and`, `or`, `not`). |
| `badge` | | Small badge on the marker. See [Badge options](#badge-options). |
| `circle` | | Circle around the marker (`auto` or object). See [Circle options](#circle-options). |
| `geojson` | | GeoJSON data from an entity attribute (`true`, attribute name, or object). See [Entity GeoJSON options](#entity-geojson-options). |
| `distance_entity` | | Entity whose numeric state (meters) is shown in a label above the marker. |
| `distance_unit` | `auto` | `km` or `auto` (meters/km) or `mi` (feet/miles). |

## Circle options

Can be set to `auto` or an object:

| name | Default | note |
|------|---------|------|
| `source` | `auto` | `auto`, `gps_accuracy`, `radius`, `config`, or `attribute`. |
| `attribute` | | Attribute to use for the radius (when `source: attribute`). |
| `radius` | 0 | Radius in meters (when `source: config`). |
| `color` | Entity color | Color of the circle. |
| `fill_opacity` | 0.1 | Opacity of the fill color. |

## Badge options

| name | Default | note |
|------|---------|------|
| `entity` | | Entity used for icon/image/state/attribute and `more-info` popup on tap. |
| `display` | | `label`, `state`, `attribute`, `icon`, or `picture`. |
| `label` | | Text to show (when `display: label`). |
| `attribute` | | Attribute name (when `display: attribute`). |
| `suffix` | | Suffix for attribute value (when `display: attribute`). |
| `picture` | | Override entity picture, or set one when no `entity` is defined. |
| `icon` | | Override entity icon, or set one when no `entity` is defined. |
| `color` | | Affects label and icon color. |
| `background_color` | | Background color of the badge. |
| `state_color` | false | Apply state colors for supported domains. |
| `hide_unit` | true | Omit unit suffix for compactness. |

## Entity GeoJSON options

Can be set to `true` (uses `geo_location`), an attribute name string, or an object:

| name | Default | note |
|------|---------|------|
| `attribute` | `geo_location` | Entity attribute containing GeoJSON or encoded polyline data (supports dot/bracket paths). |
| `color` | Entity color | Color for lines and fills. |
| `weight` | 3 | Line weight. |
| `opacity` | 1.0 | Opacity of lines. |
| `fill_opacity` | 0.2 | Opacity of filled areas. |
| `hide_marker` | false | Hide the default entity marker and show only the GeoJSON. |
| `format` | `auto` | `auto`, `geojson`, or `polyline`. |
| `precision` | 5 | Decimal precision for encoded polylines (`5` or `6`; alias: `polyline_precision`). |

## Card-level GeoJSON options

| name | Default | note |
|------|---------|------|
| `entity` | | HA entity ID containing GeoJSON or encoded polyline data (required unless `url` is set). |
| `url` | | Local (`/local/...`) or external HTTP URL serving GeoJSON or raw polyline text. |
| `attribute` | | Optional nested attribute/JSON path. When omitted, checks `geojson`, `polyline`, and `summary_polyline`. |
| `color` | `#3388ff` | Line/border color. |
| `width` | 3 | Line width. |
| `fill_color` | `color` | Fill color for polygons. |
| `fill_opacity` | 0.2 | Fill opacity (`0`–`1`). |
| `opacity` | 1.0 | Line opacity (`0`–`1`). |
| `format` | `auto` | `auto`, `geojson`, or `polyline`. |
| `precision` | 5 | Decimal precision for encoded polylines (`5` or `6`; alias: `polyline_precision`). |

### GeoJSON feature styles

Supported [simplestyle-spec 1.1](https://github.com/mapbox/simplestyle-spec/tree/master/1.1.0) properties (except `marker-symbol`), plus `marker-icon` and `marker-rotation`:

| name | Default | note |
|------|---------|------|
| `stroke` | `color` | Line color of lines and polygons. |
| `stroke-width` | `weight` / `width` | Line width in pixels. |
| `stroke-opacity` | `opacity` | Line opacity (`0`–`1`). |
| `fill` | `stroke` | Fill color for polygons. |
| `fill-opacity` | `fill_opacity` | Fill opacity (`0`–`1`). |
| `marker-color` | `color` | Point color. |
| `marker-size` | `medium` | Point size: `small`, `medium` or `large`. |
| `marker-icon` | | Draw the point as an icon, e.g. `mdi:home`. |
| `marker-rotation` | 0 | Rotate the icon, in degrees clockwise from north. |

## WMS and `tile_layers` options

| name | Default | note |
|------|---------|------|
| `url` | | Layer URL. Supports [templates](templates.md). |
| `name` | | Display label in the Leaflet layer control (auto-enables `layer_control`). |
| `visible` | true | Set to `false` to start hidden until toggled on. |
| `button` | | `true` (`mdi:layers`), an icon string, or `{ on: <icon>, off: <icon> }` for a one-tap map button. |
| `dark_mode_filter` | true | Set to `false` to skip dark-mode darkening (e.g. for satellite/aerial imagery). |
| `options` | {} | Leaflet [WMS options](https://leafletjs.com/reference.html#tilelayer-wms) or [TileLayer options](https://leafletjs.com/reference.html#tilelayer). |
| `history` | | Option name string (e.g. `time`, `date`) or `{ property, source, suffix, force_midnight }`. |

## Vector layers options

| name | Default | note |
|------|---------|------|
| `style` | | Style URL, `ha`, `{ light, dark }` object, or inline MapLibre style spec (`url` alias accepted). |
| `name` | | Display label in the Leaflet layer control (auto-enables `layer_control`). |
| `visible` | true | Set to `false` to start hidden (avoids allocating a WebGL context until shown). |
| `options` | {} | Layer options (`opacity`, `zIndex`, and MapLibre GL / `@maplibre/maplibre-gl-leaflet` options). |

## Plugin options

| name | note |
|------|------|
| `name` | Mandatory name for this plugin instance. |
| `url` | URL of the plugin JS file (e.g. `/local/SomePlugin.js`). Takes precedence over `hacs`. |
| `hacs.module` | HACS module name when `url` is not set. |
| `hacs.file` | File within the HACS module when `url` is not set. |
| `options` | Options passed to the plugin. |

## Full YAML template

Every directive in one YAML block. Remove or comment out options you don't need—in particular, set either `vector_style` or `tile_layer_url` (not both, unless you want `tile_layer_url` as a raster fallback), and pick either `history_date_selection: true` or `history_start`/`history_end`.

```yaml
type: custom:map-card

# Card and layout
title: Full configuration example # omit to hide card header
card_size: 5 # default: 5 (or 'auto' for a 1:1 square card)
aspect_ratio: "16:9" # optional, ignored in Sections/panel layouts
theme_mode: auto # auto (default) | light | dark
scale_ruler: # false (default), true, or object:
  metric: true
  imperial: false
  max_width: 100
  position: bottomleft # bottomleft | bottomright | topleft | topright
layer_control: false # default: false (auto-enabled if any overlay sets name)
cluster_markers: false # default: false
spread_markers: false # default: false
debug: false # default: false

# View and focus
x: 51.23 # latitude
y: 3.652 # longitude
focus_entity: zone.home # entity to center on (overrides x/y)
zoom: 12 # default: 12
focus_follow: none # none (default) | refocus | contains | zoom
focus_follow_pause: 0 # default: 0 (seconds to pause after pan/zoom)
focus_include_history: false # default: false
focus_history_toggle: false # default: false
focus_radius: 0 # default: 0 (meters; 0 disables)

# Card-level history (inherited by entities that don't override)
history_start: 24 hours ago # date, relative time, or entity / { entity, suffix }
history_end: now # default: now
history_date_selection: false # default: false (uses energy-date-selection card)
history_color_gradient: # array, { "HH:MM": color }, or { mode, colors/stops }
  - "#3b82f6"
  - "#eab308"
  - "#ef4444"

# Base map
vector_style: ha # ha (default when tile_layer_url unset) | URL | { light, dark } | inline object | false
map_style: # default | colorful | natural | muted | gray | toner | neon | object:
  base: muted
  colors:
    water: "#3b82f6"
    road_motorway: "#f97316"
  colors_dark:
    water: "#1e3a8a"
  recolor:
    saturate: -0.3
    contrast: 1.1
  layers:
    building: false
    poi: 16
  text:
    transform: uppercase
    halo_width: 2
tile_layer_url: https://tile.openstreetmap.org/{z}/{x}/{y}.png # raster base map or vector fallback
tile_layer_attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>'
tile_layer_options: # Leaflet TileLayer options
  maxZoom: 20
  referrerPolicy: origin-when-cross-origin
map_options: # Leaflet Map options (use crs: simple for non-geographic maps)
  maxZoom: 20

# Card-level visibility conditions (applied to every entity)
conditions:
  - condition: state
    state_not: unavailable

# Dynamic entity filtering (glob *, ? or /regex/)
filter:
  include:
    - person.*
    - entity: sensor.hft_*_ha_*_status
      display: icon
      icon: mdi:elevator
      color: green
  exclude:
    - person.no_track

# Dynamic geo_location.* sources
geo_location_sources:
  - blitzortung
  - source: all # string or object with entity options
    display: icon
    size: 20
    color: yellow
    focus_on_fit: false

# Entities
entities:
  - zone.home
  - entity: person.alice
    # Display
    display: pill # marker (default) | icon | state | attribute | pill
    picture: /local/alice.jpg # supports templates
    icon: mdi:account # supports templates
    label: Alice # overrides auto-generated initials
    attribute: speed # used when display: attribute
    prefix: "" # used when display: attribute
    suffix: " km/h" # used when display: attribute
    size: 48 # default: 48
    color: "#3b82f6" # default: random HSL color from entity id
    css: "text-align: center; font-size: 60%;" # default (marker and state only)
    z_index_offset: 1 # default: 1
    heading_attribute: course # rotates marker by attribute (degrees)
    heading_offset: 0 # default: 0
    pill_callout_min_zoom: 15 # default: 15 (display: pill only)

    # Position and focus
    fixed_x: 51.23 # overrides entity latitude (with fixed_y)
    fixed_y: 3.652 # overrides entity longitude (with fixed_x)
    fallback_x: 51.23 # used when latitude is missing
    fallback_y: 3.652 # used when longitude is missing
    position_update_threshold: 10 # default: 10 (meters)
    focus_on_fit: true # default: true
    ignore_if_unavailable: false # default: false

    # History
    history_start: # overrides card history_start
      entity: input_number.history_hours
      suffix: hours ago
    history_end: now # overrides card history_end
    history_line_color: "#3b82f6" # default: entity color
    history_color_gradient:
      mode: time_of_day
      colors:
        - "#1e1b4b"
        - "#facc15"
        - "#f97316"
        - "#000000"
    history_show_lines: true # default: true
    history_show_dots: true # default: true
    history_line_width: 3 # default: 3 (pixels, or meters like "0.14 m")
    gradual_opacity: 0.7 # optional (0-1)
    use_base_entity_only: false # default: false

    # Interaction and visibility
    tap_action: # default: { action: more-info }
      action: more-info # more-info | toggle | perform-action | navigate | url | assist | fire-dom-event | none
      # navigation_path: /lovelace/home # required for navigate
      # url_path: https://example.com # required for url
      # perform_action: light.turn_on # required for perform-action
      # target: {} # optional for perform-action
      # data: {} # optional for perform-action
    conditions:
      - condition: numeric_state
        attribute: speed
        above: 5

    # Additions to the marker
    distance_entity: sensor.alice_distance
    distance_unit: auto # auto (default) | km | mi
    badge:
      entity: sensor.alice_phone_battery_level
      display: state # label | state | attribute | icon | picture
      label: "" # used when display: label
      attribute: "" # used when display: attribute
      suffix: "" # used when display: attribute
      picture: /local/badge.png # overrides entity picture
      icon: mdi:battery # overrides entity icon
      color: "#ffffff"
      background_color: "#1e293b"
      state_color: false # default: false
      hide_unit: true # default: true
    circle: # "auto" or object:
      source: auto # auto | gps_accuracy | radius | config | attribute
      attribute: gps_accuracy # used when source: attribute
      radius: 0 # meters, used when source: config
      color: "#3b82f6" # default: entity color
      fill_opacity: 0.1 # default: 0.1
    geojson: # true, attribute string, or object:
      attribute: geo_location # default: geo_location
      color: "#ff5733" # default: entity color
      weight: 3 # default: 3
      opacity: 1.0 # default: 1.0
      fill_opacity: 0.2 # default: 0.2
      hide_marker: false # default: false
      format: auto # auto (default) | geojson | polyline
      precision: 5 # default: 5 (alias: polyline_precision)

# WMS overlay layers
wms:
  - url: https://geo.irceline.be/rioifdm/wms # supports templates
    name: PM2.5 # optional; adds layer control entry
    visible: true # default: true
    button: mdi:weather-windy # true, icon string, or { on, off }
    dark_mode_filter: true # default: true (set false for satellite/aerial)
    history: # string property name or object:
      property: time
      source: auto # auto or entity id
      suffix: hours ago
      force_midnight: false
    options: # Leaflet TileLayer.WMS options
      layers: pm25_hmean
      transparent: true
      format: image/png
      opacity: 0.7
      tiled: true

# Raster tile overlay layers
tile_layers:
  - url: https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}
    name: Satellite
    visible: false
    dark_mode_filter: false
    button:
      on: mdi:satellite-variant
      off: mdi:map-outline
    history: date # string or { property, source, suffix, force_midnight }
    options: # Leaflet TileLayer options
      maxNativeZoom: 19
      attribution: "Imagery &copy; Esri"

# Vector (MapLibre GL / MVT) overlay layers
vector_layers:
  - style: # URL, ha, { light, dark }, or inline MapLibre style (alias: url)
      light: https://styles.mydomain.xyz/alt-light.json
      dark: https://styles.mydomain.xyz/alt-dark.json
    name: Alternate Vector
    visible: false # default: true
    options:
      opacity: 0.8

# Card-level GeoJSON / polyline layers
geojson:
  - entity: sensor.nifc_perimeters # required unless url is set
    attribute: features # optional nested path
    color: "#ff7800" # default: #3388ff
    width: 3 # default: 3
    fill_color: "#ff7800" # default: color
    fill_opacity: 0.2 # default: 0.2
    opacity: 1.0 # default: 1.0
    format: auto # auto (default) | geojson | polyline
    precision: 5 # default: 5 (alias: polyline_precision)
  - url: /local/home_zones.geojson # local or external URL (supports templates)
    color: "#3388ff"
    fill_opacity: 0.2

# Plugins
plugins:
  - name: my_plugin # mandatory
    url: /local/my-plugin.js # takes precedence over hacs
    hacs: # optional HACS source when url is omitted
      module: ha-map-card-buienradar
      file: ha-map-card-buienradar.js
    options:
      some_option: true
```

## CSS `::part()` styling

See [Styling](styling.md) for `::part(card)`, `::part(map)`, `::part(button)`, marker parts (`marker`, `picture`, `icon`, `label`, `badge`, and per-entity variants), and RTL layout details.
