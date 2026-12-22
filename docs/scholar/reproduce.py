"""Refit an exported Calix Scholar model with statsmodels, from its numeric matrix.

Usage: python reproduce.py model.json [another-model.json ...]
Only the packages in requirements-model.txt are needed. No network or output files.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import statsmodels
import statsmodels.api as sm


def numeric(data, shape):
    arr = np.asarray(data, dtype=float)
    if arr.shape != shape or not np.isfinite(arr).all():
        raise ValueError("Invalid shape or non-finite numbers in matrix")
    return arr


def refit_crossed(x, y, rows, method):
    from statsmodels.regression.mixed_linear_model import VCSpec
    import scipy.sparse as sp
    from scipy.sparse.linalg import splu

    n = len(y)
    matrices = []
    for field in ["group", "group2"]:
        keys = numeric(rows[field], (n,))
        groups, index = np.unique(keys, return_inverse=True)
        if len(groups) < 2 or len(groups) >= n or len(groups) > 5000:
            raise ValueError("Invalid number of grouping levels")
        matrices.append(sp.csr_matrix((np.ones(n), (np.arange(n), index)), shape=(n, len(groups))))
    if min(m.shape[1] for m in matrices) > 96:
        raise ValueError("Too many levels for the smaller factor")
    # With a single subject group, each incidence matrix contributes one independent
    # variance component shared across the entire experiment. Do not nest one in the other.
    names = [[[str(i) for i in range(m.shape[1])]] for m in matrices]
    spec = VCSpec(["first", "second"], names, [[m] for m in matrices])
    mixed = sm.MixedLM(y, x, groups=np.ones(n), exog_vc=spec)
    res = mixed.fit(reml=method == "REML", method="nm", ftol=1e-12, maxiter=3000, disp=False)
    if not res.converged:
        raise RuntimeError("Crossed random intercepts did not converge")
    # Solve V^-1 X using sparse incidence matrices instead of materializing V.
    B = sp.hstack([m * np.sqrt(var / res.scale) for m, var in zip(matrices, res.vcomp)], format="csc")
    M = sp.eye(B.shape[1], format="csc") + B.T @ B
    wx = (x - B @ splu(M.tocsc()).solve(B.T @ x)) / res.scale
    return res, np.sqrt(np.diag(np.linalg.inv(x.T @ wx)))


def fit_model(data):
    crossed = data["schema"] == "calix.scholar.regression/2"
    if not crossed and data["schema"] != "calix.scholar.regression/1":
        raise ValueError("Select a Calix Scholar regression export")
    meta, rows, target = (data[k] for k in ("meta", "rows", "estimates"))
    label = meta["labels"]
    n, p = len(rows["y"]), len(label)
    if not 1 <= p <= 25 or not p < n <= 30000 or meta["intercept"] is not True:
        raise ValueError("Check dimensions or intercept")
    x = np.column_stack([np.ones(n), numeric(rows["X"], (n, p - 1))])
    y = numeric(rows["y"], (n,))
    method, model = meta["method"], meta["family"]
    if crossed != ("group2" in rows) or (crossed and model != "mixed"):
        raise ValueError("The crossed model requires the second grouping factor and export version 2")
    if model == "ols" and method in ("OLS", "HC3"):
        m = sm.OLS(y, x).fit(cov_type="HC3" if method == "HC3" else "nonrobust")
        se = m.bse
    elif model in ("poisson", "binomial") and method == "MLE":
        offset = None
        if model == "poisson" and rows.get("exposure") is not None:
            offset = numeric(rows["exposure"], (n,))
            if np.any(offset <= 0):
                raise ValueError("Exposure must be positive")
        family = sm.families.Binomial() if model == "binomial" else sm.families.Poisson()
        m = sm.GLM(y, x, family=family, exposure=offset).fit(tol=1e-12, maxiter=150)
        if not m.converged:
            raise RuntimeError("GLM failed to converge")
        se = m.bse
    elif crossed and method in ("ML", "REML"):
        m, se = refit_crossed(x, y, rows, method)
        a, b = float(m.scale), float(m.vcomp[0])
    elif model == "mixed" and method in ("ML", "REML"):
        g = numeric(rows["group"], (n,))
        groups, idx, sizes = np.unique(g, return_inverse=True, return_counts=True)
        if len(groups) < 2 or len(groups) == n:
            raise ValueError("Repeated observations required")
        m = sm.MixedLM(y, x, groups=g).fit(
            reml=method == "REML", method="nm", ftol=1e-12, maxiter=3000, disp=False
        )
        if not m.converged:
            raise RuntimeError("Random-intercept fit failed to converge")
        # Conditional fixed-effect covariance at estimated variance components.
        # Use the inverse of each rank-one update instead of forming an n×n V.
        a, b = float(m.scale), float(m.cov_re[0, 0])
        sums = np.zeros((len(groups), p))
        np.add.at(sums, idx, x)
        inv_x = (x - (b / (a + sizes * b))[idx, None] * sums[idx]) / a
        se = np.sqrt(np.diag(np.linalg.inv(x.T @ inv_x)))
    else:
        raise ValueError("Unrecognized family or fit method")

    beta = numeric(target["beta"], (p,))
    estimate = np.asarray(m.params[:p])
    expected_se = target["se"]
    if len(expected_se) != p:
        raise ValueError("SE length mismatch")
    use = np.asarray([v is not None for v in expected_se], dtype=bool)
    se_target = numeric([v if v is not None else 0 for v in expected_se], (p,))
    close = dict(rtol=1e-4, atol=2e-6) if model == "mixed" else dict(rtol=1e-5, atol=1e-7)
    print(f"{model} / {method}    n={n}   p={p}")
    print("  term                             Scholar            refit         abs diff")
    for i, term in enumerate(label):
        safe = json.dumps(str(term)[:64], ensure_ascii=False)
        print(f"  {safe:24s}{beta[i]:16.8g} {estimate[i]:16.8g} {abs(beta[i] - estimate[i]):16.4g}")
    np.testing.assert_allclose(beta, estimate, **close)
    if use.any():
        np.testing.assert_allclose(se[use], se_target[use], **close)
    if model == "mixed":
        variance = target["variance"]
        np.testing.assert_allclose([a, b], [variance["residual"], variance["between"]], **close)
        if crossed:
            np.testing.assert_allclose(m.vcomp[1], variance["between2"], **close)
    max_se = f"{np.max(abs(se[use] - se_target[use])):.3g}" if use.any() else "n/a"
    print(
        f"PASS  coefficients {p}   SE {sum(use)}   max abs beta {max(abs(estimate - beta)):.3g}   max abs SE {max_se}"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", type=Path, nargs="+")
    args = parser.parse_args()
    print(f"statsmodels {statsmodels.__version__}   NumPy {np.__version__}")
    failed = False
    for path in args.models:
        try:
            if not path.is_file() or path.stat().st_size > 64 * 1024**2:
                raise ValueError("Expected a model JSON file up to 64 MiB")
            fit_model(json.loads(path.read_text(encoding="utf-8-sig")))
        except Exception as exc:
            failed = True
            print(f"CHECK  {path.name}   {exc!s}", file=sys.stderr)
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
