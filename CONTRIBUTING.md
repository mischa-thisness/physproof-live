# Contributing

The most useful contribution is to break a claim: see [Refute me](https://github.com/mischa-thisness/PhysProof/blob/main/docs/REFUTE.md).

For a change to this repository:

1. **Read the invariants.** [AGENTS.md](AGENTS.md) lists them, and they hold for people and for AI agents: one URL, no frontend framework, no inline scripts, and feeds that never lose an entry.
2. **Run the gate.** `npm ci`, then `npm run verify`. It builds the Wasm cores, checks the types, runs the tests and scans for personal data.
3. **Keep the documents true.** After a change to a figure or a shared text, run `npm run sync:copy`, and then `npm run check:docs`. Strong words about hardware need a row in [docs/CLAIMS.md](docs/CLAIMS.md). Texts between `shared:` marks are edited in [docs/shared/](docs/shared/).
4. **Say where code comes from.** Third-party code, crates and fonts get an entry in [NOTICE.md](NOTICE.md) and a licence text in `public/licenses/`.
5. **Name the authors.** If an AI model wrote part of the change, say so in the commit, for example with a `Co-Authored-By` line.

A merge does not put anything online. The maintainer deploys, or Claude or Gemini within the standing permission in [AGENTS.md](AGENTS.md).

The code is under the [MIT licence](LICENSE). By contributing, you agree to that for your work.
