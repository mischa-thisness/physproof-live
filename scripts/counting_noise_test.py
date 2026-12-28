"""Is dark energy the counting noise of spacetime?  Evidence ratio against a constant Lambda.

Model ("Model 1" of Ahmed, Dodelson, Greene, Sorkin 2004; equations as in Das, Nasiri, Yazdi,
arXiv:2304.03819).  In units with c = 1 and H_m^2 = Omega_m H0^2:

    E^2(a) = a^-3 + a_eq a^-4 + x(a),      x = x0 + (8 pi alpha / 3) S / V,

where V is the 4-volume of the past light cone and S is a random walk whose variance grows by the
increase of V.  x0 = 0 is the tested hypothesis H1; x0 free is "constant plus noise" (H1b).

Usage:
    git clone https://github.com/CobayaSampler/bao_data
    git clone https://github.com/CobayaSampler/sn_data
    python counting_noise_test.py --bao bao_data --sn sn_data --sample pantheon --alpha 0.006 0.008 0.010
    python counting_noise_test.py ... --constant-max 6 --alpha 0.001 0.003      (H1b)

Corrected on 2026-12-28.  The first version took ln(D/z) at z = 0 from H today.  H today depends on the last random
number, which enters no distance on the grid.  So the supernovae below z = 0.02 could be fitted with a free number,
which favoured the noise by about one unit in ln B.  Now the first node lies at ln(1+z) = 0.01, and the default step is
0.01 instead of 0.02.  The published values: --step 0.005 --histories 10240, two seeds.
"""

import argparse
from pathlib import Path

import numpy as np
from scipy.special import ndtr

A_EQ = 1 / 3400.0
A_START = 1e-4
NODE = 0.02  # spacing in ln(1+z) of the nodes at which distances are compared with data
Z_MAX_LATE = 4.3
LN10 = np.log(10.0)

# Redshift range of each DESI DR2 tracer.  The line-of-sight distance is averaged over it,
# relative to a smooth reference model, so that a smooth model gives the value at z_eff.
TRACER_RANGE = {
    0.295: (0.1, 0.4),
    0.510: (0.4, 0.6),
    0.706: (0.6, 0.8),
    0.934: (0.8, 1.1),
    1.321: (1.1, 1.6),
    1.484: (0.8, 2.1),
    2.330: (2.0, 2.7),
}
REFERENCE_OMEGA_M = 0.3


def load_bao(folder):
    base = Path(folder) / "desi_bao_dr2"
    rows = [
        line.split()
        for line in (base / "desi_gaussian_bao_ALL_GCcomb_mean.txt").read_text().splitlines()
        if line and not line.startswith("#")
    ]
    z = np.array([float(r[0]) for r in rows])
    value = np.array([float(r[1]) for r in rows])
    kind = [r[2] for r in rows]
    covariance = np.loadtxt(base / "desi_gaussian_bao_ALL_GCcomb_cov.txt")
    return z, value, kind, np.linalg.inv(covariance)


def load_supernovae(folder, sample):
    """Return z (CMB frame), z (heliocentric), magnitudes up to a constant, inverse covariance."""
    folder = Path(folder)
    if sample == "pantheon":
        table = np.genfromtxt(
            folder / "PantheonPlus/Pantheon+SH0ES.dat", names=True, dtype=None, encoding=None
        )
        flat = np.loadtxt(folder / "PantheonPlus/Pantheon+SH0ES_STAT+SYS.cov")
        n = int(flat[0])
        keep = table["zHD"] > 0.01
        covariance = flat[1:].reshape(n, n)[np.ix_(keep, keep)]
        return table["zHD"][keep], table["zHEL"][keep], table["m_b_corr"][keep], np.linalg.inv(covariance)
    if sample == "union3":
        table = np.loadtxt(folder / "Union3/lcparam_full.txt", usecols=(1, 2, 4))
        flat = np.loadtxt(folder / "Union3/mag_covmat.txt")
        n = int(flat[0])
        return table[:, 0], table[:, 1], table[:, 2], np.linalg.inv(flat[1:].reshape(n, n))
    if sample == "des":
        table = np.genfromtxt(folder / "DES-Dovekie/DES-Dovekie_HD.csv", names=True, delimiter=",")
        packed = np.load(folder / "DES-Dovekie/covtot_inv_000.npz")
        n = int(packed["nsn"][0])
        inverse = np.zeros((n, n))
        inverse[np.triu_indices(n)] = packed["cov"]
        inverse = inverse + inverse.T - np.diag(np.diag(inverse))
        return table["zHD"], table["zHEL"], table["MU"], inverse
    raise ValueError(sample)


class Grid:
    """Uniform grid in ln a from A_START to today; index 0 is the start.

    Distances are kept at ln(1+z) = NODE/2, NODE, 2 NODE, 3 NODE, ...
    """

    def __init__(self, step=0.01):
        half = int(round(NODE / 2 / step))
        if not np.isclose(half * step, NODE / 2):
            raise ValueError(f"the step must be {NODE / 2} divided by a whole number")
        self.step = step
        self.n = int(round(-np.log(A_START) / step))
        self.ln_a = -step * np.arange(self.n, -1, -1.0)
        self.late = int(round(np.log(1 + Z_MAX_LATE) / NODE))
        self.nodes = np.r_[0.5, 1 : self.late + 1]  # in units of NODE
        self.z_late = np.exp(NODE * self.nodes) - 1
        self.node_at = {int(steps): j for j, steps in enumerate(2 * half * self.nodes)}  # steps before today


def early_moments():
    """Conformal time and the moments of a^4 eta^j up to A_START, with matter and radiation only."""
    a = np.linspace(0, 1, 4001) ** 2 * A_START
    eta = 2 * (np.sqrt(a + A_EQ) - np.sqrt(A_EQ))
    return eta[-1], np.array([np.trapezoid(eta**j * a**4, eta) for j in range(4)])


def volume(eta, moments):
    """V = (4 pi / 3) Int d eta' a'^4 (eta - eta')^3, expanded in the moments of eta'."""
    m0, m1, m2, m3 = moments
    return 4 * np.pi / 3 * (eta**3 * m0 - 3 * eta**2 * m1 + 3 * eta * m2 - m3)


def simulate(alpha, normals, grid, x0=0.0):
    """Evolve one history per row of `normals` (shape N x (grid.n + 1)).

    Returns comoving distances to the nodes, E today, and a mask of the histories in which H^2
    stayed positive.
    """
    count = len(normals)
    beta = 8 * np.pi * alpha / 3
    eta0, start = early_moments()
    eta = np.full(count, eta0)
    moments = np.repeat(start[:, None], count, axis=1)
    vol = volume(eta, moments)
    walk = np.sqrt(vol) * normals[:, 0]
    x = x0 + beta * walk / vol
    alive = np.ones(count, dtype=bool)
    eta_late = np.empty((count, grid.late + 1))
    h = grid.step
    nodes = (0.5 - 0.5 / np.sqrt(3), 0.5 + 0.5 / np.sqrt(3))

    for i in range(grid.n):
        a1, a2 = (np.exp(grid.ln_a[i] + h * t) for t in nodes)
        a_end = np.exp(grid.ln_a[i + 1])
        r1, r2, r_end = (a**-3 + A_EQ * a**-4 + x for a in (a1, a2, a_end))
        alive &= (r1 > 0) & (r2 > 0) & (r_end > 0)
        f1 = 1 / (a1 * np.sqrt(np.where(alive, r1, 1.0)))
        f2 = 1 / (a2 * np.sqrt(np.where(alive, r2, 1.0)))
        # d eta / d ln a is taken as linear within the step to place the two quadrature nodes
        slope = (f2 - f1) / (h * (nodes[1] - nodes[0]))
        f0 = f1 - slope * h * nodes[0]
        eta1, eta2 = (eta + f0 * h * t + slope * (h * t) ** 2 / 2 for t in nodes)
        w1, w2 = h / 2 * a1**4 * f1, h / 2 * a2**4 * f2
        moments = moments + np.array([w1 * eta1**j + w2 * eta2**j for j in range(4)])
        eta = eta + h / 2 * (f1 + f2)
        new_vol = np.maximum(volume(eta, moments), vol)
        walk = walk + np.sqrt(new_vol - vol) * normals[:, i + 1]
        vol = new_vol
        x = x0 + beta * walk / vol
        node = grid.node_at.get(grid.n - (i + 1))
        if node is not None:
            eta_late[:, node] = eta

    e2 = 1 + A_EQ + x
    alive &= e2 > 0
    return eta[:, None] - eta_late, np.sqrt(np.where(alive, e2, 1.0)), alive


def constant_lambda(omega_m, grid):
    """The same distances for a constant Lambda."""
    x = 1 / np.atleast_1d(omega_m) - 1 - A_EQ
    t, w = np.polynomial.legendre.leggauss(8)
    pieces = []
    for start, end in zip(np.r_[0, grid.nodes[:-1]], grid.nodes):
        a = np.exp(-NODE * (start + (end - start) * (t + 1) / 2))
        integrand = 1 / (a * np.sqrt(a**-3 + A_EQ * a**-4 + x[:, None]))
        pieces.append(NODE * (end - start) * integrand @ (w / 2))
    return np.cumsum(pieces, axis=0).T


class Likelihood:
    """DESI DR2 BAO and one supernova sample, with both distance scales integrated out."""

    def __init__(self, grid, bao, supernovae):
        self.grid = grid
        self.z_bao, self.bao, self.kind, self.bao_inverse = bao
        self._prepare_tracers()
        self._prepare_supernovae(*supernovae)

    def _weights(self, z):
        """Node below z and weight of the next one, linear in ln(1+z); constant below the first node."""
        u = np.log1p(np.atleast_1d(z)) / NODE
        i = np.minimum(u.astype(int), self.grid.late - 1)
        return i, np.where(i > 0, u - i, np.maximum(2 * u - 1, 0))

    def _prepare_tracers(self):
        z = self.grid.z_late
        reference = np.diff(constant_lambda(REFERENCE_OMEGA_M, self.grid)[0])
        self.radial_weight, self.radial_reference = [], []
        for z_eff in self.z_bao:
            low, high = TRACER_RANGE[round(z_eff, 3)]
            overlap = np.clip(np.minimum(z[1:], high) - np.maximum(z[:-1], low), 0, None)
            self.radial_weight.append(overlap / overlap.sum() / reference)
            x = 1 / REFERENCE_OMEGA_M - 1 - A_EQ
            self.radial_reference.append(((1 + z_eff) ** 3 + A_EQ * (1 + z_eff) ** 4 + x) ** -0.5)

    def projection(self, z):
        """Magnitudes at z as a linear function of ln(D/z) at the nodes."""
        i, w = self._weights(z)
        projection = np.zeros((len(z), self.grid.late + 1))
        projection[np.arange(len(z)), i] = 1 - w
        projection[np.arange(len(z)), i + 1] += w
        return projection * 5 / LN10

    def _prepare_supernovae(self, z, z_hel, magnitude, inverse):
        projection = self.projection(z)
        residual = magnitude - 5 / LN10 * np.log(z * (1 + z_hel))
        ones = np.ones(len(z))
        column = inverse @ ones
        marginal = inverse - np.outer(column, column) / (ones @ column)
        self.sn_matrix = projection.T @ marginal @ projection
        self.sn_vector = projection.T @ (marginal @ residual)
        self.sn_constant = residual @ marginal @ residual

    def __call__(self, distance):
        log_ratio = np.log(distance / self.grid.z_late)

        model = np.empty((len(distance), len(self.z_bao)))
        for j, (z, kind) in enumerate(zip(self.z_bao, self.kind)):
            i, w = self._weights(z)
            transverse = z * np.exp(log_ratio[:, i[0]] * (1 - w[0]) + log_ratio[:, i[0] + 1] * w[0])
            radial = np.diff(distance, axis=1) @ self.radial_weight[j] * self.radial_reference[j]
            model[:, j] = {
                "DM_over_rs": transverse,
                "DH_over_rs": radial,
                "DV_over_rs": np.cbrt(z * transverse**2 * radial),
            }[kind]
        quadratic = np.einsum("ij,jk,ik->i", model, self.bao_inverse, model)
        linear = model @ (self.bao_inverse @ self.bao)
        chi2_bao = self.bao @ self.bao_inverse @ self.bao - linear**2 / quadratic
        chi2_sn = (
            np.einsum("ij,jk,ik->i", log_ratio, self.sn_matrix, log_ratio)
            - 2 * log_ratio @ self.sn_vector
            + self.sn_constant
        )
        # The BAO scale c/(H_m r_d) has a prior flat in its logarithm.
        log_volume = -0.5 * np.log(quadratic) - np.log(linear / quadratic)
        return -0.5 * (chi2_bao + chi2_sn) + log_volume


def evidence_constant(likelihood, grid):
    """ln Z for a constant Lambda, Omega_m uniform on [0.01, 1]; also the mean and sd of Omega_m."""
    omega = np.linspace(0.01, 1, 9901)
    ln_l = likelihood(constant_lambda(omega, grid))
    weight = np.exp(ln_l - ln_l.max())
    mean = np.average(omega, weights=weight)
    sd = np.sqrt(np.average((omega - mean) ** 2, weights=weight))
    return np.log(np.trapezoid(weight, omega) / 0.99) + ln_l.max(), mean, sd


def evidence_noise(alpha, likelihood, grid, rng, particles=1000, moves=12, constant_max=None):
    """ln Z at one alpha by tempered sequential Monte Carlo over the random numbers themselves.

    The average runs over completed histories.  Returns ln Z and the completed fraction.
    With constant_max, x0 is uniform on [0, constant_max] and is coded as one more normal number.
    """
    size = grid.n + 1 + (constant_max is not None)

    def evaluate(normals):
        x0 = 0.0 if constant_max is None else constant_max * ndtr(normals[:, -1])
        distance, _, alive = simulate(alpha, normals[:, : grid.n + 1], grid, x0)
        result = np.full(len(normals), -np.inf)
        if alive.any():
            result[alive] = likelihood(distance[alive])
        return result

    kept, tried = [], 0
    while sum(len(v) for _, v in kept) < particles:
        normals = rng.standard_normal((4000, size))
        value = evaluate(normals)
        good = np.isfinite(value)
        kept.append((normals[good], value[good]))
        tried += len(normals)
        if tried > 4_000_000:
            raise RuntimeError(f"almost no completed history at alpha = {alpha}")
    completed = sum(len(v) for _, v in kept) / tried
    state = np.concatenate([n for n, _ in kept])[:particles]
    value = np.concatenate([v for _, v in kept])[:particles]

    def effective_share(delta):
        w = np.exp(delta * (value - value.max()))
        return w.sum() ** 2 / (w**2).sum() / particles

    late = int(np.log(4.0) / grid.step)  # noise since z = 3
    constant = slice(grid.n + 1, None)
    temperature, ln_z, scale = 0.0, 0.0, 0.5
    while temperature < 1:
        delta = 1 - temperature
        if effective_share(delta) < 0.5:
            low, high = 0.0, delta
            for _ in range(40):
                middle = (low + high) / 2
                low, high = (middle, high) if effective_share(middle) > 0.5 else (low, middle)
            delta = low
        w = np.exp(delta * (value - value.max()))
        ln_z += np.log(w.mean()) + delta * value.max()
        temperature += delta
        positions = (rng.random() + np.arange(particles)) / particles
        chosen = np.minimum(np.searchsorted(np.cumsum(w) / w.sum(), positions), particles - 1)
        state, value = state[chosen], value[chosen]

        for move in range(moves):  # preconditioned Crank-Nicolson steps on blocks of the noise
            step = np.zeros(size)
            if move % 4 in (0, 2):
                step[grid.n + 1 - late :] = scale
            elif move % 4 == 1:
                step[:] = scale
            else:
                step[: grid.n + 1 - late] = min(1.0, 3 * scale)
            if constant_max is not None and move % 8 == 4:
                step[:] = 0
                step[constant] = scale
            step = np.minimum(1, step * np.exp(rng.normal(0, 0.7)))
            proposal = np.sqrt(1 - step**2) * state + step * rng.standard_normal(state.shape)
            proposed = evaluate(proposal)
            accept = np.log(rng.random(particles)) < temperature * (proposed - value)
            state[accept], value[accept] = proposal[accept], proposed[accept]
            if move % 4 != 3:
                scale = float(np.clip(scale * np.exp(0.6 * (accept.mean() - 0.25)), 1e-3, 1))
    return ln_z, completed


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--bao", required=True, help="clone of CobayaSampler/bao_data")
    parser.add_argument("--sn", required=True, help="clone of CobayaSampler/sn_data")
    parser.add_argument("--sample", choices=("pantheon", "des", "union3"), default="pantheon")
    parser.add_argument("--alpha", type=float, nargs="+", required=True)
    parser.add_argument("--step", type=float, default=0.01, help="step in ln a, 0.01 or a whole fraction of it")
    parser.add_argument("--constant-max", type=float, help="add a free constant, uniform up to this value")
    parser.add_argument("--histories", type=int, default=1000, help="histories per run of the sampler")
    parser.add_argument("--seed", type=int, default=1)
    args = parser.parse_args()

    grid = Grid(args.step)
    likelihood = Likelihood(grid, load_bao(args.bao), load_supernovae(args.sn, args.sample))
    reference, mean, sd = evidence_constant(likelihood, grid)
    print(f"constant Lambda: ln Z = {reference:.2f}, Omega_m = {mean:.4f} +- {sd:.4f}")
    for alpha in args.alpha:
        rng = np.random.default_rng([args.seed, int(alpha * 1e6)])
        ln_z, completed = evidence_noise(alpha, likelihood, grid, rng, args.histories, constant_max=args.constant_max)
        print(f"alpha = {alpha}: ln Z = {ln_z:.2f}, ln B = {ln_z - reference:.2f}, completed {completed:.4f}", flush=True)


if __name__ == "__main__":
    main()
