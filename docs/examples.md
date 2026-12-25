---
title: Examples
description: Practical YAML examples for common custom:map-card setups, from family tracking and WMS weather overlays to GeoJSON routes and floor plans.
section: Getting started
nav_order: 4
---
# Examples

Copy-pasteable examples for common setups. For every option on one page, see [Full config](full-config.md), or browse by topic starting at [Card options](card-options.md) and [Entities](entities.md).

## Family map with history gradient, badges and circles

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

## Weather / air quality WMS with a satellite toggle button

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

## Styled vector base map with a vector overlay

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

## Dynamic entities, wildcards, `geo_location` sources and conditions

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

## GeoJSON zones, encoded polylines and distance labels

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

## Floor plan (non-geographic map)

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

## Interactive date picker with a robot mower trail

Connects the map to an `energy-date-selection` card on the same dashboard and draws the mower's path to scale in meters.

```yaml
type: custom:map-card
history_date_selection: true
entities:
  - entity: device_tracker.mower
    history_line_width: 0.14 m
    history_show_dots: false
```

## More examples

- The [showcase gallery](https://nathan.gs/ha-map-card/) has examples contributed by users.
- [Map Card, a new leaflet based map with WMS and other advanced features](https://nathan.gs/2024/01/06/ha-map-card-a-new-and-alternative-leaflet-based-map/) walks through measuring PM2.5 air quality around a home.
- [Map Card, displaying Weather and Other Tile Layers](https://nathan.gs/2024/02/25/ha-map-card-displaying-weather-and-other-tilelayers/)
