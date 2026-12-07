import argparse
import csv
import json
import math
from pathlib import Path

import numpy as np

from race_features import features
from research_run import ROOT, start_run

def predict(r,m):
 x=features(r,m['basis']);z=m['intercept']+sum(c*(v-a)/s for c,v,a,s in zip(m['coefficients'],x,m['means'],m['scales']));return r['base']*np.clip(math.exp(z),*m['correctionBounds'])

def main():
    parser = argparse.ArgumentParser(description='Score a locked model without fitting or overwriting its files.')
    parser.add_argument('--input', type=Path, default=ROOT, help='Folder with pairs.json and model-locked.json')
    parser.add_argument('--out', required=True, help='New directory for this run')
    args = parser.parse_args()
    pairs_path = args.input / 'pairs.json'
    model_path = args.input / 'model-locked.json'
    out = start_run(args.out, 'held-out survey evaluation', [pairs_path, model_path])
    rows = json.loads(pairs_path.read_text())
    models = json.loads(model_path.read_text())
    results, preds = {}, []
    rng = np.random.default_rng(20261127)
    if any(len({row['group'] for row in rows if row['id'] == runner}) > 1 for runner in {row['id'] for row in rows}):
        raise ValueError('Runner overlap across split groups')
    for goal,m in models.items():
     val=[r for r in rows if r['group']==2 and r['goal']==goal];test=[r for r in rows if r['group']==3 and r['goal']==goal]
     residual=[]
     for id in set(r['id'] for r in val):
      r=max((x for x in val if x['id']==id),key=lambda x:x['sourceKm']);residual.append(r['actual']/predict(r,m))
     m['intervalRatio']=np.quantile(residual,[.1,.9]).tolist()
     constant = m.get('constantFallback')
     if constant is None:
      raise ValueError('Locked fallback missing. Run train.py --out with a new directory.')
     longest = [max((r for r in val if r['id']==runner),key=lambda r:r['sourceKm']) for runner in sorted({r['id'] for r in val})]
     constant['intervalRatio'] = np.quantile([r['actual']/predict(r,constant) for r in longest],[.1,.9]).tolist()
     def riegel(r):
      return r['sourceMinutes']*(r['targetKm']/r['sourceKm'])**1.07
     def metric(which):
      e=np.array([which(r)-r['actual'] for r in test]);w=np.array([r['weight'] for r in test]);return {'mae':float(np.average(abs(e),weights=w)),'rmse':float(np.sqrt(np.average(e*e,weights=w))),'bias':float(np.average(e,weights=w)),'mape':float(np.average(abs(e)/[r['actual'] for r in test],weights=w)*100)}
     a=metric(lambda r:r['base']);b=metric(lambda r:predict(r,m));people=sorted(set(r['id'] for r in test));improvements=[]
     for id in people:
      sub=[r for r in test if r['id']==id];improvements.append(np.mean([abs(r['base']-r['actual'])-abs(predict(r,m)-r['actual']) for r in sub]))
     ci=np.quantile([np.mean(rng.choice(improvements,len(improvements),replace=True)) for _ in range(5000)],[.025,.975]).tolist()
     coverage=float(np.average([predict(r,m)*m['intervalRatio'][0]<=r['actual']<=predict(r,m)*m['intervalRatio'][1] for r in test],weights=[r['weight'] for r in test]))
     results[goal]={'runners':len(people),'pairs':len(test),'vdot':a,'improved':b,'maeImprovementPercent':(1-b['mae']/a['mae'])*100,'pairedRunnerBootstrapCI_minutes':ci,'empirical80Coverage':coverage}
     results[goal]['riegel'] = metric(riegel)
     results[goal]['constant'] = metric(lambda r: predict(r,constant))
     results[goal]['constant80Coverage'] = float(np.average([
      predict(r,constant)*constant['intervalRatio'][0]<=r['actual']<=predict(r,constant)*constant['intervalRatio'][1]
      for r in test],weights=[r['weight'] for r in test]))
     results[goal]['constant']['runners'] = len(people)
     constant['test'] = results[goal]['constant']
     for r in test:preds.append({**r,'prediction':predict(r,m),'riegelPrediction':riegel(r),'constantPrediction':predict(r,constant),'baselineError':r['base']-r['actual'],'improvedError':predict(r,m)-r['actual']})
    json.dump(results,(out / 'test-results.json').open('w'),indent=2);json.dump(models,(out / 'model-with-intervals.json').open('w'),indent=2)
    with (out / 'heldout-predictions.csv').open('w') as f:w=csv.DictWriter(f,fieldnames=list(preds[0]),lineterminator='\n');w.writeheader();w.writerows(preds)
    print(json.dumps(results,indent=2))


if __name__ == '__main__':
    main()
