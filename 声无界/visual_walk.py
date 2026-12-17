"""张轩博 · 从等时间间隔的图像分离环拍与转场。无需相机元数据或手机传感器。"""
import math
import cv2
import numpy as np

FPS=6

def spans(ids,gap):
    parts=[]
    for i in ids:
        if not parts or i-parts[-1][-1]>gap:parts.append([])
        parts[-1].append(i)
    return parts

def read_motion(files,load,track,notify):
    previous=None
    motion=[]
    for i,path in enumerate(files):
        gray=cv2.cvtColor(load(path),cv2.COLOR_BGR2GRAY)
        if previous is not None:motion.append(track(previous,gray,max(gray.shape)/1.4) or (0.,0.))
        previous=gray
        if i%36==0:notify(5+int(9*i/len(files)),'跟踪门框和室内特征')
    return np.asarray(motion)

def find_loops(files,motion,load,match):
    # 找持续同向转动，再用图像匹配确定闭环。适当容许转到门口后再向前走。
    y=motion[:,0]
    turn=np.r_[0,np.cumsum(y)]
    smooth=np.convolve(y,np.ones(3)/3,'same')
    result=[]
    def gray(idx):return cv2.cvtColor(load(files[idx]),cv2.COLOR_BGR2GRAY)
    runs=[]
    for sign in [1,-1]:
        ids=np.where(smooth*sign>.016)[0]
        for seq in spans(ids,6):
            a,b=seq[0],seq[-1]+1
            if (turn[b]-turn[a])*sign>=4.66 and b-a>=23:runs.append((int(a),int(b),sign))
    for a,b,sign in sorted(runs):
        if result and a<result[-1][1]:continue
        first=gray(a)
        f=max(first.shape)/1.4
        options=[]
        candidates=[k for k in range(a+23,b+1) if 4.68<sign*(turn[k]-turn[a])<8.1]
        for i in candidates[::3]+[b]:
            delta=match(first,gray(i),f)
            if delta is not None and abs(delta)<.33:
                options.append((abs(delta),i))
        if options:
            best=min(options)[1]
            for i in range(max(a+22,best-2),min(b,best+2)+1):
                delta=match(first,gray(i),f)
                if delta is not None:options.append((abs(delta),i))
            end=min(options)[1]
        elif 5.5<=sign*(turn[b]-turn[a])<=7.35:end=b
        else:continue
        if abs(turn[end]-turn[a])>=.79*sum(abs(y[a:end])):result.append((a,end))
    return result

def stair_geometry(gray):
    # 台阶前沿有近似共同的消失点。立柱和墙角给出相机俯仰，消除低头拍地面的影响。
    h,w=gray.shape;f=max(w,h)/1.4
    lines=cv2.createLineSegmentDetector(0).detect(gray)[0]
    if lines is None:return None
    upright=[];horizontal=[]
    for x,y,u,v in lines[:,0]:
        if x>u:x,y,u,v=u,v,x,y
        if u-x>w*.125 and abs(v-y)<.12*(u-x) and x<.54*w and u>.46*w and abs((x+u)/2-w*.5)<.19*w:
            horizontal.append(((v+y)/2,u-x))
        if abs(y-v)>.105*h and abs(x-u)<abs(y-v)*1.25 and abs((x+u)/2-w/2)>w*.09:
            slope=(x-u)/(y-v)
            den=x-w/2-slope*(y-h/2)
            if abs(den)>.045*w:upright.append(math.atan(-f*slope/den))
    if len(upright)<5:return None
    pitch=np.median(upright)
    if np.mean(np.abs(np.array(upright)-pitch)<.19)<.43:return None
    rows=[]
    for y,L in sorted(horizontal):
        if rows and y-rows[-1][0]<h*.023:rows[-1]=max(rows[-1],(y,L),key=lambda t:t[1])
        else:rows.append((y,L))
    if len(rows)<5:return None
    # 房间内书架、窗框也有横线，要求阶宽沿透视方向连续增大并通过多条边的交叉验证。
    r=np.array(rows)
    best=None
    for i,(y1,l1) in enumerate(rows):
        for y2,l2 in rows[i+1:]:
            if y2-y1<h*.22 or l2-l1<w*.11:continue
            m=(l2-l1)/(y2-y1)
            vy=y1-l1/m
            slope=math.degrees(math.atan((vy-h/2)/f)+pitch)
            if not 13<abs(slope)<54:continue
            ok=np.abs((r[:,0]-vy)*m-r[:,1])<np.maximum(w*.019,r[:,1]*.091)
            ys=r[ok,0]
            if len(ys)<5 or np.ptp(ys)<h*.24 or np.max(np.diff(ys))>h*.28:continue
            if best is None or len(ys)>best[0]:best=len(ys),slope,float(np.max(r[ok,1])/w)
    return best

def forward(a,b):
    # 检查画面两侧是否同时向外扩张，剔除静止观察、纯旋转和横移。
    h,w=a.shape
    p=cv2.goodFeaturesToTrack(a,350,.008,6)
    if p is None:return 0.
    q,ok,err=cv2.calcOpticalFlowPyrLK(a,b,p,None,winSize=(27,27),maxLevel=3)
    good=(ok[:,0]>0)&(err[:,0]<26)
    x=p[good,0,0];dx=q[good,0,0]-x
    l=dx[x<w*.42];r=dx[x>w*.58]
    if min(len(l),len(r))<5:return 0.
    return float((np.median(r)-np.median(l))/w)

def transitions(files,motion,loops,load,thumb):
    skip=set()
    for start,end in loops:skip.update(range(start,end+1))
    calls=[]
    for i in range(0,len(files)-1,2):
        if i in skip or abs(motion[i,0])>.065:continue
        a=cv2.cvtColor(load(files[i]),cv2.COLOR_BGR2GRAY)
        geo=stair_geometry(a)
        if not geo:continue
        b=cv2.cvtColor(load(files[i+1]),cv2.COLOR_BGR2GRAY)
        rate=forward(a,b)
        if rate>.001:calls.append((i,geo[1],geo[0],rate,geo[2]))
    events=[]
    for idx in spans([c[0] for c in calls],8):
        if len(idx)<4 or idx[-1]-idx[0]<8:continue
        group=[c for c in calls if c[0] in idx]
        if sum(c[4]>.32 for c in group)<2:continue
        tilt=np.median([c[1] for c in group])
        if np.mean([c[1]*tilt>0 for c in group])<.75 or sum(c[3] for c in group)<.045:continue
        representative=max(group,key=lambda c:c[2]*min(.06,c[3]))[0]
        events.append(dict(kind='up' if tilt<0 else 'down',at=round(idx[0]/FPS,1),end=round(idx[-1]/FPS,1),
                           support=len(idx),image=thumb(load(files[representative]))))
    return events
