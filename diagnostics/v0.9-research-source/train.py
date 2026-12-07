import json,math,pathlib,hashlib
import numpy as np,pandas as pd
from scipy.optimize import brentq
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler
D={'k5':5,'m5':8.045,'k10':10,'m10':16.09,'mh':21.0975,'mf':42.195}
def vdot(d,t):
 v=d*1000/t
 return (-4.6+.182258*v+.000104*v*v)/(.8+.1894393*math.exp(-.012778*t)+.2989558*math.exp(-.1932605*t))
def equiv(d,t,target):
 s=vdot(d,t)
 return brentq(lambda m:vdot(target,m)-s,target*1.5,target*40)
def features(r,basis):
 a=math.log(r['sourceKm']/10);b=math.log(r['sourceMinutes']/r['sourceKm']/5);c=math.log((r['weeklyKm']+10)/50)
 return [] if basis=='constant' else [a,b,c] if basis=='linear' else [a,b,c,a*c,b*c]
frame=pd.read_csv('data/source.csv');rows=[]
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
json.dump(rows,open('pairs.json','w'),indent=2)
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
 models[goal]=model;validation[goal]={'baseline':baseline,'candidates':[{'mae':a,'basis':b['basis'],'alpha':b['alpha']} for a,b in candidates],'selected':model}
json.dump(models,open('model-locked.json','w'),indent=2);json.dump(validation,open('validation.json','w'),indent=2)
print('Pairs',len(rows),'runners',len(set(r['id'] for r in rows)))
for k,v in models.items():print(k,json.dumps(v))
