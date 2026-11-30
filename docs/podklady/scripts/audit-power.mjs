import assert from 'node:assert/strict';
import { createRing, simulate, wordDistribution, divergence } from '../lab/core.mjs';
import { analyzeMotif, approximatePowerByNoise } from '../lab/witness-variance.mjs';

const WORD_A = '0010';
const WORD_B = '0100';
const spin = bit => 1 - 2 * Number(bit);

function emission(model, state, bit) {
  return model.labels[state] === bit ? 1 - model.noise : model.noise;
}

function makeIndependentAugmented(params) {
  const model = createRing({ labels: [0,0,1,0,1,1], ...params });
  const n = model.labels.length;
  const H = 8;
  const d = n * H;
  const pi = Array(d).fill(0);

  // Explicitly enumerate the six-state hidden path and three observed bits.
  for (let x0 = 0; x0 < n; x0 += 1) {
    for (let x1 = 0; x1 < n; x1 += 1) {
      for (let x2 = 0; x2 < n; x2 += 1) {
        const hiddenMass = model.stationary[x0] * model.transition[x0][x1] * model.transition[x1][x2];
        if (hiddenMass === 0) continue;
        for (let code = 0; code < H; code += 1) {
          const bits = code.toString(2).padStart(3, '0').split('').map(Number);
          const mass = hiddenMass * emission(model, x0, bits[0]) * emission(model, x1, bits[1]) * emission(model, x2, bits[2]);
          pi[x2 * H + code] += mass;
        }
      }
    }
  }

  const P = Array.from({ length: d }, () => Array(d).fill(0));
  const reward = Array.from({ length: d }, () => Array(d).fill(0));
  for (let x = 0; x < n; x += 1) {
    for (let history = 0; history < H; history += 1) {
      const from = x * H + history;
      for (let nextX = 0; nextX < n; nextX += 1) {
        for (let bit = 0; bit < 2; bit += 1) {
          const mass = model.transition[x][nextX] * emission(model, nextX, bit);
          if (mass === 0) continue;
          const nextHistory = ((history << 1) & 7) | bit;
          const to = nextX * H + nextHistory;
          P[from][to] += mass;
          const word = history.toString(2).padStart(3, '0') + bit;
          reward[from][to] = word === WORD_A ? 1 : word === WORD_B ? -1 : 0;
        }
      }
    }
  }

  const rowSums = P.map(row => row.reduce((a,b) => a+b,0));
  const propagatedPi = Array(d).fill(0);
  for (let i = 0; i < d; i += 1) {
    for (let j = 0; j < d; j += 1) propagatedPi[j] += pi[i] * P[i][j];
  }
  return {
    model, n, H, d, pi, P, reward,
    stationaryMass: pi.reduce((a,b) => a+b,0),
    maxRowSumError: Math.max(...rowSums.map(x => Math.abs(x-1))),
    stationaryResidualInfinity: Math.max(...propagatedPi.map((x,i) => Math.abs(x-pi[i]))),
  };
}

function moments(system, maxLag) {
  const { d, pi, P, reward } = system;
  const edgeMean = Array(d).fill(0);
  let mu = 0;
  for (let i = 0; i < d; i += 1) {
    for (let j = 0; j < d; j += 1) edgeMean[i] += P[i][j] * reward[i][j];
    mu += pi[i] * edgeMean[i];
  }
  const centered = Array.from({ length: d }, (_,i) => Array.from({ length:d }, (_,j) => reward[i][j]-mu));
  const g = edgeMean.map(x => x-mu);
  let gamma0=0;
  for(let i=0;i<d;i++)for(let j=0;j<d;j++)gamma0+=pi[i]*P[i][j]*centered[i][j]**2;
  const gamma=[gamma0];
  let v=g;
  for(let lag=1;lag<=maxLag;lag++){
    let cov=0;
    for(let i=0;i<d;i++)for(let j=0;j<d;j++)cov+=pi[i]*P[i][j]*centered[i][j]*v[j];
    gamma.push(cov);
    const next=Array(d).fill(0);
    for(let i=0;i<d;i++)for(let j=0;j<d;j++)next[i]+=P[i][j]*v[j];
    v=next;
  }
  return { mu, gamma0, gamma };
}

function finiteVariance(gamma, M) {
  let total=M*gamma[0];
  for(let lag=1;lag<M;lag++) total+=2*(M-lag)*gamma[lag];
  return total/(M*M);
}

function exhaustiveWindowCheck(model, gamma, M) {
  const distribution=wordDistribution(model,M+3);
  let mean=0,secondMoment=0;
  for(const {word,probability} of distribution){
    let score=0;
    for(let start=0;start<M;start++){
      const block=word.slice(start,start+4);
      if(block===WORD_A)score+=1;
      else if(block===WORD_B)score-=1;
    }
    mean+=probability*score;
    secondMoment+=probability*score*score;
  }
  const exactVariance=(secondMoment-mean*mean)/(M*M);
  const covarianceVariance=finiteVariance(gamma,M);
  assert.ok(Math.abs(mean/M-exactMotifMean(model))<2e-14);
  assert.ok(Math.abs(exactVariance-covarianceVariance)<2e-14);
  return { windowCount:M,wordLength:M+3,exactWordMean:mean/M,exactWordVariance:exactVariance,covarianceFormulaVariance:covarianceVariance,absoluteDifference:Math.abs(exactVariance-covarianceVariance) };
}

function exactMotifMean(model) {
  const probabilities = new Map(wordDistribution(model,4).map(row=>[row.word,row.probability]));
  return probabilities.get(WORD_A)-probabilities.get(WORD_B);
}

function directWitnessMean(word) {
  const M=word.length-3;
  let sum=0;
  for(let i=0;i<M;i++){
    const block=word.slice(i,i+4);
    if(block===WORD_A)sum+=1;
    else if(block===WORD_B)sum-=1;
  }
  return sum/M;
}

function sampleSummary(values, expectedVariance, expectedMean) {
  const R=values.length;
  const sampleMean=values.reduce((a,b)=>a+b,0)/R;
  const sampleVariance=values.reduce((a,b)=>a+(b-sampleMean)**2,0)/(R-1);
  return {
    records:R,
    sampleMean,
    sampleVarianceOfRecordMeans:sampleVariance,
    theoreticalFiniteWindowVariance:expectedVariance,
    varianceRatio:sampleVariance/expectedVariance,
    varianceRatioDeviationInApproximateMonteCarloSds:(sampleVariance/expectedVariance-1)/Math.sqrt(2/(R-1)),
    approximateRelativeMonteCarloSdOfSampleVariance:Math.sqrt(2/(R-1)),
    meanDifferenceInMonteCarloSe:(sampleMean-expectedMean)/Math.sqrt(expectedVariance/R),
  };
}

function maxFourierModulus(model) {
  const n=model.labels.length;
  const vals=[];
  for(let ell=1;ell<n;ell++){
    const theta=2*Math.PI*ell/n;
    const re=model.stay+(model.p+model.q)*Math.cos(theta);
    const im=(model.p-model.q)*Math.sin(theta);
    vals.push({ mode:ell, modulus:Math.hypot(re,im) });
  }
  return { nonConstantModes:vals, rho:Math.max(...vals.map(x=>x.modulus)) };
}

function runConfig(params, { N=1024, repetitions=2000, seedStart }) {
  const model=createRing({labels:[0,0,1,0,1,1],...params});
  const M=N-3;
  const system=makeIndependentAugmented(params);
  const mom=moments(system,M-1);
  const exactMean=exactMotifMean(model);
  assert.ok(Math.abs(mom.mu-exactMean)<2e-14);
  const theoreticalVariance=finiteVariance(mom.gamma,M);
  const finiteWindowIdentityChecks=[1,2,3,5,8,10].map(count=>exhaustiveWindowCheck(model,mom.gamma,count));
  const values=[];
  for(let r=0;r<repetitions;r++){
    const word=simulate(model,{length:N,seed:seedStart+r}).word;
    values.push(directWitnessMean(word));
  }
  const result=sampleSummary(values,theoreticalVariance,exactMean);
  const independentAnalyze=analyzeMotif({ ...params, maxLag: 80 });
  const maxFourier=maxFourierModulus(model);
  const covarianceBoundViolation=Math.max(...mom.gamma.slice(4).map((gamma,idx)=>Math.abs(gamma)-mom.gamma0*maxFourier.rho**(idx+1)));
  assert.ok(covarianceBoundViolation<1e-12);
  const truncationTailBoundAfter200=2*mom.gamma0*maxFourier.rho**198/(1-maxFourier.rho);
  const truncationTailBoundAt400=2*mom.gamma0*maxFourier.rho**398/(1-maxFourier.rho);
  assert.ok(system.maxRowSumError<1e-14);
  assert.ok(system.stationaryResidualInfinity<1e-14);
  return {
    parameters:params,
    recordLength:N,
    windowCount:M,
    seedRange:[seedStart,seedStart+repetitions-1],
    stationaryCheck:{
      augmentedStates:system.d,
      massSum:system.stationaryMass,
      maxTransitionRowSumError:system.maxRowSumError,
      stationaryResidualInfinity:system.stationaryResidualInfinity,
    },
    finiteWindowIdentityChecks,
    covariance:{
      mean: mom.mu,
      directFourBlockMean:exactMean,
      gamma0:mom.gamma0,
      finiteWindowVariance:theoreticalVariance,
      longRunVarianceThrough200: (()=>{const upto=Math.min(200,mom.gamma.length-1);return mom.gamma[0]+2*mom.gamma.slice(1,upto+1).reduce((a,b)=>a+b,0)})(),
      longRunVarianceThrough400: (()=>{const upto=Math.min(400,mom.gamma.length-1);return mom.gamma[0]+2*mom.gamma.slice(1,upto+1).reduce((a,b)=>a+b,0)})(),
      absoluteDifference200vs400: Math.abs((mom.gamma[0]+2*mom.gamma.slice(1,401).reduce((a,b)=>a+b,0))-(mom.gamma[0]+2*mom.gamma.slice(1,201).reduce((a,b)=>a+b,0))),
      modelSpecificAbsoluteOmittedTailBoundAfter200: truncationTailBoundAfter200,
      modelSpecificAbsoluteOmittedTailBoundAfter400: truncationTailBoundAt400,
      fullFiniteLagCount:mom.gamma.length,
      maxFourierModulus:maxFourier,
      maxObservedCovarianceBoundViolationFromLag4: covarianceBoundViolation,
    },
    monteCarlo:result,
    crossCheckAgainstEngine:{
      maxLag:80,
      maxCovarianceDifference:Math.max(...mom.gamma.slice(0,81).map((x,i)=>Math.abs(x-independentAnalyze.covariances[i]))),
    },
    notes:'One independently seeded model run; finite-window variance uses exact covariance lags 0..M-1 from the independently rebuilt 48-state chain.',
  };
}

export function runPowerAudit({ N=1024, repetitions=2000 }={}) {
  const configs=[
    { name:'biased-noise-0', params:{p:.65,q:.25,stay:.1,noise:0}, seed:81000000 },
    { name:'biased-noise-0.2', params:{p:.65,q:.25,stay:.1,noise:.2}, seed:82000000 },
    { name:'biased-noise-0.4', params:{p:.65,q:.25,stay:.1,noise:.4}, seed:83000000 },
    { name:'equilibrium-null-noise-0', params:{p:.45,q:.45,stay:.1,noise:0}, seed:84000000 },
  ];
  const configurations=configs.map(config=>({name:config.name,...runConfig(config.params,{N,repetitions,seedStart:config.seed})}));
  return {
    status:'completed',
    method:'independent 48-state augmented-chain construction plus seeded record simulation; witness counted directly from each record string',
    finiteCovarianceFormula:'[M*gamma0 + 2*sum_{k=1}^{M-1}(M-k)*gamma_k]/M^2',
    covarianceDerivation:'For edge reward X_t on augmented transition i→j, mu=sum_i,j pi_i P_ij R_ij; g_i=sum_j P_ij(R_ij-mu); gamma0=sum_i,j pi_i P_ij(R_ij-mu)^2; gamma_k=sum_i,j pi_i P_ij(R_ij-mu)(P^(k-1)g)_j for k>=1.',
    covarianceTailBoundDerivation:'For nonoverlap k>=4, condition on the hidden site at the end of the first four-bit window. Jensen bounds both centered reward functions in L2(pi) by sqrt(gamma0). The homogeneous circulant hidden transition is normal and contracts mean-zero modes by rho per intervening step, where rho=max_{ell!=0}|s+p*exp(i*theta_ell)+q*exp(-i*theta_ell)|. Thus |gamma_k|<=gamma0*rho^(k-3), and omitted long-run variance after K>=3 is at most 2*gamma0*rho^(K-2)/(1-rho). This model-specific bound is below floating-point roundoff at K=200/400; it does not make the computed sum exact.',
    powerApproximationCaveat:'All very-large sample counts in powerPlanningNormalApproximation, including ~2.05e12 windows at noise=.49, are normal-approximation calculations, not empirical Monte Carlo results.',
    monteCarloVarianceUncertainty:'For approximately Gaussian record means, relative SD of the sample-variance estimate is about sqrt(2/(R-1)); at R=2000 this is 3.16%.',
    configurations,
    powerPlanningNormalApproximation:approximatePowerByNoise([0,.2,.4,.45,.49],400),
  };
}
