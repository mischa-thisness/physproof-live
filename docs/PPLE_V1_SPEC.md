# Split `PPLE v1` Binary Wire Format & Ed25519 Attestation Contract

Ratified by Executive Council Decision `CNL-20261208-15A8` (Gate 0 `P0-C`).

## 1. Design Principles
- **Split Load Architecture:** Rolling index `engine.bin` (`kind = 0`) carries episode summaries, SHA-256 hash-chain links, and MAP-Elites cells without per-step search nodes. Detailed search-tree nodes live in lazy epoch shards `engine-nodes-<epoch>.bin` (`kind = 1`), keeping 10,000-episode initial loads `-70.7%` smaller (`2.19 MiB` raw / `645.8 KiB` br-11) and keeping `GET /` cold boot strictly `+0 B` (`< 20 ms`).
- **Two-Stage Air-Gapped Attestation:** No signing key ever touches Colab VMs or Lean-elaborating jobs. Every `PPLE v1` artifact is signed exclusively in a protected post-merge GitHub Actions Environment (`engine-attest`, strictly zero Lean elaboration) using Ed25519 and verified on ingest (`PUT /`) by `edge.wasm` (`validate_pple`) + native `workerd` WebCrypto `crypto.subtle.verify('Ed25519', ...)`.
- **Byte Order:** Strictly little-endian throughout. Every file ends with a 4-byte IEEE 802.3 CRC32 trailer computed over `[0 .. len - 4]`.

## 2. Rolling Index (`engine.bin`, `kind = 0`)

### Header (`64` bytes)
| Offset | Size | Type | Field | Constraints |
| :---: | :---: | :--- | :--- | :--- |
| `0` | `4` | `[u8; 4]` | `magic` | `"PPLE"` (`0x50 0x50 0x4C 0x45`) |
| `4` | `2` | `u16` | `version` | `1` |
| `6` | `2` | `u16` | `kind` | `0` (rolling index) |
| `8` | `4` | `u32` | `episode_count` | `<= 500_000` |
| `12` | `4` | `u32` | `cell_count` | `<= 250_000` |
| `16` | `4` | `u32` | `episodes_off` | `>= 64`, 8-byte aligned |
| `20` | `4` | `u32` | `cells_off` | `>= episodes_off + episode_count * 96`, 8-byte aligned |
| `24` | `4` | `u32` | `str_off` | `>= cells_off + cell_count * 32` |
| `28` | `4` | `u32` | `str_len` | `str_off + str_len + 4 == file_len` |
| `32` | `32` | `[u8; 32]` | `chain_tip_sha256` | Raw SHA-256 hash-chain tip over all episodes |

### Episode Record (`96` bytes each)
| Offset | Size | Type | Field |
| :---: | :---: | :--- | :--- |
| `0` | `8` | `u64` | `episode_id` |
| `8` | `8` | `u64` | `timestamp_ms` |
| `16` | `4` | `u32` | `epoch_id` |
| `20` | `4` | `u32` | `target_str_off` (UTF-8 pool offset) |
| `24` | `2` | `u16` | `target_str_len` (`off + len <= str_len`) |
| `26` | `2` | `u16` | `flags` (`bit0=verified_pass`, `bit1=nanoda_ok`, `bit2=hygiene_ok`, `bits4..7=layer`) |
| `28` | `4` | `f32` | `cu_consumed` |
| `32` | `32` | `[u8; 32]` | `commit_or_pin_sha256` |
| `64` | `32` | `[u8; 32]` | `prev_episode_sha256` |

### MAP-Elites Cell Record (`32` bytes each)
| Offset | Size | Type | Field |
| :---: | :---: | :--- | :--- |
| `0` | `4` | `u32` | `cell_id` |
| `4` | `4` | `u32` | `best_episode_idx` (`< episode_count`) |
| `8` | `4` | `f32` | `fitness_score` |
| `12` | `4` | `f32` | `novelty_score` |
| `16` | `4` | `u32` | `label_str_off` (UTF-8 pool offset) |
| `20` | `2` | `u16` | `label_str_len` (`off + len <= str_len`) |
| `22` | `2` | `u16` | `layer_mask` |
| `24` | `8` | `u64` | `updated_ms` |

### String Pool & Trailer
- `[str_off .. str_off + str_len]`: Validated UTF-8 byte pool.
- `[file_len - 4 .. file_len]`: `u32` IEEE 802.3 CRC32 over `[0 .. file_len - 4]`.

## 3. Lazy Epoch Node Shard (`engine-nodes-<epoch>.bin`, `kind = 1`)

### Header (`64` bytes)
- `0..4`: `"PPLE"`, `4..6`: `u16(1)`, `6..8`: `u16(1)`
- `8..12`: `u32 node_count` (`<= 1_000_000`), `12..16`: `u32 epoch_id`
- `16..20`: `u32 nodes_off` (`>= 64`, 8-byte aligned)
- `20..24`: `u32 str_off` (`>= nodes_off + node_count * 48`)
- `24..28`: `u32 str_len` (`str_off + str_len + 4 == file_len`)
- `28..32`: `u32 reserved` (`0`)
- `32..64`: `[u8; 32] shard_sha256`

### Node Record (`48` bytes each)
- `0..8`: `u64 episode_id`, `8..12`: `u32 node_id`, `12..16`: `u32 parent_node_id` (`0xFFFFFFFF` = root)
- `16..20`: `u32 summary_str_off`, `20..22`: `u16 summary_str_len`, `22..24`: `u16 status_flags`
- `24..28`: `f32 score`, `28..32`: `u32 elapsed_ms`, `32..48`: `[u8; 16] digest_prefix`

## 4. `edge.wasm` `validate_pple` Return Codes
`0` valid · `1` too small (`< 68 B`) · `2` bad magic · `3` unsupported version/kind/reserved · `4` primary table misaligned/OOB · `5` cells table misaligned/OOB · `6` string pool/trailer mismatch · `7` record ref/string OOB · `8` CRC32 mismatch · `9` invalid UTF-8 string pool.
