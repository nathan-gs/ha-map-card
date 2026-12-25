---
title: GeoJSON
description: Draw GeoJSON zones, routes and encoded polylines in custom:map-card, from an entity attribute or from a URL.
section: Configuration
nav_order: 12
---
# GeoJSON

GeoJSON can come from the entity a marker belongs to, or be added as a layer of its own at the card level.

## From an entity attribute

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

## Card-level layers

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

## Feature styles

A feature can carry its own style. Features are styled by their [simplestyle-spec 1.1](https://github.com/mapbox/simplestyle-spec/tree/master/1.1.0) properties, except `marker-symbol`, plus `marker-icon` and `marker-rotation`. This applies to both entity `geojson` and card-level layers. A feature's own properties win over the options in the tables above, which stay as the defaults.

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

For example, a red zone outline with a rotated icon at a point:

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "stroke": "#ff0000", "stroke-width": 2, "fill-opacity": 0.1 },
      "geometry": { "type": "Polygon", "coordinates": [[[3.65, 51.23], [3.66, 51.23], [3.66, 51.24], [3.65, 51.24], [3.65, 51.23]]] }
    },
    {
      "type": "Feature",
      "properties": { "marker-icon": "mdi:navigation", "marker-rotation": 90, "marker-color": "#0000ff" },
      "geometry": { "type": "Point", "coordinates": [3.655, 51.235] }
    }
  ]
}
```
