---
title: Place pill
description: The pill marker of custom:map-card shows a person together with the Home Assistant zone they are in, in one marker.
section: Configuration
nav_order: 10
---
# Place pill

Set `display: pill` on an entity to use it.

A `pill` marker answers "who is where" in a single glance. When a tracked entity
is inside a Home Assistant zone, its marker is drawn as a small stadium ("pill")
holding two circles: the **zone's icon** on the left and the entity's **picture
(if available) or initials** on the right — for example a church icon next to
`ML`, or a home icon next to `MG`. When the entity is not in any zone it falls
back to the normal marker. It is opt-in per entity and changes nothing for
entities that don't set `display: pill`.

## Why

With the stock marker you can see *that* someone is on the map, but to learn
*which named place* they're at you have to recognise the spot or click through.
And when a person sits on top of their home/zone, you either get two overlapping
markers or a cluster bubble showing a count. The pill folds identity and place
into one marker — "Mom is at the church" is readable without interaction — using
data Home Assistant already has (zones + the entity's state).

## How it resolves the person and the place

There is no extra configuration linking a person to a place; it is derived live:

1. **The entity is the person.** You list a `person.*` or `device_tracker.*` on
   the map as usual. The card already places it at its GPS position and derives
   its **initials** from the entity's `friendly_name` (first letter of each word,
   e.g. `Mom Location` → `ML`). `label:` still overrides the initials if set.
2. **Zones are the named places.** Each HA `zone.*` has a `friendly_name`, an
   `icon`, a latitude/longitude and a radius. These already exist whenever you
   create a zone (Settings → Areas & Zones).
3. **Home Assistant links them via state.** When a `device_tracker`/`person` is
   inside a zone, HA sets that entity's **state to the zone's name** (the Home
   zone reports `home`). This is the join between person and place, maintained by
   HA core — the card doesn't compute geometry.
4. **The card reads it back.** For a `pill` entity it takes the entity's raw
   state, finds the `zone.*` whose `friendly_name` matches it (case-insensitive;
   `home` → the Home zone), and uses that zone's `icon` for the left circle. If
   the state is `not_home`/`away`/unknown — or matches no zone — there is no
   place, so the normal initials marker is shown instead.
5. **Tooltip.** Hovering shows `<person> is at <place>`, e.g. *Mom is at
   Extended Family*. The person name is the entity's `friendly_name` with a
   trailing `Location`/`Tracker`/`Device`/`Phone`/`GPS` stripped, so
   `Mom Location` reads as `Mom`. (This uses a Leaflet tooltip, which opens
   immediately, rather than the browser's delayed native `title`.)

The marker is rebuilt automatically when the entity enters or leaves a zone, so
the pill appears, swaps icon, or collapses to initials as the person moves.

## Zoom-aware callout

At/above `pill_callout_min_zoom` (default `15`) the pill is offset up-and-left of
the exact position and connected by a thin **leader line** to a small dot on the
real location, so the pill doesn't cover what's underneath. Below that zoom — when
the whole town or region is in view and a leader line would just be clutter — the
pill simply centres on the point with no leader. Set `pill_callout_min_zoom` lower
to engage the callout sooner, or very high to effectively disable it.

## Appearance

The pill reuses the entity's existing `color` (the same per-entity colour the
normal marker uses, or whatever you set with `color:`) for the outline, icon,
initials and leader, and `size` for each circle. Dark mode is honoured.

## Requirements

- The places must be real HA **zones** with an `icon` and a `friendly_name`
  (icons like `mdi:home`, `mdi:church`, `mdi:account-group`).
- The entity must report its zone in its **state** — GPS `device_tracker`s and
  `person`s do this automatically; the Home zone reports `home`.

## Example

```yaml
type: custom:map-card
entities:
  - entity: device_tracker.mom_location
    display: pill
  - entity: person.matt
    display: pill
    pill_callout_min_zoom: 14   # show the offset callout a bit sooner
```

With `device_tracker.mom_location` in the *Extended Family* zone this renders a
pill of `mdi:account-group` + `ML`, tooltip "Mom is at Extended Family"; when she
leaves it becomes a plain `ML` marker.
