DJ FLOW PRO - PWA PACKAGING FILES

Upload these files to the ROOT of your existing GitHub repository:
- manifest.json (replace the existing one)
- service-worker.js (replace the existing one)
- icon-192.png
- icon-512.png
- icon-maskable-512.png

IMPORTANT INDEX.HTML CLEANUP:
Your current index.html already links manifest.json and already registers service-worker.js.
Near the bottom it also registers a SECOND worker named sw.js.
Remove ONLY this duplicate registration block:
<script>if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js').catch(function(){})}</script>
Keep the earlier registration for ./service-worker.js.
Do not replace your index.html or any DJ feature files.

After committing:
1. Open the GitHub Pages site.
2. In Chrome, clear the old site data/cache or open the site in a fresh tab.
3. Revisit the site and wait for the service worker to update.
4. Run the URL through PWABuilder again.
5. Check that the manifest now reports the 192x192 and 512x512 icons.

The service worker pre-caches the app shell only. Individual DJ music files are still stored by the app's IndexedDB logic, not bundled into this package.

Cloudflare Git deployment trigger: repository connection verified; production branch is main.

Firebase sign-in fetch fallback update: 2026-12-26.

Firebase Web API key correction: 2026-12-26.
