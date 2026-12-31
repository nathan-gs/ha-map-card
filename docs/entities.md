---
title: Entities
description: Reference for every per-entity option of custom:map-card, from how a marker looks to its history, position and tap action.
section: Configuration
nav_order: 7
---
# Entities

Each entry in `entities` is either an entity id, or an object with `entity` and any of the options on this page.

```yaml
type: custom:map-card
entities:
  - zone.home
  - entity: person.alice
    display: icon
    icon: mdi:walk
    color: purple
    history_start: 12 hours ago
```

To match many entities with one entry, see [Dynamic entities](dynamic-entities.md).

## Display

| name | Default | note |
|------|---------|------|
| `entity` | | The entity id. |
| `display` | `marker` | `icon`, `state`, `attribute`, `marker` or `pill`. <br/>`marker` will display the picture if available. <br/>`icon` will display the icon if available, otherwise a label composed of first letters of the entity's name. <br/>`pill` shows the entity's **current zone icon + its picture (or initials)** together when it is inside a Home Assistant zone, and the normal marker otherwise. See [Place pill](place-pill.md). |
| `picture` | | Set a custom picture to use on the marker. Supports [templates](templates.md) such as `{{ states('sensor.my_picture') }}`, `{{ state_attr('...', '...') }}`, or full Home Assistant Jinja2 templates (with `entity` bound to the entity ID). |
| `icon` | | Set a custom icon to use if `display` is set to `icon`. e.g. `mdi:cake` or `{{ states('sensor.my_icon') }}` (also supports `state_attr(...)` and full Home Assistant Jinja2 [templates](templates.md) with `entity` bound to the entity ID). |
| `label` | | Set a custom text label to display on the marker (overrides auto-generated initials). On picture markers, `label` / `prefix` / `suffix` overlay the photo; auto-generated initials do not. |
| `attribute` | | Set an attribute to use if `display` is set to `attribute`. e.g. `speed` |
| `prefix` | | Optional prefix for a value if `display` is set to `attribute`. |
| `suffix` | | Optional suffix for a value if `display` is set to `attribute`. |
| `size` | 48 | Size of the icon. |
| `color` | Random Color | Can be defined as `red`, `rgb(255,0,0)`, `rgba(255,0,0,0.1)`, `#ff0000`, `var(--red-color)`. |
| `css` | `text-align: center; font-size: 60%;` | CSS for the marker (only for `state` and `marker`). |
| `z_index_offset` | 1 | z-index value that determines what is displayed on top when markers overlap. (Setting a gap of at least 20 between the values assigned to each entity is recommended.) |
| `heading_attribute` | | Entity attribute (in degrees) used to rotate the marker icon/picture in real time (e.g. `direction`, `course`, `bearing`). |
| `heading_offset` | 0 | Optional offset in degrees added to `heading_attribute` (e.g. `180` if your icon points down instead of up). |
| `pill_callout_min_zoom` | 15 | Only for `display: pill`. Map zoom at/above which the pill is drawn as an offset callout (up-left of the point, with a thin leader line to a dot on the exact location). Below this zoom the pill simply centres on the point with no leader, so it isn't obtrusive when the whole region is in view. |

## Position and focus

| name | Default | note |
|------|---------|------|
| `fixed_x` | | Latitude of a fixed marker. With `fixed_y`, this ignores the entity's latitude/longitude attributes. |
| `fixed_y` | | Longitude of a fixed marker. |
| `fallback_x` | | Latitude to use when the entity's latitude/longitude is missing. |
| `fallback_y` | | Longitude to use when the entity's latitude/longitude is missing. |
| `position_update_threshold` | 10 | Distance threshold in meters. Marker position only updates if the entity has moved more than this distance. Prevents unnecessary map updates from GPS drift. Useful for clustered markers. |
| `focus_on_fit` | true | If set to `false`, this entity is excluded when the map fits the entities on the screen. |
| `ignore_if_unavailable` | false | When `true`, silently skip this entity if it is missing or unavailable instead of displaying a warning on the map. |

## History

| name | Default | note |
|------|---------|------|
| `history_start` | | Will inherit from the card if not set. <br/>Date: `2022-03-01T12:00:00Z` <br/>Time code: `5 hours ago` <br/>Entity: `input_number.example_number` <br/>See [History](history.md). |
| `history_end` | `now` | Will inherit from the card if not set. <br/>Date: `2022-03-01T12:00:00Z` <br/>Time code: `5 hours ago` <br/>Entity: `input_number.example_number` <br/>See [History](history.md). |
| `history_line_color` | Random Color | Can be defined as `red`, `rgb(255,0,0)`, `rgba(255,0,0,0.1)`, `#ff0000`, `var(--red-color)`. |
| `history_color_gradient` | | Time-based color gradient along the historical path (overrides `history_line_color`). Accepts a color array (oldest → newest), a `{ "HH:MM": color }` time-of-day map, or `{ mode, colors }` / `{ mode, stops }`. See [Color gradient](history.md#color-gradient). |
| `history_show_lines` | true | Show the path. |
| `history_line_width` | 3 | Width of the path in pixels, or in meters on the map, e.g. `0.14 m`. See [Lines, dots and opacity](history.md#lines-dots-and-opacity). |
| `history_show_dots` | true | Show little dots on the path. |
| `gradual_opacity` | | The total amount of opacity will be gradually distributed across the paths. `gradual_opacity` is divided by the number of paths to calculate the opacity step for each path. The base opacity is generated by (1 - `gradual_opacity`), and as each path progresses, its opacity gradually darkens by the step amount. |
| `use_base_entity_only` | false | When set to `true`, history uses only the entity itself and ignores the device trackers linked to it. Use it when a `person` draws extra or doubled history paths. See [History of a `person` entity](history.md#history-of-a-person-entity). |

## Interaction and visibility

| name | Default | note |
|------|---------|------|
| `tap_action` | `{"action": "more-info"}` | The [action](https://www.home-assistant.io/dashboards/actions/) to run when this entity is clicked: `more-info`, `toggle`, `perform-action`, `navigate`, `url`, `assist`, `fire-dom-event` or `none`. Some need an option: `navigate` requires a `navigation_path`, `url` requires a `url_path`, and `perform-action` requires a `perform_action`, with an optional `target` and `data`. The older `call-service` with `service` works too. Other options, such as `confirmation`, are passed on to Home Assistant. |
| `conditions` | [] | Optional visibility conditions for this entity (`state`, `numeric_state`, `user`, `screen`, `time`, `and`, `or`, `not`; omitting `entity` targets this entity). See [Conditions](dynamic-entities.md#conditions). |

## Additions to the marker

| name | Default | note |
|------|---------|------|
| `badge` | | Display a small badge on the marker. See [Badge](markers.md#badge). |
| `circle` | | Display a circle around the marker. See [Circle](markers.md#circle). |
| `geojson` | | Display GeoJSON data from an entity attribute. See [GeoJSON](geojson.md). |
| `distance_entity` | | Entity whose state is a distance in meters. It is shown in a label above the marker. See [Distance label](#distance-label). |
| `distance_unit` | `auto` | Unit for the distance label: `km` or `auto` show meters and kilometers, `mi` shows feet and miles. |

## Distance label

Set `distance_entity` to show a distance above a marker, for example how far a delivery still has to travel. The entity's state must be a number of meters. The label updates when that state changes.

```yaml
type: custom:map-card
entities:
  - entity: device_tracker.delivery_driver
    distance_entity: sensor.delivery_distance
    distance_unit: km
```

![A delivery marker with a 1.5 km distance label above it, and its route](images/distance-tooltip-demo.png)
