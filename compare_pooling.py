"""Offline chronological experiment for consented, matched race forecast rows."""
import argparse
import json
import math
from collections import defaultdict
from datetime import date
from statistics import mean


def score(rows, prior_count=6):
    """Use only a runner's completed races strictly before the current forecast."""
    past = defaultdict(list)
    errors = []
    seen = set()
    selected = {}
    for row in rows:
        cutoff, race = map(date.fromisoformat, (row['createdDate'], row['raceDate']))
        horizon = (race-cutoff).days
        if not 1 <= horizon <= 14 or not row.get('comparable') or not row.get('baselineMethod'):
            continue
        key = (row['runnerId'],row['goal'],row['baselineMethod'].split(':',1)[0])
        identity = (key,race)
        if (identity,horizon) in seen:
            raise ValueError('Duplicate race at the same forecast horizon')
        seen.add((identity,horizon))
        rank = (abs(horizon-7),horizon)
        if identity not in selected or rank < selected[identity][0]:
            selected[identity] = (rank,cutoff,row)
    for (key,race),(_,cutoff,row) in sorted(selected.items(),key=lambda item:item[0][1]):
        base, actual = row['baselineMinutes'],row['actualMinutes']
        if not all(math.isfinite(t) and t>0 for t in (base,actual)):
            raise ValueError('Expected positive baseline and elapsed race minutes')
        earlier = [residual for day,residual in past[key] if day < cutoff]
        shift = sum(earlier)/(len(earlier)+prior_count)
        fitted = base * math.exp(max(-.15,min(.15,shift)))
        available = date.fromisoformat(row.get('resultAvailableDate') or row['raceDate'])
        if available < race:
            raise ValueError('Result availability cannot be before race day')
        past[key].append((available,math.log(actual/base)))
        if earlier:
            errors.append((abs(base-actual),abs(fitted-actual)))
    return {'pairedRaces':len(errors),'baselineMAE':mean(a for a,b in errors) if errors else None,
            'pooledMAE':mean(b for a,b in errors) if errors else None}


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('rows', help='JSON array of raceSnapshots joined to confirmed actuals and anonymous runner IDs')
    with open(parser.parse_args().rows) as source:
        print(json.dumps(score(json.load(source)), indent=2))
