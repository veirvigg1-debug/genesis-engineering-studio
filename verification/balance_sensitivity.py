import json, math, csv, collections, pathlib
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
p=pathlib.Path(__file__).parent
e=json.load(open(p/'extended_results.json')); b=json.load(open(p/'benchmark_results.json'))
rows=[]; errors=collections.defaultdict(list); balances=[]
def check(metric,actual,expected,case,tol=1e-7):
    err=abs(actual-expected)
    assert math.isfinite(err) and err <= tol*max(1,abs(expected)),(metric,case,actual,expected)
    errors[metric].append(err)
def examine(profile,params,r,case):
    for z in r['routes']:
        if not z['feasible']:continue
        if profile=='water':
            feed=z['q'];cf=z['cf'];q=feed;salt=feed*cf;tails=[];tail_s=[];power=0
            for stage in z['stages']:
                qout=q*stage['r'];cout=(salt/q)*(1-(params['reject'] if stage['id']=='RO' else params['edRemoval'])/100);sout=qout*cout
                # compute independent split from input, assumed recovery and rejection
                tail=q-qout; tail_mass=salt-sout
                check('stage_product_flow_m3h',stage['qp'],qout,case)
                check('stage_residual_salt_gh',stage['cb']*stage['qb'],tail_mass,case)
                power+= q*params['pressure']*100000/3600/1000/.75 if stage['id']=='RO' else ((salt/q-cout)*qout/1000)*params['edEnergy']+.2*qout
                tails.append(tail);tail_s.append(tail_mass);q,salt=qout,sout
            check('water_volume_m3h',z['qp']+z['qb'],feed,case)
            check('water_salt_gh',z['qp']*z['cp']+sum(s['qb']*s['cb'] for s in z['stages']),feed*cf,case)
            check('water_power_kw',z['power'],power,case)
            check('water_product_concentration_mgL',z['cp'],salt/q,case)
        elif profile=='heat':
            qsource=z['q']*1000/3600*4.18*(z['t']-z['sourceOut'])
            check('heat_energy_kw',z['output'],qsource+z['power'],case)
            assert z['sourceOut']+1e-7>=params['outlet']
            if z['id']=='HX':assert z['t']>=params['sink']+params['approach'] and z['sourceOut']>=params['sinkIn']+params['approach']-1e-7
            else:
                cop=min(8,(params['sink']+params['approach']+273.15)/(params['sink']+2*params['approach']-min(params['outlet'],z['t']))*params['carnot']/100)
                check('heat_pump_input_kw',z['power'],z['output']/cop,case)
        else:
            q=z['q'];x=z['x']
            # solve unknown product and residual component masses from chosen recovery and purity
            product,target,residual,target_tail=np.linalg.solve([[0,1,0,0],[z['purity'],-1,0,0],[1,0,1,0],[0,1,0,1]],[q*x*z['capture'],0,q,q*x])
            check('material_product_kg_h',z['product'],product,case)
            check('material_total_kg_h',z['product']+z['residual'],q,case)
            check('material_target_kg_h',z['recovered']+z['targetResidual'],q*x,case)
            check('material_residual_target_kg_h',z['targetResidual'],target_tail,case)
            check('material_energy_proxy_kw',z['energy'],target*params[z['id']+'E'],case)
        balances.append({'case':case,'profile':profile,'route':z['id']})
for item in b['results']:
    examine(item['result']['profile'],item['params'],item['result'],item['name'])
for i,s in enumerate(e['sweeps']):
    examine(s['profile'],s['params'],s['result'],f'sweep_{i+1}')
    z=s['result']['best']
    rows.append({'group':s['group'],'profile':s['profile'],**s['inputs'],'selected':z['id'] if z else 'HOLD','rate':(z.get('qp',z.get('output',z.get('product'))) if z else None),'cost':z['cost'] if z else None})
keys=list(dict.fromkeys(k for x in rows for k in x))
with open(p/'operating_sensitivity.csv','w') as f:
    w=csv.DictWriter(f,fieldnames=keys);w.writeheader();w.writerows(rows)
econ=[]
for i,s in enumerate(e['econ']):
    a=s['params'];r=s['result'];annual=8.5*a['hours'];cost=b['results'][0]['result']['best']['cost'];margin=annual*(a['value']-cost)-a['capital']*a['maintenance']/100
    npv=-a['capital']+sum(margin/(1+a['discount']/100)**j for j in range(1,a['life']+1))
    check('economics_npv_dollars',r['npv'],npv,f'econ_{i+1}')
    econ.append({**a,'npv':r['npv'],'margin':r['margin'],'payback':r['payback'],'break_even':r['breakEven']})
with open(p/'economic_sensitivity.csv','w') as f:
    w=csv.DictWriter(f,fieldnames=econ[0].keys());w.writeheader();w.writerows(econ)
counts={}
for group in set(x['group'] for x in rows):counts[group]=dict(collections.Counter(x['selected'] for x in rows if x['group']==group))
summary={'verified_candidate_routes':len(balances),'scalar_balance_checks':sum(len(v) for v in errors.values()),'maximum_absolute_residuals':{k:max(v) for k,v in errors.items()},'operating_route_counts':counts,'economic_scenarios':len(econ),'economic_positive_npv':sum(x['npv']>0 for x in econ),'npv_min':min(x['npv'] for x in econ),'npv_max':max(x['npv'] for x in econ),'live_observation':{'site':'USGS-01646500','timestamp_utc':'2026-12-28T05:50:00Z','specific_conductance_uS_cm':190,'temperature_C':6.8,'approval_status':'Provisional / Provisional','accepted':1,'quarantined':0,'predicted_output_m3_h':8.5,'predicted_product_proxy_mg_L':12.35,'source':'Observed in deployed app on 2026-12-28; single successful request, subsequent polling and outage recovery not tested against live endpoint.'}}
json.dump(summary,open(p/'validation_summary.json','w'),indent=2)
# two focused charts: discrete case counts and modeled economics cross-section
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':10,'axes.spines.top':False,'axes.spines.right':False})
fig,ax=plt.subplots(figsize=(8,3.5)); labels=['Water','Heat','Material']; vals=[sum(x['profile']==z and x['selected']!='HOLD' for x in rows) for z in ['water','heat']]+[sum(x['profile'] in ['carbon','oil','solid'] and x['selected']!='HOLD' for x in rows)]; totals=[60,50,45]
ax.barh(labels,vals,color='#27765c',label='Eligible');ax.barh(labels,np.array(totals)-vals,left=vals,color='#d5a36a',label='Hold')
for j,(v,n) in enumerate(zip(vals,totals)):
 if v: ax.text(v/2,j,str(v),ha='center',va='center',color='white',weight='bold')
 if n-v: ax.text(v+(n-v)/2,j,str(n-v),ha='center',va='center',color='#271a0b',weight='bold')
ax.set_xlabel('Number of synthetic operating cases');ax.legend(loc='lower right');ax.set_xlim(0,65);ax.invert_yaxis();fig.tight_layout();fig.savefig(p/'operating_sensitivity.png',dpi=180);plt.close(fig)
fig,ax=plt.subplots(figsize=(8,3.6))
for cap in [50000,75000,100000]:
 r=[x for x in econ if x['capital']==cap and x['hours']==6000 and x['discount']==8]
 ax.plot([x['value'] for x in r],[x['npv']/1000 for x in r],marker='o',label=f'${cap/1000:.0f}k CAPEX')
ax.axhline(0,color='gray',lw=1);ax.set_xlabel('Assumed product value ($/m³)');ax.set_ylabel('Modeled NPV ($k)');ax.legend();fig.tight_layout();fig.savefig(p/'economic_sensitivity.png',dpi=180);plt.close(fig)
print(json.dumps(summary,indent=2))
