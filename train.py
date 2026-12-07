import argparse
import hashlib
import json
import math

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler

from research_run import ROOT, start_run
from race_features import D, vdot, equiv, features


def main():
    parser = argparse.ArgumentParser(description='Fit the frozen survey model protocol.')
    parser.add_argument('--out', required=True, help='New directory for this run')
    args = parser.parse_args()
    out = start_run(args.out, 'survey training', [
        ROOT / 'data/races-source.xlsx', ROOT / 'data/source.csv',
    ])
    provenance = json.loads((ROOT / 'dataset-provenance.json').read_text())
    workbook_hash = hashlib.sha256((ROOT / 'data/races-source.xlsx').read_bytes()).hexdigest()
    csv_hash = hashlib.sha256((ROOT / 'data/source.csv').read_bytes()).hexdigest()
    if workbook_hash != provenance['sha256'] or csv_hash != '7c12bc7889f0f42ffb4b4a1675a41c1ef1117fce9c0177b28d2ae4a0164c9713':
        raise ValueError('Workbook or extracted CSV differs from the verified v0.9 inputs')
    frame=pd.read_csv(ROOT / 'data/source.csv');rows=[]
    for _,r in frame.iterrows():
     if r['group'] not in [1,2,3] or not 5<=r['typical']*1.609344<=160:continue
     for target,goal in [('mh','hm'),('mf','fm')]:
      t=r[target+'_ti']/60;targetkm=D[target]
      # Weekly mileage is reported for training toward the longest race. Do not reuse marathon-training mileage for a half-marathon outcome.
      if target=='mh' and np.isfinite(r['mf_ti']):continue
      if not np.isfinite(t) or not 1.5<t/targetkm<15 or r[target+'_di'] not in [2,3,4]:continue
      pairs=[]
      for src,d in D.items():
       if d>=targetkm:continue
       s=r[src+'_ti']/60
       if not np.isfinite(s) or not 2<s or not 1.5<s/d<15 or r[src+'_di'] not in [2,3,4]:continue
       score=vdot(d,s)
       if not 5<=score<=100:continue
       pairs.append({'id':int(r.id),'group':int(r['group']),'goal':goal,'sourceKm':d,'sourceMinutes':s,'sourcePace':s/d,'targetKm':targetkm,'actual':t,'actualPace':t/targetkm,'weeklyKm':r['typical']*1.609344,'base':equiv(d,s,targetkm)})
      for p in pairs:p['weight']=1/len(pairs);rows.append(p)
    json.dump(rows,(out / 'pairs.json').open('w'),indent=2)
    models={};validation={}
    for goal in ['hm','fm']:
     train=[r for r in rows if r['group']==1 and r['goal']==goal];val=[r for r in rows if r['group']==2 and r['goal']==goal]
     def score(data,pred):return float(np.average([abs(p-r['actual']) for r,p in zip(data,pred)],weights=[r['weight'] for r in data]))
     candidates=[]
     for basis in ['constant','linear','interaction']:
      for alpha in ([0] if basis=='constant' else [1,10,100]):
       y=np.array([math.log(r['actual']/r['base']) for r in train]);weights=np.array([r['weight'] for r in train])
       if basis=='constant':means=[];scales=[];coef=[];inter=float(np.average(y,weights=weights))
       else:
        x=np.array([features(r,basis) for r in train]);scaler=StandardScaler().fit(x);fit=Ridge(alpha=alpha).fit(scaler.transform(x),y,sample_weight=weights);means=scaler.mean_.tolist();scales=scaler.scale_.tolist();coef=fit.coef_.tolist();inter=float(fit.intercept_)
       model={'basis':basis,'alpha':alpha,'means':means,'scales':scales,'coefficients':coef,'intercept':inter,'correctionBounds':[.85,1.6]}
       def predict(r):
        x=features(r,basis);z=inter+sum(c*(v-m)/s for c,v,m,s in zip(coef,x,means,scales));return r['base']*np.clip(math.exp(z),.85,1.6)
       err=score(val,[predict(r) for r in val]);candidates.append((err,model))
     best=min(candidates,key=lambda p:p[0]);baseline=score(val,[r['base'] for r in val]);model=best[1];model['validationMAE']=best[0];model['baselineValidationMAE']=baseline;model['trainPairs']=len(train);model['trainRunners']=len(set(r['id'] for r in train));model['enabled']=best[0]<baseline*.95
     constant_error, constant = next((error, fit) for error, fit in candidates if fit['basis'] == 'constant')
     model['constantFallback'] = {**constant, 'validationMAE': constant_error}
     models[goal]=model;validation[goal]={'baseline':baseline,'candidates':[{'mae':a,'basis':b['basis'],'alpha':b['alpha']} for a,b in candidates],'selected':model}
    json.dump(models,(out / 'model-locked.json').open('w'),indent=2);json.dump(validation,(out / 'validation.json').open('w'),indent=2)
    print('Pairs',len(rows),'runners',len(set(r['id'] for r in rows)))
    for k,v in models.items():print(k,json.dumps(v))


if __name__ == '__main__':
    main()
