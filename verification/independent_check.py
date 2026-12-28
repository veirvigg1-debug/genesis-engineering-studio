"""Independent SciPy continuous optimization reference, not Aspen or vendor simulation."""
import json, math, pathlib
import numpy as np
from scipy.optimize import minimize
from scipy import __version__
p=pathlib.Path(__file__).resolve().parent
d=json.loads((p/'benchmark_results.json').read_text())
rows=[]
for item in d['results'][:9]:
    b=item['result'].get('best')
    if not b or item['result']['profile']!='water': continue
    c=item['params'];q=c['flow'];cf=item['result']['medianX']*c['factor'];ids=b['ids']
    if not ids:
        continue
    # independently compute split with matrix of stage data: residual mass and product from conservation.
    def forward(rs):
        Q,C=q,cf;waste=0;power=0;res=[]
        for r,kind in zip(rs,ids):
            prod=Q*r;tail=Q-prod;out=C*(1-(c['reject'] if kind=='RO' else c['edRemoval'])/100)
            tail_c=(Q*C-prod*out)/tail
            if kind=='RO': power+=Q*c['pressure']/27
            else: power+=(C-out)*prod/1000*c['edEnergy']+.2*prod
            Q,C=prod,out;waste+=tail;res.append(tail_c)
        return Q,C,waste,power,res
    def cost(rs):
        Q,C,waste,power,res=forward(rs)
        return (power*c['electricity']+q*c['feedCost']+waste*c['wasteCost'])/Q
    def cons(rs):
        Q,C,waste,power,res=forward(rs)
        return np.array([Q-c['minFlow'],c['limit']-C,*[c['brine']-x for x in res]])
    opt=minimize(cost,np.array([z['r'] for z in b['stages']]),method='SLSQP',bounds=[(.4,.85)]*len(ids),constraints=[{'type':'ineq','fun':cons}],options={'ftol':1e-11,'maxiter':300})
    assert opt.success and min(cons(opt.x))>=-1e-7,(item['name'],opt.message)
    delta=100*(b['cost']-opt.fun)/opt.fun if opt.fun else 0
    # continuous optimization is lower bound for this same discrete train, not whole network.
    assert delta>=-1e-6 and delta<3,(item['name'],delta)
    rows.append({'scenario':item['name'],'train':b['id'],'discrete_cost':b['cost'],'continuous_cost':opt.fun,'cost_gap_pct':delta,'continuous_recoveries':opt.x.tolist(),'constraints_min_slack':float(min(cons(opt.x)))})
for x in d['results']:
    b=x['result'].get('best')
    if not b or x['result']['profile'] not in ['carbon','oil','solid']: continue
    # independent solve 3 conservation equations: product, target recovered, residual target.
    q=b['q'];xt=b['x'];cap=b['capture'];pur=b['purity']
    mat=np.array([[pur,0,0],[0,1,0],[0,1,1]])
    rhs=np.array([q*xt*cap,q*xt*cap,q*xt])
    sol=np.linalg.solve(mat,rhs)
    assert np.allclose(sol,[b['product'],b['recovered'],b['targetResidual']],rtol=1e-9)
    rows.append({'scenario':x['name'],'solver':'numpy linear component balance','max_abs_error_kg_h':float(max(abs(sol-np.array([b['product'],b['recovered'],b['targetResidual']]))))})
reference={'scipy_version':__version__,'meaning':'Continuous fixed-topology SLSQP check and independent linear mass balance; not a full process simulator or physical validation.','rows':rows,'literature_comparisons':[{'reference':'https://doi.org/10.1016/j.clet.2021.100134','reported_rejection_pct':98.8,'reported_permeate_ppm':12,'reported_pressure_bar':13,'inferred_feed_ppm':1000,'default_rejection_pct':97,'predicted_permeate_ppm':30,'permeate_relative_error_pct':150,'rejection_difference_percentage_points':-1.8,'qualification':'Inferred feed from reported rejection and permeate; default rejection not fitted. No pressure dependence.'},{'reference':'https://doi.org/10.1016/j.apenergy.2023.122193','reported_net_reboiler_GJ_t':3.46,'reported_net_reboiler_kWh_kg':3.46/3.6,'assumed_screen_energy_kWh_equivalent_kg':1,'relative_difference_pct':(1/(3.46/3.6)-1)*100,'qualification':'Net reboiler duty, not total process utilities; comparison of scale only, not independent capture validation.'}]}
(p/'independent_results.json').write_text(json.dumps(reference,indent=2))
print('PASS',len(rows),'independent solver checks',json.dumps(rows,indent=2))
