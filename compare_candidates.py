"""Exploratory comparison using survey groups 1 and 2 only."""
import hashlib
import json
import math
from collections import defaultdict

import numpy as np
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from race_features import features
from research_run import ROOT


REPEATS = 20
FOLDS = 5


def runner_folds(rows, repeat):
    # Stable identifier order and balanced runner counts. Independent of input row order.
    ids = sorted({row['id'] for row in rows}, key=lambda runner: (
        hashlib.sha256(f"stride-cv:{repeat}:{runner}".encode()).digest(), runner))
    assignment = {runner: position % FOLDS for position, runner in enumerate(ids)}
    return np.array([assignment[row['id']] for row in rows])


def summarize(values):
    return {'meanMAE': float(np.mean(values)), 'sdMAE': float(np.std(values, ddof=1))}


def compare(rows, design):
    x = np.array([design(row) for row in rows])
    y = np.log([row['actual']/row['base'] for row in rows])
    weights = np.array([row['weight'] for row in rows])
    base = np.array([row['base'] for row in rows])
    actual = np.array([row['actual'] for row in rows])
    scores = []
    for repeat in range(REPEATS):
        folds = runner_folds(rows, repeat)
        predicted = np.empty(len(rows))
        for fold in range(FOLDS):
            test = folds == fold
            train = ~test
            model = make_pipeline(StandardScaler(), Ridge(alpha=10, solver='svd'))
            model.fit(x[train], y[train], ridge__sample_weight=weights[train])
            predicted[test] = base[test]*np.clip(np.exp(model.predict(x[test])), .85, 1.6)
        scores.append(float(np.average(np.abs(actual-predicted), weights=weights)))
    return np.array(scores)


def main():
    rows = json.loads((ROOT/'pairs.json').read_text())
    for goal in ('hm','fm'):
        cohort = [row for row in rows if row['goal']==goal and row['group'] in (1,2)]
        by_runner = defaultdict(list)
        for row in cohort:
            by_runner[row['id']].append(row)
        designs = {basis: lambda row,basis=basis: features(row,basis) for basis in ('linear','interaction')}
        designs['volume-only'] = lambda row: [features(row,'linear')[2]]
        runs = {name: compare(cohort,design) for name,design in designs.items()}
        report = {name: summarize(values) for name,values in runs.items()}
        report['volumeMinusLinear'] = summarize(runs['volume-only']-runs['linear'])
        report['linearMinusInteraction'] = summarize(runs['linear']-runs['interaction'])
        report['runners'] = len(by_runner)
        report['shareOver80Km'] = sum(pairs[0]['weeklyKm']>80 for pairs in by_runner.values())/len(by_runner)
        paired = []
        for results in by_runner.values():
            if len(results)<2:
                continue
            longer, shorter = sorted(results,key=lambda row:row['sourceKm'],reverse=True)[:2]
            exponent = math.log(longer['sourceMinutes']/shorter['sourceMinutes'])/math.log(longer['sourceKm']/shorter['sourceKm'])
            paired.append({**longer,'weight':1,'exponent':exponent})
        report['twoRaceRunners'] = len(paired)
        one = compare(paired,designs['linear'])
        two = compare(paired,lambda row: [*features(row,'linear'),row['exponent']])
        report['sameRunnersOneRace'] = summarize(one)
        report['sameRunnersTwoRace'] = summarize(two)
        report['twoMinusOne'] = summarize(two-one)
        print(goal,json.dumps(report,indent=2))


if __name__=='__main__':
    main()
