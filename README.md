# @trackspire/sdk

Official JavaScript/TypeScript SDK for [Trackspire](https://trackspire.io).

## Installation

```bash
npm install @trackspire/sdk
# or
bun add @trackspire/sdk
```

## Usage

```ts
import trackspire from "@trackspire/sdk";

trackspire.init({
  analyticsHost: "https://track.example.com",
  siteId: "your-site-id",
});
```

That's it — pageviews, SPA/hash-route navigation, outbound links, and any feature enabled on the site (button clicks, copy, form interactions, error tracking, Core Web Vitals) start tracking automatically. Feature flags are resolved remotely per site, not passed in config.

### API

```ts
trackspire.pageview(path?);                 // manual/virtual pageview
trackspire.event(name, properties?);         // custom event
trackspire.trackOutbound(url, text?, target?);
trackspire.identify(userId);
trackspire.clearUserId();
trackspire.getUserId();
trackspire.error(error, context?);           // manual error capture
trackspire.onPageChange(callback);           // returns unsubscribe fn
trackspire.cleanup();                        // remove all listeners
```

### Config

```ts
interface TrackspireConfig {
  analyticsHost: string;      // required
  siteId: string;              // required
  debounceDuration?: number;   // default 500ms
  skipPatterns?: string[];     // paths to exclude, e.g. ["/admin/**"]
  maskPatterns?: string[];     // paths to anonymize, e.g. ["/users/*"]
  debug?: boolean;
}
```

### Server-side tracking

For events from your server (Next.js route handlers, server actions, Express, …) use
[`@trackspire/node`](https://www.npmjs.com/package/@trackspire/node).

### Privacy

The SDK sets no cookies and stores no visitor ID on the device. The server tells visitors apart by a hash of IP and user agent; with "Salt User IDs" on (the default for new sites) that hash changes every day, so a visitor counts once per day and is not recognised across days. Only `identify()` stores the user ID you pass in localStorage, so call it only where you have a legal basis for that.

### Opt-out

Respects `localStorage.getItem("disable-trackspire")` and `window.__TRACKSPIRE_OPTOUT__` — set either before `init()` runs to disable tracking entirely.
