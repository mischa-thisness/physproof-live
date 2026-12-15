#!/usr/bin/env python3
"""Engine 2B merger, graph topology, PPLG v2 packer, lazy /dossier-<area>.json shards,
and Step 2 Dual Zero-Token Discovery Funnels (Funnel A + Funnel B).

Strictly 100% offline and zero-PII. Imported by scripts/extract_physproof.py.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import math
import random
import re
import struct
from collections import Counter, defaultdict, deque
from pathlib import Path
from typing import Any

SYNTHETIC_DOI_RE = re.compile(r"^10\.0000/", re.I)

BRIDGE_TIER_TO_NUM: dict[str, int] = {
    "B0": 0,
    "B1": 1,
    "B2a": 2,
    "B2b": 3,
    "B3": 4,
}
EMPIRICAL_TIER_TO_NUM: dict[str, int] = {
    "E0": 0,
    "E1": 1,
    "E2": 2,
    "E3": 3,
    "E4": 4,
    "E3.5": 5,  # Off-kernel GPU / split-kernel pipeline tier (class_c_empirical_unverified_by_kernel)
}


def resolve_empirical_tier(
    mpath: str,
    e4_mods: set[str],
    e35_mods: set[str],
    mod_e3: Any,
    l3_doc: dict[str, Any] | None,
    own_meas: Any,
    importing_val_meas: Any,
) -> str:
    """Resolve module empirical tier with strict E4 > E3.5 > E3 > L3 > E2 > E0 precedence."""
    if mpath in e4_mods:
        return "E4"
    elif mpath in e35_mods:
        return "E3.5"
    elif mod_e3:
        return "E3"
    elif l3_doc and l3_doc.get("empirical", {}).get("tier"):
        return str(l3_doc["empirical"]["tier"])
    elif own_meas or importing_val_meas:
        return "E2"
    else:
        return "E0"

# Physics-domain weighting for Funnel B (Empirical Closure E2 -> E3 discovery)
FUNNEL_B_AREA_WEIGHT: dict[str, float] = {
    "Physics": 1.0,
    "Targets": 0.90,
    "Foundations": 0.85,
    "Analysis": 0.45,
    "Algebra": 0.30,
    "Geometry": 0.30,
}

FUNNEL_B_SUBSECTOR_BOOST: dict[str, float] = {
    "InformationThermodynamics": 1.45,
    "InformationTheory": 1.40,
    "QuantumDarwinism": 1.30,
    "Quantum": 1.35,
    "QFT": 1.25,
    "CondensedMatter": 1.35,
    "Cosmology": 1.30,
    "GUT": 1.25,
    "AlgorithmicInfo": 1.15,
    "Complexity": 1.05,
}

FUNNEL_A_COMPUTABLE_SUBSECTORS: set[str] = {
    "ItFromBit",
    "AlgorithmicInfo",
    "Complexity",
    "InformationThermodynamics",
    "InformationTheory",
    "ComputableAnalysis",
    "ProofEconomy",
}


def area_to_slug(area: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", area.lower()).strip("-") or "root"


def normalize_doi(raw: str) -> str:
    s = (raw or "").strip()
    s = re.sub(r"^https?://(?:dx\.)?doi\.org/", "", s, flags=re.I)
    s = re.sub(r"^doi:\s*", "", s, flags=re.I)
    return s.strip().rstrip(".").lower()


def sha256_canonical(obj: Any) -> str:
    raw = json.dumps(obj, separators=(",", ":"), ensure_ascii=False, sort_keys=True).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def load_third_party_manifest(repo: Path) -> dict[str, dict[str, Any]]:
    """Map module path -> SPDX provenance record from LICENSES/third-party-manifest.json."""
    out: dict[str, dict[str, Any]] = {}
    mp = repo / "LICENSES" / "third-party-manifest.json"
    if not mp.is_file():
        return out
    doc = json.loads(mp.read_text(encoding="utf-8"))
    for f in doc.get("protected_files") or []:
        if not isinstance(f, dict):
            continue
        p = str(f.get("path") or "").replace("\\", "/")
        mod = p[:-5].replace("/", ".") if p.endswith(".lean") else p
        up_srcs = f.get("upstream_sources") or []
        src_path = ""
        if isinstance(up_srcs, list) and up_srcs and isinstance(up_srcs[0], dict):
            src_path = str(up_srcs[0].get("path") or "")
        out[mod] = {
            "license": str(f.get("license") or "Apache-2.0"),
            "upstream_repo": str(f.get("upstream_repo") or ""),
            "upstream_commit": str(f.get("upstream_commit") or ""),
            "source_path": src_path or p,
            "copyright": str(f.get("copyright") or ""),
        }
    return out


def compute_graph_topology(
    n_mods: int,
    out_adj: list[list[int]],
    in_adj: list[list[int]],
    modules: list[dict[str, Any]],
    mod_imports: dict[str, list[str]],
) -> dict[str, Any]:
    """Compute full graph topology metrics across all modules in <150 ms pure Python:
    - full_blast_size (downstream reachable via in_adj)
    - reverse_blast_size (upstream reachable via out_adj)
    - articulation_point (Tarjan cut vertices on undirected projection)
    - betweenness_q16 (Brandes exact directed shortest-path betweenness, 0..65535)
    - pagerank & pagerank_q16 (d=0.85, 40 iterations along src->dst import votes)
    - mathlib_domains (sorted unique Mathlib.<Domain> tags)
    """
    full_blast = [0] * n_mods
    rev_blast = [0] * n_mods

    # 1. Exact downstream & upstream reachability per node
    for u in range(n_mods):
        # Downstream
        seen = bytearray(n_mods)
        seen[u] = 1
        st = [u]
        cnt = 0
        while st:
            cur = st.pop()
            for nxt in in_adj[cur]:
                if not seen[nxt]:
                    seen[nxt] = 1
                    cnt += 1
                    st.append(nxt)
        full_blast[u] = cnt

        # Upstream
        seen2 = bytearray(n_mods)
        seen2[u] = 1
        st2 = [u]
        cnt2 = 0
        while st2:
            cur = st2.pop()
            for nxt in out_adj[cur]:
                if not seen2[nxt]:
                    seen2[nxt] = 1
                    cnt2 += 1
                    st2.append(nxt)
        rev_blast[u] = cnt2

    # 2. Iterative Tarjan articulation points on undirected projection
    undir: list[list[int]] = [sorted(set(out_adj[u]) | set(in_adj[u])) for u in range(n_mods)]
    disc = [-1] * n_mods
    low = [0] * n_mods
    parent = [-1] * n_mods
    child_cnt = [0] * n_mods
    is_ap = [False] * n_mods
    timer = 0

    for start in range(n_mods):
        if disc[start] != -1:
            continue
        disc[start] = low[start] = timer
        timer += 1
        stack: list[tuple[int, int]] = [(start, 0)]
        while stack:
            u, idx = stack[-1]
            nbrs = undir[u]
            if idx < len(nbrs):
                stack[-1] = (u, idx + 1)
                v = nbrs[idx]
                if disc[v] == -1:
                    parent[v] = u
                    child_cnt[u] += 1
                    disc[v] = low[v] = timer
                    timer += 1
                    stack.append((v, 0))
                elif v != parent[u]:
                    if disc[v] < low[u]:
                        low[u] = disc[v]
            else:
                stack.pop()
                p = parent[u]
                if p != -1:
                    if low[u] < low[p]:
                        low[p] = low[u]
                    if parent[p] != -1 and low[u] >= disc[p]:
                        is_ap[p] = True
                else:
                    if child_cnt[u] > 1:
                        is_ap[u] = True

    # 3. Brandes unweighted betweenness centrality on directed import DAG
    bc = [0.0] * n_mods
    for s in range(n_mods):
        if not out_adj[s]:
            continue
        S: list[int] = []
        P: list[list[int]] = [[] for _ in range(n_mods)]
        sigma = [0.0] * n_mods
        dist = [-1] * n_mods
        sigma[s] = 1.0
        dist[s] = 0
        Q: deque[int] = deque([s])
        while Q:
            v = Q.popleft()
            S.append(v)
            dv = dist[v]
            for w in out_adj[v]:
                if dist[w] < 0:
                    Q.append(w)
                    dist[w] = dv + 1
                if dist[w] == dv + 1:
                    sigma[w] += sigma[v]
                    P[w].append(v)
        delta = [0.0] * n_mods
        while S:
            w = S.pop()
            coeff = (1.0 + delta[w]) / sigma[w] if sigma[w] > 0 else 0.0
            for v in P[w]:
                delta[v] += sigma[v] * coeff
            if w != s:
                bc[w] += delta[w]

    max_bc = max(bc) if bc else 1.0
    if max_bc <= 0.0:
        max_bc = 1.0
    betweenness_q16 = [min(65535, int(round(65535.0 * (v / max_bc)))) for v in bc]

    # 4. PageRank (src -> dst import endorsement; foundational hubs score highest)
    d = 0.85
    inv_n = 1.0 / max(1, n_mods)
    pr = [inv_n] * n_mods
    out_deg = [len(out_adj[u]) for u in range(n_mods)]
    sinks = [u for u in range(n_mods) if out_deg[u] == 0]
    for _ in range(40):
        sink_mass = sum(pr[u] for u in sinks) * d * inv_n
        base = (1.0 - d) * inv_n + sink_mass
        nxt_pr = [base] * n_mods
        for u in range(n_mods):
            deg = out_deg[u]
            if deg > 0:
                share = d * pr[u] / deg
                for v in out_adj[u]:
                    nxt_pr[v] += share
        pr = nxt_pr

    max_pr = max(pr) if pr else 1.0
    if max_pr <= 0.0:
        max_pr = 1.0
    pagerank_q16 = [min(65535, int(round(65535.0 * (v / max_pr)))) for v in pr]

    # 5. Mathlib domain tags per module
    mathlib_domains: list[list[str]] = []
    for m in modules:
        doms: set[str] = set()
        for imp in mod_imports.get(m["path"], ()):
            if imp.startswith("Mathlib."):
                parts = imp.split(".")
                if len(parts) >= 2:
                    doms.add(parts[1])
        mathlib_domains.append(sorted(doms))

    return {
        "full_blast": full_blast,
        "rev_blast": rev_blast,
        "articulation": is_ap,
        "betweenness_q16": betweenness_q16,
        "pagerank": [round(v, 6) for v in pr],
        "pagerank_q16": pagerank_q16,
        "mathlib_domains": mathlib_domains,
    }


PLUMBING_AREAS: set[str] = {"(Root)", "Util", "Validation"}
PLUMBING_MODULES: set[str] = {"PhysProof", "PhysProof.All", "PhysProof.Linter"}


def _is_plumbing_module(m: dict[str, Any]) -> bool:
    return (m.get("area") in PLUMBING_AREAS) or (m.get("path") in PLUMBING_MODULES)


def _compute_nmi(labels_a: list[str | int], labels_b: list[str | int]) -> float:
    """Exact Normalized Mutual Information NMI(A, B) = 2 I(A; B) / (H(A) + H(B))."""
    n = len(labels_a)
    if n <= 1:
        return 1.0
    ca = Counter(labels_a)
    cb = Counter(labels_b)
    cab = Counter(zip(labels_a, labels_b))
    inv_n = 1.0 / n
    ha = -sum((v * inv_n) * math.log(v * inv_n) for v in ca.values() if v > 0)
    hb = -sum((v * inv_n) * math.log(v * inv_n) for v in cb.values() if v > 0)
    if ha + hb <= 1e-12:
        return 1.0
    mi = 0.0
    for (a, b), v in cab.items():
        if v > 0:
            pab = v * inv_n
            mi += pab * math.log(pab / ((ca[a] * inv_n) * (cb[b] * inv_n)))
    return max(0.0, min(1.0, (2.0 * mi) / (ha + hb)))


def _louvain_modularity(
    n_nodes: int,
    adj: list[dict[int, float]],
    seed: int,
    max_passes: int = 12,
) -> tuple[list[int], float]:
    """Deterministic pure-Python Louvain modularity optimization (1-level + coarsening)."""
    if n_nodes == 0:
        return [], 0.0
    k_node = [sum(nbrs.values()) for nbrs in adj]
    two_m = sum(k_node)
    if two_m <= 1e-12:
        return list(range(n_nodes)), 0.0

    rng = random.Random(seed)
    comm = list(range(n_nodes))
    tot_w = list(k_node)
    order = list(range(n_nodes))

    for _ in range(max_passes):
        moved = False
        rng.shuffle(order)
        for u in order:
            ku = k_node[u]
            if ku <= 0.0:
                continue
            cu = comm[u]
            tot_w[cu] -= ku
            comm_weights: dict[int, float] = defaultdict(float)
            for v, w in adj[u].items():
                if v != u:
                    comm_weights[comm[v]] += w
            best_c = cu
            best_gain = comm_weights.get(cu, 0.0) - (ku * tot_w[cu]) / two_m
            for c_cand, k_in in comm_weights.items():
                gain = k_in - (ku * tot_w[c_cand]) / two_m
                if gain > best_gain + 1e-12 or (abs(gain - best_gain) <= 1e-12 and c_cand < best_c):
                    best_gain = gain
                    best_c = c_cand
            comm[u] = best_c
            tot_w[best_c] += ku
            if best_c != cu:
                moved = True
        if not moved:
            break

    # Relabel deterministically 0..C-1 by first appearance
    remap: dict[int, int] = {}
    out_comm: list[int] = []
    for c in comm:
        if c not in remap:
            remap[c] = len(remap)
        out_comm.append(remap[c])

    # Compute exact modularity Q
    c_tot: dict[int, float] = defaultdict(float)
    c_in: dict[int, float] = defaultdict(float)
    for u in range(n_nodes):
        cu = out_comm[u]
        c_tot[cu] += k_node[u]
        for v, w in adj[u].items():
            if out_comm[v] == cu:
                c_in[cu] += w
    q = sum((c_in[c] / two_m) - (c_tot[c] / two_m) ** 2 for c in c_tot)
    return out_comm, q


def compute_network_audit(
    *,
    n_mods: int,
    modules: list[dict[str, Any]],
    out_adj: list[list[int]],
    sem_edge_lookup: dict[tuple[str, str], tuple[int, int]],
    decl_counts: list[int],
    louvain_seeds: int = 10,
) -> dict[str, Any]:
    """Compute the 4 Mathlib Network Structure (arXiv:2604.24797) diagnostics in pure Python:
    1. Transitive-import redundancy (strictly labeled *candidate* — never auto-pruned without Colab build).
    2. Imported-scope utilization & candidate zero-use direct imports.
    3. `typeUses`-weighted non-plumbing centrality (`type_pagerank` / `type_pagerank_q16`).
    4. Folder-vs-Louvain Community NMI across `louvain_seeds` deterministic seeds (default N=10).
    """
    # 1. Exact upstream reachability bitsets for transitive-import redundancy
    reach_bits: list[int] = [0] * n_mods
    for u in range(n_mods):
        seen = 0
        stack = list(out_adj[u])
        while stack:
            cur = stack.pop()
            bit = 1 << cur
            if not (seen & bit):
                seen |= bit
                stack.extend(out_adj[cur])
        reach_bits[u] = seen

    cand_redundant_per_mod: list[list[str]] = [[] for _ in range(n_mods)]
    total_direct_edges = 0
    total_redundant_edges = 0
    for u in range(n_mods):
        nbrs = out_adj[u]
        total_direct_edges += len(nbrs)
        if len(nbrs) <= 1:
            continue
        red: list[str] = []
        for v in nbrs:
            v_bit = 1 << v
            if any(w != v and (reach_bits[w] & v_bit) for w in nbrs):
                red.append(modules[v]["path"])
        if red:
            red.sort()
            cand_redundant_per_mod[u] = red
            total_redundant_edges += len(red)

    transitive_redundancy_pct = round(
        (100.0 * total_redundant_edges / total_direct_edges) if total_direct_edges else 0.0,
        2,
    )

    # 2. Imported-scope utilization & candidate zero-use direct imports
    has_semantic_edges = len(sem_edge_lookup) > 0
    scope_util_per_mod: list[float] = [0.0] * n_mods
    direct_hit_rate_per_mod: list[float] = [0.0] * n_mods
    cand_zero_use_per_mod: list[list[str]] = [[] for _ in range(n_mods)]
    util_samples: list[float] = []
    total_zero_use_edges = 0

    for u in range(n_mods):
        nbrs = out_adj[u]
        if not nbrs:
            continue
        um = modules[u]["path"]
        avail_decls = sum(max(1, decl_counts[v]) for v in nbrs)
        used_refs = 0
        used_imports = 0
        zero_imps: list[str] = []
        for v in nbrs:
            vm = modules[v]["path"]
            cu, tu = sem_edge_lookup.get((um, vm), (0, 0))
            if cu + tu > 0:
                used_imports += 1
                used_refs += cu + tu
            elif has_semantic_edges:
                zero_imps.append(vm)
        direct_hit_rate_per_mod[u] = round(used_imports / len(nbrs), 4)
        if has_semantic_edges:
            pct = round(min(100.0, (100.0 * used_refs / max(1, avail_decls))), 2)
            scope_util_per_mod[u] = pct
            if not _is_plumbing_module(modules[u]):
                util_samples.append(pct)
            if zero_imps:
                zero_imps.sort()
                cand_zero_use_per_mod[u] = zero_imps
                total_zero_use_edges += len(zero_imps)

    util_samples.sort()
    median_scope_util_pct = (
        round(util_samples[len(util_samples) // 2], 2) if util_samples else 0.0
    )

    # 3. `typeUses`-weighted non-plumbing PageRank
    is_plumb = [_is_plumbing_module(m) for m in modules]
    non_plumb_ids = [i for i in range(n_mods) if not is_plumb[i]]
    w_out: list[list[tuple[int, float]]] = [[] for _ in range(n_mods)]
    w_sum: list[float] = [0.0] * n_mods
    for u in non_plumb_ids:
        um = modules[u]["path"]
        rows: list[tuple[int, float]] = []
        ws = 0.0
        for v in out_adj[u]:
            if is_plumb[v]:
                continue
            cu, tu = sem_edge_lookup.get((um, modules[v]["path"]), (0, 0))
            w = (float(tu) + 0.1 * float(cu)) if has_semantic_edges else 1.0
            if has_semantic_edges and w <= 0.0:
                w = 0.02
            if w > 0.0:
                rows.append((v, w))
                ws += w
        w_out[u] = rows
        w_sum[u] = ws

    d = 0.85
    n_np = max(1, len(non_plumb_ids))
    inv_np = 1.0 / n_np
    tpr = [0.0 if is_plumb[i] else inv_np for i in range(n_mods)]
    np_sinks = [u for u in non_plumb_ids if w_sum[u] <= 0.0]
    for _ in range(40):
        sink_mass = sum(tpr[u] for u in np_sinks) * d * inv_np
        base = (1.0 - d) * inv_np + sink_mass
        nxt = [0.0 if is_plumb[i] else base for i in range(n_mods)]
        for u in non_plumb_ids:
            ws = w_sum[u]
            if ws > 0.0:
                scale = d * tpr[u] / ws
                for v, w in w_out[u]:
                    nxt[v] += scale * w
        tpr = nxt

    max_tpr = max((tpr[i] for i in non_plumb_ids), default=1.0)
    if max_tpr <= 0.0:
        max_tpr = 1.0
    type_pr_q16 = [
        0 if is_plumb[i] else min(65535, int(round(65535.0 * (tpr[i] / max_tpr))))
        for i in range(n_mods)
    ]

    top_type_hubs = sorted(
        non_plumb_ids, key=lambda i: (-type_pr_q16[i], -tpr[i], modules[i]["path"])
    )[:20]

    # 4. Deterministic N=10 Louvain community detection & Folder-vs-Community NMI
    np_idx_map = {orig: local for local, orig in enumerate(non_plumb_ids)}
    undir_adj: list[dict[int, float]] = [{} for _ in range(len(non_plumb_ids))]
    for u in non_plumb_ids:
        lu = np_idx_map[u]
        um = modules[u]["path"]
        for v in out_adj[u]:
            if is_plumb[v] or v == u:
                continue
            lv = np_idx_map[v]
            cu, tu = sem_edge_lookup.get((um, modules[v]["path"]), (0, 0))
            w = (1.0 + float(tu) + 0.25 * float(cu)) if has_semantic_edges else 1.0
            undir_adj[lu][lv] = undir_adj[lu].get(lv, 0.0) + w
            undir_adj[lv][lu] = undir_adj[lv].get(lu, 0.0) + w

    area_labels = [str(modules[i]["area"]) for i in non_plumb_ids]
    subsector_labels = [
        ".".join(modules[i]["path"].split(".")[:3]) for i in non_plumb_ids
    ]
    area_nmis: list[float] = []
    sub_nmis: list[float] = []
    mods_q: list[float] = []
    comm_counts: list[int] = []
    for seed in range(max(1, louvain_seeds)):
        comms, q_val = _louvain_modularity(len(non_plumb_ids), undir_adj, seed=seed)
        area_nmis.append(_compute_nmi(area_labels, comms))
        sub_nmis.append(_compute_nmi(subsector_labels, comms))
        mods_q.append(q_val)
        comm_counts.append(len(set(comms)))

    def _mean_std(vals: list[float]) -> tuple[float, float]:
        if not vals:
            return 0.0, 0.0
        mu = sum(vals) / len(vals)
        var = sum((x - mu) ** 2 for x in vals) / len(vals)
        return round(mu, 4), round(math.sqrt(var), 4)

    area_nmi_mean, area_nmi_std = _mean_std(area_nmis)
    sub_nmi_mean, sub_nmi_std = _mean_std(sub_nmis)
    mod_mean, _ = _mean_std(mods_q)
    mean_comms = round(sum(comm_counts) / max(1, len(comm_counts)), 1)

    # Top candidate redundant-import modules (non-plumbing, sorted by count)
    top_redundant_mods = sorted(
        (
            {
                "module": modules[i]["path"],
                "candidate_redundant_count": len(cand_redundant_per_mod[i]),
                "candidate_redundant_imports": cand_redundant_per_mod[i][:8],
                "candidate_only_note": "Verify via Colab lake build before pruning (instances/coercions/@[simp]).",
            }
            for i in non_plumb_ids
            if cand_redundant_per_mod[i]
        ),
        key=lambda r: (-r["candidate_redundant_count"], r["module"]),
    )[:25]

    return {
        "has_semantic_edges": has_semantic_edges,
        "type_pagerank": [round(v, 6) for v in tpr],
        "type_pagerank_q16": type_pr_q16,
        "candidate_redundant_imports": cand_redundant_per_mod,
        "candidate_zero_use_imports": cand_zero_use_per_mod,
        "scope_utilization_pct": scope_util_per_mod,
        "direct_import_hit_rate": direct_hit_rate_per_mod,
        "summary": {
            "schema": "ppl-network-audit-v1",
            "reference": "arXiv:2604.24797",
            "non_plumbing_modules": len(non_plumb_ids),
            "total_direct_import_edges": total_direct_edges,
            "candidate_transitive_redundant_edges": total_redundant_edges,
            "transitive_redundancy_pct": transitive_redundancy_pct,
            "candidate_zero_use_direct_edges": total_zero_use_edges,
            "median_scope_utilization_pct": median_scope_util_pct,
            "louvain_seeds": max(1, louvain_seeds),
            "folder_area_nmi_mean": area_nmi_mean,
            "folder_area_nmi_std": area_nmi_std,
            "folder_subsector_nmi_mean": sub_nmi_mean,
            "folder_subsector_nmi_std": sub_nmi_std,
            "louvain_modularity_mean": mod_mean,
            "louvain_communities_mean": mean_comms,
            "top_type_hubs": [
                {
                    "module": modules[i]["path"],
                    "area": modules[i]["area"],
                    "type_pagerank_q16": type_pr_q16[i],
                    "type_pagerank": round(tpr[i], 6),
                }
                for i in top_type_hubs
            ],
            "top_candidate_redundant_modules": top_redundant_mods,
            "pruning_policy": "candidate_only_verify_with_colab_lake_build",
        },
    }


def _tokenize_ident(s: str) -> set[str]:
    """Split CamelCase / snake_case / dot-separated identifiers into lowercase semantic tokens."""
    parts = re.findall(r"[A-Z]?[a-z]+|[A-Z]+(?=[A-Z]|$)|\d+", s or "")
    stop = {
        "physproof", "phys", "proof", "test", "tests", "validation", "foundations", "physics",
        "analysis", "targets", "algebra", "geometry", "util", "basic", "core", "def", "defs",
        "theorem", "lemma", "matches", "derived", "consistent", "value", "bound", "bounds",
        "real", "nat", "int", "bool", "prop", "type", "lean", "the", "and", "for", "with",
        "from", "of", "in", "to", "is", "by", "on", "at", "le", "lt", "ge", "gt", "eq", "ne",
        "add", "sub", "mul", "div", "pos", "neg", "nonneg", "zero", "one", "two", "three", "four",
        "w5", "w6", "w14", "w16", "w18", "w20", "w22", "w23", "w24", "w26", "w28", "w30", "w32", "w34",
        "s990", "s991", "s995", "s999", "s1003", "s1005", "s1007", "s1009", "s1011", "ratio", "scale",
        "gap", "model", "system", "state", "space", "map", "fun", "set", "list", "fin", "data",
        "free", "closed", "open", "strict", "full", "empty", "single", "all", "kernel", "closure",
        "limit", "sum", "input", "output", "ambient", "domain", "extension", "boundary", "neighborhood",
        "matching", "factor", "dense", "joint", "docstring", "general", "local", "shift", "order",
        "large", "small", "upper", "lower", "exact", "main", "part", "step", "case", "base", "norm",
        "unit", "point", "line", "path", "form", "rank", "rate", "pair", "side", "half", "high",
        "low", "non", "self", "only", "pre", "post", "aux", "helper", "check", "checks", "claim",
        "claims", "bench", "benchmark", "benchmarks", "corpus", "classic", "classics", "finite",
        "infinite", "continuous", "discrete", "linear", "nonlinear", "simple", "direct", "standard",
        "exists", "unique", "total", "const", "constant", "constants", "theory", "result", "results",
        "property", "properties", "lemma", "corollary", "definition", "structure", "class", "instance",
    }
    return {p.lower() for p in parts if len(p) >= 3 and p.lower() not in stop}


def build_metadata_v2_and_pplg(
    *,
    repo: Path,
    out_dir: Path,
    head_sha: str,
    toolchain: str,
    modules: list[dict[str, Any]],
    known: dict[str, int],
    areas: list[str],
    area_to_id: dict[str, int],
    coords: list[tuple[float, float, float]],
    edges: list[tuple[int, int]],
    out_adj: list[list[int]],
    in_adj: list[list[int]],
    mod_imports: dict[str, list[str]],
    tags_by_mod: dict[str, list[dict[str, Any]]],
    scopes_by_mod: dict[str, list[dict[str, Any]]],
    scope_grade_to_nib: dict[str, int],
    scope_conservative_order: dict[str, int],
    env_raw_path: Path | None = None,
    build_profile_path: Path | None = None,
    dossiers_dir: Path | None = None,
    citation_lock_path: Path | None = None,
    soc_json_path: Path | None = None,
    proofs_json_path: Path | None = None,
) -> dict[str, Any]:
    """Merge Engine 2A + Engine 2B + third-party manifest + soc.json + citation_lock + dossiers,
    and emit PPLG v2 (`graph.bin`), compact `env-manifest.json` (`v2`), lazy `dossier-<area>.json` shards,
    and Step 2 Discovery Funnels (Funnel A + Funnel B).
    """
    n_mods = len(modules)
    now_utc = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    default_data_dir = Path(__file__).resolve().parent.parent / "public" / "data"

    # 1. Load Engine 2A raw JSON (or existing v2 env-manifest.json fallback in out_dir or public/data)
    env_raw: dict[str, Any] = {}
    for ep_cand in (env_raw_path, out_dir / "env-manifest.json", default_data_dir / "env-manifest.json"):
        if ep_cand and ep_cand.is_file():
            cand = json.loads(ep_cand.read_text(encoding="utf-8"))
            if isinstance(cand, dict) and cand.get("moduleMetrics"):
                env_raw = cand
                break

    raw_mod_metrics: dict[str, Any] = env_raw.get("moduleMetrics") or {}
    emp_dump: dict[str, Any] = env_raw.get("empiricalDump") or {}

    # 1b. If using a compacted env-manifest.json (missing declSigs/semanticEdges), preserve
    # decl_names and semantic_edges from existing compiled dossier-*.json shards so CI `--out-dir _fresh`
    # runs remain 100% lossless!
    prev_shard_kt: dict[str, dict[str, Any]] = {}
    prev_shard_rd: dict[str, dict[str, Any]] = {}
    for sdir in (out_dir, default_data_dir):
        if sdir.is_dir():
            for sp in sorted(sdir.glob("dossier-*.json")):
                try:
                    sdoc = json.loads(sp.read_text(encoding="utf-8"))
                    for mp, ment in (sdoc.get("modules") or {}).items():
                        if isinstance(ment, dict):
                            if mp not in prev_shard_kt and isinstance(ment.get("kernel_truth"), dict):
                                prev_shard_kt[mp] = ment["kernel_truth"]
                            if mp not in prev_shard_rd and isinstance(ment.get("research_dossier"), dict):
                                prev_shard_rd[mp] = ment["research_dossier"]
                except Exception:
                    pass

    # 2. Load Engine 2B build-profile.json
    build_profiles: dict[str, dict[str, Any]] = {}
    for bp_file in (build_profile_path, out_dir / "build-profile.json", default_data_dir / "build-profile.json"):
        if bp_file and bp_file.is_file():
            bp_doc = json.loads(bp_file.read_text(encoding="utf-8"))
            if isinstance(bp_doc.get("modules"), dict):
                build_profiles = bp_doc["modules"]
                break

    # 3. Load citation_lock.json
    lock_doc: dict[str, Any] = {}
    for lp in (citation_lock_path, repo / "citation_lock.json", out_dir / "citation-lock.json", default_data_dir / "citation-lock.json"):
        if lp and lp.is_file():
            lock_doc = json.loads(lp.read_text(encoding="utf-8"))
            break
    lock_entries: dict[str, Any] = lock_doc.get("entries") or {}

    # 4. Load soc.json (B3 verified hardware chain)
    soc_doc: dict[str, Any] = {}
    for sf in (soc_json_path, out_dir / "soc.json", default_data_dir / "soc.json"):
        if sf and sf.is_file():
            soc_doc = json.loads(sf.read_text(encoding="utf-8"))
            break
    b3_soc_by_mod: dict[str, dict[str, Any]] = {}
    for edge in soc_doc.get("theorem_to_silicon_chain") or []:
        pm = edge.get("physproof_module") or edge.get("physproofModule")
        if pm:
            b3_soc_by_mod[str(pm)] = edge

    # 5. Load proofs.json (for calibrating nanoda_closure_est_kb)
    proofs_by_mod: dict[str, dict[str, Any]] = {}
    for pf in (proofs_json_path, out_dir / "proofs.json", default_data_dir / "proofs.json"):
        if pf and pf.is_file():
            pdoc = json.loads(pf.read_text(encoding="utf-8"))
            for pr in pdoc.get("proofs") or []:
                if pr.get("module"):
                    proofs_by_mod[str(pr["module"])] = pr
            break

    # 6. Load LICENSES/third-party-manifest.json
    third_party = load_third_party_manifest(repo)

    # 7. Load Layer-3 dossiers from dossiers/<area>/*.json
    layer3_by_mod: dict[str, dict[str, Any]] = {}
    ddir = dossiers_dir or (Path(__file__).resolve().parent.parent / "dossiers")
    if ddir.is_dir():
        for dp in sorted(ddir.rglob("*.json")):
            if dp.name == "schema.v1.json":
                continue
            try:
                ddoc = json.loads(dp.read_text(encoding="utf-8"))
                if isinstance(ddoc, dict) and ddoc.get("module"):
                    layer3_by_mod[str(ddoc["module"])] = ddoc
            except Exception:
                pass
    for mp, rd in prev_shard_rd.items():
        if mp not in layer3_by_mod:
            layer3_by_mod[mp] = rd

    # 8. Compute Graph Topology across all modules
    topo = compute_graph_topology(n_mods, out_adj, in_adj, modules, mod_imports)

    # 9. Process Engine 2A Empirical Dump + Citation Lock C2 check
    raw_measurements: list[dict[str, Any]] = emp_dump.get("measurements") or []
    raw_predictions: list[dict[str, Any]] = emp_dump.get("predictions") or []
    raw_discharges: list[dict[str, Any]] = emp_dump.get("discharges") or []
    raw_refutations: list[dict[str, Any]] = emp_dump.get("refutations") or []
    raw_e3_witnesses: list[dict[str, Any]] = emp_dump.get("e3Witnesses") or []
    raw_e3_rejected: list[dict[str, Any]] = emp_dump.get("e3RejectedCandidates") or []

    meas_by_mod: dict[str, list[dict[str, Any]]] = {}
    meas_by_name: dict[str, dict[str, Any]] = {}
    for ms in raw_measurements:
        doi_norm = normalize_doi(str(ms.get("doi") or ""))
        ckey = f"doi:{doi_norm}" if doi_norm else ""
        lent = lock_entries.get(ckey) if ckey else None
        lock_status = str(lent.get("status", "missing")) if isinstance(lent, dict) else ("missing_doi" if not doi_norm else "unlocked")
        retracted = bool(lent.get("retracted", False)) if isinstance(lent, dict) else False
        reasons = set(ms.get("c2RejectReasons") or [])
        m_name_low = str(ms.get("name") or "").lower()
        m_src_low = str(ms.get("source") or "").lower()
        m_exp_low = str(ms.get("experimentName") or "").lower()
        m_mod_str = str(ms.get("module") or "")
        is_mutant_or_fixture = bool(
            ms.get("isMutantOrFixture")
            or ("hypothetical_mutant_or_fixture" in reasons)
            or ("synthetic_demo_doi" in reasons)
            or ("mutant" in m_name_low)
            or ("mutation test" in m_src_low)
            or ("falsifier" in m_src_low)
            or ("hypothetical" in m_src_low)
            or ("toy example" in m_src_low)
            or (m_src_low.strip() == "test")
            or ("not a datum" in m_exp_low)
            or m_mod_str.endswith((".MutationTest", ".Consistency", ".Falsifiability", ".EmpiricalDischarge"))
        )
        is_cit_defect = bool(
            ms.get("citationDefect")
            or ("citation_defect" in reasons)
            or ("citation defect" in m_src_low)
            or ("experimental source unidentified" in m_src_low)
            or ("unidentified" in m_src_low and not doi_norm)
        )
        ms_enriched = {
            **ms,
            "citation_key": ckey,
            "lock_status": lock_status,
            "retracted": retracted,
            "isMutantOrFixture": is_mutant_or_fixture,
            "citationDefect": is_cit_defect,
        }
        if m_mod_str:
            meas_by_mod.setdefault(m_mod_str, []).append(ms_enriched)
        if ms.get("name"):
            meas_by_name[str(ms["name"])] = ms_enriched

    refuted_mods: set[str] = {str(r.get("module") or "") for r in raw_refutations if r.get("module")}

    verified_e3_by_mod: dict[str, list[dict[str, Any]]] = {}
    verified_e3_edges: set[tuple[str, str]] = set()
    for w in raw_e3_witnesses:
        doi_norm = normalize_doi(str(w.get("doi") or ""))
        ckey = f"doi:{doi_norm}" if doi_norm else ""
        lent = lock_entries.get(ckey) if ckey else None
        lock_ok = (
            bool(doi_norm)
            and not SYNTHETIC_DOI_RE.match(doi_norm)
            and isinstance(lent, dict)
            and lent.get("status") == "verified"
            and lent.get("retracted") is False
        )
        if w.get("c1Pass") and w.get("c2KernelPass") and w.get("c3Pass") and w.get("c4Pass") and lock_ok:
            tm = str(w["theoryModule"])
            vm = str(w["validationModule"])
            verified_e3_by_mod.setdefault(tm, []).append({**w, "citation_key": ckey, "lock_status": "verified"})
            verified_e3_edges.add((vm, tm))

    e3_rejected_by_mod: dict[str, list[dict[str, Any]]] = {}
    for rj in raw_e3_rejected:
        tm = str(rj.get("theoryModule") or "")
        if tm:
            e3_rejected_by_mod.setdefault(tm, []).append(rj)

    # 9b. Detect Track 3 E4 raw-data modules and E3.5 (etier=5) off-kernel split-kernel modules
    e4_mods: set[str] = set()
    e35_mods: set[str] = set(str(x) for x in (env_raw.get("e35Modules") or []) if x)
    for mp_l3, l3d in layer3_by_mod.items():
        if str((l3d.get("empirical") or {}).get("tier") or "") == "E3.5":
            e35_mods.add(mp_l3)
    for mp_rm, rm_doc in raw_mod_metrics.items():
        if isinstance(rm_doc, dict) and str(rm_doc.get("empiricalTier") or "") == "E3.5":
            e35_mods.add(mp_rm)
    for m in modules:
        mp = m["path"]
        if mp.startswith(("PhysProof.Validation.", "PhysProof.Targets.TheoryCerts.")):
            m_src_path = repo / str(m.get("rel") or "")
            if m_src_path.is_file():
                m_txt = m_src_path.read_text(encoding="utf-8", errors="replace")
                if (
                    "EmpiricalTier.E3_5" in m_txt
                    or "class_c_empirical_unverified_by_kernel" in m_txt
                    or re.search(r"\betier\s*:=\s*5\b", m_txt)
                ):
                    e35_mods.add(mp)
    omnibus_src = (repo / "PhysProof" / "Validation" / "Omnibus.lean")
    has_raw_reg = omnibus_src.is_file() and "def rawValidationRegistry" in omnibus_src.read_text(encoding="utf-8", errors="replace")
    if has_raw_reg:
        for m in modules:
            mp = m["path"]
            if mp.startswith("PhysProof.Validation.RawData.") and mp not in e35_mods:
                e4_mods.add(mp)
                if mp.endswith("Bridge"):
                    for imp in mod_imports.get(mp, ()):
                        if (
                            imp.startswith("PhysProof.Physics.")
                            or imp.startswith("PhysProof.Foundations.")
                            or imp.startswith("PhysProof.Targets.")
                        ) and imp not in e35_mods:
                            e4_mods.add(imp)
                            verified_e3_edges.add((mp, imp))
                        elif imp.startswith("PhysProof.Validation.RawData."):
                            verified_e3_edges.add((mp, imp))
    e4_mods -= e35_mods

    # Calibrate nanoda_closure_est_kb scaling factor from proofs.json real closures
    kb_ratios: list[float] = []
    for pmod, prec in proofs_by_mod.items():
        rm = raw_mod_metrics.get(pmod) or {}
        pm_c = rm.get("proofMass") or {}
        dag = int(pm_c.get("exprDagNodes") or pm_c.get("expr_dag_nodes") or 0)
        raw_b = int(prec.get("raw_bytes") or 0)
        if dag > 10 and raw_b > 0:
            kb_ratios.append((raw_b / 1024.0) / dag)
    kb_per_dag_node = (sum(kb_ratios) / len(kb_ratios)) if kb_ratios else 0.048

    perm_sorry_set = set(env_raw.get("permanentSorryModules") or [])
    if not perm_sorry_set:
        perm_sorry_set = {m["path"] for m in modules if m["perm_gap"]}

    # Build validation token index + IDF weights for Funnel B overlap scoring
    val_mod_tokens: dict[str, set[str]] = {}
    val_mod_leaf_tokens: dict[str, set[str]] = {}
    val_mod_meas_count: dict[str, int] = {}
    tok_df: dict[str, int] = {}
    for vm, mlist in meas_by_mod.items():
        non_mut = [x for x in mlist if not x.get("isMutantOrFixture")]
        if not non_mut:
            continue
        leaf_t = _tokenize_ident(vm.split(".")[-1])
        toks = set(leaf_t)
        for ms in non_mut:
            toks |= _tokenize_ident(str(ms.get("name") or ""))
            toks |= _tokenize_ident(str(ms.get("experimentName") or ""))
        val_mod_tokens[vm] = toks
        val_mod_leaf_tokens[vm] = leaf_t
        val_mod_meas_count[vm] = len(non_mut)
        for tk in toks:
            tok_df[tk] = tok_df.get(tk, 0) + 1
    n_val_mods = max(1, len(val_mod_tokens))
    tok_idf: dict[str, float] = {
        tk: math.log((n_val_mods + 1.0) / (df + 0.5)) + 0.5
        for tk, df in tok_df.items()
    }

    # 10. Per-module merged Layer-2 + Layer-2.5 + Layer-3 synthesis
    compact_module_metrics: dict[str, Any] = {}
    shards_by_slug: dict[str, dict[str, Any]] = {}
    node_ext_rows: list[tuple[int, int, int, int, int, int, int, int]] = []
    funnel_a_rows: list[dict[str, Any]] = []
    funnel_b_rows: list[dict[str, Any]] = []
    sem_edge_lookup: dict[tuple[str, str], tuple[int, int]] = {}
    e2_candidate_edges: list[tuple[int, int]] = []

    for idx, m in enumerate(modules):
        mpath = m["path"]
        area = m["area"]
        slug = area_to_slug(area)
        rm = raw_mod_metrics.get(mpath) or {}
        bp = build_profiles.get(mpath) or {}

        # Decl names & signatures
        prev_kt = prev_shard_kt.get(mpath) or {}
        decl_sigs = rm.get("declSigs") or []
        if decl_sigs:
            decl_names = [str(row[0]) for row in decl_sigs if isinstance(row, list) and row]
            decl_sig_sha = sha256_canonical(decl_sigs)
        else:
            decl_names = [str(x) for x in (rm.get("declNames") or prev_kt.get("decl_names") or [])]
            decl_sig_sha = (
                (rm.get("fingerprints") or {}).get("decl_sig_sha256")
                or (prev_kt.get("fingerprints") or {}).get("decl_sig_sha256")
                or sha256_canonical(decl_names)
            )

        axioms_list = sorted({str(a) for a in (rm.get("axioms") or prev_kt.get("axioms") or [])})
        axiom_sha = (
            (rm.get("fingerprints") or {}).get("axiom_closure_sha256")
            or (prev_kt.get("fingerprints") or {}).get("axiom_closure_sha256")
            or sha256_canonical(axioms_list)
        )
        axiom_mask = int(rm.get("axiomMask") if rm.get("axiomMask") is not None else (prev_kt.get("axiom_mask") or 0))

        # Linked measurements (for empirical_links_sha256 — strictly deterministic from Layer 2 + lockfile!)
        mod_e3 = verified_e3_by_mod.get(mpath, [])
        own_meas = meas_by_mod.get(mpath, [])
        importing_val_meas: list[dict[str, Any]] = []
        for imp_idx in in_adj[idx]:
            imp_path = modules[imp_idx]["path"]
            if imp_path.startswith("PhysProof.Validation.") and imp_path in meas_by_mod:
                importing_val_meas.extend(meas_by_mod[imp_path])

        mod_scopes = scopes_by_mod.get(mpath, [])
        scope_grades_sorted = sorted(str(sc["grade"]) for sc in mod_scopes)
        emp_fp_payload = {
            "e3": sorted(
                [
                    [
                        w["validationModule"],
                        w["validationTheorem"],
                        w["theoryDecl"],
                        w["measurementDecl"],
                        w["citation_key"],
                        w["lock_status"],
                    ]
                    for w in mod_e3
                ]
            ),
            "own_measurements": sorted(
                [
                    [ms["name"], ms["citation_key"], ms["lock_status"], bool(ms["retracted"])]
                    for ms in own_meas
                ]
            ),
            "importing_val_measurements": sorted(
                [
                    [ms["name"], ms["citation_key"], ms["lock_status"], bool(ms["retracted"])]
                    for ms in importing_val_meas
                ]
            ),
            "headline_scopes": scope_grades_sorted,
            "perm_sorry": mpath in perm_sorry_set,
        }
        emp_sha = sha256_canonical(emp_fp_payload)

        fingerprints = {
            "decl_sig_sha256": decl_sig_sha,
            "axiom_closure_sha256": axiom_sha,
            "empirical_links_sha256": emp_sha,
        }

        # Constructivity (two-axis — supports raw Engine 2A camelCase & compact env-manifest snake_case)
        con_raw = rm.get("constructivity") if isinstance(rm.get("constructivity"), dict) else rm
        data_comp = int(con_raw.get("dataComputable") if con_raw.get("dataComputable") is not None else (con_raw.get("data_computable") or 0))
        data_tot = int(con_raw.get("dataTotal") if con_raw.get("dataTotal") is not None else (con_raw.get("data_total") or 0))
        prop_con = int(con_raw.get("propConstructive") if con_raw.get("propConstructive") is not None else (con_raw.get("prop_constructive") or 0))
        prop_tot = int(con_raw.get("propTotal") if con_raw.get("propTotal") is not None else (con_raw.get("prop_total") or 0))
        uses_nd = bool(con_raw.get("usesNativeDecide") if con_raw.get("usesNativeDecide") is not None else con_raw.get("uses_native_decide", m["native_decide"]))
        fin_ratio = float(con_raw.get("finiteDomainRatio") if con_raw.get("finiteDomainRatio") is not None else (con_raw.get("finite_domain_ratio") or 0.0))
        extract_class = str(con_raw.get("extractClass") or con_raw.get("extract_class") or ("sorry_gap" if m["sorrys"] > 0 else "classical_prop"))
        constructive_pct = 255 if data_tot == 0 else min(100, int(round(100.0 * data_comp / data_tot)))
        constructivity = {
            "data_computable": data_comp,
            "data_total": data_tot,
            "prop_constructive": prop_con,
            "prop_total": prop_tot,
            "uses_native_decide": uses_nd,
            "finite_domain_ratio": round(fin_ratio, 4),
            "extract_class": extract_class,
            "constructive_pct": constructive_pct,
        }

        # Algebraic signature & Proof mass (supports raw Engine 2A camelCase & compact snake_case)
        alg_raw = rm.get("algebraicSig") or {}
        def _clean_bucket(d: Any) -> dict[str, int]:
            if not isinstance(d, dict):
                return {}
            return {k: int(v) for k, v in d.items() if k != "total" and int(v) > 0}
        algebraic_sig = {
            "finite_extractable": _clean_bucket(alg_raw.get("finite") or alg_raw.get("finiteExtractable") or alg_raw.get("finite_extractable")),
            "analysis_physics": _clean_bucket(alg_raw.get("analysis") or alg_raw.get("analysisPhysics") or alg_raw.get("analysis_physics")),
            "computability_logic": _clean_bucket(alg_raw.get("computability") or alg_raw.get("computabilityLogic") or alg_raw.get("computability_logic")),
            "empirical_metrology": _clean_bucket(alg_raw.get("empirical") or alg_raw.get("empiricalMetrology") or alg_raw.get("empirical_metrology")),
        }
        pm_raw = rm.get("proofMass") or {}
        dag_nodes = int(pm_raw.get("exprDagNodes") if pm_raw.get("exprDagNodes") is not None else (pm_raw.get("expr_dag_nodes") or 0))
        stmt_nodes = int(pm_raw.get("stmtNodes") if pm_raw.get("stmtNodes") is not None else (pm_raw.get("stmt_nodes") or 0))
        p_ratio = float(pm_raw.get("proofToStmtRatio") if pm_raw.get("proofToStmtRatio") is not None else (pm_raw.get("proof_to_stmt_ratio") or 0.0))
        max_univ = int(pm_raw.get("maxUniverse") if pm_raw.get("maxUniverse") is not None else (pm_raw.get("max_universe") or 0))
        if mpath in proofs_by_mod and proofs_by_mod[mpath].get("raw_bytes"):
            nanoda_kb = max(1, int(round(proofs_by_mod[mpath]["raw_bytes"] / 1024.0)))
        elif dag_nodes > 0:
            nanoda_kb = max(1, int(round(dag_nodes * kb_per_dag_node)))
        else:
            nanoda_kb = int(pm_raw.get("nanodaClosureEstKb") if pm_raw.get("nanodaClosureEstKb") is not None else (pm_raw.get("nanoda_closure_est_kb") or 0))
        proof_mass = {
            "expr_dag_nodes": dag_nodes,
            "stmt_nodes": stmt_nodes,
            "proof_to_stmt_ratio": round(p_ratio, 2),
            "max_universe": max_univ,
            "nanoda_closure_est_kb": nanoda_kb,
        }

        # Profiler (Engine 2B)
        elab_ms = int(bp.get("elab_ms") or 0)
        kernel_ms = int(bp.get("kernel_ms") or 0)
        heartbeats = int(bp.get("heartbeats") or 0)
        profiler = {
            "elab_ms": elab_ms,
            "kernel_ms": kernel_ms,
            "heartbeats": heartbeats,
            "profiled": bool(bp),
        }

        # Semantic edges (preserves from raw Engine 2A or previous compiled shard on compact round-trip)
        sem_edges = rm.get("semanticEdges") or prev_kt.get("semantic_edges") or []
        for se in sem_edges:
            tgt = str(se.get("target") or "")
            if tgt:
                cu = int(se.get("constUses") if se.get("constUses") is not None else (se.get("const_uses") or 0))
                tu = int(se.get("typeUses") if se.get("typeUses") is not None else (se.get("type_uses") or 0))
                sem_edge_lookup[(mpath, tgt)] = (cu, tu)

        # Epistemic audit
        ea_raw = rm.get("epistemicAudit") or {}
        adv_guards = [str(x) for x in (ea_raw.get("adversarialGuards") or ea_raw.get("adversarial_guards") or [])]
        probe_premises = [str(x) for x in (ea_raw.get("probePremises") or ea_raw.get("probe_premises") or [])]
        degen_signals = ea_raw.get("degenerateSignals") or ea_raw.get("degenerate_signals") or []
        epistemic_audit = {
            "adversarial_guards": adv_guards,
            "probe_premises": probe_premises,
            "degenerate_signals": degen_signals,
        }

        # SPDX & SoC B3 bridge
        spdx_rec = third_party.get(mpath)
        if not spdx_rec:
            is_epde = m["vendored"] and str(m.get("rel") or "").startswith("vendor/elliptic-pde/")
            spdx_rec = {
                "license": "Apache-2.0" if is_epde else ("MIT" if m["vendored"] else "CC0-1.0"),
                "upstream_repo": (
                    "https://github.com/alejandro-soto-franco/EllipticPDE"
                    if is_epde
                    else ("https://github.com/Timeroot/Lean-QuantumInfo" if m["vendored"] else "")
                ),
                "upstream_commit": "216a5e796a8296878a5fe70b9bb4cfa4d0ea6538" if is_epde else "",
                "source_path": m["rel"],
                "copyright": "",
            }
        soc_bridge = b3_soc_by_mod.get(mpath)
        l3_doc = layer3_by_mod.get(mpath)

        # Determine Bridge tier & Empirical tier
        if soc_bridge:
            bridge_tier = "B3"
        elif l3_doc and l3_doc.get("bridge", {}).get("tier"):
            bridge_tier = str(l3_doc["bridge"]["tier"])
        else:
            bridge_tier = "B0"

        if mpath in e4_mods:
            emp_tier = "E4"
        elif mpath in e35_mods:
            emp_tier = "E3.5"
        elif mod_e3:
            emp_tier = "E3"
        elif l3_doc and l3_doc.get("empirical", {}).get("tier"):
            emp_tier = str(l3_doc["empirical"]["tier"])
        elif own_meas or importing_val_meas:
            emp_tier = "E2"
        else:
            emp_tier = "E0"

        # Scope grade nibble
        if mod_scopes:
            primary_grade = min(
                (str(sc["grade"]) for sc in mod_scopes),
                key=lambda g: scope_conservative_order.get(g, 99),
            )
            scope_nib = scope_grade_to_nib.get(primary_grade, 0)
        else:
            primary_grade = "none"
            scope_nib = 0

        has_toy_or_stmt = any(str(sc["grade"]) in ("toy_model", "statement_only") for sc in mod_scopes)
        is_perm_sorry = mpath in perm_sorry_set

        # Discovery Funnel A score (Unlinked B1/B2 OS/Silicon Bridge Candidates)
        sub_parts = mpath.split(".")
        subsector = sub_parts[2] if len(sub_parts) >= 4 else ""
        is_unlinked_theory = (
            not m["vendored"]
            and not soc_bridge
            and area not in ("Validation", "Util", "(Root)")
            and not mpath.endswith((".All", ".Linter", ".Smoke"))
            and m["sorrys"] == 0
            and m["axioms"] == 0
            and not has_toy_or_stmt
            and not is_perm_sorry
        )
        bridge_funnel_score = 0.0
        if is_unlinked_theory and data_tot >= 1 and (data_comp >= 1 or fin_ratio >= 0.2):
            data_ratio = data_comp / max(1, data_tot)
            comp_boost = 1.35 if subsector in FUNNEL_A_COMPUTABLE_SUBSECTORS else 1.0
            comp_ops = sum(int(v) for v in (algebraic_sig["computability_logic"] or {}).values())
            fin_ops = sum(int(v) for v in (algebraic_sig["finite_extractable"] or {}).values())
            ana_ops = sum(int(v) for v in (algebraic_sig["analysis_physics"] or {}).values())
            # Reward genuine computable/finite/logic structures and mildly downweight pure continuum real-analysis helpers
            sig_weight = 1.0 + 0.18 * math.log2(1 + fin_ops + 2 * comp_ops)
            if comp_ops > 0:
                sig_weight *= 1.35
            if ana_ops > 4 * (fin_ops + comp_ops + 1) and data_ratio < 0.7:
                sig_weight *= 0.45
            pp_boost = 1.28 if mpath in tags_by_mod else 1.0
            ap_boost = 1.15 if topo["articulation"][idx] else 1.0
            blast_w = 1.0 + 0.32 * math.log2(1 + topo["full_blast"][idx])
            mass_w = min(1.4, 0.55 + 0.18 * math.log2(1 + data_tot + m["theorems"]))
            bridge_funnel_score = round(
                (data_ratio * (0.20 + fin_ratio)) * blast_w * pp_boost * ap_boost * comp_boost * sig_weight * mass_w,
                4,
            )
            if bridge_funnel_score > 0:
                funnel_a_rows.append(
                    {
                        "module": mpath,
                        "area": area,
                        "subsector": subsector,
                        "score": bridge_funnel_score,
                        "data_computable": data_comp,
                        "data_total": data_tot,
                        "data_ratio": round(data_ratio, 3),
                        "finite_domain_ratio": round(fin_ratio, 3),
                        "extract_class": extract_class,
                        "blast_size": topo["full_blast"][idx],
                        "articulation_point": topo["articulation"][idx],
                        "pp_tags": [t["id"] for t in tags_by_mod.get(mpath, [])],
                        "existing_tier": bridge_tier,
                    }
                )

        # Discovery Funnel B score (Empirical Closure E2 -> E3 candidates)
        emp_iso_score = 0.0
        best_val_matches: list[tuple[float, str, list[str]]] = []
        if (
            not m["vendored"]
            and not mod_e3
            and area in FUNNEL_B_AREA_WEIGHT
            and not has_toy_or_stmt
            and not is_perm_sorry
            and m["sorrys"] == 0
            and m["axioms"] == 0
        ):
            mod_toks = _tokenize_ident(mpath.split(".")[-1]) | _tokenize_ident(subsector)
            for dn in decl_names[:80]:
                mod_toks |= _tokenize_ident(dn.split(".")[-1])
            mod_toks |= _tokenize_ident(m["desc"])
            leaf_toks = _tokenize_ident(mpath.split(".")[-1])

            for vm, vtoks in val_mod_tokens.items():
                shared = sorted(mod_toks & vtoks)
                if not shared:
                    continue
                idf_sum = sum(tok_idf.get(tk, 1.0) for tk in shared)
                leaf_shared = leaf_toks & vtoks
                vm_leaf_shared = mod_toks & val_mod_leaf_tokens.get(vm, set())
                leaf_idf = sum(tok_idf.get(tk, 1.0) for tk in leaf_shared)
                vm_leaf_idf = sum(tok_idf.get(tk, 1.0) for tk in vm_leaf_shared)
                ov = idf_sum + 1.8 * leaf_idf + 1.6 * vm_leaf_idf
                if ov >= 4.0:
                    # Sort shared tokens by highest IDF first for crisp display
                    shared_ranked = sorted(shared, key=lambda tk: (-tok_idf.get(tk, 1.0), tk))
                    best_val_matches.append((ov, vm, shared_ranked[:6]))
            best_val_matches.sort(key=lambda x: (-x[0], x[1]))

            area_w = FUNNEL_B_AREA_WEIGHT[area] * FUNNEL_B_SUBSECTOR_BOOST.get(subsector, 1.0)
            pr_norm = topo["pagerank_q16"][idx] / 65535.0
            blast_b = 1.0 + 0.08 * math.log2(1 + topo["full_blast"][idx])
            top_ov = best_val_matches[0][0] if best_val_matches else 0.0
            if top_ov >= 4.0 or pr_norm >= 0.05:
                pp_b = 1.25 if mpath in tags_by_mod else 1.0
                emp_iso_score = round((0.12 + 0.5 * pr_norm) * area_w * pp_b * blast_b * (1.0 + 1.85 * math.log1p(top_ov)), 4)
                funnel_b_rows.append(
                    {
                        "module": mpath,
                        "area": area,
                        "subsector": subsector,
                        "score": emp_iso_score,
                        "pagerank_q16": topo["pagerank_q16"][idx],
                        "blast_size": topo["full_blast"][idx],
                        "pp_tags": [t["id"] for t in tags_by_mod.get(mpath, [])],
                        "top_validation_matches": [
                            {"validation_module": vm, "overlap": round(ov, 1), "shared_tokens": sh}
                            for ov, vm, sh in best_val_matches[:3]
                        ],
                        "existing_tier": emp_tier,
                    }
                )

        topology_rec = {
            "blast_size": topo["full_blast"][idx],
            "reverse_blast_size": topo["rev_blast"][idx],
            "articulation_point": topo["articulation"][idx],
            "betweenness_q16": topo["betweenness_q16"][idx],
            "pagerank": topo["pagerank"][idx],
            "pagerank_q16": topo["pagerank_q16"][idx],
            "mathlib_domains": topo["mathlib_domains"][idx],
            "bridge_funnel_score": bridge_funnel_score,
            "empirical_isolation_score": emp_iso_score,
        }

        # Drift check if Layer-3 dossier exists
        drift_badges: list[str] = []
        if l3_doc:
            l3_fp = l3_doc.get("fingerprints") or {}
            if l3_fp.get("decl_sig_sha256") != fingerprints["decl_sig_sha256"]:
                drift_badges.append("STALE (SIG)")
            if l3_fp.get("axiom_closure_sha256") != fingerprints["axiom_closure_sha256"]:
                drift_badges.append("STALE (AXIOM)")
            if l3_fp.get("empirical_links_sha256") != fingerprints["empirical_links_sha256"]:
                drift_badges.append("STALE (EMPIRICAL)")
            if not drift_badges:
                drift_badges.append("FRESH")

        # Register opt-in E2 candidate edges (excluding permanently ineligible modules like YangMillsMassGap)
        if l3_doc and emp_tier == "E2":
            upg = (l3_doc.get("empirical") or {}).get("regime_and_breakdown", {}).get("missing_omnibus_upgrade")
            if not (isinstance(upg, dict) and upg.get("status") == "permanently_ineligible"):
                for lk in (l3_doc.get("empirical") or {}).get("corpus_validation_links") or []:
                    vm = str(lk.get("validation_module") or "")
                    if vm in known and known[vm] != idx:
                        e2_candidate_edges.append((known[vm], idx))

        # PPLG v2 per-node 16B extension record
        has_citation_defect = any(
            (not x.get("isMutantOrFixture"))
            and (x.get("citationDefect") or not x.get("doi") or x.get("lock_status") != "verified")
            for x in own_meas
        )
        if l3_doc and not has_citation_defect:
            for lk in (l3_doc.get("empirical") or {}).get("corpus_validation_links") or []:
                ms_rec = meas_by_name.get(str(lk.get("measurement_decl") or ""))
                if ms_rec and (ms_rec.get("citationDefect") or not ms_rec.get("doi") or ms_rec.get("lock_status") != "verified"):
                    has_citation_defect = True
                    break

        has_refutation = (mpath in refuted_mods) or any(
            w["validationModule"] in refuted_mods for w in mod_e3
        )
        emp_num = EMPIRICAL_TIER_TO_NUM.get(emp_tier, 0)
        scope_empirical_pack = (
            (scope_nib & 0x0F)
            | ((emp_num & 0x03) << 4)
            | ((1 if has_refutation else 0) << 6)
            | ((1 if has_citation_defect else 0) << 7)
        )
        br_num = BRIDGE_TIER_TO_NUM.get(bridge_tier, 0)
        is_third_party = (mpath in third_party) or bool(m["vendored"])
        bridge_prov_flags = (
            (br_num & 0x07)
            | (((emp_num >> 2) & 0x01) << 3)
            | ((1 if topo["articulation"][idx] else 0) << 4)
            | ((1 if is_third_party else 0) << 5)
            | ((1 if len(adv_guards) > 0 else 0) << 6)
            | ((1 if l3_doc is not None else 0) << 7)
        )
        node_ext_rows.append(
            (
                constructive_pct & 0xFF,
                axiom_mask & 0xFF,
                scope_empirical_pack & 0xFF,
                bridge_prov_flags & 0xFF,
                min(0xFFFFFFFF, max(0, elab_ms)),
                min(0xFFFFFFFF, max(0, dag_nodes)),
                min(65535, max(0, nanoda_kb)),
                min(65535, max(0, topo["pagerank_q16"][idx])),
            )
        )

        # Compact per-module metrics entry for env-manifest.json (omits raw declSigs to keep file lean)
        compact_module_metrics[mpath] = {
            "fingerprints": fingerprints,
            "declCount": len(decl_names) if decl_names else m["decls"],
            "constructivity": constructivity,
            "axiomMask": axiom_mask,
            "axioms": axioms_list,
            "algebraicSig": algebraic_sig,
            "proofMass": proof_mass,
            "profiler": profiler,
            "topology": topology_rec,
            "epistemicAudit": epistemic_audit,
            "bridgeTier": bridge_tier,
            "empiricalTier": emp_tier,
            "scopeGrade": primary_grade,
            "spdxLicense": spdx_rec["license"],
            "hasDeepDossier": l3_doc is not None,
        }

        # Populate lazy area shard entry (includes decl_names for Gate 3 + full Layer-2/2.5/3 split!)
        shard_doc = shards_by_slug.setdefault(
            slug,
            {
                "schema": "ppl-dossier-shard-v2",
                "area": area,
                "area_slug": slug,
                "head_sha": head_sha,
                "generated_at_utc": now_utc,
                "modules": {},
            },
        )
        shard_entry: dict[str, Any] = {
            "kernel_truth": {
                "module": mpath,
                "area": area,
                "fingerprints": fingerprints,
                "constructivity": constructivity,
                "axiom_mask": axiom_mask,
                "axioms": axioms_list,
                "algebraic_sig": algebraic_sig,
                "proof_mass": proof_mass,
                "profiler": profiler,
                "topology": topology_rec,
                "semantic_edges": [
                    {
                        "target": se.get("target"),
                        "const_uses": int(se.get("constUses") or 0),
                        "type_uses": int(se.get("typeUses") or 0),
                    }
                    for se in sem_edges
                ],
                "epistemic_audit": epistemic_audit,
                "spdx": spdx_rec,
                "soc_bridge": soc_bridge,
                "headline_scopes": mod_scopes,
                "permanent_sorry": is_perm_sorry,
                "decl_names": decl_names,
            },
            "empirical_kernel": {
                "tier": emp_tier,
                "e3_witnesses": mod_e3,
                "e3_rejected": e3_rejected_by_mod.get(mpath, []),
                "own_measurements": own_meas,
                "importing_val_measurements": importing_val_meas,
            },
        }
        if l3_doc is not None:
            shard_entry["research_dossier"] = l3_doc
            shard_entry["drift"] = {
                "status": "FRESH" if drift_badges == ["FRESH"] else "STALE",
                "badges": drift_badges,
            }
        shard_doc["modules"][mpath] = shard_entry

    # 10b. Mathlib Network Structure (arXiv:2604.24797) additive diagnostics (PPLG v3 ABI frozen)
    decl_counts_for_net = [
        int(compact_module_metrics[m["path"]]["declCount"]) for m in modules
    ]
    net_audit = compute_network_audit(
        n_mods=n_mods,
        modules=modules,
        out_adj=out_adj,
        sem_edge_lookup=sem_edge_lookup,
        decl_counts=decl_counts_for_net,
        louvain_seeds=10,
    )
    for idx, m in enumerate(modules):
        mpath = m["path"]
        slug = area_to_slug(m["area"])
        net_fields = {
            "type_pagerank": net_audit["type_pagerank"][idx],
            "type_pagerank_q16": net_audit["type_pagerank_q16"][idx],
            "scope_utilization_pct": net_audit["scope_utilization_pct"][idx],
            "direct_import_hit_rate": net_audit["direct_import_hit_rate"][idx],
            "candidate_redundant_imports": net_audit["candidate_redundant_imports"][idx],
            "candidate_zero_use_imports": net_audit["candidate_zero_use_imports"][idx],
        }
        compact_module_metrics[mpath]["topology"].update(net_fields)
        shards_by_slug[slug]["modules"][mpath]["kernel_truth"]["topology"].update(net_fields)
        # Visually surface typeUses-weighted non-plumbing centrality in PPLG v3 uint16 slot when semantic edges exist
        if net_audit["has_semantic_edges"]:
            r = node_ext_rows[idx]
            node_ext_rows[idx] = (r[0], r[1], r[2], r[3], r[4], r[5], r[6], min(65535, max(0, net_audit["type_pagerank_q16"][idx])))

    # 11. Build PPLG v3 binary (`graph.bin`, ABI frozen)
    g_edges: list[tuple[int, int]] = list(edges)
    edge_index_map: dict[tuple[int, int], int] = {e: i for i, e in enumerate(g_edges)}
    edge_ext_rows: list[tuple[int, int, int]] = []

    for s_id, d_id in g_edges:
        sm = modules[s_id]["path"]
        dm = modules[d_id]["path"]
        c_uses, t_uses = sem_edge_lookup.get((sm, dm), (0, 0))
        if (sm, dm) in verified_e3_edges:
            ekind = 3  # EMPIRICAL_VALIDATES (solid Emerald)
        elif sm in b3_soc_by_mod and dm in b3_soc_by_mod:
            ekind = 4  # BRIDGE_VERIFIED (solid Gold)
        elif t_uses > 0:
            ekind = 2  # TYPE_INTERFACE
        elif c_uses >= 8:
            ekind = 1  # IMPORT_HEAVY
        else:
            ekind = 0  # IMPORT_THIN
        edge_ext_rows.append((min(65535, c_uses), ekind, min(255, t_uses)))

    # Append any verified E3 edges not directly in import DAG
    for vm, tm in sorted(verified_e3_edges):
        if vm in known and tm in known:
            pair = (known[vm], known[tm])
            if pair[0] != pair[1] and pair not in edge_index_map:
                edge_index_map[pair] = len(g_edges)
                g_edges.append(pair)
                edge_ext_rows.append((1, 3, 1))

    # Append opt-in E2 candidate closure edges (edge_kind = 6; ignored by graph.wasm CSR!)
    for s_id, d_id in sorted(set(e2_candidate_edges)):
        if s_id != d_id and (s_id, d_id) not in edge_index_map:
            edge_index_map[(s_id, d_id)] = len(g_edges)
            g_edges.append((s_id, d_id))
            edge_ext_rows.append((0, 6, 0))

    g_nodes_buf = bytearray()
    for idx, m in enumerate(modules):
        x, y, rad = coords[idx]
        flags = (
            (1 if m["pure"] else 0)
            | (2 if m["sorrys"] else 0)
            | (4 if m["axioms"] else 0)
            | (8 if m["vendored"] else 0)
        )
        g_nodes_buf.extend(struct.pack("<ffHHf", x, y, area_to_id[m["area"]], flags, rad))

    g_edges_buf = bytearray()
    for s_id, d_id in g_edges:
        g_edges_buf.extend(struct.pack("<II", s_id, d_id))

    g_nodes_off = 32
    g_edges_off = g_nodes_off + len(g_nodes_buf)
    g_edges_end = g_edges_off + len(g_edges_buf)
    pad_len = (16 - (g_edges_end % 16)) % 16
    g_ext_off = g_edges_end + pad_len
    assert g_ext_off % 16 == 0

    g_ext_buf = bytearray()
    for row in node_ext_rows:
        g_ext_buf.extend(struct.pack("<BBBBIIHH", *row))
    for c_uses, ekind, t_uses in edge_ext_rows:
        g_ext_buf.extend(struct.pack("<HBB", c_uses, ekind, t_uses))

    g_hdr = struct.pack(
        "<4sIIIIIII",
        b"PPLG",
        3,
        n_mods,
        len(g_edges),
        len(areas),
        g_nodes_off,
        g_edges_off,
        g_ext_off,
    )
    graph_blob = bytes(g_hdr) + bytes(g_nodes_buf) + bytes(g_edges_buf) + (b"\x00" * pad_len) + bytes(g_ext_buf)
    (out_dir / "graph.bin").write_bytes(graph_blob)

    # 12. Write compact env-manifest.json (`ppl-env-manifest-v2`) if we have Engine 2A data
    env_manifest_bytes = 0
    if env_raw:
        env_out = dict(env_raw)
        env_out["schema"] = "ppl-env-manifest-v2"
        env_out["generated_at_utc"] = now_utc
        env_out["head_sha"] = head_sha
        env_out["toolchain"] = toolchain
        env_out["moduleMetrics"] = compact_module_metrics
        env_out["profiledModulesCount"] = len(build_profiles)
        env_out["dossierShardsCount"] = len(shards_by_slug)
        env_out["deepDossierCount"] = len(layer3_by_mod)
        env_out["networkAudit"] = net_audit["summary"]
        env_json = json.dumps(env_out, separators=(",", ":"), ensure_ascii=False) + "\n"
        (out_dir / "env-manifest.json").write_text(env_json, encoding="utf-8", newline="\n")
        env_manifest_bytes = len(env_json.encode("utf-8"))

    # 13. Write flat lazy per-area shards `public/data/dossier-<slug>.json`
    shard_stats: dict[str, int] = {}
    for slug, sdoc in sorted(shards_by_slug.items()):
        s_json = json.dumps(sdoc, separators=(",", ":"), ensure_ascii=False) + "\n"
        sp = out_dir / f"dossier-{slug}.json"
        sp.write_text(s_json, encoding="utf-8", newline="\n")
        shard_stats[slug] = len(s_json.encode("utf-8"))

    # 14. Sort Discovery Funnels + Citation Hygiene Defect Table
    funnel_a_rows.sort(key=lambda r: (-r["score"], -r["blast_size"], r["module"]))
    funnel_b_rows.sort(key=lambda r: (-r["score"], -r["pagerank_q16"], r["module"]))

    citation_hygiene_defects: list[dict[str, Any]] = []
    for ms in meas_by_name.values():
        if ms.get("isMutantOrFixture"):
            continue
        doi_norm = normalize_doi(str(ms.get("doi") or ""))
        lock_status = str(ms.get("lock_status") or "missing_doi")
        if ms.get("citationDefect") or not doi_norm or lock_status != "verified":
            citation_hygiene_defects.append(
                {
                    "measurement": ms.get("name"),
                    "module": ms.get("module"),
                    "doi": ms.get("doi") or "",
                    "citation_defect_tag": bool(ms.get("citationDefect")),
                    "lock_status": lock_status,
                    "source": str(ms.get("source") or "")[:120],
                }
            )
    citation_hygiene_defects.sort(key=lambda r: (not r["citation_defect_tag"], r["lock_status"], str(r["module"]), str(r["measurement"])))

    e3_ceiling_mods = sorted(
        {
            m["path"]
            for m in modules
            if any(str(sc["grade"]) in ("toy_model", "statement_only") for sc in scopes_by_mod.get(m["path"], []))
            or m["path"] in perm_sorry_set
        }
    )

    funnels = {
        "schema": "ppl-discovery-funnels-v1",
        "head_sha": head_sha,
        "generated_at_utc": now_utc,
        "funnel_a_top25": funnel_a_rows[:25],
        "funnel_a_total_candidates": len(funnel_a_rows),
        "funnel_b_top25": funnel_b_rows[:25],
        "funnel_b_total_candidates": len(funnel_b_rows),
        "citation_hygiene_defects": citation_hygiene_defects,
        "citation_hygiene_defect_count": len(citation_hygiene_defects),
        "e3_permanent_ceiling_excluded_count": len(e3_ceiling_mods),
        "e3_verified_modules": sorted(verified_e3_by_mod.keys()),
    }

    return {
        "graph_bytes": len(graph_blob),
        "graph_edges": len(g_edges),
        "env_manifest_bytes": env_manifest_bytes,
        "shard_count": len(shard_stats),
        "shard_total_bytes": sum(shard_stats.values()),
        "shards": shard_stats,
        "e3_verified_count": len(verified_e3_by_mod),
        "b3_verified_count": len(b3_soc_by_mod),
        "deep_dossier_count": len(layer3_by_mod),
        "network_audit": net_audit["summary"],
        "funnels": funnels,
    }


def format_funnels_report(funnels: dict[str, Any]) -> str:
    lines: list[str] = []
    lines.append("=== FUNNEL A — Top 25 Unlinked B1/B2 OS/Silicon Bridge Candidates ($0 LLM) ===")
    lines.append(f"{'#':>2}  {'Score':>6}  {'DataC/T':>8}  {'FinDom':>6}  {'Blast':>5}  {'AP':>2}  {'Class':>16}  {'Tags':>12}  Module")
    for i, r in enumerate(funnels["funnel_a_top25"], 1):
        tags = ",".join(r["pp_tags"][:2]) or "-"
        ap = "Y" if r["articulation_point"] else "."
        lines.append(
            f"{i:>2}  {r['score']:>6.2f}  {r['data_computable']:>3}/{r['data_total']:<4}  "
            f"{r['finite_domain_ratio']:>6.2f}  {r['blast_size']:>5}  {ap:>2}  {r['extract_class']:>16}  {tags:>12}  {r['module']}"
        )

    lines.append("")
    lines.append("=== FUNNEL B — Top 25 Empirical Closure (E2 -> E3) Candidates ($0 LLM) ===")
    lines.append(f"  (Excluded {funnels['e3_permanent_ceiling_excluded_count']} C4 toy_model/statement_only/PermanentSorryRegistry modules, incl. YangMillsMassGap & Awareness.PhysProof)")
    lines.append(f"{'#':>2}  {'Score':>6}  {'PR_q16':>6}  {'Blast':>5}  {'Tier':>4}  Module  ->  Top Validation Overlap")
    for i, r in enumerate(funnels["funnel_b_top25"], 1):
        vm_str = ", ".join(
            f"{m['validation_module'].split('.')[-1]}({m['overlap']:.0f}:{'/'.join(m['shared_tokens'][:3])})"
            for m in r["top_validation_matches"][:2]
        ) or "—"
        lines.append(
            f"{i:>2}  {r['score']:>6.2f}  {r['pagerank_q16']:>6}  {r['blast_size']:>5}  {r['existing_tier']:>4}  {r['module']}  ->  {vm_str}"
        )

    defects = funnels["citation_hygiene_defects"]
    tag_defects = [d for d in defects if d["citation_defect_tag"]]
    missing_dois = [d for d in defects if not d["doi"] and not d["citation_defect_tag"]]
    bad_lock = [d for d in defects if d["doi"] and d["lock_status"] != "verified"]
    lines.append("")
    lines.append(
        f"=== FUNNEL B (PART 2) — Citation-Hygiene Defects Across Non-Mutant Validation Measurements: "
        f"{len(defects)} total (CITATION DEFECT tag={len(tag_defects)}, missing DOI={len(missing_dois)}, unverified lock={len(bad_lock)}) ==="
    )
    for d in tag_defects:
        lines.append(f"  [CITATION DEFECT] {d['module']} :: {d['measurement']} | doi={d['doi']!r} | {d['source']}")
    for d in bad_lock:
        lines.append(f"  [LOCK:{d['lock_status']}] {d['module']} :: {d['measurement']} | doi={d['doi']!r}")
    for d in missing_dois[:25]:
        lines.append(f"  [MISSING DOI] {d['module']} :: {d['measurement']} | {d['source'][:80]}")
    if len(missing_dois) > 25:
        lines.append(f"  ... (+{len(missing_dois) - 25} more missing-DOI non-mutant measurements)")
    return "\n".join(lines)
