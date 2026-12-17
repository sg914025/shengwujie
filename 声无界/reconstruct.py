"""声无界室内环拍重建 · 张轩博。独立进程隔离声学与视觉推理运行库。"""
from pathlib import Path
import sys, os, json, subprocess, math, base64, time
ROOT=Path(__file__).resolve().parent
sys.path[:0]=[str(ROOT),str(ROOT/'vision'),str(ROOT/'runtime')]
import numpy as np
import cv2
import onnxruntime as ort
cv2.setNumThreads(3)
from imageio_ffmpeg import get_ffmpeg_exe
FF = get_ffmpeg_exe()
TAU=math.pi*2

def update(progress,stage):
    print(json.dumps(dict(progress=progress,stage=stage)),flush=True)

def decode(folder):
    update(4,'抽取画面 · 忽略声音')
    cmd=[str(FF),'-loglevel','error','-nostdin','-protocol_whitelist','file,pipe','-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpeg,mpegts,flv','-threads','3','-i','source.video','-an','-sn','-dn','-t','91','-vf','fps=6,scale=672:672:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1','-q:v','3','-frames:v','541','view%04d.jpg']
    r=subprocess.run(cmd,cwd=folder,creationflags=0x08000000,timeout=140,capture_output=True)
    files=sorted(folder.glob('view*.jpg'))
    if r.returncode or not files:raise ValueError('无法解码视频，请选择手机相机拍摄的 MP4、MOV 或 WebM。')
    if len(files)>540:raise ValueError('视频超过 90 秒，请分段导入。每个房间保留一圈完整环拍。')
    if len(files)<24:raise ValueError('视频太短，请站在房间中间，保持手机水平，慢转一圈。')
    return files

def load(path):
    return cv2.imdecode(np.fromfile(path,dtype=np.uint8),cv2.IMREAD_COLOR)

def track(a,b,focal):
    points=cv2.goodFeaturesToTrack(a,260,.009,7,blockSize=5)
    if points is None or len(points)<10:return None
    other,valid,err=cv2.calcOpticalFlowPyrLK(a,b,points,None,winSize=(25,25),maxLevel=3,criteria=(3,20,.025))
    h,w=a.shape
    ok=(valid.ravel()==1)&(err.ravel()<30)
    p,q=points.reshape(-1,2)[ok],other.reshape(-1,2)[ok]
    if len(p)<8:return None
    x1,x2=p[:,0]-w/2,q[:,0]-w/2
    yaw=np.arctan(x1/focal)-np.arctan(x2/focal)
    pitch=np.arctan((p[:,1]-h/2)/np.hypot(x1,focal))-np.arctan((q[:,1]-h/2)/np.hypot(x2,focal))
    keep=np.abs(yaw-np.median(yaw))<.023
    if keep.sum()<max(6,len(yaw)*.28):return None
    return float(np.median(yaw[keep])),float(np.median(pitch[keep]))

def loop_delta(a,b,focal):
    # 起点和终点的独立特征匹配，不把未返回起点的画面强行拼成一圈。
    sift=cv2.SIFT_create(nfeatures=1000)
    p,x=sift.detectAndCompute(a,None);q,y=sift.detectAndCompute(b,None)
    if x is None or y is None or len(y)<6:return None
    pairs=[m for m,n in cv2.BFMatcher().knnMatch(x,y,k=2) if m.distance<.73*n.distance]
    if len(pairs)<10:return None
    u=np.float32([p[m.queryIdx].pt for m in pairs]);v=np.float32([q[m.trainIdx].pt for m in pairs])
    _,mask=cv2.findHomography(u,v,cv2.RANSAC,3.0)
    if mask is None or mask.sum()<9:return None
    ok=mask.ravel()>0
    if np.ptp(u[ok,0])<a.shape[1]*.1:return None
    return float(np.median(np.arctan((u[ok,0]-a.shape[1]/2)/focal)-np.arctan((v[ok,0]-a.shape[1]/2)/focal)))

def poses(files,notify=update):
    prev=None;motions=[];focus=[];brightness=[]
    for i,path in enumerate(files):
        a=cv2.cvtColor(load(path),cv2.COLOR_BGR2GRAY)
        h,w=a.shape;f=max(w,h)/1.4
        if prev is not None:motions.append(track(prev,a,f))
        else:first=a
        focus.append(cv2.Laplacian(a,cv2.CV_32F).var())
        brightness.append(a.mean())
        prev=a
        if i%12==0:notify(12+int(17*i/len(files)),'匹配视角 · 跟踪转动')
    if np.median(brightness)<20 or np.median(brightness)>241:raise ValueError('画面曝光不足或过亮，请开灯，避开直射光后补拍。')
    if np.median(focus)<3.5:raise ValueError('画面过于模糊，请对焦并放慢转动速度。')
    good=np.array([t is not None for t in motions])
    if good.mean()<.66:raise ValueError('连续画面匹配不足，请让墙角、门框和家具同时入镜，缓慢环拍。')
    y,p=np.array([m or (0.,0.) for m in motions]).T
    y[~good]=np.interp(np.where(~good)[0],np.where(good)[0],y[good])
    angle=np.r_[0,y.cumsum()];total=angle[-1]
    if abs(total)<4.68:raise ValueError('只检测到约 %d° 的转动。请在同一位置沿一个方向转满一圈，回到起始画面。'%round(math.degrees(abs(total))))
    if abs(total)>8.25 or abs(total)<.76*sum(abs(y)):raise ValueError('转动过多或反复折返。请请在每个房间慢转一圈，停稳后再走向下一间。')
    if np.sum(abs(p))>abs(total)*.58:raise ValueError('手机上下倾斜变化过大。请保持镜头水平，重新拍摄。')
    end=loop_delta(first,prev,f)
    if end is None:
        for j in range(2,min(12,len(files)//6),2):
            test=loop_delta(first,cv2.cvtColor(load(files[-1-j]),cv2.COLOR_BGR2GRAY),f)
            if test is not None:end=test+total-angle[-1-j];break
    if end is None and abs(total)<5.8:raise ValueError('起点和终点没有对齐。请让同一个门框在视频开头和结尾都出现。')
    if end is not None and end*np.sign(total)<-.47:raise ValueError('最后一面墙还没拍全，请转回起点并多拍一点。')
    turn=TAU*np.sign(total)+(end or 0)
    f*=abs(total/turn)
    angle*=turn/total
    count=min(30,max(16,round(TAU/(2*np.arctan(w/2/f)*.30))))
    indices=[]
    for target in np.arange(count)*(TAU/count)*np.sign(total):
        costs=np.abs(angle-target)+.038/(np.asarray(focus)/np.median(focus)+.1)
        idx=int(np.argmin(costs))
        if idx not in indices:indices.append(idx)
    if len(indices)<12 or np.max(np.diff(np.sort(np.r_[angle[indices]%TAU,TAU])))>1.08:raise ValueError('有方向缺少有效画面，请均匀放慢环拍速度。')
    return angle,indices,f,end is not None,round(math.degrees(abs(turn))),float(good.mean())

def depth_engine():
    opts=ort.SessionOptions();opts.intra_op_num_threads=5;opts.inter_op_num_threads=1
    session=ort.InferenceSession(str(ROOT/'models/indoor.onnx'),opts,providers=['CPUExecutionProvider'])
    def run(im):
        a=cv2.resize(im,(518,518),interpolation=cv2.INTER_LINEAR)[:,:,::-1].astype('float32')/255
        a=(a-np.array([.485,.456,.406],np.float32))/np.array([.229,.224,.225],np.float32)
        d=session.run(['depth'],{'image':a.transpose(2,0,1)[None]})[0][0]
        return cv2.resize(d,(im.shape[1],im.shape[0]))
    return run

def polar(files,angle,indices,f,run=None,notify=update):
    notify(31,'估算房间深度')
    run=run or depth_engine();points=[];ray=[];samples=[]
    for j,i in enumerate(indices):
        im=load(files[i]);h,w=im.shape[:2]
        d=run(im)
        a=angle[i]
        # 取中上部的深度分布估计墙面，避开大多数地面和近景家具。
        xx=np.arange(int(.18*w),int(.82*w),3)
        values=np.percentile(d[int(h*.22):int(h*.60),xx],79,axis=0)
        phi=np.arctan((xx-w/2)/f)
        ray.append(np.stack([(a+phi)%TAU,values/np.cos(phi)],1))
        step=max(3,int(max(h,w)/148))
        yy,xx=np.mgrid[int(h*.055):int(h*.98):step,int(.12*w):int(.88*w):step]
        z=d[yy,xx];x=(xx-w/2)/f*z;y=(h/2-yy)/f*z
        # 只保留每个关键帧的中央扇区，减少视差重影。
        phi=np.arctan((xx-w/2)/f)
        valid=(np.abs(phi)<TAU/len(indices)*.65)&(z>.28)&(z<19)&np.isfinite(z)
        xyz=np.stack([np.cos(a)*x+np.sin(a)*z,y,np.sin(a)*x-np.cos(a)*z],-1)
        points.append(np.concatenate([xyz[valid],im[yy[valid],xx[valid],::-1]],axis=-1))
        if j in (0,len(indices)//4,len(indices)//2,len(indices)*3//4):
            # 缩略帧仅作预览，避免输出原视频。
            small=cv2.resize(im,(152,round(h*152/w)),interpolation=cv2.INTER_AREA)
            samples.append(base64.b64encode(cv2.imencode('.jpg',small,[cv2.IMWRITE_JPEG_QUALITY,72])[1]).decode())
        notify(32+int(55*(j+1)/len(indices)),'估算室内深度 · %d / %d'%(j+1,len(indices)))
    return np.concatenate(ray),np.concatenate(points),samples

def wall_views(files,indices,angles,f,theta,distances):
    """将拍到的像素按相机方位投向四个内墙面。未观测部分用蓝灰色标识。"""
    right,left,front,back=distances
    walls=[((right,front),(right,-back)),((-left,-back),(-left,front)),((-left,front),(right,front)),((right,-back),(-left,-back))]
    # 纹理由房间内侧观察时从左到右排列
    photos=[load(files[i]) for i in indices];h,w=photos[0].shape[:2]
    output=[]
    for a,b in walls:
        W,H=352,160
        yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
        t=xx/(W-1)
        x=a[0]*(1-t)+b[0]*t;z=a[1]*(1-t)+b[1]*t
        y=2.75*(1-yy/(H-1))-1.42
        texture=np.zeros((H,W,3),np.float32)
        weight=np.zeros((H,W),np.float32)
        for idx,img in zip(indices,photos):
            r=angles[idx]-theta
            Z=x*np.sin(r)-z*np.cos(r)
            if Z.max()<.05:continue
            X=x*np.cos(r)+z*np.sin(r)
            u=w*.5+f*X/np.maximum(Z,.05)
            v=h*.5-f*y/np.maximum(Z,.05)
            quality=(np.clip(1-np.abs(u*2/w-1),0,1)**2.2)*np.clip(np.minimum(v,h-1-v)/8,0,1)*(Z>.12)
            if not quality.any():continue
            rgb=cv2.remap(img,u.astype('float32'),v.astype('float32'),cv2.INTER_LINEAR)
            weight+=quality
            texture+=rgb*quality[:,:,None]
        texture/=np.maximum(weight[:,:,None],1e-6)
        texture[weight<.005]=[161,145,125]
        jpeg=cv2.imencode('.jpg',np.uint8(np.clip(texture,0,255)),[cv2.IMWRITE_JPEG_QUALITY,83])[1]
        output.append(base64.b64encode(jpeg).decode())
    return output

def room_fit(ray,cloud):
    good=(ray[:,1]>.38)&(ray[:,1]<16)&np.isfinite(ray[:,1]);ray=ray[good]
    angles=np.arange(144)*TAU/144
    ranges=[]
    for a in angles:
        x=ray[np.abs((ray[:,0]-a+math.pi)%TAU-math.pi)<.045,1]
        ranges.append(float(np.percentile(x,60)) if len(x) else np.nan)
    valid=np.isfinite(ranges)
    if valid.mean()<.82 or len(cloud)<1200:raise ValueError('可用深度点不足，请确保前后左右都能拍到墙面。')
    radial=np.interp(angles,angles[valid],np.array(ranges)[valid],period=TAU)
    radial=np.median([np.roll(radial,i) for i in range(-2,3)],axis=0)
    # 按可见表面拟合两组正交墙，裁去远处窗景与开放门洞的离群点。
    best=None
    for theta in np.deg2rad(np.arange(-45,45,1)):
        a=angles-theta
        ux,uz=np.sin(a),-np.cos(a)
        dirs=np.array([ux,-ux,uz,-uz])
        distances=np.percentile(dirs*radial,94,axis=1)
        distances=np.maximum(.42,distances)
        for k in range(4):
            expected=distances[:,None]/np.maximum(dirs,1e-5)
            wall=expected.argmin(axis=0)
            for i in range(4):
                v=(dirs[i]*radial)[(wall==i)&(dirs[i]>.3)]
                if len(v)>6:distances[i]=max(.42,np.percentile(v,58))
        projected=np.min(distances[:,None]/np.maximum(dirs,1e-5),axis=0)
        err=np.abs(np.log(projected/radial));score=float(np.mean(np.minimum(err,.38)))
        if best is None or score<best[0]:best=(score,theta,distances,projected)
    score,theta,(right,left,front,back),fit=best
    width=left+right;depth=front+back
    if min(width,depth)<1.15 or max(width,depth)>24 or score>.305:raise ValueError('无法稳定拟合墙面。请在单一房间中央拍摄，避免走动、镜面和大面积遮挡。')
    co,si=np.cos(theta),np.sin(theta)
    X,Y,Z=cloud[:,:3].T
    x=(X*co+Z*si+left)/width;z=(-X*si+Z*co+back)/depth
    y=(Y+1.42)/2.75
    keep=(x>-.12)&(x<1.12)&(z>-.12)&(z<1.12)&(y>-.05)&(y<1.08)
    if keep.sum()<800:raise ValueError('室内有效点过少，请调整光线后重新采集。')
    # 每点 XYZ 与 RGB 共六个字节，使用相对坐标以便用户用实测边长校正比例。
    cloud6=np.column_stack([x*255,y*255,z*255,cloud[:,3:]])[keep].clip(0,255).astype(np.uint8)
    cloud6=cloud6[::max(1,math.ceil(len(cloud6)/22000))]
    return {'width':round(float(width),2),'depth':round(float(depth),2),'height':2.75,
            'cloud':base64.b64encode(cloud6.tobytes()).decode(),'points':len(cloud6),
            '_fit':(theta,[right,left,front,back]),'error':round(score,3),'center':[round(float(left/width),3),round(float(back/depth),3)]}

def thumbnail(im):
    h,w=im.shape[:2]
    small=cv2.resize(im,(180,round(180*h/w)),interpolation=cv2.INTER_AREA)
    return base64.b64encode(cv2.imencode('.jpg',small,[cv2.IMWRITE_JPEG_QUALITY,78])[1]).decode()

def reconstruct(folder):
    from visual_walk import read_motion,find_loops,transitions,FPS
    files=decode(folder)
    motion=read_motion(files,load,track,update)
    update(15,'匹配重复视角，分离环拍和行走画面')
    loops=find_loops(files,motion,load,loop_delta)
    if not loops:loops=[(0,len(files)-1)]
    update(18,'分析台阶透视与行进方向')
    events=transitions(files,motion,loops,load,thumbnail)
    update(20,'加载室内深度模型')
    run=depth_engine()
    rooms=[];skipped=[]
    for n,(start,end) in enumerate(loops):
        def report(p,msg):
            update(int(20+77*(n+p/100)/len(loops)),'区域 %d / %d · %s'%(n+1,len(loops),msg))
        clip=files[start:end+1]
        try:
            angle,idx,f,closed,turn,tracked=poses(clip,report)
            ray,cloud,thumbs=polar(clip,angle,idx,f,run,report)
            report(91,'拟合墙面和点云')
            model=room_fit(ray,cloud)
            theta,dist=model.pop('_fit')
            model['walls']=wall_views(clip,idx,angle,f,theta,dist)
            # 只把两段完整环拍之间的楼梯计入下一间的相对楼层。
            start_s=round(start/FPS,1)
            level=1+sum(1 if e['kind']=='up' else -1 for e in events if e['end']<start_s)
            model.update(views=len(idx),tracked=round(tracked,2),closed=closed,turn=turn,thumbs=thumbs,
                         start=start_s,end=round(end/FPS,1),floor=level,turns=0,x=0,z=0)
            if rooms:
                prev=rooms[-1]
                # 将过渡段的水平视角变化量投到上一间房的主墙轴，得到可编辑的粗略相邻方向。
                walk=motion[last:start,0]
                heading=np.cumsum(np.where(abs(walk)>.017,walk,0)) if len(walk) else np.zeros(1)
                bearing=float(np.median(heading))-previous_axis-prev['turns']*math.pi/2
                side=round(bearing/(math.pi/2))%4
                model['turns']=int(round((previous_axis-heading[-1]-theta)/(math.pi/2))+prev['turns'])%4
                model['side']=['back','right','front','left'][side]
            rooms.append(model)
            last=end;previous_axis=theta
        except ValueError as exc:
            if len(loops)==1:raise
            skipped.append(dict(at=round(start/FPS,1),reason=str(exc)))
    if not rooms:raise ValueError('未获得可用的完整环拍，请在每个房间停稳后慢转一圈。')
    update(98,'整理多房间草图和楼层变化')
    return {'rooms':rooms,'events':events,'skipped':skipped}

if __name__=='__main__':
    folder=Path(sys.argv[1]).resolve()
    try:
        model=reconstruct(folder)
        print(json.dumps({'result':model}),flush=True)
    except ValueError as exc:print(json.dumps({'error':str(exc)}),flush=True)
    except Exception as exc:
        print(json.dumps({'error':'分析未能完成，请检查视频格式和本地视觉运行库。'}),flush=True)
        raise
