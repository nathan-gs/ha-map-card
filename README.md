# Home Assistant Map Card

`custom:map-card` is a map card for Home Assistant dashboards. It covers what the built-in map card does and adds WMS and tile layers, styled history trails, GeoJSON, plugins and more.

![An example of the custom:map-card](ha-map-card-pm25.png)

> Home Assistant has a [native map card](https://www.home-assistant.io/dashboards/map/). If you don't need advanced features like WMS layers, it may be the better choice.

## Features

- **[Base map](docs/base-map.md)**: Home Assistant's OpenStreetMap vector map by default, with style presets and recoloring, or any raster tile server.
- **[Layers](docs/layers.md)**: WMS, raster tile and vector overlays, with a layer control or one-tap buttons. Layers can follow a date or time.
- **[Entities](docs/entities.md)**: markers showing a picture, icon, state or attribute, with [badges, accuracy circles, clustering and spreading](docs/markers.md).
- **[Place pill](docs/place-pill.md)**: one marker that shows a person together with the zone they are in.
- **[History](docs/history.md)**: trails for a fixed or relative range, or a date picker on the dashboard, with color gradients over time.
- **[Dynamic entities](docs/dynamic-entities.md)**: wildcards, include and exclude filters, `geo_location` sources and visibility conditions.
- **[GeoJSON](docs/geojson.md)**: zones, routes and encoded polylines from entities or URLs.
- **[Templates](docs/templates.md)** in URLs, icons and pictures, and **[plugins](docs/plugins.md)** to extend the map with your own code.

## Installation

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=nathan-gs&repository=ha-map-card&category=plugin)

Install it through HACS with the button above, or [by hand](docs/installation.md#manual).

## Quick start

```yaml
type: custom:map-card
entities:
  - zone.home
  - person.alice
```

The [Quick start](docs/quick-start.md) builds this out with history and layers.

## Documentation

| Getting started | Configuration | More |
|-----------------|---------------|------|
| [Overview](docs/index.md) | [Card options](docs/card-options.md) | [Plugins](docs/plugins.md) |
| [Installation](docs/installation.md) | [Entities](docs/entities.md) | [Troubleshooting](docs/troubleshooting.md) |
| [Quick start](docs/quick-start.md) | [Dynamic entities](docs/dynamic-entities.md) | [Development](docs/development.md) |
| | [Markers](docs/markers.md) | |
| | [Place pill](docs/place-pill.md) | |
| | [History](docs/history.md) | |
| | [Base map](docs/base-map.md) | |
| | [Layers](docs/layers.md) | |
| | [GeoJSON](docs/geojson.md) | |
| | [Templates](docs/templates.md) | |
| | [Styling](docs/styling.md) | |

## Showcase

There is a gallery of examples at [nathan.gs/ha-map-card](https://nathan.gs/ha-map-card/). Contributions are welcome, see [showcase/README.md](showcase/README.md).

## Mentions & Discussions

* [home-assistant community: map-card: a slightly improved map-card](https://community.home-assistant.io/t/map-card-a-slightly-improved-map-card/693088), this topic should be used for general discussions.
* [nathan.gs: Map Card, a new leaflet based map with WMS and other advanced features](https://nathan.gs/2024/01/06/ha-map-card-a-new-and-alternative-leaflet-based-map/)
* [nathan.gs: Map Card, displaying Weather and Other Tile Layers](https://nathan.gs/2024/02/25/ha-map-card-displaying-weather-and-other-tilelayers/)
* [userbag.co.uk: Home Assistant Exploring location history](https://userbag.co.uk/development/home-assistant-exploring-location-history/)
* [leaflet.js: third party plugins](https://leafletjs.com/plugins.html#3rd-party-integration)

## Development

See [Development](docs/development.md) to build the card, and [Developing plugins](docs/plugins.md#developing-plugins) to extend it.
