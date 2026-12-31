# Publish Catchment Landscapes

Use Node.js 24. Run commands in the folder containing package.json.

## Static hosting

1. Run `npm ci` and `npm test`.
2. Run `npm run build:static`.
3. Publish only the contents of `dist/`. Keep index.html at the root of the deployed folder. The site uses relative paths so it can also run under /catchment-simulator/.
4. Open the site using the trailing slash. Check Explore Earth, Nigeria, Nanka and the Kola campaign. Check for missing textures in the network panel.

The static version hides the optional arbitrary-coordinate pin tool. All 11 campaigns and the bundled globe plots are included. Saves use browser storage by default. A browser save on localhost stays on that origin. Cloud accounts require separate Supabase configuration. Do not publish credentials.

## GitHub Pages

Merge the reviewed changes into the repository's default branch. In Settings > Pages choose GitHub Actions as the source. In Actions choose Publish Catchment to GitHub Pages, then Run workflow on the default branch. The workflow tests and builds the game before deployment. It runs only when requested. The deploy job returns the actual URL.

## Local server with optional pin lookup

Use `npm run build` followed by `node play.mjs`. Open http://127.0.0.1:8190/. See tools/siteEndpoint.js for the lookup service and data fallbacks. The local launcher binds to loopback.
