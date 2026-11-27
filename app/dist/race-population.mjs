// Fitted using author-released raw race times. Group1 fit, group2 selection/range, group3 test.
export const RACE_MODEL_VERSION='race-volume-residual-1';
export const RACE_MODELS={
  "hm": {
    "basis": "interaction",
    "alpha": 100,
    "means": [
      -0.3119411437948431,
      -0.03590585935724439,
      -0.00034906022710807914,
      0.006306752946076065,
      -0.04588013999737233
    ],
    "scales": [
      0.41510926115472463,
      0.2095164930493579,
      0.3622819647932129,
      0.19571407204949653,
      0.0873236593479812
    ],
    "coefficients": [
      -0.009868388972598566,
      -0.02515907248953001,
      -0.007830963580897556,
      0.004921290395660935,
      0.009746627241984194
    ],
    "intercept": 0.015160451551559952,
    "correctionBounds": [
      0.85,
      1.6
    ],
    "validationMAE": 5.730052450533216,
    "baselineValidationMAE": 6.434933880613865,
    "trainPairs": 366,
    "trainRunners": 266,
    "enabled": true,
    "intervalRatio": [
      0.941946831061124,
      1.0895997815244414
    ],
    "test": {
      "runners": 254,
      "pairs": 338,
      "vdot": {
        "mae": 6.922221379710205,
        "rmse": 9.735467603481116,
        "bias": -2.523441546168801,
        "mape": 5.779192582117556
      },
      "improved": {
        "mae": 6.3509114974351135,
        "rmse": 9.083481367026588,
        "bias": -1.2739280694385953,
        "mape": 5.300865199855509
      },
      "maeImprovementPercent": 8.253273782165705,
      "pairedRunnerBootstrapCI_minutes": [
        0.24014490559368304,
        0.8912872573256044
      ],
      "empirical80Coverage": 0.7578740157480315
    },
    "domain": {
      "sourceKm": [
        5,
        16.09
      ],
      "sourcePace": [
        2.5,
        10
      ],
      "weeklyKm": [
        8.04672,
        160
      ]
    },
    "source": "Vickers & Vertosick 2016, DOI 10.1186/s13102-016-0052-y",
    "scope": "Cross-distance equivalence from self-reported race results and weekly mileage; survey has no race dates or per-run training pace."
  },
  "fm": {
    "basis": "linear",
    "alpha": 1,
    "means": [
      0.17169391366904144,
      -0.10092646076173213,
      0.3710595927788982
    ],
    "scales": [
      0.6019384485979048,
      0.17681373444699547,
      0.3171129075464759
    ],
    "coefficients": [
      -0.002804485072449477,
      -0.01534161931119059,
      -0.026512415486184052
    ],
    "intercept": 0.06936221146258247,
    "correctionBounds": [
      0.85,
      1.6
    ],
    "validationMAE": 12.05839312124841,
    "baselineValidationMAE": 17.989987343166085,
    "trainPairs": 474,
    "trainRunners": 307,
    "enabled": true,
    "intervalRatio": [
      0.9285884148999235,
      1.0706764049660407
    ],
    "test": {
      "runners": 307,
      "pairs": 462,
      "vdot": {
        "mae": 17.98009095241398,
        "rmse": 24.621290452363446,
        "bias": -15.581468262766736,
        "mape": 7.517637585690255
      },
      "improved": {
        "mae": 12.073199197837454,
        "rmse": 17.915722974446194,
        "bias": -0.6562946457787977,
        "mape": 5.186542435348334
      },
      "maeImprovementPercent": 32.85240197176799,
      "pairedRunnerBootstrapCI_minutes": [
        4.564269728548999,
        7.2372309541962405
      ],
      "empirical80Coverage": 0.7882736156351792
    },
    "domain": {
      "sourceKm": [
        5,
        21.0975
      ],
      "sourcePace": [
        2.5,
        10
      ],
      "weeklyKm": [
        8.04672,
        160
      ]
    },
    "source": "Vickers & Vertosick 2016, DOI 10.1186/s13102-016-0052-y",
    "scope": "Cross-distance equivalence from self-reported race results and weekly mileage; survey has no race dates or per-run training pace."
  }
};
export function empiricalRacePrediction({goal,sourceKm,sourceMinutes,weeklyKm,rawMinutes,provisional=false}){
 const m=RACE_MODELS[goal],fallback=reason=>({applied:false,timeMinutes:rawMinutes,factor:1,reason,version:RACE_MODEL_VERSION});
 if(!m||!m.enabled)return fallback('No validated population correction for this distance.');
 if(provisional)return fallback('A recent confirmed race or time trial is needed for the empirical model.');
 if(![sourceKm,sourceMinutes,weeklyKm,rawMinutes].every(Number.isFinite)||sourceMinutes<=0||rawMinutes<=0)return fallback('Missing benchmark or weekly volume; retaining race equivalence.');
 const pace=sourceMinutes/sourceKm,d=m.domain;
 if(sourceKm<d.sourceKm[0]||sourceKm>d.sourceKm[1]+.001||pace<d.sourcePace[0]||pace>d.sourcePace[1]||weeklyKm<d.weeklyKm[0]||weeklyKm>d.weeklyKm[1])return fallback('Benchmark or weekly volume is outside the validated input range; retaining race equivalence.');
 const a=Math.log(sourceKm/10),b=Math.log(pace/5),c=Math.log((weeklyKm+10)/50),features=m.basis==='constant'?[]:m.basis==='linear'?[a,b,c]:[a,b,c,a*c,b*c];
 const z=m.intercept+features.reduce((s,v,i)=>s+m.coefficients[i]*(v-m.means[i])/m.scales[i],0),factor=Math.max(m.correctionBounds[0],Math.min(m.correctionBounds[1],Math.exp(z))),timeMinutes=rawMinutes*factor;
 return {applied:true,timeMinutes,factor,rangeMinutes:m.intervalRatio.map(r=>r*timeMinutes),version:RACE_MODEL_VERSION,method:'Race + weekly-volume model',source:m.source,test:m.test,domain:m.domain,reason:'A population model fitted to recreational race results adjusts pure race equivalence using weekly running volume. This estimates current cross-distance performance, not a guaranteed training outcome.'};
}
