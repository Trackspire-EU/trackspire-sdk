import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrackspireApi } from "../src/types";

const API_HOST = "https://track.example.com";

type FetchMock = ReturnType<typeof vi.fn>;

function okResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
}

function requestsTo(fetchMock: FetchMock, path: string): { init: RequestInit; body: Record<string, unknown> }[] {
  return fetchMock.mock.calls
    .filter(([url]) => String(url) === `${API_HOST}${path}`)
    .map(([, init]) => ({ init: init as RequestInit, body: JSON.parse(String((init as RequestInit).body)) }));
}

/** The SDK keeps its state in module scope, so every test loads a fresh copy. */
async function loadTrackspire(remoteConfig: Record<string, boolean> = {}): Promise<TrackspireApi> {
  vi.resetModules();
  const fetchMock = globalThis.fetch as unknown as FetchMock;
  fetchMock.mockImplementation(async (url: string) =>
    String(url).includes("/tracking-config")
      ? okResponse({ data: { config: { trackInitial: false, trackSpaNavigation: false, ...remoteConfig } } })
      : okResponse("OK"),
  );

  const { default: trackspire } = await import("../src/index");
  await trackspire.init({ analyticsHost: API_HOST, siteId: "42" });

  return trackspire;
}

describe("trackspire", () => {
  let fetchMock: FetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
    // jsdom has no canvas; the bot signals read it and treat a missing context like a real browser without WebGL.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    window.history.replaceState(null, "", "/pricing?plan=pro");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shouldLoadRemoteConfigForSite", async () => {
    await loadTrackspire();

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(`${API_HOST}/tracking-config?siteId=42`);
  });

  it("shouldSendPageviewWithFieldsTheApiExpects", async () => {
    const trackspire = await loadTrackspire();

    trackspire.pageview();

    const [request] = requestsTo(fetchMock, "/track");
    expect(request?.body).toMatchObject({
      type: "pageview",
      siteId: "42",
      hostname: "localhost",
      pathname: "/pricing",
      querystring: "?plan=pro",
    });
    expect(request?.body).toHaveProperty("screenWidth");
    expect(request?.body).toHaveProperty("_bs");
  });

  it("shouldSendEventsWithFetchKeepalive", async () => {
    const trackspire = await loadTrackspire();

    trackspire.pageview();

    const [request] = requestsTo(fetchMock, "/track");
    expect(request?.init).toMatchObject({ method: "POST", keepalive: true, mode: "cors" });
    expect(new Headers(request?.init.headers).get("Content-Type")).toBe("application/json");
  });

  it("shouldSendPropertiesOfCustomEventAsJsonString", async () => {
    const trackspire = await loadTrackspire();

    trackspire.event("signup", { plan: "pro", seats: 3 });

    const [request] = requestsTo(fetchMock, "/track");
    expect(request?.body.type).toBe("custom_event");
    expect(request?.body.eventName).toBe("signup");
    expect(JSON.parse(String(request?.body.properties))).toEqual({ plan: "pro", seats: 3 });
  });

  it("shouldNotSendVisitorId", async () => {
    const trackspire = await loadTrackspire();

    trackspire.pageview();

    const [request] = requestsTo(fetchMock, "/track");
    expect(request?.body).not.toHaveProperty("visitorId");
    expect(localStorage.getItem("trackspire-visitor-id")).toBeNull();
  });

  it("shouldRemoveVisitorIdLeftByEarlierVersion", async () => {
    localStorage.setItem("trackspire-visitor-id", "v_legacy");

    await loadTrackspire();

    expect(localStorage.getItem("trackspire-visitor-id")).toBeNull();
  });

  it("shouldSendIdentifyAndAttachUserIdToLaterEvents", async () => {
    const trackspire = await loadTrackspire();

    trackspire.identify("user_123");
    trackspire.pageview();

    const [identifyRequest] = requestsTo(fetchMock, "/identify");
    expect(identifyRequest?.body).toEqual({ siteId: "42", userId: "user_123", isNewIdentified: true });
    expect(requestsTo(fetchMock, "/track")[0]?.body.userId).toBe("user_123");
  });

  it("shouldSendNothingWhenOptedOut", async () => {
    localStorage.setItem("disable-trackspire", "1");
    const trackspire = await loadTrackspire();

    trackspire.pageview();

    expect(requestsTo(fetchMock, "/track")).toHaveLength(0);
  });

  it("shouldTrackInitialPageviewWhenEnabledRemotely", async () => {
    await loadTrackspire({ trackInitial: true });
    await vi.waitFor(() => expect(requestsTo(fetchMock, "/track")).toHaveLength(1));

    expect(requestsTo(fetchMock, "/track")[0]?.body.type).toBe("pageview");
  });
});
