import { describe, expect, it } from "@jest/globals";
import TimelineEntry from "./TimelineEntry.js";

describe("TimelineEntry", () => {
  it("stores fields and exposes latitude and longitude getters", () => {
    const ts = new Date("2026-01-01T12:00:00Z");
    const state = { s: "home", a: { latitude: 51.05, longitude: 3.72 } };
    const entry = new TimelineEntry(ts, "person.alice", "device_tracker.phone", state);

    expect(entry.timestamp).toBe(ts);
    expect(entry.originalEntityId).toBe("person.alice");
    expect(entry.entityId).toBe("device_tracker.phone");
    expect(entry.state).toBe(state);
    expect(entry.latitude).toBe(51.05);
    expect(entry.longitude).toBe(3.72);
  });

  it("handles 0 latitude and longitude", () => {
    const entry = new TimelineEntry(new Date(), "person.a", "person.a", { a: { latitude: 0, longitude: 0 } });
    expect(entry.latitude).toBe(0);
    expect(entry.longitude).toBe(0);
  });
});
