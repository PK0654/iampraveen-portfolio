# embeddings from the very same tflite the app ships, on the same 224 white square. usage: emb.py part n
import numpy as np,csv,sys,time
from PIL import Image
from ai_edge_litert.interpreter import Interpreter
it=Interpreter('ml/embed.tflite',num_threads=1);it.allocate_tensors();I=it.get_input_details()[0];O=it.get_output_details()[0]
def square(im):
    im=im.convert('RGB');s=224/max(im.size);w,h=max(1,round(im.width*s)),max(1,round(im.height*s));im=im.resize((w,h),Image.BILINEAR if s>1 else Image.BOX if s<.5 else Image.BILINEAR);q=Image.new('RGB',(224,224),'white');q.paste(im,((224-w)//2,(224-h)//2));return q
def emb(im):
    x=np.asarray(square(im),np.float32)[None]
    x=(x/255) if I['dtype']==np.float32 else x.astype(I['dtype'])
    it.set_tensor(I['index'],x);it.invoke();e=it.get_tensor(O['index'])[0].astype(np.float32).ravel();return e/(np.linalg.norm(e)+1e-9)
if __name__=='__main__':
    rows=np.load('sel.npy');P=list(csv.reader(open('oi/pick.csv')));k,n=int(sys.argv[1]),int(sys.argv[2]);out=[];ids=[];t=time.time()
    for c,i in enumerate(rows[k::n]):
        r=P[i];im=Image.open(f'oi/img/{r[2]}.jpg').convert('RGB');w,h=im.size;x0,x1,y0,y1=[float(v) for v in r[4:8]];rng=np.random.default_rng(int(i));p=rng.uniform(.0,.08);a,b=(x1-x0)*p,(y1-y0)*p
        c1=im.crop((max(0,(x0-a)*w),max(0,(y0-b)*h),min(w,(x1+a)*w),min(h,(y1+b)*h)));out+=[emb(c1),emb(c1.transpose(0))];ids.append(i)
        if c%500==0:print(k,c,round(time.time()-t),flush=True)
    np.savez(f'emb{k}.npz',e=np.array(out),i=np.array(ids))
