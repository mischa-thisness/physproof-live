# Security

## What to report privately

- A way to write to the site, its storage or its live feeds without a key
- A way to make the browser's proof checker report a proof that it did not check
- A file outside the public allowlist that the `/?src=` source reader hands out
- A script that runs in a visitor's browser from content that someone else wrote
- A leaked secret or personal detail

Test on your own copy (`npm run dev`). Please do not load-test the public site or write to its feeds.

Use **Report a vulnerability** on the [Security tab](https://github.com/mischa-thisness/physproof-live/security). If that button is not there, open an issue that says only that you have a private report, without the details.

A bug in Lean itself or in `nanoda_lib` should also go to its own maintainers: [Lean 4](https://github.com/leanprover/lean4/security), [`nanoda_lib`](https://github.com/ammkrn/nanoda_lib).

## What to report in the open

A claim that is wrong or overstated is not a secret. Please use the [refutation page](https://github.com/mischa-thisness/PhysProof/blob/main/docs/REFUTE.md).

## Which version

Only the version that the site serves and the newest commit on `main` are maintained. Name the commit or the version number that you tested.
