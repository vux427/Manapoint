# Windows behavior to verify on host changes

## WebView2

- Declare frame/transparency at launch in `tinyjs.json`. Render, measure, size and reveal the accessory window once. Minimize/restore coordinates taskbar presence with the tray.
- Convert CSS geometry using window width divided by `innerWidth`. Work area is `screens()[i].visible`. Use pointer travel from the original press for snapping. See `panel.js` and `snap.js`.
- Context menus apply across windows. Route native actions in one owner. Rebuild the whole tray spec when changing an item. Use a real icon path from the page location, keep colors and respect the 127-character tooltip limit.
- Capture only the disposable app window. A locked desktop can confound screen captures. Check DPI and window bounds before interpreting geometry failures.

## Runtime IO

- Resolve asset paths in the page. Avoid backend `import.meta.url` in compiled code. Run standalone scripts from their expected working directory.
- Lazy-load `tjs:ffi` as in `keyring.js`. Check pointer size, copy bytes before releasing native buffers, and free in a finally block. Use read-only SQLite for inspection. Keep transactional updates scoped to the owning record.
- Check timeout handling for both fetch and body reads. Avoid adding an Origin header to Claude requests. For Antigravity see [Windows transport](../../../../docs/antigravity-transport.md).

## Packaging and updates

- Preserve the single top-level zip directory and both executables. The backend reads an appended bundle. Only the launcher has a verified signing path. Compile the CLI with `tjs app compile` to include imports.
- Use a BOM-free manifest with `version` and `win.url` plus `win.sha256`. Preserve `lib/relaunch.js` until a packaged Windows upgrade proves the single-instance race is resolved. Check failure disarms the helper.
- For an upgrade test use a disposable copy, loopback manifest and higher local version. Verify the file swap and a single surviving process. Never upgrade a user's installed copy for acceptance.
