---
title: Quick start
description: Add a first custom:map-card to a Home Assistant dashboard, then build it out with entities, history and a WMS layer.
section: Getting started
nav_order: 3
---
# Quick start

Add a card to your dashboard and pick **Map Card**, or choose `Manual` and paste one of the examples below.

## A minimal map

```yaml
type: custom:map-card
x: 51.23
y: 3.652
```

`x` is the latitude and `y` the longitude of the map centre.

## Show entities

List the entities to show as markers. Without `x`/`y` or a `focus_entity`, the map fits all of them.

```yaml
type: custom:map-card
entities:
  - zone.home
  - person.alice
  - entity: person.bob
    display: icon
    icon: mdi:walk
    color: purple
```

Every entry is either an entity id or an object with [entity options](entities.md).

## Add history

```yaml
type: custom:map-card
history_start: 24 hours ago
entities:
  - person.alice
```

See [History](history.md) for date ranges, the date picker and color gradients.

## Add a layer

This draws a WMS air quality layer over a raster base map:

```yaml
type: custom:map-card
zoom: 8
card_size: 6
wms:
  - url: https://geo.irceline.be/rioifdm/wms
    options:
      layers: pm25_hmean
      transparent: true
      format: image/png
      opacity: 0.7
      tiled: true
      time: now
      attribution: '<a href="https://www.irceline.be/">IRCELINE</a>'
tile_layer_url: 'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png'
tile_layer_attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, &copy; <a href="https://carto.com/attributions">CARTO</a>'
entities:
  - entity: zone.home
    display: icon
    size: 50
  - person.alice
```

See [Layers](layers.md) for WMS, tile and vector overlays.

## Good to know

- Since **v2.0.0** the card draws Home Assistant's own OpenStreetMap vector map with MapLibre GL by default. It falls back to OpenStreetMap raster tiles on devices without WebGL2 and on older Home Assistant versions. Configs that set `tile_layer_url` keep using raster tiles, and `vector_style: false` turns vector tiles off. See [Base map](base-map.md).
- Home Assistant has a [native map card](https://www.home-assistant.io/dashboards/map/). If you don't need features like WMS layers, it may be the better choice.

## More examples

- [Examples](examples.md) collects copy-pasteable YAML setups for common features.
- [Full config](full-config.md) lists every configuration directive and option table on one page.
- The [showcase gallery](https://nathan.gs/ha-map-card/) has examples contributed by users.
- [Map Card, a new leaflet based map with WMS and other advanced features](https://nathan.gs/2024/01/06/ha-map-card-a-new-and-alternative-leaflet-based-map/) walks through measuring PM2.5 air quality around a home.
- [Map Card, displaying Weather and Other Tile Layers](https://nathan.gs/2024/02/25/ha-map-card-displaying-weather-and-other-tilelayers/)
