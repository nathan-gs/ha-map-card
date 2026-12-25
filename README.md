# Home Assistant Map Card

`custom:map-card` is a map card for Home Assistant dashboards. It covers what the built-in map card does and adds WMS and tile layers, styled history trails, GeoJSON, plugins and more.

**Documentation: [nathan.gs/docs/ha-map-card](https://nathan.gs/docs/ha-map-card/)**

![An example of the custom:map-card](ha-map-card-pm25.png)

> Home Assistant has a [native map card](https://www.home-assistant.io/dashboards/map/). If you don't need advanced features like WMS layers, it may be the better choice.

## Features

- **[Base map](https://nathan.gs/docs/ha-map-card/base-map/)**: Home Assistant's OpenStreetMap vector map by default, with style presets and recoloring, or any raster tile server.
- **[Layers](https://nathan.gs/docs/ha-map-card/layers/)**: WMS, raster tile and vector overlays, with a layer control or one-tap buttons. Layers can follow a date or time.
- **[Entities](https://nathan.gs/docs/ha-map-card/entities/)**: markers showing a picture, icon, state or attribute, with [badges, accuracy circles, clustering and spreading](https://nathan.gs/docs/ha-map-card/markers/).
- **[Place pill](https://nathan.gs/docs/ha-map-card/place-pill/)**: one marker that shows a person together with the zone they are in.
- **[History](https://nathan.gs/docs/ha-map-card/history/)**: trails for a fixed or relative range, or a date picker on the dashboard, with color gradients over time.
- **[Dynamic entities](https://nathan.gs/docs/ha-map-card/dynamic-entities/)**: wildcards, include and exclude filters, `geo_location` sources and visibility conditions.
- **[GeoJSON](https://nathan.gs/docs/ha-map-card/geojson/)**: zones, routes and encoded polylines from entities or URLs.
- **[Templates](https://nathan.gs/docs/ha-map-card/templates/)** in URLs, icons and pictures, and **[plugins](https://nathan.gs/docs/ha-map-card/plugins/)** to extend the map with your own code.

## Installation

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=nathan-gs&repository=ha-map-card&category=plugin)

Install it through HACS with the button above, or [by hand](https://nathan.gs/docs/ha-map-card/installation/#manual).

## Quick start

```yaml
type: custom:map-card
entities:
  - zone.home
  - person.alice
```

The [Quick start](https://nathan.gs/docs/ha-map-card/quick-start/) builds this out with history and layers.

## Documentation

| Getting started | Configuration | More |
|-----------------|---------------|------|
| [Overview](https://nathan.gs/docs/ha-map-card/) | [Full config](https://nathan.gs/docs/ha-map-card/full-config/) | [Plugins](https://nathan.gs/docs/ha-map-card/plugins/) |
| [Installation](https://nathan.gs/docs/ha-map-card/installation/) | [Card options](https://nathan.gs/docs/ha-map-card/card-options/) | [Troubleshooting](https://nathan.gs/docs/ha-map-card/troubleshooting/) |
| [Quick start](https://nathan.gs/docs/ha-map-card/quick-start/) | [Entities](https://nathan.gs/docs/ha-map-card/entities/) | [Development](https://nathan.gs/docs/ha-map-card/development/) |
| [Examples](https://nathan.gs/docs/ha-map-card/examples/) | [Dynamic entities](https://nathan.gs/docs/ha-map-card/dynamic-entities/) | |
| | [Markers](https://nathan.gs/docs/ha-map-card/markers/) | |
| | [Place pill](https://nathan.gs/docs/ha-map-card/place-pill/) | |
| | [History](https://nathan.gs/docs/ha-map-card/history/) | |
| | [Base map](https://nathan.gs/docs/ha-map-card/base-map/) | |
| | [Layers](https://nathan.gs/docs/ha-map-card/layers/) | |
| | [GeoJSON](https://nathan.gs/docs/ha-map-card/geojson/) | |
| | [Templates](https://nathan.gs/docs/ha-map-card/templates/) | |
| | [Styling](https://nathan.gs/docs/ha-map-card/styling/) | |

## Showcase

There is a gallery of examples at [nathan.gs/ha-map-card](https://nathan.gs/ha-map-card/). Contributions are welcome, see [showcase/README.md](showcase/README.md).

## Mentions & Discussions

* [home-assistant community: map-card: a slightly improved map-card](https://community.home-assistant.io/t/map-card-a-slightly-improved-map-card/693088), this topic should be used for general discussions.
* [nathan.gs: Map Card, a new leaflet based map with WMS and other advanced features](https://nathan.gs/2024/01/06/ha-map-card-a-new-and-alternative-leaflet-based-map/)
* [nathan.gs: Map Card, displaying Weather and Other Tile Layers](https://nathan.gs/2024/02/25/ha-map-card-displaying-weather-and-other-tilelayers/)
* [userbag.co.uk: Home Assistant Exploring location history](https://userbag.co.uk/development/home-assistant-exploring-location-history/)
* [leaflet.js: third party plugins](https://leafletjs.com/plugins.html#3rd-party-integration)

## Development

See [Development](https://nathan.gs/docs/ha-map-card/development/) to build the card, and [Developing plugins](https://nathan.gs/docs/ha-map-card/plugins/#developing-plugins) to extend it.
