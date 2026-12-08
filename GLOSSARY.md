# TabulaBiliFirefox

TabulaBiliFirefox controls how Bilibili homepage recommendation feeds are personalized while keeping the user's logged-in playback and account privileges intact in Firefox.

## Working Modes

**Working Mode**:
The preset strategy that governs both how homepage feed requests are sanitized and whether the initial homepage screen is replaced.
_Avoid_: Toggle, filter level

**Pure Mode (纯净模式)**:
A working mode that strips all cookies from homepage feed requests and automatically triggers first-screen replacement on homepage load.
_Avoid_: Active mode, strict mode

**Explore Mode (探索模式)**:
A working mode that keeps the initial homepage screen as-is and sanitizes subsequent homepage feed requests to retain only the device fingerprint.
_Avoid_: Refresh mode

**Mixed Mode (混合模式)**:
A working mode that alternates per browser tab between sending only the device fingerprint and passing full cookies on homepage feed requests, blending generalized and personalized feeds.
_Avoid_: Hybrid mode

**Native Mode (个性模式)**:
A working mode that leaves all homepage feed requests untouched and performs no first-screen replacement, restoring Bilibili's default algorithm.
_Avoid_: Off mode, origin mode, default mode

## Identity & Feed Concepts

**Homepage Feed Request**:
An asynchronous request from the Bilibili homepage that fetches recommended video cards.
_Avoid_: Bilibili API request

**Account Session**:
The authenticated identity cookies that grant logged-in privileges such as high-resolution playback, comments, likes, and watch history.
_Avoid_: User token, login state

**Device Fingerprint**:
The non-authenticated anonymous browser identifiers (`buvid3` and `buvid4`) that Bilibili uses to deduplicate feed items across requests without identifying the logged-in account.
_Avoid_: Tracking token, browser ID

**Virtual Device Fingerprint (虚拟设备指纹)**:
An extension-managed anonymous device fingerprint fetched on demand and substituted into sanitized homepage feed requests without mutating the browser's real Bilibili cookies.
_Avoid_: Fake cookie, mock fingerprint

**First-Screen Replacement**:
An automated feed refresh triggered immediately after the Bilibili homepage loads to overwrite the personalized videos pre-rendered by the server.
_Avoid_: Force reload, auto refresh

**Fingerprint Reset (刷新设备指纹)**:
The user action that discards the current device fingerprint so Bilibili treats subsequent Explore or Mixed mode requests as coming from a new anonymous device.
_Avoid_: Clear cache, reset cookies
