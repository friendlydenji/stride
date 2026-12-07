"""Shared survey features. Importing this module does not train a model."""
import math
from scipy.optimize import brentq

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
