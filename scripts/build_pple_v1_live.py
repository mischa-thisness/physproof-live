#!/usr/bin/env python3
"""Pure-stdlib Split PPLE v1 Live Discovery Corpus Builder.

Generates deterministic, zero-PII, CNL-20261208-2E61 compliant split PPLE v1
fixtures matching `docs/PPLE_V1_SPEC.md` and `crates/physproof-edge/src/lib.rs`:
  - `fixtures/engine.bin`         (kind=0, 31 unique episodes across Epochs 1–3, 18 MAP-Elites cells)
  - `fixtures/engine-nodes-1.bin` (kind=1, epoch_id=1, 10 Wave-2 search-tree DAG nodes)
  - `fixtures/engine-nodes-2.bin` (kind=1, epoch_id=2, 22 Epoch-2 Phase-1 & Phase-2 DAG nodes)
  - `fixtures/engine-nodes-3.bin` (kind=1, epoch_id=3, 16 Epoch-3 Autophysis/Noetheron + Expedition #2 + PhysProof-Bench DAG nodes)

Epistemic Trust-Tier Discipline (CNL-20261208-2E61):
  - Class A (pure-kernel / Lean 4 + nanoda_lib 0.4.33): `flags = 0x07 | (layer << 4)`
  - Class C (off-kernel empirical / fuzz / L* / Wave-2): `flags = 0x05 | (layer << 4)`
    (bit 1 `nanoda_ok` cleared) AND explicit `class_c_empirical_unverified_by_kernel`
    or `Wave2` marker in the target identifier so `classifyTrustTier` ALWAYS fails
    closed to amber `CLASS C EMPIRICAL · UNVERIFIED BY KERNEL`.
"""
from __future__ import annotations

import hashlib
import json
import struct
import sys
import zlib
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FIXTURES_DIR = ROOT / "fixtures"

FLAG_CLASS_A = 0x0007  # verified_pass | nanoda_ok | hygiene_ok
FLAG_CLASS_C = 0x0005  # verified_pass | hygiene_ok (nanoda_ok CLEARED)


def make_flags(base_flags: int, layer: int) -> int:
    if not (0 <= layer <= 15):
        raise ValueError(f"layer out of range 0..15: {layer}")
    return (base_flags & 0x000F) | ((layer & 0x000F) << 4)


def pin_sha256(seed: str) -> bytes:
    return hashlib.sha256(seed.encode("utf-8")).digest()


@dataclass(frozen=True)
class PpleEpisode:
    episode_id: int
    timestamp_ms: int
    epoch_id: int
    target: str
    flags: int
    cu_consumed: float
    commit_or_pin_sha256: bytes


@dataclass(frozen=True)
class PpleCell:
    cell_id: int
    best_episode_idx: int
    fitness_score: float
    novelty_score: float
    label: str
    layer_mask: int
    updated_ms: int


@dataclass(frozen=True)
class PpleNode:
    episode_id: int
    node_id: int
    parent_node_id: int
    status_flags: int
    score: float
    elapsed_ms: int
    summary: str
    digest_prefix: bytes


def encode_pple_v1_index(
    episodes: list[PpleEpisode],
    cells: list[PpleCell],
) -> tuple[bytes, str]:
    """Encode a split PPLE v1 rolling index (`engine.bin`, kind=0)."""
    pool = bytearray()

    def intern(s: str) -> tuple[int, int]:
        b = s.encode("utf-8")
        if len(b) > 0xFFFF:
            raise ValueError(f"PPLE string exceeds u16 length: {len(b)}")
        off = len(pool)
        pool.extend(b)
        return off, len(b)

    ep_strs = [intern(ep.target) for ep in episodes]
    cell_strs = [intern(c.label) for c in cells]

    ep_off = 64
    cells_off = ep_off + len(episodes) * 96
    str_off = cells_off + len(cells) * 32
    str_len = len(pool)

    ep_blob = bytearray()
    chain = b"\x00" * 32
    for ep, (t_off, t_len) in zip(episodes, ep_strs):
        if len(ep.commit_or_pin_sha256) != 32:
            raise ValueError("commit_or_pin_sha256 must be 32 bytes")
        ep_blob.extend(
            struct.pack(
                "<QQIIHHf32s32s",
                ep.episode_id,
                ep.timestamp_ms,
                ep.epoch_id,
                t_off,
                t_len,
                ep.flags,
                float(ep.cu_consumed),
                ep.commit_or_pin_sha256,
                chain,
            )
        )
        chain = hashlib.sha256(chain + ep.commit_or_pin_sha256).digest()

    cell_blob = bytearray()
    for cell, (l_off, l_len) in zip(cells, cell_strs):
        if not episodes or not (0 <= cell.best_episode_idx < len(episodes)):
            raise ValueError(f"cell {cell.cell_id} best_episode_idx out of range")
        cell_blob.extend(
            struct.pack(
                "<IIffIHHQ",
                cell.cell_id,
                cell.best_episode_idx,
                float(cell.fitness_score),
                float(cell.novelty_score),
                l_off,
                l_len,
                cell.layer_mask,
                cell.updated_ms,
            )
        )

    header = struct.pack(
        "<4sHHIIIIII32s",
        b"PPLE",
        1,
        0,
        len(episodes),
        len(cells),
        ep_off,
        cells_off,
        str_off,
        str_len,
        chain,
    )
    assert len(header) == 64

    body = bytes(header) + bytes(ep_blob) + bytes(cell_blob) + bytes(pool)
    crc = zlib.crc32(body) & 0xFFFFFFFF
    return body + struct.pack("<I", crc), chain.hex()


def encode_pple_v1_shard(
    epoch_id: int,
    nodes: list[PpleNode],
    shard_sha256_override: bytes | None = None,
) -> tuple[bytes, str]:
    """Encode a split PPLE v1 lazy epoch node shard (`engine-nodes-<epoch>.bin`, kind=1)."""
    pool = bytearray()

    def intern(s: str) -> tuple[int, int]:
        b = s.encode("utf-8")
        if len(b) > 0xFFFF:
            raise ValueError(f"PPLE shard string exceeds u16 length: {len(b)}")
        off = len(pool)
        pool.extend(b)
        return off, len(b)

    node_strs = [intern(nd.summary) for nd in nodes]

    nodes_off = 64
    str_off = nodes_off + len(nodes) * 48
    str_len = len(pool)

    nodes_blob = bytearray()
    for nd, (s_off, s_len) in zip(nodes, node_strs):
        if len(nd.digest_prefix) != 16:
            raise ValueError("digest_prefix must be 16 bytes")
        nodes_blob.extend(
            struct.pack(
                "<QIIIHHfI16s",
                nd.episode_id,
                nd.node_id,
                nd.parent_node_id,
                s_off,
                s_len,
                nd.status_flags,
                float(nd.score),
                nd.elapsed_ms,
                nd.digest_prefix,
            )
        )

    shard_sha = (
        shard_sha256_override
        if shard_sha256_override is not None
        else hashlib.sha256(bytes(nodes_blob) + bytes(pool)).digest()
    )
    if len(shard_sha) != 32:
        raise ValueError("shard_sha256 must be 32 bytes")

    header = struct.pack(
        "<4sHHIIIIII32s",
        b"PPLE",
        1,
        1,
        len(nodes),
        epoch_id,
        nodes_off,
        str_off,
        str_len,
        0,  # reserved = 0
        shard_sha,
    )
    assert len(header) == 64

    body = bytes(header) + bytes(nodes_blob) + bytes(pool)
    crc = zlib.crc32(body) & 0xFFFFFFFF
    return body + struct.pack("<I", crc), shard_sha.hex()


def build_episodes() -> list[PpleEpisode]:
    """Return 31 unique discovery episodes across Epochs 1, 2 & 3 (zero duplicate episode IDs)."""
    # Preserved 6 Wave-2 episodes from Epoch 1 (identical hashes & timestamps)
    epoch1 = [
        PpleEpisode(
            episode_id=1,
            timestamp_ms=1797215995000,
            epoch_id=1,
            target="PhysProof.TheoryCerts.Mvw2Pilot.Cert",
            flags=make_flags(FLAG_CLASS_A, 6),
            cu_consumed=0.0,
            commit_or_pin_sha256=bytes.fromhex(
                "5368f45c954951bd4c33b4ea415e83dcc636a8d5c7e74b5a8e1e0398fe5f38ae"
            ),
        ),
        PpleEpisode(
            episode_id=2,
            timestamp_ms=1797215996000,
            epoch_id=1,
            target="Wave2.UvSweep.u1_lmu_ltau",
            flags=make_flags(FLAG_CLASS_C, 6),
            cu_consumed=0.0,
            commit_or_pin_sha256=bytes.fromhex(
                "e41995c7aeda0d53722f2a83a142759c58e429879d49b296d5c8e8ed8160a03d"
            ),
        ),
        PpleEpisode(
            episode_id=3,
            timestamp_ms=1797215996800,
            epoch_id=1,
            target="Wave2.UvSweep.u1_b_minus_l",
            flags=make_flags(FLAG_CLASS_C, 6),
            cu_consumed=0.0,
            commit_or_pin_sha256=bytes.fromhex(
                "81e271860527537675e73e724bdaa3ecb799f10a9297de0ac69b9ea84402b6a0"
            ),
        ),
        PpleEpisode(
            episode_id=4,
            timestamp_ms=1797215997600,
            epoch_id=1,
            target="Wave2.UvSweep.scalar_lq_s3",
            flags=make_flags(FLAG_CLASS_C, 6),
            cu_consumed=0.0,
            commit_or_pin_sha256=bytes.fromhex(
                "c769a7b103823628bd894c6cfdaa650da6c41d7e80c128d729cf70fdcdab1637"
            ),
        ),
        PpleEpisode(
            episode_id=5,
            timestamp_ms=1797215998400,
            epoch_id=1,
            target="Wave2.UvSweep.vector_lq_u1",
            flags=make_flags(FLAG_CLASS_C, 6),
            cu_consumed=0.0,
            commit_or_pin_sha256=bytes.fromhex(
                "6cfbb089cc31c05a431a84665d8239d7ffa67bc653c51d8f0f5aeabd5ec51c62"
            ),
        ),
        PpleEpisode(
            episode_id=6,
            timestamp_ms=1797216000000,
            epoch_id=1,
            target="PhysProof.TheoryCerts.UvZPrimeLeptoquark.Cert",
            flags=make_flags(FLAG_CLASS_A, 6),
            cu_consumed=0.0,
            commit_or_pin_sha256=bytes.fromhex(
                "e9636301b87c464cda6d5a8b9dd138c5ba6dc4887c2b20bf823be27d0b31e347"
            ),
        ),
    ]

    # 9 Real Epoch-2 Discovery Episodes across physproof-system, verified-metal, PhysProof & physproof-forge
    epoch2 = [
        PpleEpisode(
            episode_id=7,
            timestamp_ms=1797530400000,
            epoch_id=2,
            target="PhysProofSoC.Lrat0",
            flags=make_flags(FLAG_CLASS_A, 0),
            cu_consumed=0.0,
            commit_or_pin_sha256=pin_sha256(
                "physproof-system:c1c95f62079a3c468522dd84a5992a02efa293dc:PhysProofSoC.Lrat0:proof103"
            ),
        ),
        PpleEpisode(
            episode_id=8,
            timestamp_ms=1797531000000,
            epoch_id=2,
            target="VerifiedMetal.Stage0.Rv64VcgLrat",
            flags=make_flags(FLAG_CLASS_A, 0),
            cu_consumed=0.0,
            commit_or_pin_sha256=pin_sha256(
                "verified-metal:5d88aa3e444988f7be0d33e2042e164db0392f7c:rv64_stage0_vcg_lrat:270B"
            ),
        ),
        PpleEpisode(
            episode_id=9,
            timestamp_ms=1797531600000,
            epoch_id=2,
            target="VerifiedMetal.Stage0.AArch64El2Vcg",
            flags=make_flags(FLAG_CLASS_A, 0),
            cu_consumed=0.0,
            commit_or_pin_sha256=pin_sha256(
                "verified-metal:5d88aa3e444988f7be0d33e2042e164db0392f7c:aarch64_el2_stage0_vcg:278B"
            ),
        ),
        PpleEpisode(
            episode_id=10,
            timestamp_ms=1797532200000,
            epoch_id=2,
            target="PhysProof.Targets.TheoryCerts.LandauerRawTrajectoryCert",
            flags=make_flags(FLAG_CLASS_A, 6),
            cu_consumed=0.0,
            commit_or_pin_sha256=pin_sha256(
                "PhysProof:02de348a96002d459281436ed05741bedd61d484:LandauerRawTrajectoryCert:e4"
            ),
        ),
        PpleEpisode(
            episode_id=11,
            timestamp_ms=1797532800000,
            epoch_id=2,
            target="PhysProof.Targets.TheoryCerts.AlphaRecoilTabletopCert",
            flags=make_flags(FLAG_CLASS_A, 6),
            cu_consumed=0.0,
            commit_or_pin_sha256=pin_sha256(
                "PhysProof:02de348a96002d459281436ed05741bedd61d484:AlphaRecoilTabletopCert:e4"
            ),
        ),
        PpleEpisode(
            episode_id=12,
            timestamp_ms=1797533400000,
            epoch_id=2,
            target="PhysProofForge.CartPole4D.Aff4Pcbm242",
            flags=make_flags(FLAG_CLASS_A, 5),
            cu_consumed=0.28,
            commit_or_pin_sha256=bytes.fromhex(
                "9daaef7f519c263fc6c2c8e3a47ea8b7d05a4d604c7ac19ed032533b9a690b8e"
            ),
        ),
        PpleEpisode(
            episode_id=13,
            timestamp_ms=1797534000000,
            epoch_id=2,
            target="VerifiedMetal.MetalSmt.U3Fuzz10k:class_c_empirical_unverified_by_kernel",
            flags=make_flags(FLAG_CLASS_C, 0),
            cu_consumed=0.42,
            commit_or_pin_sha256=pin_sha256(
                "verified-metal:5d88aa3e444988f7be0d33e2042e164db0392f7c:metal_smt_u3_fuzz_10k"
            ),
        ),
        PpleEpisode(
            episode_id=14,
            timestamp_ms=1797534600000,
            epoch_id=2,
            target="VerifiedMetal.Trace2FSM.ActiveLStar30k:class_c_empirical_unverified_by_kernel",
            flags=make_flags(FLAG_CLASS_C, 0),
            cu_consumed=0.18,
            commit_or_pin_sha256=pin_sha256(
                "verified-metal:5d88aa3e444988f7be0d33e2042e164db0392f7c:trace2fsm_lstar_30k"
            ),
        ),
        PpleEpisode(
            episode_id=15,
            timestamp_ms=1797535200000,
            epoch_id=2,
            target="PhysProofForge.Wave2.BlackJaxIpmBoed",
            flags=make_flags(FLAG_CLASS_C, 6),
            cu_consumed=0.02,
            commit_or_pin_sha256=pin_sha256(
                "physproof-forge:99ec6c0e564782939c87d5a093b0a1e69f2b3485:wave2_blackjax_ipm_boed_fp64"
            ),
        ),
        # 6 Phase-2 Epoch-2 Discovery Episodes (Quadrotor6D / Symplectic4D / Lindblad2Q4D / TV #109 / x86-64 VMX / smelli+CLASS)
        PpleEpisode(
            episode_id=16,
            timestamp_ms=1797618000000,
            epoch_id=2,
            target="PhysProof.NeuralControl.Quadrotor6DCert",
            flags=make_flags(FLAG_CLASS_A, 5),
            cu_consumed=0.89,
            commit_or_pin_sha256=bytes.fromhex(
                "409c471555fed777ef58b280d55be7561edfeef6ccb8e7a2a45fa4a2270f6b57"
            ),
        ),
        PpleEpisode(
            episode_id=17,
            timestamp_ms=1797618600000,
            epoch_id=2,
            target="PhysProof.NeuralControl.Symplectic4DCert",
            flags=make_flags(FLAG_CLASS_A, 5),
            cu_consumed=0.10,
            commit_or_pin_sha256=bytes.fromhex(
                "fba7967aea50a64c0a0e3d0dbcfed44b96c0566a7ee0511900dcb2137e1f62bf"
            ),
        ),
        PpleEpisode(
            episode_id=18,
            timestamp_ms=1797619200000,
            epoch_id=2,
            target="PhysProof.NeuralControl.Lindblad2Q4DCert",
            flags=make_flags(FLAG_CLASS_A, 5),
            cu_consumed=0.14,
            commit_or_pin_sha256=bytes.fromhex(
                "3607b98fbb0ce5b983edd880bc608754d81673cdbc8951c1e9f96bdfe8069568"
            ),
        ),
        PpleEpisode(
            episode_id=19,
            timestamp_ms=1797619800000,
            epoch_id=2,
            target="PhysProofOS.Stage0LratValidation",
            flags=make_flags(FLAG_CLASS_A, 1),
            cu_consumed=0.0,
            commit_or_pin_sha256=pin_sha256(
                "physproof-system:e687e89e43660ac355836434780189e4704f03b9:PhysProofOS.Stage0LratValidation:proof109"
            ),
        ),
        PpleEpisode(
            episode_id=20,
            timestamp_ms=1797620400000,
            epoch_id=2,
            target="VerifiedMetal.Stage0.X86_64VmxVcg",
            flags=make_flags(FLAG_CLASS_A, 0),
            cu_consumed=0.35,
            commit_or_pin_sha256=pin_sha256(
                "verified-metal:3300a1f33ef444bb89570bda97fcc217f5223a02:x86_64_vmx_vcg:100k_qfabv_1m_cdcl_lrat"
            ),
        ),
        PpleEpisode(
            episode_id=21,
            timestamp_ms=1797621000000,
            epoch_id=2,
            target="PhysProofForge.Wave2.Smelli568Class345:class_c_empirical_unverified_by_kernel",
            flags=make_flags(FLAG_CLASS_C, 6),
            cu_consumed=0.065,
            commit_or_pin_sha256=pin_sha256(
                "physproof-forge:7154c64e17f3f82573a8fef2cfc75378fc28a2e4:wave2_smelli568_class345_fp64"
            ),
        ),
    ]

    # 10 Real Epoch-3 Discovery Episodes (7 CNL-20261220-3702 Autophysis/Noetheron + 3 Expedition #2 / v0.19.26 / Bench Waves 1-2)
    epoch3 = [
        PpleEpisode(
            episode_id=22,
            timestamp_ms=1797769200000,
            epoch_id=3,
            target="PhysProof.Validation.RawData.E4DischargeCore.rb_cs_alpha_549sigma_oed_class_a",
            flags=make_flags(FLAG_CLASS_A, 6),
            cu_consumed=0.12,
            commit_or_pin_sha256=bytes.fromhex(
                "b431d7bf0f36562abc30247f93d024cb1a53536c116fd96a59e00d2ef6de7a6d"
            ),
        ),
        PpleEpisode(
            episode_id=23,
            timestamp_ms=1797769201000,
            epoch_id=3,
            target="PhysProof.Validation.RawData.E4DischargeCore.tau_n_bottle_beam_446sigma_oed_class_a",
            flags=make_flags(FLAG_CLASS_A, 6),
            cu_consumed=0.12,
            commit_or_pin_sha256=bytes.fromhex(
                "93e963977f0f9a9505ea861e92b7bc03867689d4365186ed09d8a3a79cd8ae68"
            ),
        ),
        PpleEpisode(
            episode_id=24,
            timestamp_ms=1797769202000,
            epoch_id=3,
            target="PhysProof.Validation.RawData.E4DischargeCore.lo_hvp_390sigma_oed_class_a",
            flags=make_flags(FLAG_CLASS_A, 6),
            cu_consumed=0.12,
            commit_or_pin_sha256=bytes.fromhex(
                "6c6d8fa27136c608c97a22dbf7c318949afb1a46a1060382fca814fa6b5d9f7e"
            ),
        ),
        PpleEpisode(
            episode_id=25,
            timestamp_ms=1797769203000,
            epoch_id=3,
            target="Autophysis.Wave1C.WP25_MuonG2_060sigma_NullControl:class_c_empirical_unverified_by_kernel",
            flags=make_flags(FLAG_CLASS_C, 6),
            cu_consumed=0.05,
            commit_or_pin_sha256=bytes.fromhex(
                "0f0bfe22a15d4c37742d9c9c81ac331870cae044c210aa85b593c0920f56d447"
            ),
        ),
        PpleEpisode(
            episode_id=26,
            timestamp_ms=1797769204000,
            epoch_id=3,
            target="PhysProofSystem.Noetheron.CoreBdagExtEdag_2052LOC_RV64GC_QEMU_44ms",
            flags=make_flags(FLAG_CLASS_A, 6),
            cu_consumed=0.24,
            commit_or_pin_sha256=bytes.fromhex(
                "4cd7ce8ead8b304ee7e41cc00356b65cb83bbe648f71433138f73cdd4de97c9c"
            ),
        ),
        PpleEpisode(
            episode_id=27,
            timestamp_ms=1797769205000,
            epoch_id=3,
            target="PhysProofForge.CoAnchors.mm0c_CakeML_Ethos_Carcara_ZeroBvDecide",
            flags=make_flags(FLAG_CLASS_A, 6),
            cu_consumed=0.14,
            commit_or_pin_sha256=bytes.fromhex(
                "407b57783f28ff488243a89b9c8b5a35f6a7f7eefac491b2962fe83b2408656c"
            ),
        ),
        PpleEpisode(
            episode_id=28,
            timestamp_ms=1797769206000,
            epoch_id=3,
            target="PhysProofLive.TripleCheckerArena_116of116_NoetheronWasm_8KiB",
            flags=make_flags(FLAG_CLASS_A, 6),
            cu_consumed=0.10,
            commit_or_pin_sha256=bytes.fromhex(
                "7237c60df41950a192148ef8dad5d5b9764c1d16db4451a2e40ef8ebceae2dec"
            ),
        ),
        PpleEpisode(
            episode_id=29,
            timestamp_ms=1798011600000,
            epoch_id=3,
            target="PhysProof.Physics.Quantum.Contextuality.FarkasMagicCert",
            flags=make_flags(FLAG_CLASS_A, 6),
            cu_consumed=0.04,
            commit_or_pin_sha256=pin_sha256(
                "PhysProof:82493489:FarkasMagicCert:physproof-forge:b8390a0:dual_wasm_cic0"
            ),
        ),
        PpleEpisode(
            episode_id=30,
            timestamp_ms=1798014400000,
            epoch_id=3,
            target="PhysProofLive.KernelWasm.ProvesTargetBuiltinAudit_127of127",
            flags=make_flags(FLAG_CLASS_A, 7),
            cu_consumed=0.0,
            commit_or_pin_sha256=pin_sha256(
                "physproof-live:7151e0f29af4742a5365cd0e28e1fbad9b463241:kernel_wasm_proves_target_127"
            ),
        ),
        PpleEpisode(
            episode_id=31,
            timestamp_ms=1798017200000,
            epoch_id=3,
            target="PhysProofForge.PhysProofBench.Wave1Wave2Arena_20Targets_230Mutants:class_c_empirical_unverified_by_kernel",
            flags=make_flags(FLAG_CLASS_C, 6),
            cu_consumed=0.21,
            commit_or_pin_sha256=pin_sha256(
                "physproof-forge:1c20ecb:physproof-live:5fa0c83:bench_wave1_wave2_20targets_10traps"
            ),
        ),
    ]
    return epoch1 + epoch2 + epoch3


def build_cells() -> list[PpleCell]:
    """Return 18 unique MAP-Elites archive cells (6 Epoch-1 + 6 Epoch-2 + 6 Epoch-3 elites)."""
    return [
        # Preserved 6 Wave-2 archive cells (Epoch 1)
        PpleCell(0, 0, -0.1132, 0.500, "wave2-mvw2-pilot", 0x0040, 1797215995000),
        PpleCell(1, 1, 2.8016, 0.600, "uv-u1_lmu_ltau", 0x0040, 1797215996000),
        PpleCell(2, 2, -0.0063, 0.700, "uv-u1_b_minus_l", 0x0040, 1797215996800),
        PpleCell(3, 3, 0.4416, 0.800, "uv-scalar_lq_s3", 0x0040, 1797215997600),
        PpleCell(4, 4, 0.4168, 0.900, "uv-vector_lq_u1", 0x0040, 1797215998400),
        PpleCell(5, 5, 2.8016, 1.000, "wave2-uvzprimeleptoquark", 0x0040, 1797216000000),
        # 4 Epoch-2 Phase-1 cross-layer elites (L0 Silicon/Metal, L5 Control, L6 E4/BOED)
        PpleCell(6, 6, 1.0000, 0.980, "l0-cic0-lrat0-proof103", 0x0001, 1797530400000),
        PpleCell(7, 8, 1.0000, 0.950, "l0-dual-isa-stage0-vcg", 0x0001, 1797531600000),
        PpleCell(8, 11, 0.9688, 0.920, "l5-cartpole4d-aff4-pcbm242", 0x0021, 1797533400000),
        PpleCell(9, 14, 2.5772, 0.940, "l6-wave2-fp64-ipm-boed", 0x0040, 1797535200000),
        # 2 Epoch-2 Phase-2 cross-layer elites (L5+L0 6D/Symp/2Q Neural Control, L0+L1 3-ISA VMX + TV #109)
        PpleCell(10, 15, 0.9688, 0.990, "l5-phase2-6d-symp-2q-pcbm", 0x0021, 1797618600000),
        PpleCell(11, 19, 1.0000, 0.995, "l0-l1-3isa-vmx-tv109", 0x0003, 1797620400000),
        # 6 Epoch-3 elites (Autophysis OED, Noetheron Path C-Zero, Quantum Magic CIC_0, Bench Wave 1-2)
        PpleCell(12, 21, 5.4880, 0.960, "autophysis-rb-cs-549s-classA", 0x0040, 1797769200000),
        PpleCell(13, 22, 4.4630, 0.920, "autophysis-tau-n-446s-classA", 0x0040, 1797769201000),
        PpleCell(14, 24, 0.5880, 0.780, "autophysis-wp25-g2-null-classC", 0x0040, 1797769203000),
        PpleCell(15, 25, 1.0000, 0.990, "noetheron-path-c-zero-4coanchors", 0x007f, 1797769204000),
        PpleCell(16, 28, 2.5556, 0.985, "l6-quantum-magic-farkas-cic0", 0x0041, 1798011600000),
        PpleCell(17, 30, 0.9782, 0.970, "l6-bench-w2-antigoodhart-classC", 0x00c0, 1798017200000),
    ]


def build_epoch1_nodes() -> list[PpleNode]:
    """Preserve the 10 real Wave-2 Epoch-1 DAG search-tree nodes."""
    return [
        PpleNode(
            1, 0, 0xFFFFFFFF, 0x0001, 0.0, 453,
            "root: wave2-uv-bsm-discovery-sweep sha=da3f649308d9",
            bytes.fromhex("5368f45c954951bd4c33b4ea415e83dc"),
        ),
        PpleNode(
            2, 1, 0, 0x0001, 2.8016, 1820,
            "uv:u1_lmu_ltau logB10=+2.802 dG=5.23 mdl=U1_LMU_LTAU",
            bytes.fromhex("9e1f7463a7ba239f1e1e371971c252b0"),
        ),
        PpleNode(
            3, 2, 0, 0x0001, -0.0063, 1410,
            "uv:u1_b_minus_l logB10=-0.006 dG=0.25 mdl=SM_NULL",
            bytes.fromhex("42961d76c7919ba67882b8c794368fce"),
        ),
        PpleNode(
            4, 3, 0, 0x0001, 0.4416, 1590,
            "uv:scalar_lq_s3 logB10=+0.442 dG=1.92 mdl=SM_NULL",
            bytes.fromhex("137abde044aebf470923943f8651cd24"),
        ),
        PpleNode(
            5, 4, 0, 0x0001, 0.4168, 1560,
            "uv:vector_lq_u1 logB10=+0.417 dG=1.89 mdl=SM_NULL",
            bytes.fromhex("327f950f8394ad8ba41a60f6a7f3e93b"),
        ),
        PpleNode(
            6, 5, 0, 0x0005, -648.0, 1,
            "neg:u1_bl_no_nur_anomalous",
            bytes.fromhex("8550c905f4d112827579de0e876b5034"),
        ),
        PpleNode(
            6, 6, 0, 0x0005, -4.0, 1,
            "neg:positivity_negative_coupling_cLL=-4",
            bytes.fromhex("2898c072904f5bfe42648a33f900a109"),
        ),
        PpleNode(
            6, 7, 0, 0x0005, -3.306, 1,
            "neg:light_lmu_ltau_wp20_refuted_gt_3sigma",
            bytes.fromhex("857ff9bb7f4819d7b9adcc6aec0134d7"),
        ),
        PpleNode(
            6, 8, 0, 0x0005, -34.2838, 1,
            "neg:light_dirac_nur_nnu_refuted_gt_3sigma",
            bytes.fromhex("e27a1535ad6c15c256a38d19ebab89fa"),
        ),
        PpleNode(
            6, 9, 1, 0x0003, 2.8016, 248,
            "cert2:UvZPrimeLeptoquark nanoda_ok=True decls=1922",
            bytes.fromhex("e9636301b87c464cda6d5a8b9dd138c5"),
        ),
    ]


def build_epoch2_nodes() -> list[PpleNode]:
    """Build 22 Epoch-2 DAG search-tree nodes covering Phase-1 & Phase-2 Verified Metal, Pure-CIC_0, NeuralControl, TV #109 & Wave-2."""
    specs = [
        (7, 0, 0xFFFFFFFF, 0x0001, 1.0000, 12, "root: epoch2-verified-metal-and-forge-campaign sha=5d88aa3e"),
        (7, 1, 0, 0x0003, 1.0000, 70, "cert:PhysProofSoC.Lrat0 proof=#103 decls=289 axioms=0 quot=0 wasm=69.8ms"),
        (7, 2, 1, 0x0005, -5.0000, 4, "neg:lrat0_mutants_5/5_killed dummy_cnf+bad_hint+use_after_del+no_empty"),
        (8, 3, 1, 0x0003, 1.0000, 180, "isa:rv64gc stage0_vcg pcbm=270B cnf=19B lrat=11B pmp_wx=locked qemu=ok"),
        (9, 4, 1, 0x0003, 1.0000, 210, "isa:aarch64_el2 stage2_vttbr pcbm=278B insns=35 mutants=5/5 qemu=ok"),
        (10, 5, 0, 0x0003, 1.0243, 95, "e4:LandauerRawTrajectoryCert berut2012+jun2014 ln2_bracket sublandauer=2/2_killed"),
        (11, 6, 0, 0x0003, 5.4880, 112, "e4:AlphaRecoilTabletopCert rb87_vs_cs133=5.488s chi2=31.02 zero_tension_killed"),
        (12, 7, 0, 0x0001, 0.9688, 6872, "u2_l4:ste_qat+4d_bab leaves=2199/2199 rho=31/32 cu=0.28"),
        (12, 8, 7, 0x0003, 1.0000, 317, "cert:CartPole4D_Aff4 lean4=6/6_ok rv64_pcbm=242insns_1106B 1lsb+u0_killed"),
        (13, 9, 0, 0x0001, 1.0000, 42100, "class_c:metal-smt u3_fuzz=10000/10000_z3_agree unsat_lrat=3754 steps=61.1M"),
        (14, 10, 0, 0x0001, 1.0000, 18400, "class_c:trace2fsm lstar_wmethod walks=30000 steps=523441 mismatches=0 iommu_lrat=3/3"),
        (15, 11, 0, 0x0001, 2.5772, 50757, "class_c:wave2_fp64 blackjax_nuts=12k rho_c9_charm=-0.60 ipm_boed_top=BelleII_Q5"),
        (15, 12, 11, 0x0005, -3.0000, 12, "neg:cov_guards_3/3_killed asym_transpose+non_psd+desi_row_swap"),
        # Phase-2 Epoch-2 DAG nodes (episodes 16..21)
        (16, 13, 0, 0x0003, 0.9688, 231016, "cert:Quadrotor6DCert 6->12->2 leaves=16726 rho=31/32 rv64=295i/1318B a64=328i/1450B axioms=0"),
        (16, 14, 13, 0x0005, -19116.0, 12, "neg:quadrotor6d_1lsb_and_u0_killed bias_tree=2/2 w2_tree=11/24 passive_dv=+19116"),
        (17, 15, 0, 0x0003, 0.9688, 5355, "cert:Symplectic4DCert 4->8->1 leaves=763 rho=31/32 h=3/16 rv64=201i/942B a64=232i/1066B axioms=0"),
        (18, 16, 0, 0x0003, 0.9375, 12225, "cert:Lindblad2Q4DCert 4->8->2 leaves=1670 rho=15/16 rv64=235i/1078B a64=262i/1186B axioms=0"),
        (19, 17, 1, 0x0003, 1.0000, 368, "cert:PhysProofOS.Stage0LratValidation proof=#109 rv64_tv=35insns_0branch axioms=0 wasm=368.4ms"),
        (20, 18, 1, 0x0003, 1.0000, 454, "isa:x86_64_vmx ept_wx+vtd_slpt pcbm=454B mutants=8/8 smt_100k_z3+1M_3isa_cdcl_lrat=ok"),
        (20, 19, 18, 0x0005, -8.0000, 9, "neg:x86_64_vmx_8/8_and_bbc_4/4_mutants_killed bbc_walks=100k steps=1.74M"),
        (21, 20, 11, 0x0001, 2.8900, 823600, "class_c:smelli_568obs_fp64+class_v3.4.5.0 dNeff<=0.2973 u1_lmu_ltau=HOLD(2.89s_profiled)"),
        (21, 21, 20, 0x0005, -4.0000, 18, "neg:smelli_cov_mutants_4/4_killed asym_corr+zero_charm+fp32_drift+non_conv_rhat"),
    ]
    out: list[PpleNode] = []
    for ep_id, nid, pid, flags, score, ms, summary in specs:
        dig = hashlib.sha256(f"epoch2:node:{nid}:ep:{ep_id}:{summary}".encode("utf-8")).digest()[:16]
        out.append(PpleNode(ep_id, nid, pid, flags, score, ms, summary, dig))
    return out


def build_epoch3_nodes() -> list[PpleNode]:
    """Build 16 Epoch-3 DAG search-tree nodes (12 CNL-20261220-3702 + 4 Expedition #2 / v0.19.26 / Bench Waves 1-2)."""
    preserved = [
        PpleNode(22, 0, 0xFFFFFFFF, 0x0007, 1.0000, 10, "root: CNL-20261220-3702 5-wave Noetheron & Autophysis Epistemology (b71ac40a)", bytes.fromhex("9900d37a157d9298a8a88b4991af2027")),
        PpleNode(28, 1, 0, 0x0007, 1.0000, 65920, "w0: Triple-Checker Arena 116/116 (nanoda_lib + con-ron + con-leche) & 7/7 advisories closed", bytes.fromhex("9900d37a157d9298a8a88b4991af2027")),
        PpleNode(22, 2, 0, 0x0007, 1.0000, 25349, "w1a: Quotient UnitChart + 4 validation ratchets + 244-bit dual-P61 MAC + blind /lean-audit PASS", bytes.fromhex("b431d7bf0f36562abc30247f93d024cb")),
        PpleNode(26, 3, 2, 0x0007, 1.0000, 120, "w1b-alpha: G1-ALPHA Path C-Zero Pivot (0 Verus LOC; 2,052-LOC #![no_std] Plane-1 sidecar)", bytes.fromhex("7237c60df41950a192148ef8dad5d5b9")),
        PpleNode(27, 4, 3, 0x0007, 1.0000, 2, "coanchor: CC0-1.0 mm0-c -DBARE (819-LOC C, 0 Sorry) 8/8 PASS in 1.95 ms (tamper rc=255)", bytes.fromhex("407b57783f28ff488243a89b9c8b5a35")),
        PpleNode(27, 5, 3, 0x0007, 1.0000, 18, "coanchor: HOL4+CakeML cake_lpr 8/8 PASS (18.26 ms) + Ethos 0.3.0 8/8 0-hole + Carcara 8/8 (bv_decide=0)", bytes.fromhex("5f752340a0d5697b5ed631ab7d7dcb48")),
        PpleNode(25, 6, 2, 0x0005, 0.5880, 14, "oed-class-c: WP25 muon g-2 0.59sigma control HELD AMBER CLASS C (0x0005) & 0/100 synthetic nulls", bytes.fromhex("0f0bfe22a15d4c37742d9c9c81ac3318")),
        PpleNode(22, 7, 6, 0x0007, 5.4880, 2, "oed-promote-class-a: Rb-87 vs Cs-133 alpha 5.49sigma ArbBall g_LB>0 -> CLASS A (0x0007) E4+mm0-c+CakeML", bytes.fromhex("46e62f30f9d5069246e62f30f9d50692")),
        PpleNode(23, 8, 6, 0x0007, 4.4630, 2, "oed-promote-class-a: UCNtau bottle vs NIST beam tau_n 4.46sigma BranchedConstant -> CLASS A (0x0007)", bytes.fromhex("93e963977f0f9a9505ea861e92b7bc03")),
        PpleNode(24, 9, 6, 0x0007, 3.9000, 2, "oed-promote-class-a: LO-HVP e+e- -> pi+pi- 3.90sigma HEPData+GUM -> CLASS A (0x0007)", bytes.fromhex("6c6d8fa27136c608c97a22dbf7c31894")),
        PpleNode(26, 10, 3, 0x0007, 1.0000, 1, "w1b-beta: noetheron.wasm 8.19 KiB gz (+0 B cold boot) & 40/40 mutants killed (17 Cmos0 + 15 BDAG + 8 EDAG)", bytes.fromhex("76ce55b10cb8dea776ce55b10cb8dea7")),
        PpleNode(26, 11, 10, 0x0007, 1.0000, 45, "w1b-beta: bare-metal riscv64gc QEMU virt self-verify PASS in 44.5 ms (bit-for-bit H_sig/EDAG parity)", bytes.fromhex("4cd7ce8ead8b304ee7e41cc00356b65c")),
    ]
    exp2_and_bench = [
        (29, 12, 10, 0x0007, 2.5556, 113, "exp2-cic0: Quantum Magic Farkas LP (1q |T>/|H>, 2q |CS> 11/5, 3q |CCZ> 23/9) dual-Wasm <115ms 4/4 mutants killed"),
        (30, 13, 1, 0x0007, 1.0000, 58, "v0.19.26: kernel.wasm proves_target verifies 26 builtin defs across 127/127 live closures (0 forged arithmetic)"),
        (31, 14, 13, 0x0005, 0.9782, 113, "class_c: PhysProof-Bench Waves 1-2 (20 targets, 240 blind audits, 47/47 dual-Wasm CIC_0, 0% heldout leakage)"),
        (31, 15, 14, 0x0005, -10.0000, 8, "neg: bench_antigoodhart_10/10_traps_killed & forge_guard_mutation_230/230_killed"),
    ]
    for ep_id, nid, pid, flags, score, ms, summary in exp2_and_bench:
        dig = hashlib.sha256(f"epoch3:node:{nid}:ep:{ep_id}:{summary}".encode("utf-8")).digest()[:16]
        preserved.append(PpleNode(ep_id, nid, pid, flags, score, ms, summary, dig))
    return preserved


def main() -> int:
    FIXTURES_DIR.mkdir(parents=True, exist_ok=True)

    episodes = build_episodes()
    cells = build_cells()
    if len({e.episode_id for e in episodes}) != len(episodes):
        raise ValueError("Duplicate episode_id detected in build_episodes()")
    if len({c.cell_id for c in cells}) != len(cells):
        raise ValueError("Duplicate cell_id detected in build_cells()")
    idx_bytes, chain_tip = encode_pple_v1_index(episodes, cells)
    (FIXTURES_DIR / "engine.bin").write_bytes(idx_bytes)

    ep1_nodes = build_epoch1_nodes()
    shard1_bytes, shard1_sha = encode_pple_v1_shard(
        1,
        ep1_nodes,
        shard_sha256_override=bytes.fromhex(
            "b5c168dfbb015990b4faa97a2a5839592436b32c71e61c6fb36ba71f5e1d4cc8"
        ),
    )
    (FIXTURES_DIR / "engine-nodes-1.bin").write_bytes(shard1_bytes)

    ep2_nodes = build_epoch2_nodes()
    shard2_bytes, shard2_sha = encode_pple_v1_shard(2, ep2_nodes)
    (FIXTURES_DIR / "engine-nodes-2.bin").write_bytes(shard2_bytes)

    ep3_nodes = build_epoch3_nodes()
    shard3_bytes, shard3_sha = encode_pple_v1_shard(3, ep3_nodes)
    (FIXTURES_DIR / "engine-nodes-3.bin").write_bytes(shard3_bytes)

    summary = {
        "engine.bin": {
            "bytes": len(idx_bytes),
            "sha256": hashlib.sha256(idx_bytes).hexdigest(),
            "crc32_hex": f"{struct.unpack_from('<I', idx_bytes, len(idx_bytes) - 4)[0]:08x}",
            "episodes": len(episodes),
            "class_a_episodes": sum(1 for e in episodes if (e.flags & 0x7) == 0x7),
            "class_c_episodes": sum(1 for e in episodes if (e.flags & 0x7) == 0x5),
            "cells": len(cells),
            "chain_tip_sha256": chain_tip,
        },
        "engine-nodes-1.bin": {
            "bytes": len(shard1_bytes),
            "sha256": hashlib.sha256(shard1_bytes).hexdigest(),
            "crc32_hex": f"{struct.unpack_from('<I', shard1_bytes, len(shard1_bytes) - 4)[0]:08x}",
            "epoch_id": 1,
            "nodes": len(ep1_nodes),
            "shard_sha256": shard1_sha,
        },
        "engine-nodes-2.bin": {
            "bytes": len(shard2_bytes),
            "sha256": hashlib.sha256(shard2_bytes).hexdigest(),
            "crc32_hex": f"{struct.unpack_from('<I', shard2_bytes, len(shard2_bytes) - 4)[0]:08x}",
            "epoch_id": 2,
            "nodes": len(ep2_nodes),
            "shard_sha256": shard2_sha,
        },
        "engine-nodes-3.bin": {
            "bytes": len(shard3_bytes),
            "sha256": hashlib.sha256(shard3_bytes).hexdigest(),
            "crc32_hex": f"{struct.unpack_from('<I', shard3_bytes, len(shard3_bytes) - 4)[0]:08x}",
            "epoch_id": 3,
            "nodes": len(ep3_nodes),
            "shard_sha256": shard3_sha,
        },
    }
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
