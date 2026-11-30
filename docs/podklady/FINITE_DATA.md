# Finite-record reversal statistics

## What the estimator measures

For a binary record x of length N, countWords(x,L) counts each overlapping word in the N-L+1 open-window positions. The raw estimate is the plug-in KL divergence

Dhat_L = sum_w phat(w) log[phat(w)/phat(reverse(w))].

A term with positive mass in one direction and zero reverse mass makes the raw estimate infinite. The code also reports how many non-palindromic reversal pairs have exactly one side absent, with the missing words listed. If both sides are absent, that pair contributes zero.

The smoothed estimate adds pseudocount c to each of the 2^L words and normalizes by N-L+1 + c*2^L. The countWords API defaults to c=0; this calibration experiment separately reports a c=0.5 estimate. Smoothing makes a finite estimate when a reverse word was not observed, but it is not a finite-sample bias correction and it does not turn a positive estimate into evidence against reversibility. Even under a reversible process, random word-count differences usually make empirical KL positive.

For example, a record containing only 0010 has infinite raw D4 because 0100 is absent. With c=0.5 the estimate is about 0.1221 nats. Neither value establishes that the generating process favors 0010. The finite-record estimator is an estimate from one path, while D4 in the model is the KL divergence between exact ensemble distributions.

## Open boundaries can mimic short-word asymmetry

The stationary binary no-go result applies to true probabilities of consecutive blocks. Open finite records have edges. For a record x1...xN, let nab be the overlapping count of pair ab. Then exactly

- n01 - n10 = xN - x1;
- n001 - n100 = 1[x1x2=00] - 1[xN-1xN=00];
- n011 - n110 = 1[xN-1xN=11] - 1[x1x2=11].

These identities follow by telescoping transitions into and out of the pair states 00 and 11. Each difference is bounded by one count and is entirely determined by the record boundaries. As a result, an open-record plug-in D2 or D3 can be positive, or infinite, even though every stationary binary process has exactly reversal-symmetric D2 and D3. The demonstration does not use circular wraparound; adding wraparound would remove these particular endpoint terms but would change the estimator's sampling scheme.

## A signed four-symbol witness

The signed witness used for the finite-sample experiment is

f(x_t...x_t+3) = 1[word=0010] - 1[word=0100].

Its mean is zero under a reversible stationary binary process. The statistic used in the experiment is the signed count difference divided by M=N-3, the number of overlapping four-symbol blocks. The test is two-sided: it rejects when the absolute sample mean exceeds a threshold calibrated under the specified null model.

Overlapping windows are dependent. As an exact unit check, for independent fair bits, exhaustive enumeration gives Cov(f_t,f_t)=1/8, lag-one covariance -1/32, lag-two covariance -1/64, and zero covariance from lag three onward. Therefore, for M>=2,

Var(mean(f)) = 1/(32 M) + 1/(8 M^2),

and asymptotically the standard error is sqrt(1/(32 M)). The exact finite-M formula was checked by enumerating all fair binary records for M=2,3,4,8. This iid formula is not used as a variance model for the ring process; its temporal correlations differ.

## Seeded calibration experiment

Each simulated record comes from the model's stationary hidden ring walk and independent symbol flips. The exact model divergences are computed separately from full block distributions. For every record length and every noise level, two null models are calibrated independently:

1. labels 000111 with p=0.65, q=0.25, stay=0.10. This ring is spatially achiral, so its observed stationary sequence is reversible despite hidden directional bias.
2. labels 001011 with p=q=0.45, stay=0.10. The hidden walk is at equilibrium, so the observed sequence is reversible despite the chiral labels.

The alternative uses labels 001011, p=0.65, q=0.25, stay=0.10. Noise levels are 0, 0.1, 0.2, 0.3, and 0.4. Record lengths are 256, 1024, 4096, and 16384 symbols. At each configuration the alternative is compared with a threshold trained on separate seeds from each null at the same noise level and record length. The held-out false-positive rate is then measured on another disjoint null seed range. For R calibration records and alpha=0.05, the threshold rank is k=clamp(ceil((1-alpha)*(R+1)),1,R) in the sorted absolute witness means; rejection is strictly above that threshold. This finite-sample rank rule is slightly different from simply taking ceil(0.95*R).

There are 200 calibration records, 200 held-out null records, and 200 alternative records per configuration through N=4096. For N=16384, the run used 60 records in each split to keep execution bounded. Exact seed ranges, thresholds, and all summaries are in results/calibration.json. The results are deterministic for the recorded seeds.

## Results

The exact theoretical D4 for the alternative falls quickly with observation noise:

| Noise | Exact D4 (nats) |
| ---: | ---: |
| 0.0 | 0.119887 |
| 0.1 | 0.029837 |
| 0.2 | 0.005316 |
| 0.3 | 0.0004756 |
| 0.4 | 0.00000757 |

The next table gives empirical rejection fractions for the two-sided signed witness. Each cell is achiral-biased-null calibration / equilibrium-null calibration. These are powers against the stated alternatives, based on 200 records except the last row, which uses 60.

| Record length | noise 0 | noise 0.1 | noise 0.2 | noise 0.3 | noise 0.4 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 256 | 0.960 / 0.920 | 0.550 / 0.375 | 0.125 / 0.125 | 0.075 / 0.075 | 0.040 / 0.055 |
| 1024 | 1.000 / 1.000 | 0.940 / 0.940 | 0.425 / 0.235 | 0.090 / 0.070 | 0.010 / 0.040 |
| 4096 | 1.000 / 1.000 | 1.000 / 1.000 | 0.885 / 0.880 | 0.185 / 0.115 | 0.030 / 0.020 |
| 16384 | 1.000 / 1.000 | 1.000 / 1.000 | 1.000 / 1.000 | 0.650 / 0.617 | 0.050 / 0.000 |

At zero noise the directional signal is easy to find in this setup. As noise attenuates D4, records must grow substantially before the witness separates the alternative from the reversible null records. At noise 0.4, exact D4 is about 7.6e-6 nats and even 16,384 symbols did not show useful power in these runs.

The estimated D4 is positive under both null models. At zero observation noise, mean smoothed D4 under the achiral biased null falls from about 0.00961 nats at N=256 to 0.00014 at N=16384; under the equilibrium null it falls from 0.00841 to 0.00014. This is finite-sample plug-in bias, not true irreversibility. Smoothing changes the magnitude but does not remove the bias.

Held-out false-positive rates are also noisy. Across the 40 model/noise/length null checks they ranged from 0 to 10.5% around the nominal 5%; the largest value came from 200 held-out records and a discrete empirical threshold. At N=16384, 60 records per split mean each observed rate moves in 1/60 steps. These values describe this seeded experiment, not a guarantee that the procedure has an exact 5% level.


## A chiral ring can need a long observation window

Spatial chirality does not guarantee a length-four signal. One family makes the distinction explicit: for integer k>=1, use cyclic labels 0^(2k) 1^k 0^k 1^(2k), a ring of size 6k. Every shorter cyclic factor has the same count as its reversal, while at length 2k+2 the factor 0^(k+1)1^k0 occurs once and its reversal 01^k0^(k+1) is absent. The ring's first asymmetric observation horizon is therefore 2k+2, which grows with ring size even though each ring is chiral.

This family was checked directly for k=1,...,12 by enumerating cyclic factors. It reinforces that a fixed 0010-versus-0100 test is targeted: it can have no power against processes whose first asymmetry occurs at another word or a longer horizon.

## Limits

The witness is a focused test for the pair 0010/0100. It is not a universal reversibility test: a different process can be irreversible in other word pairs, at another horizon, or with other temporal correlations. The two null models are deliberately distinct, but they do not cover every reversible process. Thresholds only apply to the exact null model, noise, record length, estimator, and seed-generation setup used to calibrate them.

A nonzero empirical KL is descriptive. A hypothesis claim requires a null model and a calibrated decision procedure. Boundary treatment, word horizon, overlap dependence, pseudocount, and missing reverse words all affect finite-record estimates.
