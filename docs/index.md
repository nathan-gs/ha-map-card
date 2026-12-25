---
title: Overview
description: Documentation for custom:map-card, a map card for Home Assistant with vector base maps, WMS and tile layers, history trails, GeoJSON and plugins.
section: Getting started
nav_order: 1
---
# Home Assistant Map Card

`custom:map-card` is a map card for Home Assistant dashboards. It covers what the built-in map card does and adds the things that card leaves out, such as WMS layers, styled history trails, GeoJSON and plugins.

![An example of the custom:map-card](images/ha-map-card-pm25.png)

> Home Assistant has a [native map card](https://www.home-assistant.io/dashboards/map/). If you don't need the features below, it may be the better choice.

## What it does

- **Base map**: Home Assistant's own OpenStreetMap vector map by default, with style presets and recoloring, or any raster tile server. See [Base map](base-map.md).
- **Layers**: WMS, raster tile and vector overlays, with a layer control or one-tap buttons. Layers can follow a date or time. See [Layers](layers.md).
- **Entities**: markers showing a picture, icon, state or attribute, with badges, accuracy circles and heading rotation. See [Entities](entities.md) and [Markers](markers.md).
- **Who is where**: a pill marker that shows a person together with the zone they are in. See [Place pill](place-pill.md).
- **History**: trails for a fixed range, a relative range, or a date picker on the dashboard, with color gradients over time. See [History](history.md).
- **Dynamic entities**: wildcards, include and exclude filters, `geo_location` sources and visibility conditions. See [Dynamic entities](dynamic-entities.md).
- **GeoJSON**: zones, routes and encoded polylines from entities or URLs. See [GeoJSON](geojson.md).
- **Templates**: Home Assistant templates in URLs, icons and pictures. See [Templates](templates.md).
- **Plugins**: extend the map with your own code. See [Plugins](plugins.md).

## Start here

1. [Install the card](installation.md)
2. [Add your first map](quick-start.md)
3. Look up options in [Card options](card-options.md) and [Entities](entities.md)

## All pages

| Page | What it covers |
|------|----------------|
| [Installation](installation.md) | HACS and manual install |
| [Quick start](quick-start.md) | A first card and a fuller example |
| [Examples](examples.md) | Practical YAML examples for common setups |
| [Full config](full-config.md) | Every configuration directive, table and YAML template on one page |
| [Card options](card-options.md) | Every card-level option |
| [Entities](entities.md) | Every per-entity option |
| [Dynamic entities](dynamic-entities.md) | Wildcards, filters, geo location sources, conditions |
| [Markers](markers.md) | Circles, badges, clustering and spreading |
| [Place pill](place-pill.md) | The `display: pill` marker |
| [History](history.md) | History ranges, the date picker, color gradients |
| [Base map](base-map.md) | Vector styles, presets, raster tiles, zoom, non-geographic maps |
| [Layers](layers.md) | WMS, tile and vector overlays, layer buttons |
| [GeoJSON](geojson.md) | GeoJSON and polylines from entities or URLs |
| [Templates](templates.md) | Templates in URLs, icons and pictures |
| [Styling](styling.md) | CSS `::part()` hooks and RTL layout |
| [Plugins](plugins.md) | Using, finding and writing plugins |
| [Troubleshooting](troubleshooting.md) | Common problems and their fix |
| [Development](development.md) | Building the card and contributing |

## More

- [Showcase gallery](https://nathan.gs/ha-map-card/): examples contributed by users
- [Community thread](https://community.home-assistant.io/t/map-card-a-slightly-improved-map-card/693088): general discussion
- [Source and issues on GitHub](https://github.com/nathan-gs/ha-map-card)
