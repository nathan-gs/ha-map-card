---
title: Dynamic entities
description: Match entities with wildcards and filters, show geo_location sources, and show or hide markers with conditions in custom:map-card.
section: Configuration
nav_order: 6
---
# Dynamic entities

Entities don't have to be listed one by one. The card can match them by pattern, pick up `geo_location` entities as they come and go, and show or hide markers based on conditions. None of this rebuilds the map.

## Wildcards and filters

You can match entities dynamically using glob wildcards (`*`, `?`) or `/regex/` patterns either directly in `entities:` or via `filter.include` and `filter.exclude`. Matched entities are added and removed automatically as Home Assistant's state changes, without rebuilding the map. Any [Entity options](entities.md) set on a wildcard or `filter.include` object are applied to every entity matched by that rule, and explicit (non-wildcard) entries in `entities:` always take precedence over wildcard matches.

```yaml
type: custom:map-card
filter:
  include:
    - person.*
    - entity: sensor.hft_*_ha_*_status
      display: icon
      icon: mdi:elevator
      color: green
  exclude:
    - person.no_track
```

Wildcards can also be placed directly inside `entities:` and combined with `filter.exclude`:

```yaml
type: custom:map-card
entities:
  - entity: person.alice
    color: purple
  - entity: person.*
    display: pill
filter:
  exclude:
    - person.no_track
```

## Geo location sources

Use `geo_location_sources` to automatically display dynamic `geo_location.*` entities (such as Blitzortung lightning strikes, earthquake feeds, or wildfire feeds) as they appear and expire in Home Assistant, without rebuilding the map:

```yaml
type: custom:map-card
focus_entity: zone.home
zoom: 8
entities:
  - zone.home
geo_location_sources:
  - blitzortung
```

Use `all` to include every `geo_location.*` source, or pass an object to apply any [Entity options](entities.md) to all markers from that source:

```yaml
type: custom:map-card
focus_entity: zone.home
zoom: 8
entities:
  - zone.home
geo_location_sources:
  - source: blitzortung
    display: icon
    size: 20
    color: yellow
    focus_on_fit: false
```

## Conditions

Use `conditions` at the card level (applied to every entity, matching Home Assistant's built-in map card) and/or on individual entries in `entities:` to dynamically show or hide markers without rebuilding the map. Supported condition types: `state` (and legacy `{ entity, state, state_not }`), `numeric_state`, `user`, `screen`, `time`, `and`, `or`, and `not`. Omitting `entity` inside a `state` or `numeric_state` condition automatically evaluates the current map entity.

```yaml
type: custom:map-card
conditions:
  - condition: state
    state_not: home
entities:
  - person.alice
  - person.bob
  - entity: device_tracker.car
    conditions:
      - condition: numeric_state
        attribute: speed
        above: 5
```
