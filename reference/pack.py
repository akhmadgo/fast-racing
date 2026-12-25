import numpy as np
from PIL import Image
def enc(h,base,step,f):
    q=np.clip(np.round((h-base)/step),0,65535).astype(int)
    Image.fromarray(np.dstack([q>>8,q&255,q*0]).astype('uint8')).save(f,optimize=True)
def fill(a):
    # pull nodata from successively coarser neighbours
    a=a.copy()
    while np.isnan(a).any():
        p=np.pad(a,1,constant_values=np.nan)
        s=np.stack([p[1+i:p.shape[0]-1+i,1+j:p.shape[1]-1+j] for i in(-1,0,1) for j in(-1,0,1)])
        n=(~np.isnan(s)).sum(0);m=np.where(n>0,np.nansum(s,0)/np.maximum(n,1),np.nan)
        a=np.where(np.isnan(a),m,a)
    return a
h=np.load('h.npy');h2=fill(np.load('h2.npy'));o=np.load('o.npy');o2=fill(np.load('o2.npy'))
enc(h,-2600,.01,'mars/height.png');enc(h2,-2700,.02,'mars/height-far.png')
print('o pct',np.percentile(o,[1,50,99]),'o2',np.percentile(o2,[1,50,99]))
Image.fromarray(np.clip(o,0,255).astype('uint8')).save('mars/ground.jpg',quality=80)
Image.fromarray(np.clip(o2,0,255).astype('uint8')).save('mars/ground-far.jpg',quality=82)
g=np.clip(o,0,255).astype('uint8');Image.fromarray(g).resize((1100,1100)).save('op.png')
# flat launch-site candidates: height & slope lookup
def at(x,z): return h[int(z/2+768),int(x/2+768)]
gy,gx=np.gradient(h,2);sl=np.degrees(np.arctan(np.hypot(gx,gy)))
print('h centre',at(0,0),'max slope',sl.max(),'p99',np.percentile(sl,99))
np.save('sl',sl)
