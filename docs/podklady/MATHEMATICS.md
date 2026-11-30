# Reversal asymmetry in a noisy ring

## Model and observables

The model is a finite ring with a site label attached to each position. A hidden walker moves clockwise with probability p, counterclockwise with probability q, and stays with probability s (p+q+s=1). The stationary site distribution is uniform. The observed symbol is the site's binary label, independently flipped with probability \epsilon (called noise in the API). For an observed block w of length L, let P_L(w) be its stationary probability and let w^R denote the block in reverse order.

The block reversal divergence is

$$D_L=\sum_w P_L(w)\log\frac{P_L(w)}{P_L(w^R)}.$$

This is the KL divergence between forward and reversed observed block distributions. It is nonnegative, zero exactly when these distributions agree (up to the usual support convention), and need not equal the hidden process's entropy production.

## Hidden path rate and an information bound

For the directed ring walk, each clockwise step contributes \log(p/q) to the log ratio of a hidden path to its reverse, each counterclockwise step contributes -log(p/q), and stays contribute zero. Under the stationary walk the mean signed step per transition is p-q. Thus the hidden path irreversibility rate is

$$\sigma_{hidden}=(p-q)\log(p/q)$$

in nats per transition, assuming p,q>0. This quantity is nonnegative and is independent of the ring labels.

The observed block is a stochastic function of a hidden path of L sites, so the data processing inequality bounds its reversal divergence by the hidden path divergence. A path of L sites has only L-1 transitions, hence

$$0 \le D_L \le (L-1)\sigma_{hidden}.$$

This is a bound on information lost under observation. It does not identify D_L with thermodynamic heat or entropy production. Such a physical interpretation requires a specified physical system and thermodynamic assumptions; the abstract ring model alone supplies neither.

## Why a binary record cannot reveal reversal asymmetry below length four

Here L is the word horizon (number of consecutive symbols in a block), not the number of samples in the recorded series. For any stationary binary sequence, one- and two-symbol block probabilities are reversal symmetric. At length one reversal does nothing. At length two, stationarity equates the frequency of transitions 01 and 10: the expected change in the indicator of state 1 over one step is zero, so entries into 1 equal exits from 1.

At length three, words with matching endpoints are palindromes. For the non-palindromic pair 001 and 100, stationarity gives
P(00)=P(000)+P(001)=P(000)+P(100): the first decomposition appends a bit and the second prepends one, with both pair marginals equal to P(00). Therefore P(001)=P(100). Likewise P(011)=P(110), using the equal 11 pair marginals. These exhaust the non-palindromic binary triples. Thus no stationary binary process can have a nonzero block reversal KL divergence for L<4. This statement concerns block statistics, not the hidden mechanism.

This result is proved for binary symbolic time series by Arola-Fernández and Lacasa, Physical Review E 108, 014201 (2023), [“Irreversibility of symbolic time series: A cautionary tale”](https://journals.aps.org/pre/abstract/10.1103/PhysRevE.108.014201); the [open full-text version](https://arxiv.org/html/2303.11868v1) contains the constructive proof. The proof above gives the short combinatorial argument used here.

## Independent check for the four-symbol pair

For the noiseless six-site labels 001011, direct enumeration of the paths that emit 0010 gives

$$P(0010)=\frac{p^3+p^2q+pq^2+s(p^2+q^2+4pq)}{6}.$$

For its reverse 0100, exchange the pure clockwise term p^3 for q^3; all other terms match. Thus their probability difference is (p^3-q^3)/6. At p=0.65, q=0.25, s=0.10, the probabilities are 0.0890625 and 0.0458958333333333. Their paired contribution to D4 is 0.0286179474922077 nats; the remaining non-palindromic pairs bring the total to 0.119887113662836 nats.

There is also an exact noise law at block length four. Encode bit Y as spin Z=1-2Y in {-1,+1}. Independent symmetric bit flips multiply every k-spin moment by a^k, where a=1-2\epsilon. For the pair 0010/0100, let \Delta=E[Z_0Z_1Z_3]-E[Z_0Z_2Z_3]; then P(0010)-P(0100)=\Delta/8. The two terms are correlations at nonconsecutive time subsets, so the equally spaced binary no-go theorem does not force them to agree. In the four-spin expansion of P(w)-P(w^R), the one-spin and two-spin terms cancel by stationarity (pair moments depend only on lag), the four-spin term is reversal invariant, and two of the four triple terms cancel by stationarity. The only potentially unequal triple pair is indexed by {0,1,3} and {0,2,3}; it is multiplied by a^3. Therefore every four-block antisymmetric probability difference obeys

$$P_\epsilon(w)-P_\epsilon(w^R)=(1-2\epsilon)^3[P_0(w)-P_0(w^R)].$$

This identity is checked numerically at several noise values in the validation suite. It predicts cubic suppression of the word-pair differences near \epsilon=1/2; the KL divergence then vanishes at least quadratically in that small difference (typically order (1-2\epsilon)^6 when all word probabilities remain positive). The expansion applies to stationary binary observations with independent symmetric flips, not to arbitrary noise models or arbitrary block length.

## When an observed arrow first appears

For a fixed cyclic binary labeling, define C_k(u) as the number of ring positions at which the consecutive spatial factor of length k equals u. Let m be the smallest k for which some u has C_k(u) different from C_k(u^R). With p,q>0 and p different from q, the first unequal *consecutive output-block* probabilities also occur at horizon m when noise is zero.

A path of m observed sites has m-1 increments from {-1,0,+1}. If it is not purely clockwise or purely counterclockwise, its visited sites fit inside a contiguous spatial factor of length at most m-1. Pair that path with its spatial reflection, obtained by changing every increment's sign while leaving the time order fixed. The two paths see reflected factors. By minimality of m, every shorter cyclic factor occurs as often as its reversal, so after summing over all ring starts the two paths have the same output-word likelihood. Their transition weights have opposite antisymmetric parts under reflection, so these contributions cancel in P(w)-P(w^R). The only remaining paths are the two monotone paths, and their difference is

$$P_m(w)-P_m(w^R)=\frac{p^{m-1}-q^{m-1}}{n}[C_m(w)-C_m(w^R)],$$

where n is the ring size. At least one bracket is nonzero by definition of m, and p different from q makes its coefficient nonzero. At shorter horizons all path spans are shorter than m and the same reflection pairing cancels every contribution. This gives the onset claim.

If each emitted bit is independently flipped with probability epsilon, the length-m distribution is transformed by the product binary-symmetric channel. That channel commutes with time reversal and is invertible exactly when epsilon is not 1/2. Therefore the first asymmetric output horizon stays m for every epsilon other than 1/2; at epsilon=1/2 the observations are uniform and no arrow remains. This onset theorem concerns exact ensemble distributions. It does not say that a finite recorded sample of length m identifies direction reliably.

The structural check exhaustively compared the two onsets for all 504 binary rings of sizes 3 through 8 at zero noise and all 120 rings of sizes 3 through 6 at noise 0.2. The validation output records the per-size counts. This computation is a check of the proof, not its substitute.

## Interpreting a four-symbol signal

For equal prior probabilities of the forward and reversed hypotheses, the optimal classifier that observes one block of length L has accuracy

$$A_L=\frac12+\frac14\sum_w|P_L(w)-P_L(w^R)|.$$

For this model at L=4, A4=0.5863333333333334: an ideal model-aware classifier identifies the direction in only about 58.6% of single-block trials. At L=2 and L=3 the accuracy is 50%, as it is at equilibrium. This is an ensemble Bayes accuracy, not a confidence level for a particular observed word or a guarantee for finite data.

## The first chiral binary necklace

A necklace is a binary word considered up to cyclic rotation. It is chiral when no rotation of it equals any rotation of its reversal. Exhaustive enumeration of binary necklaces shows that every necklace of lengths 1 through 5 is achiral; length 6 has chiral examples, including 001011. Its reversal, 110100, is not among the six rotations of 001011. Therefore length six is the smallest ring size for which this label arrangement can break reflection symmetry. This is a finite combinatorial enumeration, not a claim about every stochastic observable on every shorter ring.

## Interpretation and finite-sample caution

The divergence is a property of the true block distributions. A plug-in estimate from a finite sample may be positive even when the underlying process is reversible: sampling noise can make counts of a word and its reversal differ. Boundary handling, incomplete blocks, and zero empirical counts also matter. In particular, a one-off observed word does not imply irreversibility; estimate uncertainty and compare paired word counts or use a finite-sample estimator appropriate to the question.

Roldán and Parrondo describe the trajectory KL divergence as a lower bound on entropy production for a physical process under the relevant setup, not as an unconditional identity ([arXiv:1201.5613](https://arxiv.org/abs/1201.5613)). Here we use KL only as observed symbolic reversal asymmetry; no heat is inferred.


## A more economical four-run construction

Let a>b>=1 and place the labels 0^a 1^b 0^b 1^a on a ring of n=2(a+b) sites. Its first asymmetric cyclic factor has length m=2b+2, independently of how much larger a is than b.

To see that no shorter factor distinguishes reversal, note that a factor of length at most 2b+1 crosses at most two run boundaries: crossing three would require two complete intervening runs of total length at least 2b, plus one symbol at either end. Constant factors are palindromes. For a one-boundary factor 0^r 1^s, both exponents cannot exceed b at this horizon. If both are at most b, there are two occurrences of it and its reversal; if exactly one exceeds b, both orientations have one occurrence when that exponent fits a, otherwise neither does. For a two-boundary factor x^r (1-x)^c x^s, the complete middle run has length c=b or c=a. If c=b, then r+s<=b+1; if c=a, then r+s<=2b+1-a<=b. Thus both endpoint lengths fit the shorter adjacent run, and reversing the factor preserves its count.

At length 2b+2, the word 0^(b+1) 1^b 0 occurs once: it enters the short 1-run from the long 0-run. Its reversal 0 1^b 0^(b+1) is absent because the following short 0-run has length only b. By the ring-onset argument above, the first temporal asymmetry has the same horizon, with noiseless probability difference

\[
P(w)-P(w^R)=\frac{p^{2b+1}-q^{2b+1}}{2(a+b)}.
\]

Choosing a=b+1 gives n=4b+2 and m=n/2+1. This is economical within this four-run family, not a global optimum: the exhaustive 24-site catalogue contains a horizon-14 example, beyond n/2+1. The construction was checked for b=1..12 (6..50 sites) using exact cyclic counts and independent BigInt single-word probabilities; the recorded checks are in [four-run-family.json](four-run-family.json). It gives a constructive absence of any universal finite observation horizon when the number of hidden states is allowed to grow.
