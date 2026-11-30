# Exact reversal certificates

This note documents lab/reversal.mjs. It checks one fully specified weighted model at a time. A certificate covers that model's complete word distribution; it does not infer a model from observations.

## API and command

Import certifyReversalSymmetry and a model wrapper from lab/reversal.mjs. For example:

    import { certifyReversalSymmetry, ringAutomaton } from './lab/reversal.mjs';
    const result = certifyReversalSymmetry(ringAutomaton('001011'));
    // result.status === 'witness'
    // result.witness.word === '0010'

The generic API accepts two square BigInt matrices, one per binary symbol, a BigInt initial row and final column, and optional positive common-denominator factors. It checks equal weights for every word and its reversal. A witness contains exact forward and reverse numerators and their denominator. Matrices may be signed: the general API describes a weighted series and does not assume probability semantics.

Run the exact checks and write results/reversal.json with npm run certify.

The ring wrapper defaults to clockwise:counterclockwise:stay weights 13:5:2 and a uniform stationary start. Its probability denominator is n × 20^L; the final move in each matrix contributes a common factor of 20, so this equals the usual n × 20^(L−1) sampling denominator. Exact rational observation noise is set by noiseNumerator/noiseDenominator. For example, 1/5 gives 20% flips and 1/2 gives a fair random output.

## Why the certificate covers every length

For an n-state integer weighted automaton, let A(w)=alpha M_w eta. The reversed-word weight is etaᵀ M(w)ᵀ alphaᵀ. A combined 2n-state representation recognizes their difference: block matrices diag(M_b, M_bᵀ), initial row [alpha, etaᵀ], final column [eta, −alphaᵀ].

The certifier explores reachable rows breadth-first. It inserts only linearly independent rows, using fraction-free BigInt elimination. A dependent row's extensions are linear combinations of extensions already queued. If the reachable row span stops growing, it is closed under both symbol matrices. Otherwise it grows to full dimension. Therefore a nonzero reversal difference has a witness of length at most 2n−1. This is the standard weighted-automaton dimension bound; see Proposition 1 in [Kiefer et al., On the Complexity of the Equivalence Problem for Probabilistic Automata](https://people.mpi-sws.org/~joel/publications/equivprobaut12.pdf). Breadth-first expansion in symbol order also returns a shortest, then lexicographically first, witness.

## Fair iid sensor example

Let X be fair iid binary and define Y[t+2]=f(X[t],X[t+1],X[t+2]), where f is one for triples 001 or 010 and zero otherwise. Exhausting the 64 possible six-bit inputs gives four-output counts in lexicographic order:

    [21, 7, 5, 3, 6, 2, 4, 0, 7, 1, 3, 1, 2, 2, 0, 0] / 64

So P(0010)=5/64 and P(0100)=6/64. The reversal divergence is D4=ln(27/5)/64; an equal-prior optimal classifier given one four-bit output succeeds with probability 17/32 = 0.53125.

This does not violate data processing. The source is reversible, but the output comparison is F(X) versus reverse(F(X)). A causal sliding filter generally does not commute with reversal: reverse(F(X)) is not F(reverse(X)). Data processing compares F(X) with F(reverse(X)), which has the same law as F(X) for this iid source. Those are different distribution pairs.

All 16 two-input Boolean filters of this fair iid source are certified reversible. Each output is a stationary binary process; all such processes have reversal-symmetric length-two and length-three distributions. With combined dimension four, any nonzero difference would already appear by length three, so these filters are symmetric at every length. Among the 256 three-input Boolean filters, direct enumeration finds witnesses at lengths 4, 5, or 6 for 100 rules; the other 156 are certified symmetric for all lengths.

These are information properties of toy symbol streams, not heat or physical entropy measurements. For broader context on coarse-grained stochastic thermodynamics, see [Degünther, van der Meer & Seifert, Phys. Rev. Research 6, 023175 (2024)](https://doi.org/10.1103/PhysRevResearch.6.023175). That paper motivates the coarse-graining context; it is not the source of this constructed iid-filter example.
