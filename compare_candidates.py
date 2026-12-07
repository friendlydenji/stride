"""Exploratory comparison using survey groups 1 and 2 only."""
import json
import math
from collections import defaultdict

import numpy as np
from sklearn.linear_model import Ridge
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from race_features import features
from research_run import ROOT


def compare(rows, design):
    x = np.array([design(row) for row in rows])
    y = np.log([row['actual']/row['base'] for row in rows])
    weights = np.array([row['weight'] for row in rows])
    predicted = np.empty(len(rows))
    for train, test in GroupKFold(5).split(x, y, [row['id'] for row in rows]):
        model = make_pipeline(StandardScaler(), Ridge(alpha=10))
        model.fit(x[train], y[train], ridge__sample_weight=weights[train])
        predicted[test] = np.array([rows[i]['base'] for i in test])*np.clip(np.exp(model.predict(x[test])), .85, 1.6)
    actual = np.array([row['actual'] for row in rows])
    return float(np.average(np.abs(actual-predicted), weights=weights))


def main():
    rows = json.loads((ROOT/'pairs.json').read_text())
    for goal in ('hm','fm'):
        cohort = [row for row in rows if row['goal']==goal and row['group'] in (1,2)]
        by_runner = defaultdict(list)
        for row in cohort:
            by_runner[row['id']].append(row)
        designs = {basis: lambda row,basis=basis: features(row,basis) for basis in ('linear','interaction')}
        designs['volume-only'] = lambda row: [features(row,'linear')[2]]
        report = {name: compare(cohort,design) for name,design in designs.items()}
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
        report['sameRunnersOneRaceMAE'] = compare(paired,designs['linear'])
        report['sameRunnersTwoRaceMAE'] = compare(paired,lambda row: [*features(row,'linear'),row['exponent']])
        print(goal,json.dumps(report,indent=2))


if __name__=='__main__':
    main()
