---
title: History
description: Show where entities have been in custom:map-card, with fixed or relative ranges, a date picker on the dashboard, and color gradients over time.
section: Configuration
nav_order: 11
---
# History

Set `history_start` to draw the path an entity has travelled. It can be set on the card, for all entities, or on a single entity.

```yaml
type: custom:map-card
history_start: 24 hours ago
entities:
  - person.alice
  - entity: person.bob
    history_start: 2 hours ago
```

## Range

`history_start` and `history_end` can be set to

* A specific date such as  `2022-03-01T12:00:00Z`
* A time code such as `10 days ago` `4 hours ago` `1 week ago` etc.
* An entity that will provide either a `date` or `number` (which will be used as the amount of hours ago to show). e.g. `input_number.example_number_value`

If you want to specify your own unit, configure the `history_start`/`history_end` as the below.

```
history_start:
  entity: input_number.example_number_value
  suffix: days ago
```

Each entity can individually override the base config by setting its own `history_start`/`history_end`, using any of the options above.
Any entity without its own settings will inherit the map level config.

## Date picker

With `history_date_selection: true`, entities that do not define their own `history_start` and `history_end` follow a date range picker on the dashboard. Make sure a card of `type: energy-date-selection` exists on the page before enabling this.

It can be added via the "Add Card" dialog by selecting Manual and entering the text `type: energy-date-selection`.

```yaml
type: custom:map-card
history_date_selection: true
entities:
  - person.alice
```

## History of a `person` entity

A `person` takes its location from the device trackers linked to it. For history, the card by default loads the entity itself **and** every tracker in its `device_trackers` attribute, and draws all of those points as that entity's path. When the sources don't agree, for example two phones on one person, or a tracker that reports late, the result is extra, doubled or zig-zagging lines.

Set `use_base_entity_only: true` on the entity to draw only its own history:

```yaml
entities:
  - entity: person.adam
    history_start: 24 hours ago
    use_base_entity_only: true
```

To follow one specific tracker instead, list that `device_tracker` in `entities` rather than the `person`.

## Color gradient

Use `history_color_gradient` (on an entity or at the card level) to transition the historical path and dots across colors based on time (can also be combined with `gradual_opacity`):

**Relative across the loaded history range (oldest → newest):**

```yaml
entities:
  - entity: person.alice
    history_start: 12 hours ago
    history_color_gradient:
      - "#3b82f6"
      - "#eab308"
      - "#ef4444"
```

**By time of day (`HH:MM` stops, using Home Assistant's configured time zone):**

```yaml
entities:
  - entity: person.alice
    history_start: 24 hours ago
    history_color_gradient:
      "06:00": "#ffd54f"
      "12:00": "#ff7043"
      "20:00": "#000000"
```

Or specify `mode: time_of_day` with an evenly spaced `colors` list:

```yaml
history_color_gradient:
  mode: time_of_day
  colors:
    - "#1e1b4b"
    - "#facc15"
    - "#f97316"
    - "#000000"
```

## Lines, dots and opacity

Per entity, `history_line_color` sets the color of the path, `history_show_lines` and `history_show_dots` turn its lines and dots on or off, and `gradual_opacity` fades the older part of the path. They are listed under [Entities](entities.md#history).

`history_line_width` sets how wide the path is drawn. A plain number is a width in pixels and stays the same at every zoom level. A value with `m`, such as `0.14 m`, is a width in meters on the map, so the path gets wider as you zoom in (it is never drawn thinner than 1 pixel). Use it when the width means something on the ground, for example the cutting width of a robot mower:

```yaml
entities:
  - entity: device_tracker.mower
    history_start: 2 hours ago
    history_line_width: 0.14 m
```

## Layers that follow the range

WMS and tile layers can take their date or time from the same range. See [Layers that follow a date](layers.md#layers-that-follow-a-date).
