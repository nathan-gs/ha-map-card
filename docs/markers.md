---
title: Markers
description: Add accuracy circles and badges to custom:map-card markers, and cluster or spread markers that overlap.
section: Configuration
nav_order: 8
---
# Markers

What a marker shows is set with the entity's [`display` option](entities.md#display). This page covers what can be added around a marker, and what happens when markers overlap. The `pill` marker has [its own page](place-pill.md).

## Circle

Display a circle around the marker. It can either be called with the string `auto` or following options.

`circle: auto`

| name         | Default | note                                                                                         |
|--------------|---------|----------------------------------------------------------------------------------------------|
| `source`     |         | Where to get the radius from, see below for options.       |
| `attribute`  |         | The attribute to use for the radius (in case of `source: attribute`).         |
| `radius`     |         | Radius in meters (in case of `source: config`)(optional)                                                                            |
| `color`      |         | Color of the circle (will use the entity color if not set)                                                                          |
| `fill_opacity`| 0.2     | Opacity of the fill color                                                                    |

`source` is one of:

* `auto` - Will use the `gps_accuracy`, then the `radius` attribute from the entity if available, otherwise will use the `radius` set in the config.
* `gps_accuracy` - Will use the `gps_accuracy` attribute from the entity.
* `radius` - Will use the `radius` attribute from the entity.
* `config` - Will use the `radius` set in the config.
* `attribute` - Will use the `attribute` set in the config.

```yaml
entities:
  - entity: person.alice
    circle:
      source: gps_accuracy
      color: blue
      fill_opacity: 0.1
```

## Badge

Badge is a small element displayed on a right-top corner of a marker (in RTL - in a left-top corner).

All options are optional.

| name         | Default | note                                                                                         |
|--------------|---------|----------------------------------------------------------------------------------------------|
| `entity`     |         | Entity to be processed to retrieve an icon, an image, a state or an attribute. Also defines an entity to show a `more-info` popup displayed on tapping on a badge. |
| `display`     |         | `label`, `state`, `attribute`, `icon`, `picture`. |
| `label`     |         | Used to display any text. Only processed if `display: label`. |
| `attribute`     |         | Choose an attribute. Only processed if `display: attribute`. |
| `suffix`     |         | Set a suffix for an attribute value. Only processed if `display: attribute`. |
| `picture`     |         | Override an entity picture if `entity` is defined; or sets a picture if no `entity` defined. |
| `icon`     |         | Override an entity icon if `entity` is defined; or sets an icon if no `entity` defined. |
| `color`     |         |  Affects label & icon. |
| `background_color`     |         | Set a background color of a badge. |
| `state_color`     | false | Similar to other Frontend cards. Only processed for domains which support colors. |
| `hide_unit`     | true | Omit a suffix for compactness. Applied both to a state & attribute. |

```yaml
entities:
  - entity: person.alice
    badge:
      entity: sensor.alice_phone_battery_level
      display: state
      state_color: true
```

## Clustering

`cluster_markers: true` groups nearby entities into one bubble with a count. A group button on the map turns clustering on and off.

```yaml
type: custom:map-card
cluster_markers: true
entities:
  - person.alice
  - person.bob
```

GPS drift makes clustered markers jump around. An entity's [`position_update_threshold`](entities.md#position-and-focus) sets how far it has to move, in meters, before its marker is updated.

## Spreading markers

Markers at (nearly) the same place cover each other: think of a few item trackers that usually sit together at home. `cluster_markers` hides them behind one count bubble that has to be tapped open. `spread_markers: true` instead draws them apart straight away, on a ring around the shared spot a little wider than the cluster's own fan-out, each with a slim line in the entity's `color` back to a small dot at its real position.

Only the drawing changes: positions, `focus_follow`, Reset Focus and history trails keep using the real coordinates. The layout is worked out again after every update and zoom, so markers come back together as you zoom in far enough that they no longer overlap. When `cluster_markers` is also set, clustering wins while it is on, and toggling it off with the group button shows the spread layout.

```yaml
type: custom:map-card
spread_markers: true
entities:
  - device_tracker.keys
  - device_tracker.wallet
  - device_tracker.bike
```
