---
title: Examples and full config
description: Practical YAML examples and a complete configuration reference showing every option of custom:map-card on one page.
section: Getting started
nav_order: 4
---
# Examples and full config

Copy-pasteable examples for common setups, followed by a [full configuration](#full-configuration) that shows every supported option in one place. For details on individual options, see [Card options](card-options.md) and [Entities](entities.md).

## Examples

### Family map with history gradient, badges and circles

Tracks people with place pills, accuracy circles, battery badges, and a time-of-day history gradient.

```yaml
type: custom:map-card
title: Family
focus_follow: contains
focus_follow_pause: 30
focus_include_history: true
focus_history_toggle: true
scale_ruler: true
history_start: 24 hours ago
history_color_gradient:
  "06:00": "#ffd54f"
  "12:00": "#ff7043"
  "20:00": "#3b82f6"
entities:
  - zone.home
  - entity: person.alice
    display: pill
    use_base_entity_only: true
    gradual_opacity: 0.7
    circle:
      source: gps_accuracy
      fill_opacity: 0.1
    badge:
      entity: sensor.alice_phone_battery_level
      display: state
      state_color: true
  - entity: person.bob
    display: marker
    color: purple
    history_show_dots: false
    badge:
      entity: sensor.bob_phone_battery_level
      display: state
```

### Weather / air quality WMS with a satellite toggle button

Combines a WMS air quality overlay that follows the card's history range with a toggleable satellite raster layer.

```yaml
type: custom:map-card
zoom: 8
card_size: 6
history_start: 2 hours ago
wms:
  - url: https://geo.irceline.be/rioifdm/wms
    name: PM2.5
    history: time
    options:
      layers: pm25_hmean
      transparent: true
      format: image/png
      opacity: 0.7
      tiled: true
      attribution: '<a href="https://www.irceline.be/">IRCELINE</a>'
tile_layers:
  - url: https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}
    name: Satellite
    visible: false
    dark_mode_filter: false
    button:
      on: mdi:satellite-variant
      off: mdi:map-outline
    options:
      maxNativeZoom: 19
      attribution: "Imagery &copy; Esri"
entities:
  - entity: zone.home
    display: icon
    size: 50
  - person.alice
```

### Styled vector base map with a vector overlay

Uses a built-in [`map_style` preset](base-map.md#style-presets-and-recoloring) with custom colors and adds a toggleable MapLibre GL vector overlay.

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
vector_layers:
  - style: https://styles.mydomain.xyz/transit.json
    name: Transit
    visible: true
    options:
      opacity: 0.8
entities:
  - zone.home
```

### Dynamic entities, wildcards, `geo_location` sources and conditions

Matches entities automatically with wildcards, includes live lightning strikes from `geo_location_sources`, and hides people who are at home.

```yaml
type: custom:map-card
focus_entity: zone.home
zoom: 8
spread_markers: true
conditions:
  - condition: state
    state_not: home
filter:
  include:
    - entity: person.*
      display: pill
    - entity: sensor.hft_*_ha_*_status
      display: icon
      icon: mdi:elevator
      color: green
  exclude:
    - person.no_track
geo_location_sources:
  - source: blitzortung
    display: icon
    size: 20
    color: yellow
    focus_on_fit: false
entities:
  - zone.home
  - entity: device_tracker.car
    heading_attribute: course
    conditions:
      - condition: numeric_state
        attribute: speed
        above: 5
```

### GeoJSON zones, encoded polylines and distance labels

Draws polygon zones from an entity and a URL, renders an encoded Strava/Google polyline route, and shows a live distance tooltip above a moving marker.

```yaml
type: custom:map-card
geojson:
  - entity: sensor.strava_last_ride
    attribute: summary_polyline
    color: "#FC4C02"
    width: 4
  - url: /local/home_zones.geojson
    color: "#3388ff"
    fill_opacity: 0.2
entities:
  - entity: sensor.my_zone
    geojson:
      attribute: zone_data
      color: "#ff7800"
      fill_opacity: 0.25
      hide_marker: true
  - entity: device_tracker.delivery_driver
    distance_entity: sensor.delivery_distance
    distance_unit: km
```

### Floor plan (non-geographic map)

Turns off base tiles and switches Leaflet to `L.CRS.Simple` so entities can be placed with `fixed_x` and `fixed_y` coordinates.

```yaml
type: custom:map-card
x: 0
y: 0
zoom: 0
tile_layer_url: ""
map_options:
  crs: simple
  minZoom: -5
entities:
  - entity: sensor.room_temperature
    display: state
    fixed_x: 320
    fixed_y: 180
```

### Interactive date picker with a robot mower trail

Connects the map to an `energy-date-selection` card on the same dashboard and draws the mower's path to scale in meters.

```yaml
type: custom:map-card
history_date_selection: true
entities:
  - entity: device_tracker.mower
    history_line_width: 0.14 m
    history_show_dots: false
```

## Full configuration

This YAML lists every supported card-level, entity-level, layer, GeoJSON and plugin option with typical values and defaults noted in comments. Remove or comment out options you don't need—in particular, set either `vector_style` or `tile_layer_url` (not both, unless you want `tile_layer_url` as a raster fallback), and pick either `history_date_selection: true` or `history_start`/`history_end`.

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
      action: more-info # more-info | navigate | url | call-service | none
      # navigation_path: /lovelace/home # required for navigate
      # url_path: https://example.com # required for url
      # service: light.turn_on # required for call-service
      # data: {} # optional for call-service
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

## More examples

- The [showcase gallery](https://nathan.gs/ha-map-card/) has examples contributed by users.
- [Map Card, a new leaflet based map with WMS and other advanced features](https://nathan.gs/2024/01/06/ha-map-card-a-new-and-alternative-leaflet-based-map/) walks through measuring PM2.5 air quality around a home.
- [Map Card, displaying Weather and Other Tile Layers](https://nathan.gs/2024/02/25/ha-map-card-displaying-weather-and-other-tilelayers/)
