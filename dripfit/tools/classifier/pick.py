# teacher labels: CLIP score restricted by the human class of each box
import numpy as np,csv,collections
z=np.load('lab0.npz',allow_pickle=True);S,sz,K=z['s'],z['sizes'],[str(k) for k in z['K']];rows=list(csv.reader(open('oi/pick.csv')));ex={l.split(',')[0] for l in open('e2e.csv')}
st=np.r_[0,np.cumsum(sz)];M=np.stack([S[:,st[i]:st[i+1]].mean(1)*.5+S[:,st[i]:st[i+1]].max(1)*.5 for i in range(len(K))],1);ok=(S!=0).any(1)
up=['tee','polo','shirt','camp','knit','turtleneck','hoodie','tank'];lo=['jeans','chinos','trousers','cargos','joggers','shorts','skirt'];ou=['bomber','blazer','denimjacket','overshirt','coat','puffer','gilet'];sh=['sneakers','hightops','loafers','derbies','boots','sandals']
C={'Clothing':up+lo+ou+['kurta','dress','other','scarf','tie'],'Footwear':sh,'Boot':['boots'],'Jeans':['jeans'],'Dress':['dress'],'Handbag':['tote','crossbody'],'Necklace':['necklace'],'Watch':['watch'],'High heels':['sandals','loafers'],'Sandal':['sandals'],'Jacket':['bomber','denimjacket','overshirt','puffer','gilet','hoodie','coat','blazer'],'Suit':['blazer'],'Coat':['coat','puffer'],'Sock':['other'],'Earrings':['other'],'Glasses':['glasses'],'Shirt':['tee','polo','shirt','camp','tank','knit'],'Backpack':['backpack'],'Sunglasses':['glasses'],'Scarf':['scarf'],'Sun hat':['bucket'],'Hat':['cap','beanie','bucket'],'Glove':['other'],'Trousers':['chinos','trousers','cargos','joggers'],'Cowboy hat':['bucket'],'Shorts':['shorts'],'Fedora':['bucket'],'Skirt':['skirt'],'Tie':['tie'],'Miniskirt':['skirt'],'Belt':['belt']}
ix={k:i for i,k in enumerate(K)};lab=np.full(len(rows),-1);conf=np.zeros(len(rows));glob=M.argmax(1)
soft=np.exp((M-M.max(1,keepdims=True))*100);soft/=soft.sum(1,keepdims=True)
for i,r in enumerate(rows):
    if not ok[i] or r[2] in ex or any(r[2].startswith(e) for e in ex):continue
    c=[ix[k] for k in C[r[3]]];p=np.exp((M[i,c]-M[i,c].max())*100);p/=p.sum();j=p.argmax();lab[i]=c[j];g=soft[i,c].sum()
    conf[i]=p[j]*(1 if len(c)==1 else 1);
    if r[3]=='Clothing' and p[j]<.6:lab[i]=-1
    elif len(c)>1 and p[j]<.45:lab[i]=-1
    elif g<.05 and K[c[j]]!='other':lab[i]=-1   # box shows mostly something else
rng=np.random.default_rng(1);split=np.array([r[1] for r in rows]);pick=[]
for k in range(len(K)):
    a=np.flatnonzero((lab==k)&(split=='train'));a=a[np.argsort(-conf[a]*rng.uniform(.8,1,len(a)))][:750 if K[k] in('other','shirt','tee','jeans') else 520];b=np.flatnonzero((lab==k)&(split!='train'));b=rng.permutation(b)[:160];pick+=[*a,*b];print(K[k],len(a),len(b),end=' | ')
np.save('sel.npy',rng.permutation(np.array(pick)));np.save('lab.npy',lab);print('\n',len(pick))
