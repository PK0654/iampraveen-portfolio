import torch,csv,sys,numpy as np,html,re,gzip,time
from PIL import Image
torch.set_num_threads(2)
P={'tee':['a plain t-shirt','a crew neck t-shirt with short sleeves','a graphic t-shirt'],'polo':['a polo shirt with a collar and short button placket'],'shirt':['a button-up dress shirt with a collar','an oxford shirt with long sleeves','a checked button-down shirt'],'camp':['a short sleeve hawaiian button-up shirt'],'knit':['a knitted sweater','a crew neck jumper'],'turtleneck':['a turtleneck sweater'],'hoodie':['a hoodie sweatshirt with a hood','a hooded sweatshirt'],'tank':['a sleeveless tank top','a vest top'],
'jeans':['a pair of blue denim jeans','a pair of black jeans'],'chinos':['a pair of khaki chinos','a pair of plain cotton trousers'],'trousers':['a pair of formal suit trousers','a pair of dress pants'],'cargos':['a pair of cargo pants with side pockets'],'joggers':['a pair of sweatpants joggers'],'shorts':['a pair of shorts'],'skirt':['a skirt'],
'sneakers':['a pair of sneakers','a running shoe','a low top trainer shoe'],'hightops':['a high-top canvas sneaker'],'loafers':['a pair of loafers','slip-on leather shoes'],'derbies':['a pair of lace-up leather dress shoes','oxford shoes'],'boots':['a pair of boots','ankle boots'],'sandals':['a pair of sandals','flip flops'],
'bomber':['a bomber jacket','a zip-up jacket'],'blazer':['a suit blazer jacket','a tailored sport coat'],'denimjacket':['a denim jacket'],'overshirt':['a heavy flannel overshirt jacket'],'coat':['a long wool overcoat','a trench coat'],'puffer':['a puffer down jacket'],'gilet':['a sleeveless gilet vest waistcoat'],
'kurta':['an indian kurta for men','a kurta tunic, traditional indian ethnic wear'],'dress':['a dress','a gown'],'watch':['a wrist watch'],'backpack':['a backpack'],'tote':['a tote bag','a handbag'],'crossbody':['a crossbody shoulder bag'],'glasses':['a pair of eyeglasses','a pair of sunglasses'],'belt':['a leather belt'],'cap':['a baseball cap'],'beanie':['a knitted beanie hat'],'bucket':['a bucket hat','a sun hat','a fedora'],'ring':['a finger ring'],'bracelet':['a bracelet'],'necklace':['a necklace','a chain necklace'],'tie':['a necktie'],'scarf':['a scarf'],
'other':['a pair of socks','a pair of gloves','a towel or blanket','a person standing','a group of people','underwear','a doll or toy','a costume on a mannequin','an embroidered textile','earrings','a shop full of clothes','a pile of many clothes','fabric']}
if __name__=='__main__':
  import importlib.util;s=importlib.util.spec_from_file_location('tk','clipw/open_clip/tokenizer.py')
  src=open('clipw/open_clip/tokenizer.py').read()
  tk=importlib.util.module_from_spec(s);s.loader.exec_module(tk);T=tk.SimpleTokenizer()
  from cliprd import Clip;m=Clip('ml/clip.pt')
  K=list(P);W=[]
  with torch.no_grad():
    for k in K:
      e=m.encode_text(T([f'a photo of {p}.' for p in P[k]]+[f'{p}, product photo.' for p in P[k]]));e=e/e.norm(dim=-1,keepdim=True);W.append(e)
  sizes=[len(w) for w in W];W=torch.cat(W);rows=list(csv.reader(open('oi/pick.csv')));out=np.zeros((len(rows),len(W)),np.float32);mean=torch.tensor([.48145466,.4578275,.40821073])[:,None,None];std=torch.tensor([.26862954,.26130258,.27577711])[:,None,None];t=time.time()
  part,n=int(sys.argv[1]),int(sys.argv[2]);idx=range(part,len(rows),n);B=[];I=[]
  def flush():
    if not B:return
    with torch.no_grad():
      e=m.encode_image(torch.stack(B));e=e/e.norm(dim=-1,keepdim=True);out[I]=(e@W.T).numpy()
    B.clear();I.clear()
  for c,i in enumerate(idx):
    r=rows[i]
    try:im=Image.open(f'oi/img/{r[2]}.jpg').convert('RGB')
    except Exception:continue
    w,h=im.size;x0,x1,y0,y1=[float(v) for v in r[4:8]];px,py=(x1-x0)*.04,(y1-y0)*.04;im=im.crop((max(0,(x0-px)*w),max(0,(y0-py)*h),min(w,(x1+px)*w),min(h,(y1+py)*h)))
    if min(im.size)<48:continue
    s=max(im.size);q=Image.new('RGB',(s,s),'white');q.paste(im,((s-im.width)//2,(s-im.height)//2));q=q.resize((224,224),Image.BICUBIC);B.append((torch.from_numpy(np.array(q)).permute(2,0,1).float()/255-mean)/std);I.append(i)
    if len(B)==32:flush()
    if c%2000==0:print(c,round(time.time()-t),flush=True)
  flush();np.savez(f'lab{part}.npz',s=out,sizes=sizes,K=K)
