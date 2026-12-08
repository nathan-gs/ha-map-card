import L from "leaflet";
import MapCard from "./components/MapCard.js"
import MapCardEntityMarker from "./components/MapCardEntityMarker.js"
import MapCardEntityBadge from "./components/MapCardEntityBadge.js"

// Leaflet's UMD wrapper assigns itself to window.L on import, which can
// overwrite Home Assistant's built-in ha-map Leaflet instance (and its
// markerClusterGroup plugin, #161). Restore any prior window.L now that our
// own bundled imports (including leaflet.markercluster) have attached to L.
if (typeof L.noConflict === "function") {
  L.noConflict();
}

if (!customElements.get("map-card")) {
  customElements.define("map-card", MapCard);
  customElements.define("map-card-entity-marker", MapCardEntityMarker);
  customElements.define("map-card-entity-badge", MapCardEntityBadge);
  console.info(
    `%cnathan-gs/ha-map-card: HA_MAP_CARD_VERSION`,
    'color: orange; font-weight: bold; background: black'
  )
}

// Register card so that it appears in the "Card Picker". Create the list
// when no card loaded before this one has: pushing to an undefined list
// throws after the elements are defined, so the card works but is missing
// from the picker.
window.customCards = window.customCards || [];
window.customCards.push({
    name: 'Map Card',
    description: 'A more powerful Map Card for Home Assistant',
    type: 'map-card',
    preview: true,
    documentationURL: `https://github.com/nathan-gs/ha-map-card`,
});
