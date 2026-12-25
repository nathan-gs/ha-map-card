---
title: Development
description: Build custom:map-card from source, run its tests, and contribute code, documentation or a showcase example.
section: More
nav_order: 17
---
# Development

```sh
git clone git@github.com:nathan-gs/ha-map-card.git
```

## With devenv

This project uses [devenv.sh](https://devenv.sh/).

1. Install devenv
2. `devenv shell` and then `watch`, or `devenv shell watch` to immediately drop into a watched shell.

## With npm

* `npm install`
* `npm run build` (`npm run watch` to update on change)
* `npm run lint`
* `npm test`

The build writes `dist/map-card.js`.

## Plugins

To extend the map without changing the card, see [Developing plugins](plugins.md#developing-plugins).

## Documentation

These pages are the Markdown files in the [`docs/`](https://github.com/nathan-gs/ha-map-card/tree/main/docs) folder, published at [nathan.gs/docs/ha-map-card](https://nathan.gs/docs/ha-map-card/). When you add or change an option, update its page in the same pull request.

## Showcase

The [showcase gallery](https://nathan.gs/ha-map-card/) collects examples from users. To add yours, see [showcase/README.md](https://github.com/nathan-gs/ha-map-card/blob/main/showcase/README.md).
