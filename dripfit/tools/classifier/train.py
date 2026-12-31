# trains the small network in public/vision/garments.json and prints its accuracy on held-out photos
import numpy as np,csv,json,base64,sys,glob
z=np.load('lab0.npz',allow_pickle=True);K=[str(k) for k in z['K']];rows=list(csv.reader(open('oi/pick.csv')));lab=np.load('lab.npy')
CAT={'tops':['polo','tee','tank'],'shirts':['shirt','camp'],'bottoms':['chinos','trousers','cargos'],'denim':['jeans'],'casual':['joggers','shorts'],'outerwear':['hoodie','knit','turtleneck'],'jackets':['bomber','denimjacket','overshirt','coat','puffer'],'formalwear':['blazer','gilet'],'ethnic':['kurta'],'footwear':['sneakers','hightops','loafers','derbies','boots','sandals'],'dresses':['dress','skirt'],'accessories':['watch','belt','glasses','cap','beanie','bucket','backpack','tote','crossbody','tie','scarf','necklace','bracelet','ring'],'others':['other']}
C=list(CAT);c_of=np.array([next(i for i,c in enumerate(C) if k in CAT[c]) for k in K])
st=np.r_[0,np.cumsum(z['sizes'])];S=z['s'];sc=lambda k:S[:,st[K.index(k)]:st[K.index(k)+1]].max(1)
cg=lab==K.index('cargos');weak=cg&(sc('cargos')-np.maximum(sc('chinos'),sc('trousers'))<.02);lab=lab.copy();lab[weak]=K.index('chinos');print('cargos->chinos',weak.sum(),'left',(lab==K.index('cargos')).sum())
E=[];I=[]
for f in sorted(glob.glob('emb[0-9].npz')):
    d=np.load(f);n=len(d['e'])//len(d['i']);E.append(d['e']);I.append(np.repeat(d['i'],n))
E=np.concatenate(E);I=np.concatenate(I);y=lab[I];tr=np.array([rows[i][1]=='train' for i in I]);use=[k for k in range(len(K)) if (y[tr]==k).sum()>=20 or K[k]=='turtleneck'];use=[k for k in use if (y[tr]==k).sum()>0];ren={k:i for i,k in enumerate(use)};good=np.isin(y,use);E,I,y,tr=E[good],I[good],np.array([ren[v] for v in y[good]]),tr[good];kn=[K[k] for k in use];cat=c_of[use]
import torch,torch.nn as nn;torch.set_num_threads(2);X=torch.tensor(E);Y=torch.tensor(y);T=torch.tensor(tr);ct=torch.tensor(cat);cnt=torch.bincount(Y[T],minlength=len(use)).float();M=torch.zeros(len(use),len(C));M[range(len(use)),ct]=1
def run(h,pw,wd,ep_=22,mix=.2):
    torch.manual_seed(0);w=(1/cnt.clamp(min=40))**pw;w=w/(w*cnt).sum()*cnt.sum()
    net=nn.Linear(1280,len(use)) if not h else nn.Sequential(nn.Dropout(.15),nn.Linear(1280,h),nn.GELU(),nn.Dropout(.35),nn.Linear(h,len(use)))
    op=torch.optim.AdamW(net.parameters(),lr=.004 if h else .02,weight_decay=wd);Xt,Yt=X[T]*30,Y[T]
    for ep in range(ep_):
        for g in op.param_groups:g['lr']=(.004 if h else .02)*(1-ep/ep_)
        for ix in torch.randperm(len(Xt)).split(512):
            x=Xt[ix];lp=torch.log_softmax(net(x),1);cp=torch.log((lp.exp()@M).clamp(1e-8));wi=w[Yt[ix]];l=((-lp[range(len(ix)),Yt[ix]]*.5-cp[range(len(ix)),ct[Yt[ix]]])*wi).mean();op.zero_grad();l.backward();op.step()
    net.eval()
    with torch.no_grad():
        lg=net(X[~T]*30);cy=ct[Y[~T]];best=min((float(nn.functional.nll_loss(torch.log((torch.softmax(lg/t,1)@M).clamp(1e-8)),cy)),t) for t in np.arange(.4,3,.1));P=torch.softmax(lg/best[1],1)@M;pr=P.argmax(1);rec=[float((pr[cy==i]==i).float().mean()) for i in range(len(C)) if (cy==i).any()];s,_=P.sort(1,descending=True);ok=(s[:,0]>=.7)&(s[:,0]-s[:,1]>=.25)
    print(h,pw,wd,'acc',round(float((pr==cy).float().mean()),3),'macro',round(np.mean(rec),3),'nll',round(best[0],3),'sure',round(float(ok.float().mean()),2),round(float((pr==cy)[ok].float().mean()),3),[round(r,2) for r in rec],'subcategory',round(float((lg.argmax(1)==Y[~T]).float().mean()),3),'sure of it',round(float((torch.softmax(lg/best[1],1).max(1)[0]>=.6).float().mean()),2),round(float((lg.argmax(1)==Y[~T])[torch.softmax(lg/best[1],1).max(1)[0]>=.6].float().mean()),3),flush=True);return net,best[1]
import json,base64
net,t=run(384,.7,.3);a,b=net[1],net[4]
def q8(W):s=W.abs().amax(1,keepdim=True)/127;return base64.b64encode((W/s).round().to(torch.int8).numpy().tobytes()).decode(),[round(float(v),8) for v in s[:,0]]
W1=(a.weight.detach()*30);A,As=q8(W1);B,Bs=q8(b.weight.detach());r=lambda v:[round(float(x),4) for x in v.detach()]
json.dump(dict(kinds=kn,hidden=384,a=A,as_=As,ab=r(a.bias),b=B,bs=Bs,bb=r(b.bias),t=round(float(t),2),sure=.7,margin=.25),open('garments.json','w'))
