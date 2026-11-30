# Motif variance and sample-size estimate

The signed witness is

\[
R_t = 1\{Y_{t-3:t}=0010\} - 1\{Y_{t-3:t}=0100\}.
\]

For the `001011` hidden ring, its mean per four-bit window is the dimensionless probability difference `0.04316666666666667 = P(0010)-P(0100)`. Overlapping windows are dependent. Their covariance can increase or decrease variance; in this model several early covariances are negative, so the sign and magnitude must be calculated rather than assumed.

The calculation augments the six hidden ring states with the last three observed bits, giving 48 states. It computes the stationary joint mass for `(hidden state, observed history)`, the transition matrix `P`, and edge reward `R`. For `μ=E[R]`, let `g_i=E[R-μ | Z_t=i]`. The lag-zero variance and positive-lag covariances are

\[
\gamma_0 = \sum_{i,j} \pi_i P_{ij}(R_{ij}-\mu)^2,
\qquad
\gamma_k = \sum_{i,j} \pi_i P_{ij}(R_{ij}-\mu)(P^{k-1}g)_j,\quad k\ge 1.
\]

For `M` windows, the variance of the average is

\[
\operatorname{Var}(\bar R_M)=\frac{M\gamma_0+2\sum_{k=1}^{M-1}(M-k)\gamma_k}{M^2}.
\]

The first 200 and 400 covariance lags are summed and compared. This is a numerical truncation, not an exact infinite covariance sum. Finite-window variances from this formula agree with exhaustive word-distribution calculations through ten windows to floating-point roundoff. At noise `ε=0.5`, the outputs are iid fair bits and the covariance sequence is exactly `γ₀=1/8`, `γ₁=−1/32`, `γ₂=−1/64`, then zero; its long-run variance is `1/32`.

For a normal-approximation planning estimate with a two-sided 5% null threshold and 80% power in the positive direction, the script uses

\[
\mu\sqrt{M}\approx1.96\,\sigma_{null}+0.84\,\sigma_{alt},
\]

where the variances are the numerically estimated long-run variances under the equilibrium null `(p,q)=(0.45,0.45)` and biased alternative `(0.65,0.25)`. These are approximate overlapping-window counts, not exact finite-sample power guarantees. Near `ε=0.5`, the motif mean scales as `(1-2ε)^3`, so the required sample count grows approximately as `(1-2ε)^{-6}` while the two long-run variances approach finite limits.

Reproduce the calculation with `node scripts/power.mjs`; see [power.json](power.json) for the noise sweep and convergence diagnostics.
