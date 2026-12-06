# Releasing `@boatdev/convex`

Publish from a maintainer's computer, never from an agent or CI. `package.json` already holds the version to publish.

```sh
git checkout main && git pull --ff-only
npm ci
npm test
# Real sandboxes on your boat account (about 2 minutes, all deleted at the end).
# Put BOAT_API_KEY=boat_... in .env. Use a key with network.write (see README, "Network policy").
CONVEX_AGENT_MODE=anonymous npx convex dev &       # keep it running; first run asks nothing
npx convex env set BOAT_API_KEY boat_...           # first time only
npm run build:codegen && npm run e2e               # must end with "E2E PASSED"
npm pack --dry-run
npm publish --access public
git tag v$(node -p "require('./package.json').version") && git push --tags
```

The Convex directory lists the package at https://www.convex.dev/components/boatdev/convex. Check that page after the
publish.
