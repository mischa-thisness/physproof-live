# Third-party software and fonts

The code of this repository is under the [MIT licence](LICENSE). It also ships the work of others, under their own licences. The licence texts are in [`public/licenses/`](public/licenses/), and the site serves the same files under `/licenses/`.

| Work | Where it is here | Changed? | Licence |
| :--- | :--- | :--- | :--- |
| [`nanoda_lib` 0.4.33](https://github.com/ammkrn/nanoda_lib), revision `7aa17cf6`, by ammkrn | Compiled into `public/kernel.wasm` | No. `crates/physproof-kernel` adds a wrapper | [Apache-2.0](public/licenses/Apache-2.0-nanoda_lib.txt) |
| Rust crates that `nanoda_lib` and the wrapper need: `equivalent`, `hashbrown`, `indexmap`, `itoa`, `memchr`, `num-bigint`, `num-integer`, `num-traits`, `rustc-hash`, `semver`, `serde`, `serde_core`, `serde_json`, `zmij` | Compiled into `public/kernel.wasm` | No | [MIT](public/licenses/MIT-rust-crates.txt) (most also offer Apache-2.0) |
| Rust's standard library | Compiled into `public/kernel.wasm`. The other cores use only parts of it | No | [MIT or Apache-2.0](https://github.com/rust-lang/rust/blob/main/COPYRIGHT) |
| [Google Sans Code](https://github.com/googlefonts/googlesans-code) v22 | `public/fonts/google-sans-code-latin.woff2` | Reduced to Latin characters | [SIL OFL 1.1](public/licenses/OFL-1.1-google-sans-code.txt) |
| [JuliaMono](https://github.com/cormullion/juliamono) v0.63.2, by cormullion | `public/fonts/juliamono-lean-bmp.woff2`, `public/fonts/juliamono-lean-smp.woff2` | Reduced to the characters that Lean code uses | [SIL OFL 1.1](public/licenses/OFL-1.1-juliamono.txt) |

`public/soc.wasm` and `public/noetheron.wasm` come from [`physproof-system`](https://github.com/mischa-thisness/physproof-system) (MIT). The Lean sources, proof files and data that the site shows come from [`PhysProof`](https://github.com/mischa-thisness/PhysProof), which lists its own third-party code in its [NOTICE.md](https://github.com/mischa-thisness/PhysProof/blob/main/NOTICE.md).
