---
title: Development
description: Build custom:map-card from source, run its tests, and contribute code, documentation or a showcase example.
section: More
nav_order: 19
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

## Browser tests

`npm test` runs the unit tests. `npm run test:e2e` loads the built card in Chromium, on a page that stands in for Home Assistant, and checks what it draws: the map, markers, buttons, history trails and GeoJSON. The tests and the fake Home Assistant are in [`e2e/`](https://github.com/nathan-gs/ha-map-card/tree/main/e2e), and they run on every pull request and before every release.

* `npm run build`, as the tests use `dist/map-card.js`
* `npx playwright install chromium`, once, to download the browser
* `npm run test:e2e`

To use a Chromium or Chrome you already have, set `CHROMIUM_PATH` to its executable and skip the download. The devenv shell does this for you.

## Plugins

To extend the map without changing the card, see [Developing plugins](plugins.md#developing-plugins).

## Documentation

These pages are the Markdown files in the [`docs/`](https://github.com/nathan-gs/ha-map-card/tree/main/docs) folder, published at [nathan.gs/docs/ha-map-card](https://nathan.gs/docs/ha-map-card/). When you add or change an option, update its page in the same pull request. Edit the pages here: after a change reaches main, the `Sync docs` workflow opens a pull request that copies it to the website.

## Showcase

The [showcase gallery](https://nathan.gs/ha-map-card/) collects examples from users. To add yours, see [showcase/README.md](https://github.com/nathan-gs/ha-map-card/blob/main/showcase/README.md).
