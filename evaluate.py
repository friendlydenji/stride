import json,math,csv
import numpy as np
from train import features
rows=json.load(open('pairs.json'));models=json.load(open('model-locked.json'));results={};preds=[];rng=np.random.default_rng(20261127)
def predict(r,m):
 x=features(r,m['basis']);z=m['intercept']+sum(c*(v-a)/s for c,v,a,s in zip(m['coefficients'],x,m['means'],m['scales']));return r['base']*np.clip(math.exp(z),*m['correctionBounds'])
for goal,m in models.items():
 val=[r for r in rows if r['group']==2 and r['goal']==goal];test=[r for r in rows if r['group']==3 and r['goal']==goal]
 residual=[]
 for id in set(r['id'] for r in val):
  r=max((x for x in val if x['id']==id),key=lambda x:x['sourceKm']);residual.append(r['actual']/predict(r,m))
 m['intervalRatio']=np.quantile(residual,[.1,.9]).tolist()
 def metric(which):
  e=np.array([which(r)-r['actual'] for r in test]);w=np.array([r['weight'] for r in test]);return {'mae':float(np.average(abs(e),weights=w)),'rmse':float(np.sqrt(np.average(e*e,weights=w))),'bias':float(np.average(e,weights=w)),'mape':float(np.average(abs(e)/[r['actual'] for r in test],weights=w)*100)}
 a=metric(lambda r:r['base']);b=metric(lambda r:predict(r,m));people=sorted(set(r['id'] for r in test));improvements=[]
 for id in people:
  sub=[r for r in test if r['id']==id];improvements.append(np.mean([abs(r['base']-r['actual'])-abs(predict(r,m)-r['actual']) for r in sub]))
 ci=np.quantile([np.mean(rng.choice(improvements,len(improvements),replace=True)) for _ in range(5000)],[.025,.975]).tolist()
 coverage=float(np.average([predict(r,m)*m['intervalRatio'][0]<=r['actual']<=predict(r,m)*m['intervalRatio'][1] for r in test],weights=[r['weight'] for r in test]))
 results[goal]={'runners':len(people),'pairs':len(test),'vdot':a,'improved':b,'maeImprovementPercent':(1-b['mae']/a['mae'])*100,'pairedRunnerBootstrapCI_minutes':ci,'empirical80Coverage':coverage}
 for r in test:preds.append({**r,'prediction':predict(r,m),'baselineError':r['base']-r['actual'],'improvedError':predict(r,m)-r['actual']})
json.dump(results,open('test-results.json','w'),indent=2);json.dump(models,open('model-final.json','w'),indent=2)
with open('heldout-predictions.csv','w') as f:w=csv.DictWriter(f,fieldnames=list(preds[0]));w.writeheader();w.writerows(preds)
print(json.dumps(results,indent=2))
