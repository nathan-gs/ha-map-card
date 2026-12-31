import { LitElement, html, css, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { cssUrl } from "../util/Html.js";
import "./MapCardEntityBadge";

/**
 * Picture markers only get a text overlay when the user asked for one.
 * Auto-generated initials (title) must not cover entity pictures (#197).
 * @param {string} prefix
 * @param {string} suffix
 * @param {string} label
 * @returns {boolean}
 */
export function shouldOverlayPictureLabel(prefix, suffix, label) {
  return Boolean(prefix || suffix || (label && String(label).trim()));
}

export default class MapCardEntityMarker extends LitElement {
  static get properties() {
    return {
      'hass': {attribute: false},
      'entityId': {type: String, attribute: 'entity-id'},
      'title': {type: String, attribute: 'title'},
      'label': {type: String, attribute: 'label'},
      'prefix': {type: String, attribute: 'prefix'},
      'suffix': {type: String, attribute: 'suffix'},
      'tooltip': {type: String, attribute: 'tooltip'},
      'picture': {type: String, attribute: 'picture'},
      'icon': {type: String, attribute: 'icon'},
      'placeIcon': {type: String, attribute: 'place-icon'},
      'callout': {type: String, attribute: 'callout'},
      'color': {type: String, attribute: 'color'},
      'size': {type: Number},
      'tapAction': {attribute: false},
      'extraCssClasses': {type: String, attribute: 'extra-css-classes'},
      'badge': {attribute: false},
      'rotation': {type: Number},
    };
  }

  render() {
    // When the entity is inside a named place, render a horizontal "pill":
    // a stadium outline holding two circles - the zone icon (left) and the
    // entity's picture or initials (right). Otherwise fall back to the normal marker.
    if (this.placeIcon) {
      // Pill: zone icon (left) + picture/initials (right). Geometry must match
      // Entity.createMapMarker. When `callout` is on (zoomed in) the pill sits
      // up-left of the point with a thin leader line down-right to a dot on the
      // exact location; otherwise it just centers on the point (no leader).
      const s = this.size;
      const pillW = 2 * s + 14;
      const pillH = s + 8;
      const pill = html`
        <div part="marker" class="place-pill" style="border-color: ${this.color}; width: ${pillW}px; height: ${pillH}px;">
          <div class="pill-badge" style="border-color: ${this.color}; width: ${s}px; height: ${s}px;">
            <ha-icon part="place-icon" icon="${this.placeIcon}" style="--icon-primary-color: ${this.color}; --mdc-icon-size: ${s - 14}px;"></ha-icon>
          </div>
          ${this.picture ? html`
            <div class="pill-badge pill-picture" style="border-color: ${this.color}; width: ${s}px; height: ${s}px;">
              <div part="picture" class="entity-picture" style="background-image: ${cssUrl(this.picture)}"></div>
            </div>
          ` : html`
            <div class="pill-badge pill-initials" style="border-color: ${this.color}; color: ${this.color}; width: ${s}px; height: ${s}px; font-size: ${Math.round(s * 0.5)}px;">
              ${this.title}
            </div>
          `}
        </div>`;
      if (this.callout !== "true") {
        return html`
          <div class="place-pill-wrap ${this.extraCssClasses ? this.extraCssClasses : ""}"
               style="width: ${pillW}px; height: ${pillH}px;"
               @click=${this._badgeTap}>
            ${pill}
          </div>`;
      }
      const off = Math.round(s * 0.7);
      const boxW = pillW + off;
      const boxH = pillH + off;
      const dotX = boxW - 2, dotY = boxH - 2;
      return html`
        <div class="place-pill-wrap ${this.extraCssClasses ? this.extraCssClasses : ""}"
             style="width: ${boxW}px; height: ${boxH}px;"
             @click=${this._badgeTap}>
          <svg class="pill-leader" width="${boxW}" height="${boxH}">
            <line x1="${pillW - 2}" y1="${pillH - 2}" x2="${dotX}" y2="${dotY}"
                  stroke="${this.color}" stroke-width="1.5"></line>
            <circle cx="${dotX}" cy="${dotY}" r="2.5" fill="${this.color}"></circle>
          </svg>
          ${pill}
        </div>
      `;
    }

    const badgeRatio = 2.5; // ratio of marker size to badge size
    const markerSize = this.size ? Number(this.size) : 48;
    const badgeSize = Math.floor(markerSize / badgeRatio);

    return html`
        <div
          part="marker"
          class="marker ${this.picture ? "picture" : ""}  ${this.extraCssClasses ? this.extraCssClasses : ""}"
          style=${styleMap({
            "border-color": this.color,
            "height": `${this.size}px`,
            "width": `${this.size}px`,
            "transform": (this.rotation != null && !isNaN(this.rotation)) ? `rotate(${this.rotation}deg)` : undefined,
          })}
          @click=${this._badgeTap}
          >
          ${this._inner()}
        </div>
      ${this.badge
        ? html`<map-card-entity-badge
            exportparts="badge"
            .hass=${this.hass}
            .badge=${this.badge}
            .borderColor=${this.color}
            .badgeSize=${badgeSize}
            style=${styleMap({
              "--marker-size": `${markerSize}px`,
              "--badge-size": `${badgeSize}px`,
            })}
          ></map-card-entity-badge>`
        : nothing}
    `;
  };

  _badgeTap(ev) {
    ev.stopPropagation();
    if (this.entityId) {
      // https://developers.home-assistant.io/blog/2023/07/07/action-event-custom-cards/
      const actions = {
        entity: this.entityId,
        // Passed from entity
        tap_action: this.tapAction
      };

      const event = new Event('hass-action', {bubbles: true, composed: true});
      event.detail = { config: actions, action: 'tap'};
      this.dispatchEvent(event);
    }
  }

  _inner() {
    if(this.picture) {
      const hasLabel = shouldOverlayPictureLabel(this.prefix, this.suffix, this.label);
      return html`
        <div part="picture" class="entity-picture" style="background-image: ${cssUrl(this.picture)}"></div>
        ${hasLabel ? html`
          <div part="label" class="picture-label">
            <span class="prefix" style="display: ${this.prefix ? 'initial' : 'none'}">${this.prefix}</span>
            ${this.title}
            <span class="suffix" style="display: ${this.suffix ? 'initial' : 'none'}">${this.suffix}</span>
          </div>
        ` : ''}
      `;
    }
    if(this.icon) {
      return html`<ha-icon part="icon" icon="${this.icon}" style="color: ${this.color}; --icon-primary-color: ${this.color}; --mdc-icon-size: ${this.size - 10}px;">icon</ha-icon>`
    }
    if (!this.prefix && !this.suffix) {
      return this.title;
    } else {
      return html`
        <span class="prefix" style="display: ${this.prefix ? 'initial' : 'none'}">${this.prefix}</span>
        ${this.title}
        <span class="suffix" style="display: ${this.suffix ? 'initial' : 'none'}">${this.suffix}</span>
      `;
    }
  }

  static get styles() {
    return css`
      .marker {
        display: flex;
        justify-content: center;
        align-items: center;
        box-sizing: border-box;
        width: 48px;
        height: 48px;
        font-size: var(--ha-marker-font-size, 1.5em);
        border-radius: var(--ha-marker-border-radius, 50%);
        border: 1px solid var(--ha-marker-color, var(--primary-color));
        color: var(--primary-text-color);
        background-color: var(--card-background-color);
        position: relative;
      }
      .marker.picture {
        overflow: hidden;
      }
      .entity-picture {
        background-size: cover;
        height: 100%;
        width: 100%;
      }
      .picture-label {
        position: absolute;
        bottom: 0;
        left: 0;
        right: 0;
        background: rgba(0, 0, 0, 0.6);
        color: white;
        padding: 2px 4px;
        font-size: 0.7em;
        text-align: center;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .marker.dark {
        color: #ffffff;
        background: #1c1c1c;
      }
      .prefix {
        margin-right: var(--ha-marker-prefix-margin, 2px);
      }
      .suffix {
        margin-left: var(--ha-marker-suffix-margin, 2px);
      }
      .place-pill-wrap {
        position: relative;
      }
      .pill-leader {
        position: absolute;
        left: 0;
        top: 0;
        overflow: visible;
        pointer-events: none;
      }
      .place-pill {
        position: absolute;
        left: 0;
        top: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 2px;
        box-sizing: border-box;
        padding: 3px 5px;
        border-radius: 999px;
        border: 1px solid var(--ha-marker-color, var(--primary-color));
        background-color: var(--card-background-color);
        font-size: var(--ha-marker-font-size, 1.5em);
        white-space: nowrap;
      }
      .place-pill .pill-badge {
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        border-radius: 50%;
        border: 1px solid var(--ha-marker-color, var(--primary-color));
        background-color: var(--card-background-color);
        color: var(--primary-text-color);
        flex: 0 0 auto;
      }
      .place-pill .pill-picture {
        overflow: hidden;
      }
      .place-pill .pill-initials {
        font-weight: 700;
        text-align: center;
        line-height: 1;
      }
      .place-pill.dark,
      .place-pill.dark .pill-badge,
      .place-pill-wrap.dark .place-pill,
      .place-pill-wrap.dark .pill-badge {
        color: #ffffff;
        background: #1c1c1c;
      }
    `;
  }
}
