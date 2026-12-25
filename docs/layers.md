---
title: Layers
description: Add WMS, raster tile and vector overlays to custom:map-card, toggle them with a layer control or one-tap buttons, and let them follow a date.
section: Configuration
nav_order: 11
---
# Layers

Overlays are drawn on top of the [base map](base-map.md). There are three kinds: `wms`, `tile_layers` and `vector_layers`. Each takes a list.

```yaml
type: custom:map-card
wms:
  - url: https://geo.irceline.be/rioifdm/wms
    name: PM2.5
    options:
      layers: pm25_hmean
      transparent: true
      format: image/png
      opacity: 0.7
tile_layers:
  - url: https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}
    name: Satellite
    visible: false
entities:
  - zone.home
```

## Tile and WMS layers

`wms` and `tile_layers` entries take the same options.

| name      | note                                                                                                                                                        |
|-----------|-------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `url`     | The url of the layer, see [Templates](templates.md).                                                                                          |
| `name`    | Optional display label for the [Leaflet layer control](https://leafletjs.com/reference.html#control-layers) so the overlay can be toggled on/off. Setting `name` automatically shows the layer control. |
| `visible` | Default `true`. Set to `false` to start the overlay hidden until toggled on via the layer control. |
| `button`  | Optional. `true`, an icon such as `mdi:satellite-variant`, or `{on: <icon>, off: <icon>}` adds a one-tap button on the map that shows and hides this layer. See [Layer buttons](#layer-buttons). |
| `dark_mode_filter` | Default `true`. In dark mode the card darkens raster tiles with a CSS filter. Set to `false` to keep this layer's own colours, for imagery such as satellite or aerial photos, which the filter turns into a negative. |
| `options` | The leaflet layer [WMS options](https://leafletjs.com/reference.html#tilelayer-wms) or [Tile Layer options](https://leafletjs.com/reference.html#tilelayer) |
| `history` | The name of the layer option which controls the date, if it supports a date or time option. The `history_start` value, state or date range picker then sets this property on the layer and updates it as necessary. See [Layers that follow a date](#layers-that-follow-a-date). |

The [leaflet-providers preview](https://leaflet-extras.github.io/leaflet-providers/preview/) lists many tile layers you can use.

## Vector layers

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

## Layer control

`layer_control: true` shows a Leaflet layer control to switch `tile_layers`, `wms` and `vector_layers` overlays on and off. It also appears as soon as any overlay sets a `name`. Set `visible: false` on a layer to start with it hidden.

## Layer buttons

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

## Layers that follow a date

Set `history` on a `wms` or `tile_layers` entry to the name of the layer option that takes a date or time, often `time` or `date`. The card then sets that option from the card's `history_start`, or from the [date picker](history.md#date-picker), and updates it when the range changes.

```yaml
wms:
  - url: https://geo.irceline.be/rioifdm/wms
    history: time
    options:
      layers: pm25_hmean
```

For more control, make `history` an object:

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
