#!/usr/bin/env python3
"""Data for #lab/noise: DESI DR2 BAO and Pantheon+ in the form the page's WebAssembly core needs.

    git clone https://github.com/CobayaSampler/bao_data
    git clone https://github.com/CobayaSampler/sn_data
    python3 scripts/build_noise_data.py --bao bao_data --sn sn_data

Writes crates/physproof-noise/src/data.bin (little-endian f64, in the order of `pack` below) and
tests/fixtures/lab_noise_reference.json. Both come from the test's own analysis script, scripts/counting_noise_test.py, so the browser's numbers can be compared with it.

The supernova likelihood is quadratic in ln D on the grid of the analysis. The 1,590 magnitudes and their covariance
therefore enter only through one matrix, two vectors and three numbers, without loss. No single supernova can be read back.
"""

import argparse
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
CRATE = ROOT / "crates" / "physproof-noise"
sys.path.insert(0, str(ROOT / "scripts"))
import counting_noise_test as test  # noqa: E402

SN_NODES = 61  # grid nodes that the supernovae reach, z < 2.33
BIN_EDGES = np.array([0.01, 0.015, 0.02, 0.025, 0.03, 0.04, 0.06, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.42, 0.5, 0.6, 0.75, 1.0, 1.4, 2.3])


def best_constant(likelihood, grid):
    """Omega_m of the constant with the smallest chi^2, and that chi^2 as (BAO, supernovae)."""
    low, high = 0.2, 0.45
    for _ in range(6):
        omega = np.linspace(low, high, 201)
        chi2 = sum(parts(likelihood, *test.constant_lambda(omega, grid)))
        i = int(np.argmin(chi2))
        low, high = omega[max(i - 2, 0)], omega[min(i + 2, 200)]
    return omega[i]


def parts(likelihood, distance, e_today):
    """chi^2 of the BAO and of the supernovae, each at its best scale, from the likelihood of the script."""
    zero = likelihood.bao_inverse
    ln_ratio = np.empty_like(distance)
    ln_ratio[:, 0] = -np.log(e_today)
    ln_ratio[:, 1:] = np.log(distance[:, 1:] / likelihood.grid.z_late[1:])
    chi2_sn = (
        np.einsum("ij,jk,ik->i", ln_ratio, likelihood.sn_matrix, ln_ratio)
        - 2 * ln_ratio @ likelihood.sn_vector
        + likelihood.sn_constant
    )
    model = predictions(likelihood, distance, ln_ratio)
    quadratic = np.einsum("ij,jk,ik->i", model, zero, model)
    linear = model @ (zero @ likelihood.bao)
    return likelihood.bao @ zero @ likelihood.bao - linear**2 / quadratic, chi2_sn


def predictions(likelihood, distance, ln_ratio):
    model = np.empty((len(distance), len(likelihood.z_bao)))
    for j, (z, kind) in enumerate(zip(likelihood.z_bao, likelihood.kind)):
        i, w = likelihood._weights(z)
        transverse = z * np.exp(ln_ratio[:, i[0]] * (1 - w[0]) + ln_ratio[:, i[0] + 1] * w[0])
        radial = np.diff(distance, axis=1) @ likelihood.radial_weight[j] * likelihood.radial_reference[j]
        model[:, j] = {"DM_over_rs": transverse, "DH_over_rs": radial, "DV_over_rs": np.cbrt(z * transverse**2 * radial)}[kind]
    return model


def supernova_offset(grid, z, z_hel, magnitude, inverse):
    """The best common offset is (constant - vector . ln_ratio) / weight."""
    u = np.log1p(z) / grid.step
    i = np.minimum(u.astype(int), grid.late - 1)
    projection = np.zeros((len(z), grid.late + 1))
    projection[np.arange(len(z)), i] = 1 - (u - i)
    projection[np.arange(len(z)), i + 1] += u - i
    projection *= 5 / test.LN10
    residual = magnitude - 5 / test.LN10 * np.log(z * (1 + z_hel))
    column = inverse @ np.ones(len(z))
    return projection, residual, projection.T @ column, residual @ column, column.sum()


def bins(z, difference, inverse):
    """Mean of the differences in each bin, weighted with the full covariance inside the bin. Errors of different bins are correlated."""
    index = np.digitize(z, BIN_EDGES) - 1
    design = (index[:, None] == np.arange(len(BIN_EDGES) - 1)).astype(float)
    value, error, centre = [], [], []
    covariance = np.linalg.inv(inverse)
    for column in design.T:
        inside = column > 0
        own = np.linalg.inv(covariance[np.ix_(inside, inside)])
        value.append((own @ difference[inside]).sum() / own.sum())
        error.append(own.sum() ** -0.5)
        centre.append(np.exp(np.log(z[inside]).mean()))
    return np.array(centre), np.array(value), np.array(error)


def pattern(k, size):
    """Fixed numbers that stand in for random ones. The page's test makes the same ones."""
    return 1.4 * np.sin(12.9898 * (k + 1) * np.arange(1, size + 1))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--bao", required=True)
    parser.add_argument("--sn", required=True)
    args = parser.parse_args()
    grid = test.Grid()
    supernovae = test.load_supernovae(args.sn, "pantheon")
    likelihood = test.Likelihood(grid, test.load_bao(args.bao), supernovae)
    assert not likelihood.sn_matrix[SN_NODES:].any() and not likelihood.sn_vector[SN_NODES:].any()

    omega = best_constant(likelihood, grid)
    distance, e_today = test.constant_lambda(omega, grid)
    ln_ratio = np.concatenate([[-np.log(e_today[0])], np.log(distance[0, 1:] / grid.z_late[1:])])
    projection, residual, vector, constant, weight = supernova_offset(grid, *supernovae)
    offset = (constant - vector @ ln_ratio) / weight
    centre, value, error = bins(supernovae[0], residual - projection @ ln_ratio - offset, supernovae[3])

    kinds = {"DV_over_rs": 0.0, "DM_over_rs": 1.0, "DH_over_rs": 2.0}
    ranges = np.array([test.TRACER_RANGE[round(z, 3)] for z in likelihood.z_bao])
    pack = [
        likelihood.z_bao, likelihood.bao, [kinds[k] for k in likelihood.kind], ranges[:, 0], ranges[:, 1],
        likelihood.bao_inverse.ravel(),
        np.sqrt(np.diag(np.linalg.inv(likelihood.bao_inverse))),
        likelihood.sn_matrix[:SN_NODES, :SN_NODES][np.triu_indices(SN_NODES)],
        likelihood.sn_vector[:SN_NODES], vector[:SN_NODES], [likelihood.sn_constant, constant, weight, omega],
        centre, value, error,
    ]
    flat = np.concatenate([np.asarray(p, dtype="<f8") for p in pack])
    (CRATE / "src" / "data.bin").write_bytes(flat.tobytes())

    ln_z, mean, sd = test.evidence_constant(likelihood, grid)
    reference = {
        "source": "scripts/build_noise_data.py",
        "supernovae": len(supernovae[0]),
        "constant": {"ln_z": ln_z, "omega_m": mean, "sd": sd, "best": omega, "chi2": [float(p[0]) for p in parts(likelihood, distance, e_today)]},
        "histories": [],
    }
    for alpha, x0 in ((0.004, 0.0), (0.008, 0.0), (0.012, 0.0), (0.02, 0.0), (0.001, 2.3), (0.003, 1.5)):
        for k in range(8):
            d, e, alive = test.simulate(alpha, pattern(k, grid.n + 1)[None], grid, x0)
            row = {"alpha": alpha, "x0": x0, "k": k, "completed": bool(alive[0])}
            if alive[0]:
                chi2 = parts(likelihood, d, e)
                row |= {"e_today": float(e[0]), "distance": float(d[0, 60]), "chi2": [float(p[0]) for p in chi2], "ln_l": float(likelihood(d, e)[0])}
            reference["histories"].append(row)
    out = ROOT / "tests" / "fixtures" / "lab_noise_reference.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(reference, indent=1) + "\n")
    print(f"{flat.size} numbers; constant: Omega_m = {omega:.4f}, chi2 = {reference['constant']['chi2']}, ln Z = {ln_z:.2f}")
    print("completed:", sum(r["completed"] for r in reference["histories"]), "of", len(reference["histories"]))
    print(np.round(np.c_[centre, value, error], 4))


if __name__ == "__main__":
    main()
