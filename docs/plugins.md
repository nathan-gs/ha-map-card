---
title: Plugins
description: Extend custom:map-card with plugins. How to load one, which plugins exist, and how to write your own.
section: More
nav_order: 15
---
# Plugins

Plugins add their own layers and behaviour to the map.

## Using a plugin

| name      | note                                                                                                                                                        |
|-----------|-------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `name`  | Mandatory, a helpful name for this instance of the plugin. Useful for debugging issues. |
| `url`     | The url of the plugin. For a file `SomePlugin.js` in the `www` folder of your Home Assistant configuration directory, this is `/local/SomePlugin.js`. |
| `hacs.module` | The HACS module from which the plugin must be loaded if `url` is not set. |
| `hacs.file` | The file within the module from which the plugin must be loaded if `url` is not set. |
| `options` | Options for configuring the plugin |

The `url` option is used when set.
If the `url` is not set and the `hacs` object is, the plugin will be loaded from the [HACS plugin](https://hacs.xyz/docs/publish/plugin/) with the given name and given filename.

The same plugin can be loaded more than once, each instance with its own `name` and `options`:

```yaml
type: custom:map-card
x: -25.3744
y: 133.7751
plugins:
  - name: plugin
    url: /local/my-plugin.js
    options:
      some_option: true
  - name: another_instance
    url: /local/my-plugin.js
    options:
      some_option: false
```

## Available plugins

| name      | description                                                                                         |
|-----------|-----------------------------------------------------------------------------------------------------|
| [`bom-radar`](https://github.com/bezmi/ha-map-card-plugin-bom-radar) | Displays the Australian BoM rainfall radar for the past 90 minutes and the radar forecast for the next 90 minutes as an overlay on the map. |
| [`buienradar`](https://github.com/Kevinjil/ha-map-card-buienradar) | Displays `buienradar.nl` as an overlay on the map |

You can find more plugins using the [ha-map-card-plugin](https://github.com/topics/ha-map-card-plugin) topic.

## Developing plugins

* All plugins should implement the `Plugin` class. See [`Plugin.js`](https://github.com/nathan-gs/ha-map-card/blob/main/src/models/Plugin.js).
* The Home Assistant `hass` object is available as `this.hass`. It is set before `init()` and refreshed before every `update()`, which runs whenever the card receives new state.
* For a concrete example, see [`CircleTestPlugin.js`](https://github.com/nathan-gs/ha-map-card/blob/main/plugins/CircleTestPlugin.js).
* Typescript example: see [bezmi/ha-map-card-plugin-bom-radar](https://github.com/bezmi/ha-map-card-plugin-bom-radar).
* For an example HACS plugin installation: see [`buienradar`](https://github.com/Kevinjil/ha-map-card-buienradar).

Tag your GitHub repo with [ha-map-card-plugin](https://github.com/topics/ha-map-card-plugin) for discoverability.
