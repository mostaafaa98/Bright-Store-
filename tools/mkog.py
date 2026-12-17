# Regenerate the 1200x630 link-preview images in public/og/ from the live product photos.
# Run from the repo root:  python3 tools/mkog.py   (needs Pillow). Commit public/og/ after running.
import json, re, os, io, urllib.request
from PIL import Image, ImageFilter, ImageEnhance
BASE='https://bright-store.onrender.com'
W,H=1200,630
def key(p):
    return re.sub(r'[^A-Za-z0-9]+','-',p).strip('-')
def get(url):
    req=urllib.request.Request(url, headers={'User-Agent':'Mozilla/5.0 (compatible; bright-og)'})
    return urllib.request.urlopen(req, timeout=30).read()
ids=[1,2,3,4,5,6,7,8,9,10,20,21,22,23]
done={}
for pid in ids:
    html=get(BASE+'/p/%d'%pid).decode('utf-8','replace')
    m=re.search(r'property="og:image" content="([^"]+)"', html)
    if not m: print('NO OG', pid); continue
    src=m.group(1).replace(BASE,'')
    k=key(src)
    out='public/og/%s.jpg'%k
    if k in done:
        print(pid, src, '-> shared', out); continue
    raw=get(BASE+src)
    im=Image.open(io.BytesIO(raw)).convert('RGB')
    sw,sh=im.size
    # blurred cover background
    s=max(W/sw,H/sh); bw,bh=int(sw*s+0.5),int(sh*s+0.5)
    bg=im.resize((bw,bh), Image.LANCZOS)
    bg=bg.crop(((bw-W)//2,(bh-H)//2,(bw-W)//2+W,(bh-H)//2+H)).filter(ImageFilter.GaussianBlur(28))
    bg=ImageEnhance.Brightness(bg).enhance(0.92)
    # fitted foreground
    s2=min((W-60)/sw,(H-60)/sh)
    if s2>1: s2=min(s2, 2.0)  # cap upscaling
    fw,fh=max(1,int(sw*s2)),max(1,int(sh*s2))
    fg=im.resize((fw,fh), Image.LANCZOS)
    bg.paste(fg, ((W-fw)//2,(H-fh)//2))
    bg.save(out, 'JPEG', quality=88, optimize=True, progressive=True)
    done[k]=1
    print(pid, src, '->', out, im.size, '->', (W,H), os.path.getsize(out))
