# Landing CI tests

Run these commands from `landing/` with Node 22 and pnpm 9.0.0 (the root
manifest pins pnpm).

```sh
pnpm install --frozen-lockfile
pnpm run lint
pnpm exec tsc --noEmit --incremental false
node --test tests/resource-builder.test.cjs tests/scaffold-builder.test.cjs
node tests/run-published-cli-parity.cjs
```

The fast suite skips published CLI parity when no fixtures are supplied. The
dedicated parity command downloads the approved npm version, verifies both
hashes, installs it with lifecycle scripts disabled, and runs all 42 dry runs
without a database or global StackForge install. It removes the temporary
fixtures on exit. To run the test directly with existing fixtures, set
`STACKFORGE_REQUIRE_PUBLISHED_PARITY=1` along with
`STACKFORGE_V170_INSTALL` and `STACKFORGE_V170_TARBALL`. Strict mode fails if
either fixture is missing. The fixture variable names are retained for
compatibility with existing local test commands.

To update the parity fixture, verify the published version and tarball against
the approved release record, then update the version, SHA-256 and npm SHA-512
integrity together in `published-cli-fixture.json`. Rerun all 42 cases and
investigate differences before accepting the new fixture.

The browser smoke starts the production build on loopback. It blocks all
outbound browser requests and inspects the local analytics queue. CI installs
pinned Playwright and Chromium outside the application. A cold run downloads
Chromium, roughly 150–200 MB, plus supporting browser assets. Linux may need
system libraries through Playwright's `--with-deps` option. Keep the Playwright
version in sync with the workflow when updating browser tooling.

```sh
NEXT_PUBLIC_GA_ID=G-STACKFORGETEST NEXT_TELEMETRY_DISABLED=1 pnpm run build
browser_tools=$(mktemp -d)
npm install --prefix "$browser_tools" --ignore-scripts --no-audit --no-fund playwright@1.65.2
"$browser_tools/node_modules/.bin/playwright" install chromium
NODE_PATH="$browser_tools/node_modules" node --test tests/landing-browser.cjs
```

Set `STACKFORGE_BROWSER_CHANNEL=chrome` to use an existing Chrome installation,
or `STACKFORGE_TEST_PORT` to override the default port 4383.
