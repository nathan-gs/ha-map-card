---
title: Installation
description: Install custom:map-card in Home Assistant through HACS or by hand.
section: Getting started
nav_order: 2
---
# Installation

## HACS

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=nathan-gs&repository=ha-map-card&category=plugin)

Open the link above, or search for `map-card` in HACS, and install it.

## Manual

1. Download `map-card.js` from the [latest release](https://github.com/nathan-gs/ha-map-card/releases/latest).
2. Copy it to the `www` folder in your Home Assistant configuration directory.
3. Open a dashboard, click `Edit Dashboard`, then `Manage resources`, and add `/local/map-card.js` as a `JavaScript Module`.

## Next

Continue with the [Quick start](quick-start.md).
