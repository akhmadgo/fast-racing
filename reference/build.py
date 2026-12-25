# Resample USGS Jezero DTM + orthomosaic to true-metre grids (x corrected by cos lat)
import rasterio,numpy as np,math,threading
from concurrent.futures import ThreadPoolExecutor
from rasterio.windows import Window
from PIL import Image
B="/vsicurl/https://planetarymaps.usgs.gov/mosaic/mars2020_trn/HiRISE/"
D=B+"JEZ_hirise_soc_006_DTM_MOLAtopography_DeltaGeoid_1m_Eqc_latTs0_lon0_blend40.tif"
O=B+"JEZ_hirise_soc_006_orthoMosaic_25cm_Eqc_latTs0_lon0_first.tif"
CR,CC=10793+1536,10746+1536   # centre, DTM pixels
lat=math.degrees((1106618-CR)/3396190);k=1/math.cos(math.radians(lat))
print('centre lat',lat,'lon',math.degrees((4577366+CC)/3396190))
tl=threading.local()
def ds(u):
    d=getattr(tl,'d',None) or {}
    tl.d=d
    if u not in d: d[u]=rasterio.open(u)
    return d[u]
def grid(u,n,step,px,box):
    half=n*step/2
    rows=((CR-half+(np.arange(n)+.5)*step)/px).astype(int)
    x0=(CC-half*k)/px; w=int(n*step*k/px)+box+2; c0=int(x0)-box//2
    xs=(np.arange(n)+.5)*step*k/px+x0-c0-.5
    def one(r):
        a=ds(u).read(1,window=Window(c0,int(r),w,1))[0].astype('f4')
        if u==D: a[a<-1e5]=np.nan
        else: a[a==0]=np.nan
        if box>1: a=np.convolve(a,np.ones(box)/box,'same')
        return np.interp(xs,np.arange(w),a)
    with ThreadPoolExecutor(24) as p: out=np.array(list(p.map(one,rows)),'f4')
    print(u[-60:-40],out.shape,np.isnan(out).mean(),np.nanmin(out),np.nanmax(out),flush=True); return out
import sys
j=sys.argv[1]
if j=='h': np.save('h',grid(D,1536,2,1,2))
if j=='h2': np.save('h2',grid(D,320,48,1,24))
if j=='o': np.save('o',grid(O,4096,.75,.25,3))
if j=='o2': np.save('o2',grid(O,1024,15,.25,60))
