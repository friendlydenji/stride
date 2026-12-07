// Fitted using author-released raw race times. Group1 fit, group2 selection/range, group3 test.
export const RACE_MODEL_VERSION='race-volume-residual-2';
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
    "scope": "Cross-distance equivalence from self-reported race results and weekly mileage; survey has no race dates or per-run training pace.",
    "constantFallback": {
      "basis": "constant",
      "alpha": 0,
      "means": [],
      "scales": [],
      "coefficients": [],
      "intercept": 0.015083380553782447,
      "correctionBounds": [
        0.85,
        1.6
      ],
      "validationMAE": 6.21535233657674,
      "intervalRatio": [
        0.9368849530483523,
        1.0919925096801648
      ],
      "test": {
        "mae": 6.620928109290035,
        "rmse": 9.491766915671828,
        "bias": -0.7888531916009788,
        "mape": 5.5638628360498394,
        "runners": 254
      }
    }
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
    "scope": "Cross-distance equivalence from self-reported race results and weekly mileage; survey has no race dates or per-run training pace.",
    "constantFallback": {
      "basis": "constant",
      "alpha": 0,
      "means": [],
      "scales": [],
      "coefficients": [],
      "intercept": 0.06888186422672535,
      "correctionBounds": [
        0.85,
        1.6
      ],
      "validationMAE": 13.148539371989122,
      "intervalRatio": [
        0.9287373232829211,
        1.0780156529440306
      ],
      "test": {
        "mae": 12.691658882080482,
        "rmse": 18.871376955175144,
        "bias": -0.6617361444790342,
        "mape": 5.470013624941232,
        "runners": 307
      }
    }
  }
};
function correction(model, values) {
 const logFactor = model.intercept + values.reduce((sum,value,index) =>
  sum + model.coefficients[index]*(value-model.means[index])/model.scales[index], 0);
 return Math.max(model.correctionBounds[0], Math.min(model.correctionBounds[1], Math.exp(logFactor)));
}

export function empiricalRacePrediction({goal,sourceKm,sourceMinutes,weeklyKm,rawMinutes,provisional=false}) {
 const model = Object.hasOwn(RACE_MODELS,goal) ? RACE_MODELS[goal] : null;
 const unavailable = reason => ({applied:false,timeMinutes:rawMinutes,factor:1,reason,version:RACE_MODEL_VERSION});
 if (!model?.enabled) return unavailable('No validated population correction for this distance.');
 if (provisional || ![sourceKm,sourceMinutes,rawMinutes].every(Number.isFinite) || sourceMinutes<=0 || rawMinutes<=0) {
  return unavailable('A recent confirmed race or time trial is needed for the empirical model.');
 }
 const pace = sourceMinutes/sourceKm;
 const domain = model.domain;
 if (sourceKm < domain.sourceKm[0] || sourceKm > domain.sourceKm[1]+.001 || pace < domain.sourcePace[0] || pace > domain.sourcePace[1]) {
  return unavailable('The benchmark is outside the validated range.');
 }

 const constant = model.constantFallback;
 const [minKm,maxKm] = domain.weeklyKm;
 const known = Number.isFinite(weeklyKm) && weeklyKm >= 0;
 let factor = correction(constant, []), method = 'constant', usedKm = null;
 let reason = 'Weekly volume is unavailable. Uses the benchmark and a population correction without mileage.';
 let interval = constant.intervalRatio;
 let test = {improved:constant.test,vdot:model.test.vdot,runners:constant.test.runners};
 if (known) {
  usedKm = Math.max(minKm,Math.min(maxKm,weeklyKm));
  const a = Math.log(sourceKm/10), b = Math.log(pace/5), c = Math.log((usedKm+10)/50);
  const values = model.basis==='linear' ? [a,b,c] : [a,b,c,a*c,b*c];
  const edge = correction(model,values);
  if (weeklyKm < minKm) {
   // Move toward the constant only when doing so cannot be faster than the boundary estimate.
   factor = edge + (1-weeklyKm/minKm)*Math.max(0, factor-edge);
   method = 'constant-low-volume';
   interval = null;
   test = null;
   reason = 'Weekly volume is below the study range. The fallback cannot predict a faster time than the lower-volume boundary.';
  } else {
   factor = edge;
   method = weeklyKm > maxKm ? 'volume-cap' : 'volume';
   interval = method==='volume' && !(goal==='hm' && weeklyKm>=100) ? model.intervalRatio : null;
   test = method==='volume' ? model.test : null;
   reason = method==='volume-cap' ? 'Weekly volume exceeds the study range. The estimate uses the upper boundary.' : 'Uses a race benchmark and typical weekly running volume.';
   if (goal==='hm' && weeklyKm>80) reason += ' Few half-marathon runners in the survey trained above 80 km/week.';
   if (goal==='hm' && weeklyKm>=100) reason += ' No prediction range is shown at this volume.';
  }
 }
 const timeMinutes = rawMinutes*factor;
 return {applied:true,timeMinutes,factor,rangeMinutes:interval?.map(r=>r*timeMinutes)??null,version:RACE_MODEL_VERSION,
  method,source:model.source,test,domain,reason,usedKm};
}
