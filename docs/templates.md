---
title: Templates
description: Use Home Assistant templates in the URLs, icons and pictures of custom:map-card, so layers and markers change with entity state.
section: Configuration
nav_order: 14
---
# Templates

Dynamic templates are supported across `tile_layer_url`, `tile_layer_attribution`, `tile_layers` (`url`), `wms` (`url`), `vector_style`, `vector_layers` (`style`), `geojson` (`url`), and entity `icon` / `picture`. When the referenced entity or template output changes, the layer or marker updates automatically.

```yaml
tile_layer_url: https://tile.example.com/{{ states('sensor.test') }}/{z}/{x}/{y}.png
```

```yaml
entities:
  - entity: person.alice
    display: icon
    icon: "{% if is_state(entity, 'home') %}mdi:home-account{% else %}mdi:walk{% endif %}"
```

> **TIP**
>
> Simple `{{ states('...') }}` and `{{ state_attr('...', '...') }}` expressions are resolved synchronously from `hass.states` with no extra roundtrip. Full Home Assistant Jinja2 templates (filters, `{% if ... %}`, `is_state()`, etc.) are evaluated live via Home Assistant's `render_template` WebSocket API.
