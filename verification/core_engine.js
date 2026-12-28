
const G=(()=>{
const med=a=>{const b=[...a].sort((x,y)=>x-y),i=b.length>>1;return b.length%2?b[i]:(b[i-1]+b[i])/2};
function parse(raw){if(raw.length>2000000)throw Error('CSV exceeds 2 MB');let rows=[],r=[],s='',q=false;for(let i=0;i<raw.length;i++){const c=raw[i];if(c==='"'){if(q&&raw[i+1]==='"'){s+='"';i++}else q=!q}else if(c===','&&!q){r.push(s.trim());s=''}else if((c==='\r'||c==='\n')&&!q){if(c==='\r'&&raw[i+1]==='\n')i++;r.push(s.trim());if(r.some(Boolean))rows.push(r);r=[];s=''}else s+=c}if(q)throw Error('Unclosed quoted field');r.push(s.trim());if(r.some(Boolean))rows.push(r);if(rows.length<2)throw Error('Header and data required');const h=rows.shift();if(h.some(x=>!x)||new Set(h).size!==h.length)throw Error('Headers must be nonempty and unique');if(rows.length>10000)throw Error('10,000 observation limit');return {h,rows}}
function validate(d,m){if(!['water','heat'].includes(m.profile)||new Set([m.time,m.x,m.t]).size!==3||[m.time,m.x,m.t].some(i=>!Number.isInteger(i)||i<0||i>=d.h.length)||!['C','F'].includes(m.tu)||(m.profile==='water'?!['us','ms'].includes(m.xu):!['m3h','lmin'].includes(m.xu)))throw Error('Select feed type, three distinct columns and both units.');let seen=new Set();const a=d.rows.map((r,i)=>{const raw=r[m.x]??'',tr=r[m.t]??'',ts=r[m.time]??'',date=Date.parse(ts);let x=raw===''?NaN:Number(raw),t=tr===''?NaN:Number(tr);if(m.xu==='ms')x*=1000;if(m.xu==='lmin')x*=.06;if(m.tu==='F')t=(t-32)*5/9;let why='';if(r.length!==d.h.length)why='Column count mismatch';else if(!ts||!Number.isFinite(date))why='Invalid time';else if(seen.has(date))why='Duplicate time';else if(!Number.isFinite(x)||!Number.isFinite(t))why='Missing / nonnumeric';else if(x<=0||x>(m.profile==='water'?100000:10000)||t<0||t>(m.profile==='water'?50:100))why='Outside screen';if(!why)seen.add(date);return {row:i+2,ts,x,t,why}});const valid=a.filter(x=>!x.why);if(valid.length>=5){const mx=med(valid.map(x=>x.x)),mt=med(valid.map(x=>x.t));for(const v of valid)if(v.x>mx*3||v.x<mx/3||Math.abs(v.t-mt)>25)v.why='Signal deviation'}return a}
function range(c,r){for(const k in r){if(!Number.isFinite(c[k])||c[k]<r[k][0]||c[k]>r[k][1])throw Error('Check assumption: '+k)}}
function waterStage(id,q,cf,r,c){
 const removal=(id==='RO'?c.reject:c.edRemoval)/100,qp=q*r,qb=q-qp,cp=cf*(1-removal),cb=(q*cf-qp*cp)/qb,removed=(cf-cp)*qp/1000,power=id==='RO'?q*c.pressure/(36*.75):removed*c.edEnergy+.2*qp;
 return {id,q,cf,r,qp,qb,cp,cb,removed,power,balance:Math.abs(q*cf-qp*cp-qb*cb)};
}
function waterTrain(ids,rs,q,cf,c){
 let Q=q,C=cf,stages=[],waste=0,wasteSalt=0,power=0;
 for(let i=0;i<ids.length;i++){let z=waterStage(ids[i],Q,C,rs[i],c);stages.push(z);Q=z.qp;C=z.cp;waste+=z.qb;wasteSalt+=z.qb*z.cb;power+=z.power}
 const cp=C,qp=Q,qb=waste,cb=qb?wasteSalt/qb:null,recovery=qp/q;
 const feasible=cp<=c.limit&&qp+1e-10>=c.minFlow&&stages.every(z=>z.cb<=c.brine);
 const why=cp>c.limit?'Product proxy above limit':qp+1e-10<c.minFlow?'Product flow below minimum':stages.some(z=>z.cb>c.brine)?'At least one residual proxy above limit':'Specified product, throughput and residual limits met';
 return {q,cf,qp,qb,cp,cb,power,energy:power/qp,cost:(power*c.electricity+q*c.feedCost+qb*c.wasteCost)/qp,recovery,removed:(q*cf-qp*cp)/1000,balance:Math.abs(q*cf-qp*cp-wasteSalt),stages,feasible,why};
}
function water(a,c){range(c,{flow:[.1,1000],minFlow:[0,1000],factor:[.1,1.5],limit:[1,10000],brine:[1,50000],reject:[0,99.9],pressure:[1,100],edRemoval:[0,99.9],edEnergy:[.1,50],feedCost:[0,20],wasteCost:[0,20],electricity:[0,2]});const q=c.flow,cf=med(a.map(x=>x.x))*c.factor,results=[];
const specs=[
{id:'DIRECT',name:'Direct transfer',short:'Transfer',descr:'No desalination; salt concentration unchanged',ids:[]},
{id:'RO',name:'Reverse osmosis',short:'RO',descr:'Pressure-driven membrane separation',ids:['RO']},
{id:'ED',name:'Electrodialysis',short:'ED',descr:'Illustrative electrically driven ion removal',ids:['ED']},
{id:'RO-RO',name:'Two-pass RO',short:'RO → RO',descr:'First permeate polished through second membrane pass',ids:['RO','RO']},
{id:'ED-RO',name:'ED + RO polishing',short:'ED → RO',descr:'Sequential ion removal and membrane polishing',ids:['ED','RO']}];
for(const spec of specs){
 if(!spec.ids.length){results.push({...spec,...waterTrain([],[],q,cf,c)});continue}
 let best=null,closest=null,count=0;
 for(let i=40;i<=85;i++){for(let j=spec.ids.length===2?40:85;j<=85;j++){let z=waterTrain(spec.ids,spec.ids.length===2?[i/100,j/100]:[i/100],q,cf,c);count++;if(z.feasible&&(!best||z.cost<best.cost-1e-12||Math.abs(z.cost-best.cost)<1e-12&&z.recovery>best.recovery))best=z;const violations=(z.cp>c.limit?1:0)+(z.qp<c.minFlow?1:0)+(z.stages.some(s=>s.cb>c.brine)?1:0);if(!closest||violations<closest.violations||(violations===closest.violations&&z.cost<closest.z.cost))closest={z,violations};}}
 results.push({...spec,...(best||closest.z),evaluated:count,why:best?best.why:'No feasible setting; example: '+closest.z.why});
}return results}
function heat(a,c){range(c,{sink:[15,100],sinkIn:[0,95],outlet:[5,100],approach:[2,20],demand:[1,50000],carnot:[10,70],electricity:[0,2]});if(c.sink<=c.sinkIn)throw Error('Sink outlet must exceed inlet.');const q=med(a.map(x=>x.x)),t=med(a.map(x=>x.t)),cap=q*1000*4.18/3600, hxOut=Math.max(c.outlet,c.sinkIn+c.approach),hxCap=t>=c.sink+c.approach?Math.max(0,cap*(t-hxOut)):0,hxGood=hxCap>=c.demand;const h1={id:'HX',name:'Direct heat exchange',short:'HX',descr:'Uses available source heat without temperature lift',feasible:hxGood,why:hxGood?'Both temperature approaches and required duty met':t<c.sink+c.approach?'Source too cool for required sink outlet':'Available sensible heat below requested duty',q,t,output:hxGood?c.demand:hxCap,sourceOut:t-(hxGood?c.demand:hxCap)/cap,power:0,cost:0,cop:null,balance:0,capacity:hxCap,sink:c.sink};let evap=Math.min(c.outlet,t)-c.approach,cond=c.sink+c.approach,lift=cond-evap;const cop=lift>0?Math.min(8,(cond+273.15)/lift*c.carnot/100):NaN,sourceCap=Math.max(0,cap*(t-c.outlet)),hpCap=cop>1?sourceCap/(1-1/cop):0,hpGood=cop>1&&hpCap>=c.demand&&t>c.outlet,output=hpGood?c.demand:hpCap,power=cop>1?output/cop:0,source=output-power;let h2={id:'HP',name:'Heat pump',short:'HP',descr:'Electric temperature lift; screening COP',feasible:hpGood,why:hpGood?'Source duty and modeled heat pump COP meet target':cop<=1||!Number.isFinite(cop)?'COP not viable':'Source heat insufficient for target duty',q,t,output,sourceOut:t-source/cap,power,cost:cop>1?c.electricity/cop:Infinity,cop,balance:Math.abs(output-power-source),capacity:hpCap,sink:c.sink};return [h1,h2]}
function compile(a,c,profile){const valid=a.filter(v=>!v.why);if(!valid.length)return {best:null,routes:[],reason:'No accepted data; no product released.'};const routes=profile==='water'?water(valid,c):heat(valid,c);const best=routes.filter(x=>x.feasible).sort((a,b)=>a.cost-b.cost||((b.qp||b.output)-(a.qp||a.output)))[0]||null;return {best,routes,reason:best?'Lowest modeled variable operating cost among feasible routes.':'No candidate satisfies the stated constraints.',medianX:med(valid.map(v=>v.x)),medianT:med(valid.map(v=>v.t)),profile}}
function plant(result,c){
 const b=result?.best;if(!b)return null;let equipment=[],streams=[],nodes=[],links=[];
 const node=(id,name,x,y,kind,duty)=>{nodes.push({id,name,x,y,kind});equipment.push({id,name,duty})};
 const link=(from,to,kind='main')=>links.push({from,to,kind});
 if(result.profile==='water'){
 node('TK-101','Feed buffer',0,0,'tank','Illustrative 10 min holdup: '+(b.q/6).toFixed(2)+' m³; screening only');
 streams.push({id:'S01',from:'Feed',to:'TK-101',flow:b.q,tds:b.cf,salt:b.q*b.cf});
 let prev='TK-101',flow=b.q,conc=b.cf;
 b.stages.forEach((z,i)=>{const id=(z.id==='RO'?'RO':'ED')+'-'+(201+i),x=2.3*(i+1);
 node(id,z.id==='RO'?'RO separation':'ED separation',x,0,'unit',z.q.toFixed(2)+' m³/h feed; '+z.power.toFixed(2)+' kW estimated electricity'+(z.id==='RO'?'; assumed 15 LMH permeate flux → '+(z.qp*1000/15).toFixed(0)+' m² screening membrane area':''));
 link(prev,id);streams.push({id:'S'+(streams.length+1).toString().padStart(2,'0'),from:prev,to:id,flow,tds:conc,salt:flow*conc});
 streams.push({id:'S'+(streams.length+1).toString().padStart(2,'0'),from:id,to:'TK-301',flow:z.qb,tds:z.cb,salt:z.qb*z.cb});prev=id;flow=z.qp;conc=z.cp;});
 const lastX=2.3*(b.stages.length+1);node('TK-401','Product tank',lastX,0,'product','Illustrative 10 min holdup: '+(b.qp/6).toFixed(2)+' m³');link(prev,'TK-401');streams.push({id:'S'+(streams.length+1).toString().padStart(2,'0'),from:prev,to:'TK-401',flow:b.qp,tds:b.cp,salt:b.qp*b.cp});
 if(b.stages.length){node('TK-301','Residual collection',lastX,2.4,'waste','Illustrative 10 min holdup: '+(b.qb/6).toFixed(2)+' m³; disposal eligibility unverified');for(const z of nodes.filter(n=>n.kind==='unit'))link(z.id,'TK-301','waste')}
 return {equipment,streams,nodes,links,summary:'Feed '+b.q.toFixed(2)+' m³/h → product '+b.qp.toFixed(2)+' + residual '+b.qb.toFixed(2)+' m³/h. Overall salt mass imbalance '+b.balance.toFixed(8)+' g/h.'};
 }
 node('SRC-101','Hot source',0,0,'tank',b.q.toFixed(2)+' m³/h at '+b.t.toFixed(1)+' °C');
 node(b.id==='HX'?'HX-201':'HP-201',b.name,3,0,'unit',b.output.toFixed(1)+' kW duty; '+b.power.toFixed(2)+' kW electricity');
 node('SNK-401','Process heat',6,0,'product',b.output.toFixed(1)+' kW at '+b.sink.toFixed(1)+' °C target');
 node('RET-301','Source return',6,2.4,'waste',b.sourceOut.toFixed(1)+' °C; '+b.q.toFixed(2)+' m³/h');
 link('SRC-101',nodes[1].id);link(nodes[1].id,'SNK-401');link(nodes[1].id,'RET-301','waste');
 streams.push({id:'H01',from:'SRC-101',to:nodes[1].id,flow:b.q,temp:b.t,duty:null},{id:'H02',from:nodes[1].id,to:'RET-301',flow:b.q,temp:b.sourceOut,duty:b.output-b.power},{id:'H03',from:nodes[1].id,to:'SNK-401',flow:null,temp:b.sink,duty:b.output},{id:'E01',from:'Electricity',to:nodes[1].id,flow:null,temp:null,duty:b.power});
 return {equipment,streams,nodes,links,summary:'Delivered heat '+b.output.toFixed(2)+' kW = source extraction '+(b.output-b.power).toFixed(2)+' + electrical input '+b.power.toFixed(2)+' kW. Sink-side flow unspecified.'};
}
function stress(result,c){let b=result?.best;if(!b)return [];if(result.profile==='water'){const cases=[['Baseline',1,0],['Feed concentration +15%',1.15,0],['Feed concentration −15%',.85,0],['Separation removal −3 percentage points',1,3]];return cases.map(([name,m,d])=>{let cc={...c,reject:Math.max(0,c.reject-d),edRemoval:Math.max(0,c.edRemoval-d)},z=waterTrain(b.ids,b.stages.map(x=>x.r),b.q,b.cf*m,cc);return {name,pass:z.feasible,detail:z.cp.toFixed(5)+' mg/L product · '+z.qp.toFixed(2)+' m³/h',reason:z.why}})}
const cases=[['Baseline',1,0],['Source temperature −5°C',1,-5],['Source temperature +5°C',1,5],['Source flow −15%',.85,0]];return cases.map(([name,m,d])=>{let z=heat([{x:b.q*m,t:b.t+d}],c).find(x=>x.id===b.id);return {name,pass:z.feasible,detail:z.output.toFixed(1)+' kW available · '+z.sourceOut.toFixed(1)+' °C return',reason:z.why}})}
return {parse,validate,compile,plant,stress,waterTrain}})();if(typeof module!=='undefined')module.exports=G;
