---
title: Troubleshooting
description: Fixes for common custom:map-card problems, such as doubled history paths for a person, blocked OpenStreetMap tiles and inverted satellite imagery.
section: More
nav_order: 18
---
# Troubleshooting

## A person shows extra or doubled history paths

For a `person`, the card loads the history of the person and of every device tracker linked to it. Set `use_base_entity_only: true` on the entity to draw only its own history.

```yaml
entities:
  - entity: person.adam
    history_start: 24 hours ago
    use_base_entity_only: true
```

More in [History of a `person` entity](history.md#history-of-a-person-entity).

## OpenStreetMap tiles are blocked or don't load

OpenStreetMap tile servers may block requests without a valid `Referer` header. The card sends one by default. If you changed `tile_layer_options.referrerPolicy`, see [OpenStreetMap and referrerPolicy](base-map.md#openstreetmap-and-referrerpolicy).

## The map is blank when zoomed in far

A tile server has a deepest zoom level. Set `maxNativeZoom` in the layer's `options` to that level, so the card upscales tiles beyond it instead of requesting ones that don't exist. See [Zoom and maxZoom](base-map.md#zoom-and-maxzoom).

## The vector base map doesn't show

The default vector map needs WebGL2 in the browser and Home Assistant 2026.9 or newer. Without either, the card falls back to OpenStreetMap raster tiles. See [Vector styles](base-map.md#vector-styles).

## An external vector map asks for a key or fails to load

Home Assistant's map token is never sent to other hosts. Pass your provider's key in the style URL, and check that the tile server sends CORS headers. See [External vector servers and API tokens](base-map.md#external-vector-servers-and-api-tokens).

## Satellite imagery looks like a negative in dark mode

In dark mode the card darkens raster tiles with a CSS filter. Set `dark_mode_filter: false` on that layer. See [Tile and WMS layers](layers.md#tile-and-wms-layers).

## A warning is shown for a missing or unavailable entity

Set `ignore_if_unavailable: true` on the entity to skip it silently. See [Position and focus](entities.md#position-and-focus).

## Markers at the same place hide each other

Use `spread_markers: true` to draw them apart, or `cluster_markers: true` to group them. See [Markers](markers.md#clustering).

## Still stuck

Set `debug: true` on the card and look at the browser console; the card logs what it does there.

- Ask in the [community thread](https://community.home-assistant.io/t/map-card-a-slightly-improved-map-card/693088).
- Report a bug in the [issue tracker](https://github.com/nathan-gs/ha-map-card/issues).
