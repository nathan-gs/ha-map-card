import HaHistoryService from "./HaHistoryService.js";
import {describe, expect, it, jest} from "@jest/globals";

describe("HaHistoryService", () => {

  describe("subscribe", () => {
    const makeHass = () => ({
      states: {
        "person.a": { attributes: { device_trackers: ["device_tracker.a"] } },
      },
      connection: {
        subscribeMessage: jest.fn(() => Promise.resolve(() => {})),
      },
    });

    it("should request the device trackers and the entity itself", () => {
      const hass = makeHass();
      new HaHistoryService(hass).subscribe("person.a", new Date(), undefined, () => {}, false);

      expect(hass.connection.subscribeMessage.mock.calls[0][1].entity_ids).toEqual(["device_tracker.a", "person.a"]);
    });

    it("should not mutate the device_trackers attribute of the hass state", () => {
      const hass = makeHass();
      const service = new HaHistoryService(hass);
      service.subscribe("person.a", new Date(), undefined, () => {}, false);
      service.subscribe("person.a", new Date(), undefined, () => {}, false);

      expect(hass.states["person.a"].attributes.device_trackers).toEqual(["device_tracker.a"]);
      expect(hass.connection.subscribeMessage.mock.calls[1][1].entity_ids).toEqual(["device_tracker.a", "person.a"]);
    });

    it("follows a zone itself, not the trackers that are inside it (#307)", () => {
      const hass = makeHass();
      hass.states["zone.home"] = { attributes: { device_trackers: ["device_tracker.dog"], latitude: 51, longitude: 3 } };
      new HaHistoryService(hass).subscribe("zone.home", new Date(), undefined, () => {}, false);

      expect(hass.connection.subscribeMessage.mock.calls[0][1].entity_ids).toEqual(["zone.home"]);
    });

    it("tracks only base entity when useBaseEntityOnly is true and forwards end_time", () => {
      const hass = makeHass();
      const start = new Date("2026-01-01T00:00:00Z");
      const end = new Date("2026-01-02T00:00:00Z");
      new HaHistoryService(hass).subscribe("person.a", start, end, () => {}, true);

      expect(hass.connection.subscribeMessage.mock.calls[0][1]).toMatchObject({
        entity_ids: ["person.a"],
        start_time: start.toISOString(),
        end_time: end.toISOString(),
      });
    });

    it("rejects invalid start date without subscribing", () => {
      const hass = makeHass();
      jest.spyOn(console, "error").mockImplementation(() => {});
      new HaHistoryService(hass).subscribe("person.a", new Date("invalid"), undefined, () => {}, false);
      expect(hass.connection.subscribeMessage).not.toHaveBeenCalled();
    });

    it("accepts 0 latitude/longitude and tolerates missing state.a or message.states", () => {
      let onMessage;
      const hass = {
        states: { "person.a": { attributes: {} } },
        connection: {
          subscribeMessage: jest.fn((cb) => {
            onMessage = cb;
            return Promise.resolve(() => {});
          }),
        },
      };
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      const received = [];
      new HaHistoryService(hass).subscribe("person.a", new Date(), undefined, (entry) => received.push(entry), true);

      onMessage({});
      onMessage({
        states: {
          "person.a": [
            { lu: 1700000000, a: { latitude: 0, longitude: 0 } },
            { lu: 1700000001 },
          ],
        },
      });

      expect(received).toHaveLength(1);
      expect(received[0].latitude).toBe(0);
      expect(received[0].longitude).toBe(0);
      expect(warn).not.toHaveBeenCalled();
    });

    it("unsubscribes all entities on unsubscribe() and clears connection on rejection", async () => {
      const unsub = jest.fn();
      const hass = {
        states: { "person.a": { attributes: {} }, "person.b": { attributes: {} } },
        connection: {
          subscribeMessage: jest.fn()
            .mockReturnValueOnce(Promise.resolve(unsub))
            .mockReturnValueOnce(Promise.reject(new Error("rejected"))),
        },
      };
      jest.spyOn(console, "error").mockImplementation(() => {});
      const service = new HaHistoryService(hass);
      service.subscribe("person.a", new Date(), undefined, () => {}, true);
      service.subscribe("person.b", new Date(), undefined, () => {}, true);

      await new Promise((r) => setTimeout(r, 0));
      expect(service.connection["person.b"]).toBeUndefined();

      service.unsubscribe();
      await Promise.resolve();
      expect(unsub).toHaveBeenCalledTimes(1);
    });
    it("ignores messages of a subscription that was replaced or ended", () => {
      const onMessage = [];
      const hass = makeHass();
      hass.connection.subscribeMessage = jest.fn((cb) => {
        onMessage.push(cb);
        return Promise.resolve(() => {});
      });
      const at = (latitude) => ({ states: { "person.a": [{ lu: 1700000000, a: { latitude, longitude: 3 } }] } });
      const received = [];
      const service = new HaHistoryService(hass);
      service.subscribe("person.a", new Date(), undefined, (entry) => received.push(entry.latitude), true);
      onMessage[0](at(1));
      service.subscribe("person.a", new Date(), undefined, (entry) => received.push(entry.latitude), true);
      onMessage[0](at(2));
      onMessage[1](at(3));
      service.unsubscribeEntity("person.a");
      onMessage[1](at(4));

      expect(received).toEqual([1, 3]);
    });

    it("does not clobber a newer subscription when a superseded subscription rejects", async () => {
      let rejectFirst;
      const firstSub = new Promise((_, rej) => { rejectFirst = rej; });
      const secondSub = Promise.resolve(jest.fn());
      const hass = {
        states: { "person.a": { attributes: {} } },
        connection: {
          subscribeMessage: jest.fn()
            .mockReturnValueOnce(firstSub)
            .mockReturnValueOnce(secondSub),
        },
      };
      jest.spyOn(console, "error").mockImplementation(() => {});
      const service = new HaHistoryService(hass);
      service.subscribe("person.a", new Date(), undefined, () => {}, true);
      service.subscribe("person.a", new Date(), undefined, () => {}, true);

      rejectFirst(new Error("stale failure"));
      await new Promise((r) => setTimeout(r, 0));

      expect(service.connection["person.a"]).toBe(secondSub);
    });
  });
});
