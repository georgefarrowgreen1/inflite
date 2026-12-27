# InFlite 6 settings

## Ownership and navigation

`/#settings` is the home screen. `/#settings=weather` opens the Weather panel and `/#settings=weather-commute` opens its commute editor. The panel stays in the signed-in shell. A link should contain a registered destination only. Selected places, addresses and other user data stay out of the URL.

- `today/public/settings-index.js` declares the available apps, editors, search labels, units and device preferences. Both the settings page and global search use this catalogue. App availability comes from the current session. Mail and Hive also require administrator access.
- `you.js` owns navigation, account controls and delivery settings. `settings-panel.js` builds app panels and binds controls for one visit. Switching pages releases that visit. An in-flight save can finish for its owner without repainting a different panel.
- A connector can advertise a version 2 settings route. A specialist editor loads on demand through the app's `settingsPanel` method. Its sheet stays bound to the initiating route, session and app availability. Opening a units panel or searching for a preference does not need the full app.
- Device presentation and optional sharing choices use the account's browser storage namespace. The app and receiving service still enforce their normal permissions. Disabling a connection affects future requests and leaves existing items intact.

## Account preferences

Weather and Fitness expose a small, versioned projection through `/account/api/account/settings/{app}`. The account Worker owns validation and storage. Each GET or PATCH carries the current account owner header. A response includes the owner, app, contract, revision, defaults, explicit overrides, effective values and supported options. Notifications keep using their existing account API.

A PATCH updates one field. For example, to use knots in Weather while retaining the default wind unit, send the current revision with this change.

```json
{"scope":"override","key":"wind","value":"kn","revision":12}
```

Use JSON null to remove an override. A default change leaves explicit overrides intact. Existing unit choices become the initial defaults. A stale revision requires reloading the saved values. Only confirmed changes invalidate other tabs and refresh mounted apps. The cross-tab signal carries an app identifier and a random nonce.

### Appearance

Open **Appearance & Today → Appearance**, or search for “night mode”. Tap the sun or moon, drag the lens or use the arrow keys. Choose **System** to keep following the device. Changes use the existing account preference for all connected apps. The wallpaper stays local to this device.

The InFlite icon (Porcelain, Daybreak or Petal, each with a light and a dark version in `today/public/logo/`) is also local to this device. `roof/logo.js` keeps the choice and `app.css` draws the mark from it. Public pages, email, notifications, the web manifest and the shared sign-in screen keep the original mark.

The shared control is generated in `you.js` and `app.css` from the companion repository's `.tools/inflite/day-night.js` and `.tools/inflite/day-night.css`. Run `node .tools/day-night.mjs` there and refresh shell assets here. The browser test named `day/night lens` covers mode changes, drag cancellation, saving and recovery.

## Offline behaviour

A reversible unit change made offline from a loaded panel can wait in the existing encrypted account journal. The panel keeps the confirmed values visible and offers Discard. On reconnect, compare the current revision before writing. A matching value acknowledges the change, a newer conflicting value requires review, and an unchanged revision permits a single conditional PATCH. Unconfirmed online writes, notification settings, privacy choices and external actions are never replayed by this queue.

## Extending a panel

Declare the control and its scope in the catalogue. For account fields, ship the backwards-compatible account API first, including validation and stale-write tests. For device fields, use a declared default and read it from the owning app. Add both enabled and unavailable cases to the browser tests. The InFlite 6 cases in `tests/web-ui.test.cjs` cover shared defaults, overrides, alert isolation, undo, conflicts, offline replay and navigation at phone and desktop sizes.

Run the shell asset generator after changing cached assets. Check the release manifests, the paired app fixtures and both browser engines before release.
