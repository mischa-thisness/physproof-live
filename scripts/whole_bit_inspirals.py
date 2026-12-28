#!/usr/bin/env python3
"""LISA numbers of #lab/bits: how far whole-bit horizons shift an inspiral, after the ordinary orbit is fitted again.

Hypothesis: S = A/4 = N ln 2, so a horizon absorbs only on lines w = m Omega_H + n Delta, Delta = T ln 2.
For lines of equal spacing and width Gamma, with the average absorption tied to the classical value:

    P(w) = P_GR(w) sinh(2y) / (cosh 2y - cos 2x),   x = pi (w - m Omega_H)/Delta,   y = pi Gamma/(2 Delta).

Inspiral: 10 into 10^6 solar masses, circular and equatorial, the last two years before the last stable orbit, fluxes from the
Teukolsky equation (l = 2 to 6). The phase difference that is left after both masses, spin, start radius and start phase are
fitted again, times a signal-to-noise ratio of 50, is the signal-to-noise ratio of the difference.

    python3 scripts/whole_bit_inspirals.py --out FILE.json      # less than a minute

Needs numpy, scipy and pybhpt 1.1.1. Units: G = c = 1, lengths and times in units of the black hole's mass.
"""
import argparse
import json

import numpy as np
from scipy.integrate import cumulative_trapezoid
from scipy.interpolate import CubicSpline

SUN = 4.925490947e-6  # seconds
YEAR = 3.15576e7
SPINS = [0.0, 0.3, 0.5, 0.7, 0.9]
LMAX = 6
SNR = 50
SPIN_STEP = 1e-3
LIMIT = 0.059  # GW250114, arXiv:2610.12429


def last_orbit(a):
    z1 = 1 + (1 - a * a) ** (1 / 3) * ((1 + a) ** (1 / 3) + (1 - a) ** (1 / 3))
    z2 = np.sqrt(3 * a * a + z1 * z1)
    return 3 + z2 - np.sqrt((3 - z1) * (3 + z1 + 2 * z2))


def orbit_frequency(p, a):
    return 1 / (p**1.5 + a)


def energy(p, a):
    return (1 - 2 / p + a * p**-1.5) / np.sqrt(1 - 3 / p + 2 * a * p**-1.5)


def energy_slope(p, a, h=1e-4):
    return (energy(p + h, a) - energy(p - h, a)) / (2 * h)


def horizon(a):
    """Angular frequency and line spacing Delta of the horizon, and the published line width (arXiv:2105.11140)."""
    root = np.sqrt(1 - a * a)
    radius = 1 + root
    return a / (2 * radius), root / (2 * radius) * np.log(2) / (2 * np.pi), 1.005 * np.exp(-6.42 + 1.8 * a**2 + 1.9 * a**12 - 0.1 * a**14)


def comb(offset, spacing, width):
    r = np.exp(-np.pi * width / spacing)
    return (1 - r * r) / (1 + r * r - 2 * r * np.cos(2 * np.pi * offset / spacing))


def flux_table(a, radii):
    """Energy flux to infinity, and into the horizon for each m."""
    import pybhpt.flux
    import pybhpt.geo
    import pybhpt.teuk

    far, near = np.zeros(len(radii)), {m: np.zeros(len(radii)) for m in range(1, LMAX + 1)}
    for i, p in enumerate(radii):
        orbit = pybhpt.geo.KerrGeodesic(a, float(p), 0.0, 1.0, 2**3)
        for l in range(2, LMAX + 1):
            for m in range(1, l + 1):
                mode = pybhpt.teuk.TeukolskyMode(-2, l, m, 0, 0, orbit)
                mode.solve(orbit)
                flux = pybhpt.flux.FluxMode(orbit, mode).energy
                far[i] += 2 * flux["I"]
                near[m][i] += 2 * flux["H"]
    return far, near


class Source:
    def __init__(self, spin):
        self.spin = max(spin, SPIN_STEP)
        self.nodes = [self.spin + k * SPIN_STEP for k in (-1, 0, 1)]
        self.tables = []
        for a in self.nodes:
            start = last_orbit(a) + 0.02
            radii = start + (14 - start) * np.linspace(0, 1, 45) ** 1.7
            far, near = flux_table(a, radii)
            depth = np.log(radii - last_orbit(a))
            self.tables.append((CubicSpline(depth, np.log(far)), {m: CubicSpline(depth, h * radii**7) for m, h in near.items()}))

    def flux(self, a, p, widening):
        """widening: factor on the published line width, or None for general relativity. Quadratic in the spin."""
        depth = np.log(p - last_orbit(a))
        rotation, spacing, width = horizon(a)
        total = 0
        for i, (far, near) in enumerate(self.tables):
            weight = np.prod([(a - b) / (self.nodes[i] - b) for j, b in enumerate(self.nodes) if j != i])
            part = np.exp(far(depth))
            for m, h in near.items():
                absorbed = h(depth) / p**7
                if widening is not None:
                    absorbed = absorbed * comb(m * (orbit_frequency(p, a) - rotation), spacing, widening * width)
                part = part + absorbed
            total = total + weight * part
        return total

    def track(self, ln_mass, ln_ratio, a, start, phase, widening=None):
        """Time in seconds and phase of the m = 2 wave, from the start radius inwards."""
        inner = last_orbit(a) + 0.045
        p = inner + (start - inner) * (1 - np.linspace(0, 1, 60001)) ** 1.5
        rate = energy_slope(p, a) / (1e-5 * np.exp(ln_ratio) * self.flux(a, p, widening))
        time = -cumulative_trapezoid(rate, p, initial=0) * 1e6 * np.exp(ln_mass) * SUN
        return time, phase - 2 * cumulative_trapezoid(orbit_frequency(p, a) * rate, p, initial=0), p


def fit(source, start, times, truth):
    """Damped least squares over the five parameters of an ordinary black hole. Returns the phase that is left."""
    theta = np.array([0, 0, source.spin, start, 0.0])
    step = np.array([1e-6, 1e-6, 1e-6, 1e-6, 1e-3])

    def model(x):
        t, phase, _ = source.track(*x)
        if np.any(np.diff(t) <= 0):
            return None
        return CubicSpline(t, phase)(times) if t[-1] >= times[-1] else np.interp(times, t, phase, right=np.nan)

    left = truth - model(theta)
    cost, damping = left @ left, 1e-8
    for _ in range(60):
        jacobian = np.array([(model(theta + d) - model(theta - d)) / (2 * s) for d, s in zip(np.diag(step), step)]).T
        scale = np.sqrt((jacobian**2).mean(0))
        scaled = jacobian / scale
        for _ in range(12):
            move = np.linalg.solve(scaled.T @ scaled / len(left) + damping * np.eye(5), scaled.T @ left / len(left)) / scale
            trial = model(theta + move)
            if trial is not None and np.all(np.isfinite(trial)) and (truth - trial) @ (truth - trial) < cost:
                break
            damping *= 10
        else:
            break
        theta, left = theta + move, truth - trial
        previous, cost = cost, left @ left
        damping = max(damping / 10, 1e-14)
        if previous - cost < 1e-6 * previous:
            break
    return left


def run(spin, widenings):
    source = Source(spin)
    a = source.spin
    end = last_orbit(a) + 0.1
    time, _, p = source.track(0, 0, a, 13.9, 0)
    start = np.interp(np.interp(-end, -p, time) - 2 * YEAR, time, p)
    time, _, p = source.track(0, 0, a, start, 0)
    last = np.interp(-end, -p, time)
    rows = []
    for widening in widenings:
        t, phase, q = source.track(0, 0, a, start, 0, widening)
        times = np.linspace(0, 0.9999 * min(last, np.interp(-end, -q, t)), 4001)
        left = fit(source, start, times, CubicSpline(t, phase)(times))
        rows.append({"spin": spin, "widening": widening, "largest_rad": float(np.abs(left).max()), "rms_rad": float(left.std()), "snr": float(SNR * left.std())})
        print(rows[-1], flush=True)
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", required=True)
    parser.add_argument("--spins", type=float, nargs="*", default=SPINS)
    args = parser.parse_args()
    _, spacing, width = horizon(0.6725)
    needed = -np.log(LIMIT) * spacing / (np.pi * width)  # widening that brings the echo of GW250114 down to its limit
    rows = [row for spin in args.spins for row in run(spin, [1.0, float(needed)])]
    with open(args.out, "w") as file:
        json.dump({"needed_widening": float(needed), "inspirals": rows}, file, indent=1)
        file.write("\n")


if __name__ == "__main__":
    main()
