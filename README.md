# Home Assistant Map Card

Take a look at the blog post [introducing the custom:map-card for Home Assistant](https://nathan.gs/2024/01/06/ha-map-card-a-new-and-alternative-leaflet-based-map/).

![An example of the custom:map-card](ha-map-card-pm25.png)

### Installation

#### HACS

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=nathan-gs&repository=ha-map-card&category=plugin)

#### Manual
1. Copy `map-card.js` to your `/var/lib/hass/www` folder.
2. Click on `Edit Dashboard`,  `Manage resources` add `/local/map-card.js` as `JavaScript Module`.

### Usage

> #### NOTE (v2.0.0+)
>
> Since **v2.0.0**, `custom:map-card` uses **MapLibre GL** with Home Assistant's native OpenStreetMap vector map (`/static/map/{light,dark}.json`) by default (with automatic fallback to OSM raster tiles on devices without WebGL2 or older Home Assistant versions). Existing `tile_layer_url` configs keep using raster tiles, and you can opt out of vector tiles with `vector_style: false`. See [Vector / MVT styles](#vector--mvt-styles).

> #### TIP
>
> Home Assistant contains a [native map](https://www.home-assistant.io/dashboards/map/) feature, if you don't need advanced features like WMS layers it might be a better choice.

#### Minimal
```yaml
type: custom:map-card
x: 51.23
y: 3.652
```

#### More advanced

> ##### TIP
>
> Take a look at:
> https://nathan.gs/2024/01/06/ha-map-card-a-new-and-alternative-leaflet-based-map/#a-more-advanced-example-measuring-pm25-air-quality-for-my-home

### Options

| name                     | Default                                                                                                                      | note                                         |
|--------------------------|------------------------------------------------------------------------------------------------------------------------------|----------------------------------------------|
| `x`                      |                                                                                                                              | Longitude                                    |
| `y`                      |                                                                                                                              | Latitude                                     |
| `history_start`          |                                       																						  | Date: `2022-03-01T12:00:00Z` <br/>Time code: `5 hours ago` <br/>Entity: `input_number.example_number`  <br/>See [History options](#history-options) for full details.  |
| `history_end`            | `now`                                 																						  | Date: `2022-03-01T12:00:00Z` <br/>Time code: `5 hours ago` <br/>Entity: `input_number.example_number`  <br/>See [History options](#history-options) for full details. |
| `history_color_gradient` |                                                                                                                              | Default time-based color gradient for history paths (inherited by entities unless overridden). See [History color gradient](#history-color-gradient). |
| `focus_entity`           |                                                                                                                              | Entity to focus on. Map will default to show all markers if this and X/Y are not set.        |
| `title`                  |                                                                                                                              | If empty, don't show a title                 |
| `zoom`                   | 12                                                                                                                           | The zoom level. Ignored unless focus_entity or X & Y coords are set.                               |
| `card_size`              | 5                                                                                                                            | The Home Assistant card size, or `auto` for a responsive `1:1` square card. In Sections views, the card exposes `getGridOptions()` (full-width, 4 rows default, min 6×2) and fills its grid cell height automatically. |
| `aspect_ratio`           |                                                                                                                              | Responsive aspect ratio for non-grid views (e.g. `16:9`, `4:3`, `50%`, or `1.5`). Ignored in Sections (`grid`) and `panel` layouts where Home Assistant controls card height. |
| `entities`               | []                                                                                                                           | Array of entities (or wildcard patterns like `person.*`), will be listed as markers. See [Wildcards & entity filtering](#wildcards--entity-filtering). |
| `filter`                 |                                                                                                                              | Optional `{ include: [...], exclude: [...] }` entity filter supporting glob wildcards (`*`, `?`) and `/regex/` patterns with per-rule entity options. See [Wildcards & entity filtering](#wildcards--entity-filtering). |
| `geo_location_sources`   | []                                                                                                                           | Array of Home Assistant `geo_location` sources to display dynamically (e.g. `blitzortung` or `all`), matching the built-in map card. Entries can also be objects `{ source: ..., ...entityOptions }` to style matched markers. See [Geo location sources](#geo-location-sources). |
| `conditions`             | []                                                                                                                           | Optional visibility conditions evaluated per entity (matching Home Assistant's built-in map card: `state`, `numeric_state`, `user`, `screen`, `time`, `and`, `or`, `not`). See [Entity conditions](#entity-conditions). |
| `wms`                    | []                                                                                                                           | WMS Layers, an array of `WMS` see below      |
| `geojson`                | []                                                                                                                           | Card-level GeoJSON layers (from an HA `entity` or external/local `url`). See [Card-level GeoJSON layers](#card-level-geojson-layers). |
| `tile_layers`            | []                                                                                                                           | Tile Layers, an array of `Tile Layers` see below      |
| `vector_layers`          | []                                                                                                                           | Vector (MapLibre GL / MVT) overlay layers, an array of `Vector Layers`. Can be combined with `tile_layers`, `wms`, and `layer_control`. See [Vector / MVT styles](#vector--mvt-styles). |
| `vector_style`           | `ha` (when `tile_layer_url` is unset)                                                                                        | Vector/MVT MapLibre style: `ha` (Home Assistant's native `/static/map/{light,dark}.json`), a style JSON URL, `{ light, dark }` URLs, or `false` to use raster `tile_layer_url` instead. Automatically falls back to `tile_layer_url` on devices without WebGL2 or if the style cannot be loaded. See [Vector / MVT styles](#vector--mvt-styles). |
| `map_style`              | `default`                                                                                                                    | Built-in vector cartography preset (`default`, `colorful`, `natural`, `muted`, `gray`, `toner`, `neon`) or custom style adjustments (`{ base, colors, colors_dark, recolor, layers, text }`), matching Home Assistant's built-in map card. See [Vector `map_style` presets & recoloring](#vector-map_style-presets--recoloring). |
| `tile_layer_url`         | https://tile.openstreetmap.org/{z}/{x}/{y}.png or `https://tile.example.com/{{states('sensor.test') }}/{z}/{x}/{y}.png`      | Override the base map with a raster tile source (disables default `vector_style`, or acts as raster fallback when `vector_style` is also set). Supports entity lookups. See [URL Entity lookup](#url-entity-lookup). |
| `tile_layer_attribution` | &amp;copy; &lt;a href&#x3D;&quot;http:&#x2F;&#x2F;www.openstreetmap.org&#x2F;copyright&quot;&gt;OpenStreetMap&lt;&#x2F;a&gt; | Set the correct map attribution (also supports `{{ states('...') }}` entity lookups) |
| `tile_layer_options` | {}                                                                                                                               | The `options` for the default [TileLayer](https://leafletjs.com/reference.html#tilelayer) |
| `history_date_selection` | false                                                                                                                        | Will link with a `energy-date-selection` on the page to provide an interactive  date range picker. |
| `theme_mode`          | auto                                  | `auto`, `light` or`dark`                                                                      |
| `focus_follow`        | none                                  | `none`, `refocus`, `contains`, or `zoom`. `zoom` keeps the map centered on `focus_entity` / `[x, y]` and adjusts only the zoom level to fit tracked entities. Some people call this the `Autofit` feature. When active, a pause/resume button appears below the zoom controls to manually pause and resume auto-fit. |
| `focus_follow_pause`  | 0                                     | Number of seconds to suspend `focus_follow` after the user pans (mouse down/drag) or zooms the map. `0` disables pausing (default, existing behavior).                                  |
| `focus_include_history` | false                               | When `true`, `focus_follow` and the Reset Focus button include loaded history trace points in the fit bounds (when `focus_entity` or `x`/`y` is set, Reset Focus centers on that location at `zoom` instead). |
| `focus_history_toggle` | false                               | Show a button under Reset Focus that switches the fit between entities only and entities plus their history trace points, without editing the card. Starts from `focus_include_history`. |
| `focus_radius`        | 0                                     | Optional max distance in meters from `focus_entity` / `[x, y]`; entities further away are excluded from fit bounds (`0` disables). |
| `map_options`          | {}                                                                                                                           | The `options` for the default [Leaflet Map](https://leafletjs.com/reference.html#map) |
| `cluster_markers`      | false                                                                                                                        | Enable marker clustering to group nearby entities together. Click the group icon button to toggle clustering on/off. |
| `spread_markers`       | false                                                                                                                        | Draw markers that share a spot apart from each other, on a ring around it, each with a slim line to a dot at its real position, so none hide behind another and no tap is needed. See [Spreading markers that share a spot](#spreading-markers-that-share-a-spot). |
| `layer_control`        | false                                                                                                                        | Show a Leaflet layer control to toggle `tile_layers`, `wms`, and `vector_layers` overlays on/off (also enabled automatically when any overlay specifies `name`). |
| `scale_ruler`          | false                                                                                                                        | Show a distance scale bar on the map matching Home Assistant's unit system (`km` / `mi`). Can also be an object `{ metric, imperial, max_width, position }`. |
| `debug` | false                                                                                                                        | Enable debug messages in console.
| `plugins`            | []                                                                                                                           | An array of plugin definitions, see: [Plugin Options](#plugin-options), [Available plugins](#available-plugins) and [Developing plugins](#developing-plugins)     |

For non-geographic maps, set `map_options.crs` to `simple`. The card will translate that into Leaflet's `L.CRS.Simple`, so you can use image/floor-plan style coordinates and pair them with entity `fixed_x` / `fixed_y` values.

```yaml
type: custom:map-card
x: 0
y: 0
zoom: 0
map_options:
  crs: simple
  minZoom: -5
tile_layer_url: ""
entities:
  - entity: sensor.room_temperature
    fixed_x: 320
    fixed_y: 180
```


If `x` & `y` or `focus_entity` is not set it will take the lat/long from the __first entity__.

### Geo location sources

Use `geo_location_sources` to automatically display dynamic `geo_location.*` entities (such as Blitzortung lightning strikes, earthquake feeds, or wildfire feeds) as they appear and expire in Home Assistant, without rebuilding the map:

```yaml
type: custom:map-card
focus_entity: zone.home
zoom: 8
entities:
  - zone.home
geo_location_sources:
  - blitzortung
```

Use `all` to include every `geo_location.*` source, or pass an object to apply any [Entity options](#entity-options) to all markers from that source:

```yaml
type: custom:map-card
focus_entity: zone.home
zoom: 8
entities:
  - zone.home
geo_location_sources:
  - source: blitzortung
    display: icon
    size: 20
    color: yellow
    focus_on_fit: false
```

### Wildcards & entity filtering

You can match entities dynamically using glob wildcards (`*`, `?`) or `/regex/` patterns either directly in `entities:` or via `filter.include` and `filter.exclude`. Matched entities are added and removed automatically as Home Assistant's state changes, without rebuilding the map. Any [Entity options](#entity-options) set on a wildcard or `filter.include` object are applied to every entity matched by that rule, and explicit (non-wildcard) entries in `entities:` always take precedence over wildcard matches.

```yaml
type: custom:map-card
filter:
  include:
    - person.*
    - entity: sensor.hft_*_ha_*_status
      display: icon
      icon: mdi:elevator
      color: green
  exclude:
    - person.no_track
```

Wildcards can also be placed directly inside `entities:` and combined with `filter.exclude`:

```yaml
type: custom:map-card
entities:
  - entity: person.alice
    color: purple
  - entity: person.*
    display: pill
filter:
  exclude:
    - person.no_track
```

### Entity conditions

Use `conditions` at the card level (applied to every entity, matching Home Assistant's built-in map card) and/or on individual entries in `entities:` to dynamically show or hide markers without rebuilding the map. Supported condition types: `state` (and legacy `{ entity, state, state_not }`), `numeric_state`, `user`, `screen`, `time`, `and`, `or`, and `not`. Omitting `entity` inside a `state` or `numeric_state` condition automatically evaluates the current map entity.

```yaml
type: custom:map-card
conditions:
  - condition: state
    state_not: home
entities:
  - person.alice
  - person.bob
  - entity: device_tracker.car
    conditions:
      - condition: numeric_state
        attribute: speed
        above: 5
```

### Vector / MVT styles

By default (when `tile_layer_url` is not set), the card uses Home Assistant's native OpenStreetMap vector map (`/static/map/light.json` and `/static/map/dark.json`, available in Home Assistant 2026.9+) rendered via MapLibre GL. On devices without WebGL2, on older Home Assistant versions, or if a WebGL context is lost, it automatically falls back to OpenStreetMap raster tiles (`tile_layer_url`).

You can also point `vector_style` at your own MapLibre/MVT style JSON (e.g., self-hosted Protomaps):

```yaml
type: custom:map-card
vector_style:
  light: https://styles.mydomain.xyz/light.json
  dark: https://styles.mydomain.xyz/dark.json
entities:
  - zone.home
```

Or use a single style URL (supports `{{ states('...') }}` entity lookups), or disable vector tiles to use the default OpenStreetMap raster tiles:

```yaml
type: custom:map-card
vector_style: false
entities:
  - zone.home
```

#### Vector `map_style` presets & recoloring

Customize the vector map appearance using `map_style` (matching Home Assistant's official map card syntax, and also composable on top of custom `vector_style` URLs):

- **Presets**: `default`, `colorful`, `natural`, `muted`, `gray`, `toner`, `neon` (`neon` is dark-only regardless of `theme_mode`).
- **Custom object**: `{ base, colors, colors_dark, recolor, layers, text }` supporting both `snake_case` and `camelCase` keys.

```yaml
type: custom:map-card
map_style: neon
entities:
  - zone.home
```

```yaml
type: custom:map-card
map_style:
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
entities:
  - zone.home
```

You can also add toggleable MapLibre GL vector overlays with `vector_layers` (mirroring `tile_layers` / `wms` and sharing the same `layer_control`):

```yaml
type: custom:map-card
layer_control: true
vector_layers:
  - style: https://styles.mydomain.xyz/transit.json
    name: Transit
    visible: true
    options:
      opacity: 0.8
  - style:
      light: https://styles.mydomain.xyz/alt-light.json
      dark: https://styles.mydomain.xyz/alt-dark.json
    name: Alternate Vector
    visible: false
entities:
  - zone.home
```

| name      | note                                                                                                                               |
|-----------|------------------------------------------------------------------------------------------------------------------------------------|
| `style`   | Style URL, `ha`, `{ light, dark }` object, or inline MapLibre style spec (`url` is also accepted as an alias for `style`).         |
| `name`    | Optional display label for the Leaflet layer control (setting `name` automatically shows the layer control).                       |
| `visible` | Default `true`. Set to `false` to start hidden until toggled on via the layer control (avoids allocating a WebGL context until shown). |
| `options` | Optional layer options (`opacity`, `zIndex`, and MapLibre GL / `@maplibre/maplibre-gl-leaflet` options).                           |

#### External vector servers & API tokens

Home Assistant's built-in `X-Map-Tiles-Token` is **only** sent to your own Home Assistant instance's `/api/map_tiles/` proxy and is never sent to external hosts.

If your external vector tile provider (e.g., MapTiler, Protomaps, Stadia, or a self-hosted server) requires an API key or token:

1. **Pass the token in the style URL** (inline or via a Home Assistant helper/sensor using `{{ states('...') }}` so you don't repeat the key across cards):

```yaml
type: custom:map-card
vector_style: https://api.maptiler.com/maps/streets-v2/style.json?key={{ states('input_text.maptiler_key') }}
entities:
  - zone.home
```

2. **Tile / glyph / sprite URLs inside the style JSON**: For self-hosted styles (e.g., Protomaps), include any required `?key=` or `?token=` query parameter on the `sources.*.tiles` / `sources.*.url` entries in your style JSON (or host the style JSON locally under `/local/` with the token embedded in its source URLs). Make sure your external tile server sends CORS headers (`Access-Control-Allow-Origin`) for your Home Assistant origin.

### URL Entity lookup

Dynamic templates are supported across `tile_layer_url`, `tile_layer_attribution`, `tile_layers` (`url`), `wms` (`url`), `vector_style`, `vector_layers` (`style`), `geojson` (`url`), and entity `icon` / `picture`. When the referenced entity or template output changes, the layer or marker updates automatically.

```yaml
tile_layer_url: https://tile.example.com/{{ states('sensor.test') }}/{z}/{x}/{y}.png
```

```yaml
entities:
  - entity: person.alice
    display: icon
    icon: "{% if is_state(entity, 'home') %}mdi:home-account{% else %}mdi:walk{% endif %}"
```

> ##### TIP
>
> Simple `{{ states('...') }}` and `{{ state_attr('...', '...') }}` expressions are resolved synchronously from `hass.states` with no extra roundtrip. Full Home Assistant Jinja2 templates (filters, `{% if ... %}`, `is_state()`, etc.) are evaluated live via Home Assistant's `render_template` WebSocket API.


### Entity options

Either the name of the `entity` or:
| name                   | Default                               | note                                                                                          |
|------------------------|---------------------------------------|-----------------------------------------------------------------------------------------------|
| `entity`               |                                       | The entity id                                                                                 |
| `display`              | `marker`                              | `icon`, `state`, `attribute`, `marker` or `pill`. <br/>`marker` will display the picture if available. <br/>`icon` will display the icon if available, otherwise a label composed of first letters of the entity's name. <br/>`pill` shows the entity's **current zone icon + its picture (or initials)** together when it is inside a Home Assistant zone, and the normal marker otherwise. See [Place pill](#place-pill-display-pill). |
| `picture`              |                                       | Set a custom picture to use on the marker. Supports templates such as `{{ states('sensor.my_picture') }}`, `{{ state_attr('...', '...') }}`, or full Home Assistant Jinja2 templates (with `entity` bound to the entity ID). |
| `icon`                 |                                       | Set a custom icon to use if `display` is set to `icon`. e.g. `mdi:cake` or `{{ states('sensor.my_icon') }}` (also supports `state_attr(...)` and full Home Assistant Jinja2 templates with `entity` bound to the entity ID). |
| `label`                |                                       | Set a custom text label to display on the marker (overrides auto-generated initials). On picture markers, `label` / `prefix` / `suffix` overlay the photo; auto-generated initials do not. |
| `attribute`            |                                       | Set an attribute to use if `display` is set to `attribute`. e.g. `speed`                |
| `prefix`            |                                       | Optional prefix for a value if `display` is set to `attribute`                |
| `suffix`            |                                       | Optional suffix for a value if `display` is set to `attribute`                |
| `size`                 | 48                                    | Size of the icon                                                                              |
| `color`                | Random Color                          | Can defined as `red`, `rgb(255,0,0)`, `rgba(255,0,0,0.1)`, `#ff0000`, `var(--red-color)`      |
| `css`                  | `text-align: center; font-size: 60%;` | CSS for the marker (only for `state` and `marker`)                                            |
| `badge`                  |  | Display a small badge. See [Badge options](#badge-options) for full details |
| `history_start`        |                                       | Will inherit from map config if not set. <br/>Date: `2022-03-01T12:00:00Z` <br/>Time code: `5 hours ago` <br/>Entity: `input_number.example_number`  <br/>See [History options](#history-options) for full details. |
| `history_end`          | `now`                                 | Will inherit from map config if not set. <br/>Date: `2022-03-01T12:00:00Z` <br/>Time code: `5 hours ago` <br/>Entity: `input_number.example_number`  <br/>See [History options](#history-options) for full details. |
| `history_line_color`   | Random Color                          | Can defined as `red`, `rgb(255,0,0)`, `rgba(255,0,0,0.1)`, `#ff0000`, `var(--red-color)`      |
| `history_color_gradient` |                                     | Time-based color gradient along the historical path (overrides `history_line_color`). Accepts a color array (oldest → newest), a `{ "HH:MM": color }` time-of-day map, or `{ mode, colors }` / `{ mode, stops }`. See [History color gradient](#history-color-gradient). |
| `history_show_lines`   | true                                  | Show the path                                                                                 |
| `history_line_width`   | 3                                     | Width of the path in pixels, or in meters on the map, e.g. `0.14 m`                           |
| `history_show_dots`    | true                                  | Show little dots on the path                                                                  |
| `fixed_x`              |                                       | Display a fixed marker, this will ignore the latitude/longitude attributes                    |
| `fixed_y`              |                                       | Display a fixed marker, this will ignore the latitude/longitude attributes                    |
| `fallback_x`           |                                       | If the latitude/longitude is missing, use these fixed attributes                              |
| `fallback_y`           |                                       | If the latitude/longitude is missing, use these fixed attributes                              |
| `tap_action`           | {"action": "more-info"}               | Allow custom action to be triggered when this entity is clicked. Actions include `more-info`, `call-service`, `navigate`, `url`, `assist`, `none`. Some actions require additional paramaters. `navigate` requires a `navigation_path`. `url` requires a `url_path`. `call-service` requires `service` and an optional `data`|
| `gradual_opacity`      |                                       | The total amount of opacity will be gradually distributed across the paths. `gradual_opacity` is divided by the number of paths to calculate the opacity step for each path. The base opacity is generated by (1 - `gradual_opacity`), and as each path progresses, its opacity gradually darkens by the step amount.|
| `focus_on_fit`         | true                                  | If this variable is set to false, This entity will be excluded when the map fits the included entities on the screen.|
| `z_index_offset`       | 1                                     | z-index value that determines what is displayed on top when markers overlap. (Setting a gap of at least 20 between the values assigned to each entity is recommended.) |
| `use_base_entity_only` | false                                 | When set to `true`, history uses only the entity itself and ignores the device trackers linked to it. Use it when a `person` draws extra or doubled history paths. See [History of a `person` entity](#history-of-a-person-entity). |
| `position_update_threshold` | 10                               | Distance threshold in meters. Marker position only updates if the entity has moved more than this distance. Prevents unnecessary map updates from GPS drift. Useful for clustered markers. |
| `pill_callout_min_zoom` | 15                              | Only for `display: pill`. Map zoom at/above which the pill is drawn as an offset callout (up-left of the point, with a thin leader line to a dot on the exact location). Below this zoom the pill simply centres on the point with no leader, so it isn't obtrusive when the whole region is in view. |
| `heading_attribute`    |                                       | Entity attribute (in degrees) used to rotate the marker icon/picture in real time (e.g. `direction`, `course`, `bearing`). |
| `heading_offset`       | 0                                     | Optional offset in degrees added to `heading_attribute` (e.g. `180` if your icon points down instead of up). |
| `ignore_if_unavailable` | false                                | When `true`, silently skip this entity if it is missing or unavailable instead of displaying a warning on the map. |
| `conditions`           | []                                    | Optional visibility conditions for this entity (`state`, `numeric_state`, `user`, `screen`, `time`, `and`, `or`, `not`; omitting `entity` targets this entity). See [Entity conditions](#entity-conditions). |
| `circle`               |                                       | Display a circle around the marker. <br/>More details [Circle options](#circle-options) |
| `geojson`              |                                       | Display GeoJSON data from an entity attribute. <br/>More details [GeoJSON options](#geojson-options) |

### Place pill (`display: pill`)

A `pill` marker answers "who is where" in a single glance. When a tracked entity
is inside a Home Assistant zone, its marker is drawn as a small stadium ("pill")
holding two circles: the **zone's icon** on the left and the entity's **picture
(if available) or initials** on the right — for example a church icon next to
`ML`, or a home icon next to `MG`. When the entity is not in any zone it falls
back to the normal marker. It is opt-in per entity and changes nothing for
entities that don't set `display: pill`.

#### Why

With the stock marker you can see *that* someone is on the map, but to learn
*which named place* they're at you have to recognise the spot or click through.
And when a person sits on top of their home/zone, you either get two overlapping
markers or a cluster bubble showing a count. The pill folds identity and place
into one marker — "Mom is at the church" is readable without interaction — using
data Home Assistant already has (zones + the entity's state).

#### How it resolves the person and the place

There is no extra configuration linking a person to a place; it is derived live:

1. **The entity is the person.** You list a `person.*` or `device_tracker.*` on
   the map as usual. The card already places it at its GPS position and derives
   its **initials** from the entity's `friendly_name` (first letter of each word,
   e.g. `Mom Location` → `ML`). `label:` still overrides the initials if set.
2. **Zones are the named places.** Each HA `zone.*` has a `friendly_name`, an
   `icon`, a latitude/longitude and a radius. These already exist whenever you
   create a zone (Settings → Areas & Zones).
3. **Home Assistant links them via state.** When a `device_tracker`/`person` is
   inside a zone, HA sets that entity's **state to the zone's name** (the Home
   zone reports `home`). This is the join between person and place, maintained by
   HA core — the card doesn't compute geometry.
4. **The card reads it back.** For a `pill` entity it takes the entity's raw
   state, finds the `zone.*` whose `friendly_name` matches it (case-insensitive;
   `home` → the Home zone), and uses that zone's `icon` for the left circle. If
   the state is `not_home`/`away`/unknown — or matches no zone — there is no
   place, so the normal initials marker is shown instead.
5. **Tooltip.** Hovering shows `<person> is at <place>`, e.g. *Mom is at
   Extended Family*. The person name is the entity's `friendly_name` with a
   trailing `Location`/`Tracker`/`Device`/`Phone`/`GPS` stripped, so
   `Mom Location` reads as `Mom`. (This uses a Leaflet tooltip, which opens
   immediately, rather than the browser's delayed native `title`.)

The marker is rebuilt automatically when the entity enters or leaves a zone, so
the pill appears, swaps icon, or collapses to initials as the person moves.

#### Zoom-aware callout

At/above `pill_callout_min_zoom` (default `15`) the pill is offset up-and-left of
the exact position and connected by a thin **leader line** to a small dot on the
real location, so the pill doesn't cover what's underneath. Below that zoom — when
the whole town or region is in view and a leader line would just be clutter — the
pill simply centres on the point with no leader. Set `pill_callout_min_zoom` lower
to engage the callout sooner, or very high to effectively disable it.

#### Appearance

The pill reuses the entity's existing `color` (the same per-entity colour the
normal marker uses, or whatever you set with `color:`) for the outline, icon,
initials and leader, and `size` for each circle. Dark mode is honoured.

#### Requirements

- The places must be real HA **zones** with an `icon` and a `friendly_name`
  (icons like `mdi:home`, `mdi:church`, `mdi:account-group`).
- The entity must report its zone in its **state** — GPS `device_tracker`s and
  `person`s do this automatically; the Home zone reports `home`.

#### Example

```yaml
type: custom:map-card
entities:
  - entity: device_tracker.mom_location
    display: pill
  - entity: person.matt
    display: pill
    pill_callout_min_zoom: 14   # show the offset callout a bit sooner
```

With `device_tracker.mom_location` in the *Extended Family* zone this renders a
pill of `mdi:account-group` + `ML`, tooltip "Mom is at Extended Family"; when she
leaves it becomes a plain `ML` marker.

### History options

If `history_date_selection:true`, any entities that do not define their own `history_start` and `history_end` configuration will be automatically linked to this. Please ensure a card of `type: energy-date-selection`  exists on the page before enabling this.

This can be added via the "Add Card" dialog by selecting Manual and entering the text `type: energy-date-selection`.

Alternatively `history_start` and `history_end` can be set to
* A specific date such as  `2022-03-01T12:00:00Z`
* A time code such as `10 days ago` `4 hours ago` `1 week ago` etc.
* An entity that will provide either a `date` or `number` (which will be used as the amount of hours ago to show). e.g. `input_number.example_number_value`

If you want to specify your own unit, configure the `history_start`/`history_end` as the below.
```
history_start:
  entity: input_number.example_number_value
  suffix: days ago
```

Each entity can individually override the base config by setting its own `history_start`/`history_end`, using any of the options above.
Any entity without its own settings will inherit the map level config.

#### History of a `person` entity

A `person` takes its location from the device trackers linked to it. For history, the card by default loads the entity itself **and** every tracker in its `device_trackers` attribute, and draws all of those points as that entity's path. When the sources don't agree, for example two phones on one person, or a tracker that reports late, the result is extra, doubled or zig-zagging lines.

Set `use_base_entity_only: true` on the entity to draw only its own history:

```yaml
entities:
  - entity: person.adam
    history_start: 24 hours ago
    use_base_entity_only: true
```

To follow one specific tracker instead, list that `device_tracker` in `entities` rather than the `person`.

#### History color gradient

Use `history_color_gradient` (on an entity or at the card level) to transition the historical path and dots across colors based on time (can also be combined with `gradual_opacity`):

**Relative across the loaded history range (oldest → newest):**
```yaml
entities:
  - entity: person.alice
    history_start: 12 hours ago
    history_color_gradient:
      - "#3b82f6"
      - "#eab308"
      - "#ef4444"
```

**By time of day (`HH:MM` stops, using Home Assistant's configured time zone):**
```yaml
entities:
  - entity: person.alice
    history_start: 24 hours ago
    history_color_gradient:
      "06:00": "#ffd54f"
      "12:00": "#ff7043"
      "20:00": "#000000"
```

Or specify `mode: time_of_day` with an evenly spaced `colors` list:
```yaml
history_color_gradient:
  mode: time_of_day
  colors:
    - "#1e1b4b"
    - "#facc15"
    - "#f97316"
    - "#000000"
```

### Circle options

Display a circle around the marker. It can either be called with the string `auto` or following options.

`circle: auto`

| name         | Default | note                                                                                         |
|--------------|---------|----------------------------------------------------------------------------------------------|
| `source`     |         | Where to get the radius from, see below for options.       |
| `attribute`  |         | The attribute to use for the radius (in case of `source: attribute`).         |
| `radius`     |         | Radius in meters (in case of `source: config`)(optional)                                                                            |
| `color`      |         | Color of the circle (will use the entity color if not set)                                                                          |
| `fill_opacity`| 0.2     | Opacity of the fill color                                                                    |

Source
* `auto` - Will use the `gps_accuracy`, then the `radius` attribute from the entity if available, otherwise will use the `radius` set in the config.
* `gps_accuracy` - Will use the `gps_accuracy` attribute from the entity.
* `radius` - Will use the `radius` attribute from the entity.
* `config` - Will use the `radius` set in the config.
* `attribute` - Will use the `attribute` set in the config.

### Badge options

Badge is a small element displayed on a right-top corner of a marker (in RTL - in a left-top corner).

All options are optional.

| name         | Default | note                                                                                         |
|--------------|---------|----------------------------------------------------------------------------------------------|
| `entity`     |         | Entity to be processed to retrieve an icon, an image, a state or an attribute. Also defines an entity to show a `more-info` popup displayed on tapping on a badge. |
| `display`     |         | `label`, `state`, `attribute`, `icon`, `picture`. |
| `label`     |         | Used to display any text. Only processed if `display: label`. |
| `attribute`     |         | Choose an attribute. Only processed if `display: attribute`. |
| `suffix`     |         | Set a suffix for an attribute value. Only processed if `display: attribute`. |
| `picture`     |         | Override an entity picture if `entity` is defined; or sets a picture if no `entity` defined. |
| `icon`     |         | Override an entity icon if `entity` is defined; or sets an icon if no `entity` defined. |
| `color`     |         |  Affects label & icon. |
| `background_color`     |         | Set a background color of a badge. |
| `state_color`     | false | Similar to other Frontend cards. Only processed for domains which support colors. |
| `hide_unit`     | true | Omit a suffix for compactness. Applied both to a state & attribute. |



### GeoJSON options

Display GeoJSON data from an entity attribute. This is useful for displaying zones, areas, routes, or any geographic data stored as GeoJSON in your Home Assistant entities.

The `geojson` option can be configured in several ways:

**Simple usage (uses default attribute name `geo_location`):**
```yaml
geojson: true
```

**Specify a custom attribute name:**
```yaml
geojson: zone_geojson
```

**Full configuration:**
```yaml
geojson:
  attribute: zone_geojson
  color: '#FF5733'
  weight: 3
  opacity: 1.0
  fill_opacity: 0.2
  hide_marker: false
```

| name           | Default        | note                                                                                         |
|----------------|----------------|----------------------------------------------------------------------------------------------|
| `attribute`    | `geo_location` | The entity attribute containing the GeoJSON or encoded polyline data (supports dot/bracket paths like `map.summary_polyline`) |
| `color`        | Entity color   | Color for the GeoJSON features (lines and fills)                                             |
| `weight`       | 3              | Line weight for GeoJSON features                                                             |
| `opacity`      | 1.0            | Opacity of lines                                                                             |
| `fill_opacity` | 0.2            | Opacity of filled areas                                                                      |
| `hide_marker`  | false          | When set to `true`, hides the default entity marker and only displays the GeoJSON           |
| `format`       | `auto`         | `auto`, `geojson`, or `polyline`. In `auto` mode, Google/Strava encoded polyline strings (and arrays of polylines) are decoded automatically when JSON parsing does not apply. |
| `precision`    | 5              | Decimal precision for encoded polylines (`5` for Google/Strava, `6` for Valhalla/OSRM/Mapbox polyline6; `polyline_precision` is accepted as an alias). |

**Supported GeoJSON types:**
- Point, MultiPoint
- LineString, MultiLineString
- Polygon, MultiPolygon
- GeometryCollection
- Feature, FeatureCollection

**Example entity configuration:**
```yaml
entities:
  - entity: sensor.my_zone
    geojson:
      attribute: zone_data
      color: '#3388ff'
      fill_opacity: 0.3
      hide_marker: true
```

The GeoJSON data in the entity attribute can be either:
- A JSON string: `'{"type": "Polygon", "coordinates": [[[0,0], [1,0], [1,1], [0,1], [0,0]]]}'`
- A parsed JSON object (if your integration provides it that way)

**Interactive Features:**
- GeoJSON zones are **clickable** - clicking on any GeoJSON feature will show the entity's more-info dialog (or trigger the configured `tap_action`)
- If the GeoJSON Feature or FeatureCollection includes properties, they will be displayed in tooltips when hovering over the features, except [style properties](#feature-styles)

#### Card-level GeoJSON layers

You can also add standalone GeoJSON layers at the card level using `geojson:` — either from a Home Assistant `entity` or directly from an external / `/local/` `url`:

```yaml
type: custom:map-card
x: 51.23
y: 3.652
geojson:
  - entity: sensor.nifc_perimeters
    attribute: features
    color: '#ff7800'
    fill_opacity: 0.25
  - url: /local/home_zones.geojson
    color: '#3388ff'
    fill_opacity: 0.2
```

| name           | Default   | note                                                                 |
|----------------|-----------|----------------------------------------------------------------------|
| `entity`       |           | HA entity ID containing GeoJSON or encoded polyline data (required unless `url` is set) |
| `url`          |           | Local (`/local/...`) or external HTTP URL serving GeoJSON JSON (or raw encoded polyline text with `format: polyline`) |
| `attribute`    |           | Optional nested attribute/JSON path (e.g. `routes[0].geometry`, `map.summary_polyline`). When omitted, checks `geojson`, `polyline`, and `summary_polyline` attributes automatically. |
| `color`        | `#3388ff` | Line/border color                                                    |
| `width`        | 3         | Line width                                                           |
| `fill_color`   | `color`   | Fill color for polygons                                              |
| `fill_opacity` | 0.2       | Fill opacity (`0`–`1`)                                               |
| `opacity`      | 1.0       | Line opacity (`0`–`1`)                                               |
| `format`       | `auto`    | `auto`, `geojson`, or `polyline` (Google/Strava encoded polylines)   |
| `precision`    | 5         | Decimal precision for encoded polylines (`5` for Google/Strava, `6` for polyline6; `polyline_precision` alias supported) |

**Encoded polylines (Strava / Google):**
```yaml
type: custom:map-card
geojson:
  - entity: sensor.strava_last_ride
    attribute: summary_polyline
    color: '#FC4C02'
    width: 4
```

#### Feature styles

Features are styled by their [simplestyle-spec 1.1](https://github.com/mapbox/simplestyle-spec/tree/master/1.1.0) properties, except `marker-symbol`, plus `marker-icon` and `marker-rotation`. This applies to entity `geojson` and card-level GeoJSON layers. A feature's simplestyle properties win over the [GeoJSON options](#geojson-options), which stay as defaults.

| name              | Default            | note                                             |
|-------------------|--------------------|--------------------------------------------------|
| `stroke`          | `color`            | Line color of lines and polygons                 |
| `stroke-width`    | `weight` / `width` | Line width in pixels                             |
| `stroke-opacity`  | `opacity`          | Line opacity (`0`–`1`)                           |
| `fill`            | `stroke`           | Fill color for polygons                          |
| `fill-opacity`    | `fill_opacity`     | Fill opacity (`0`–`1`)                           |
| `marker-color`    | `color`            | Point color                                      |
| `marker-size`     | `medium`           | Point size: `small`, `medium` or `large`         |
| `marker-icon`     |                    | Draw the point as an icon, e.g. `mdi:home`       |
| `marker-rotation` | 0                  | Rotate the icon, in degrees clockwise from north |

### WMS and tile_layers options

| name      | note                                                                                                                                                        |
|-----------|-------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `url`     | The url of the layer, see [URL Entity lookup](#url-entity-lookup).                                                                                          |
| `name`    | Optional display label for the [Leaflet layer control](https://leafletjs.com/reference.html#control-layers) so the overlay can be toggled on/off. Setting `name` automatically shows the layer control. |
| `visible` | Default `true`. Set to `false` to start the overlay hidden until toggled on via the layer control. |
| `button`  | Optional. `true`, an icon such as `mdi:satellite-variant`, or `{on: <icon>, off: <icon>}` adds a one-tap button on the map that shows and hides this layer. See [One-tap layer buttons](#one-tap-layer-buttons). |
| `dark_mode_filter` | Default `true`. In dark mode the card darkens raster tiles with a CSS filter. Set to `false` to keep this layer's own colours, for imagery such as satellite or aerial photos, which the filter turns into a negative. |
| `options` | The leaflet layer [WMS options](https://leafletjs.com/reference.html#tilelayer-wms) or [Tile Layer options](https://leafletjs.com/reference.html#tilelayer) |
| `history` | The name of the layer option which controls the dat, if it supports a date or time option. Set history to the name of this property. The `history_start` value, state or date range picker will then set this property on the layer and update it as necessary. |

#### Spreading markers that share a spot

Markers at (nearly) the same place cover each other: think of a few item trackers that usually sit together at home. `cluster_markers` hides them behind one count bubble that has to be tapped open. `spread_markers: true` instead draws them apart straight away, on a ring around the shared spot a little wider than the cluster's own fan-out, each with a slim line in the entity's `color` back to a small dot at its real position.

Only the drawing changes: positions, `focus_follow`, Reset Focus and history trails keep using the real coordinates. The layout is worked out again after every update and zoom, so markers come back together as you zoom in far enough that they no longer overlap. When `cluster_markers` is also set, clustering wins while it is on, and toggling it off with the group button shows the spread layout.

```yaml
type: custom:map-card
spread_markers: true
entities:
  - device_tracker.keys
  - device_tracker.wallet
  - device_tracker.bike
```

#### One-tap layer buttons

Set `button` on a `tile_layers` or `wms` entry to put a button for it on the map, in the stack under Reset Focus. One tap shows the layer, the next hides it, so switching to satellite imagery no longer means opening the layer control and finding its tick box. The button stays in step with the layer control. `button: true` uses `mdi:layers`, and any other string is used as the icon; with one icon, the button takes the theme's primary colour while the layer is shown. To show the current view by icon instead, which is easier to see over imagery, give one icon per state: `button: {on: mdi:satellite-variant, off: mdi:map-outline}` shows the satellite while the layer is shown and the map while it is hidden, with no colour change. The layer's `name` is the button's tooltip.

```yaml
type: custom:map-card
tile_layers:
  - url: https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}
    name: Satellite
    visible: false
    button:
      on: mdi:satellite-variant
      off: mdi:map-outline
    options:
      maxNativeZoom: 19
      attribution: "Imagery &copy; Esri"
entities:
  - person.someone
```

#### Zooming & `maxZoom`

By default, the map and tile layers use `maxZoom: 20` (matching Home Assistant's built-in map, or higher if `zoom` is set higher), and the default OpenStreetMap raster fallback sets `maxNativeZoom: 19` so zooming past 19 upscales smoothly instead of returning blank/404 tiles. Setting `map_options.maxZoom` (or `tile_layer_options.maxZoom`) automatically aligns `maxZoom` across the map, vector base layer, and `tile_layers`:

```yaml
type: custom:map-card
map_options:
  maxZoom: 22
```

#### OSM & `tile_layer_options.referrerPolicy`

OpenStreetMap tile servers may block tile requests that lack a valid `Referer` header. By default, `referrerPolicy` is set to `"origin-when-cross-origin"`, which ensures the browser sends the origin with cross-origin tile requests as required by OSM's [Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/). You can override this if needed:

```
type: custom:map-card
tile_layer_options:
  referrerPolicy: "no-referrer"
```

#### Advanced WMS/Tile layer options

More complex use of the WMS/Tile history property can be configured within the history property of the layer.
* `property` is the option this should control (often named `time` or `date`)
* `source` defaults to auto (which means it will inherit from the main map settings). Set this to a date or number entity if this is different.
* `suffix` days ago/weeks ago as with other history entities
* `force_midnight` some WMS/Tile layers only work if the date is set as midnight.

```
  history:
    property: time
    source: input_number.test_number_value
    suffix: months ago
    force_midnight: true
```

### Plugin options
| name      | note                                                                                                                                                        |
|-----------|-------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `name`  | Mandatory, a helpful name for this instance of the plugin. Useful for debugging issues. |
| `url`     | The url of the plugin, if the plugin is in the file `/var/lib/hass/www/SomePlugin.js` , then this would be `./local/SomePlugin.js`. |
| `hacs.module` | The HACS module from which the plugin must be loaded if `url` is not set. |
| `hacs.file` | The file within the module from which the plugin must be loaded if `url is not set. |
| `options` | Options for configuring the plugin |

The `url` option is used when set.
If the `url` is not set and the `hacs` object is, the plugin will be loaded from the [HACS plugin](https://hacs.xyz/docs/publish/plugin/) with the given name and given filename.


#### Example config with plugin
```yaml
type: custom:map-card
x: -25.3744
y: 133.7751
plugins:
  - name: plugin
    url: /local/my-plugin.js
    options:
      some_option: true
  - name: another_instance
    url: /local/my-plugin.js
    options:
      some_option: false
```

#### Available Plugins
| name      | description                                                                                         |
|-----------|-----------------------------------------------------------------------------------------------------|
| [`bom-radar`](https://github.com/bezmi/ha-map-card-plugin-bom-radar) | Displays the Australian BoM rainfall radar for the past 90 minutes and the radar forecast for the next 90 minutes as an overlay on the map. |
| [`buienradar`](https://github.com/Kevinjil/ha-map-card-buienradar) | Displays `buienradar.nl` as an overlay on the map |

You can find more plugins using the [ha-map-card-plugin](https://github.com/topics/ha-map-card-plugin) topic.

## Extra Tile Layers

The [leaflet-extras](https://github.com/leaflet-extras/leaflet-providers) has a nice list of available [tile layer providers](https://leaflet-extras.github.io/leaflet-providers/preview/).

### Styling with CSS `::part()` & RTL layout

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

Right-to-left (RTL) Home Assistant languages (such as Arabic and Hebrew) are detected automatically: zoom controls and map action buttons move to the top-right edge, the layer control moves to the top-left edge, and entity badges mirror to the top-left corner.

## Development

`git clone git@github.com:nathan-gs/ha-map-card.git`

This project uses [devenv.sh](https://devenv.sh/).

1. Install devenv
2. `devenv shell` and then `watch` or `devenv shell watch` to immediatly drop into a watched shell.

### NPM alternatives

* `npm install`
* `npm run build` (`npm run watch` to update on change)

### Developing Plugins
* All plugins should implement the `Plugin` class. See [`Plugin.js`](./src/models/Plugin.js) and [`Plugin.d.ts`](./src/models/Plugin.d.ts).
* The Home Assistant `hass` object is available as `this.hass`. It is set before `init()` and refreshed before every `update()`, which runs whenever the card receives new state.
* For a concrete example, see [`CircleTestPlugin.js`](./plugins/CircleTestPlugin.js).
* Typescript example: see [bezmi/ha-map-card-plugin-bom-radar](https://github.com/bezmi/ha-map-card-plugin-bom-radar).
* For an example HACS plugin installation: see [`buienradar`](https://github.com/Kevinjil/ha-map-card-buienradar).

Tag your Github repo with [ha-map-card-plugin](https://github.com/topics/ha-map-card-plugin) for discoverability.


## Mentions & Discussions

* [home-assistant community: map-card: a slightly improved map-card](https://community.home-assistant.io/t/map-card-a-slightly-improved-map-card/693088), this topic should be used for general discussions.
* [nathan.gs: Map Card, a new leaflet based map with WMS and other advanced features](https://nathan.gs/2024/01/06/ha-map-card-a-new-and-alternative-leaflet-based-map/)
* [nathan.gs: Map Card, displaying Weather and Other Tile Layers](https://nathan.gs/2024/02/25/ha-map-card-displaying-weather-and-other-tilelayers/)
* [userbag.co.uk: Home Assistant Exploring location history](https://userbag.co.uk/development/home-assistant-exploring-location-history/)
* [leaflet.js: third party plugins](https://leafletjs.com/plugins.html#3rd-party-integration)

### Showcase

We have a gallery of nice examples at [nathan.gs/ha-map-card](https://nathan.gs/ha-map-card/), contributions are welcome, check the [showcase/README.md](showcase/README.md).
