# A causal sensor can create time asymmetry

The source process here is a fair iid bit stream, so its finite words have exactly the same probabilities as their reversals. A finite-memory sensor can nevertheless produce an output process whose word probabilities are not reversal-symmetric.

For an input string `x` of length `L + 2`, the sensor emits one bit for each consecutive triple. It emits `1` for `001` or `010` and emits `0` for the other six triples. Thus the output has length `L`. With time indices, `Y[t] = f(X[t-2], X[t-1], X[t])`; the output is produced when its last input bit arrives, using the two earlier bits as sensor memory.

At output length four, direct enumeration of all 64 input strings gives

\[
P(0010)=\frac{5}{64},\qquad P(0100)=\frac{6}{64}.
\]

These are reversal partners with unequal probability, so the observed four-bit distribution has positive KL divergence from its reversal: `ln(27/5)/64`, or `0.026349983649534815` nats. If one equally likely block came from forward or reversed time, the optimal average orientation-classification accuracy is `0.53125`. For the narrower event that the word is either `0010` or `0100`, the posterior for forward time after seeing `0010` is `5/11`; this is a different question. The implementation counts all source strings directly; it does not use a hidden-state recurrence for this check.

The distinction is the observation map. The iid input is reversal-symmetric, but this ordered, causal triple rule does not commute with reversal. Reversing the output is not generally the same operation as applying the same filter to the reversed input. A reversibility bound for a memoryless observation of a hidden state therefore cannot be applied to every temporal filter without checking how that filter transforms under reversal.

An exhaustive scan of all 256 Boolean rules on three input bits found 84 rules with a reversal-asymmetric output distribution by length four, 12 more first became asymmetric at length five, and four at length six. The other 156 rules have no asymmetric word through length seven.

That last group is fully classified, not just observed to length seven. Track the last two source bits as the sensor state. There are four states, and the sensor is an edge-emitting Markov model with rational 4-by-4 transition matrices `A0` and `A1`. For an output word `w`, its probability is a linear representation `pi A[w1] ... A[wL] 1`. The reversed-word probability has another representation of dimension four, using transposed matrices and the swapped boundary vectors. Their difference therefore has a combined 8-dimensional linear representation. If such a representation is nonzero, some output word of length at most 7 has a nonzero value: the reachable row-vector span can grow at most seven times before it stabilizes. The scan checks every binary output word through length seven by enumerating all `2^(L+2)` source strings. Thus the 156 rules with no witness through length seven are reversible at every length.

The analogous scan of all 16 rules on two input bits has two context states and a four-dimensional combined representation, so length three is a complete witness bound. All 16 are reversible on fair iid input. Of the three-bit rules, all 64 rules whose truth table is invariant under reversing its input triple are among the reversible controls. Complementary rules have matching onset lengths.

This is a finite-probability example. It does not describe physical heat production or violate a thermodynamic bound; it shows that a causal measurement can encode an arrow of time into observations of a reversible source.

Reproduce the finite-window enumeration with `node scripts/sensor.mjs`; the machine-readable counts are in [sensor.json](sensor.json).
