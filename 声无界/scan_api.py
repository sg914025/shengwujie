"""张轩博 · Django 室内建模接口。扫描码与采集设备密钥相互独立。"""
from pathlib import Path
import json, tempfile, subprocess, threading, time, secrets, sys, shutil
from django.http import JsonResponse
from django.views.decorators.http import require_POST
from house import hub,segno

ROOT=Path(__file__).resolve().parent
LIMIT=450*1024*1024

class Scan:
    def __init__(self):
        self.lock=threading.RLock()
        self.version=0
        self.proc=None
        self.listener=None
        self.token=''
        self.until=0
        self.data={'status':'idle'}
        self.done=0
    def cancel(self):
        with self.lock:
            self.version+=1
            if self.proc is not None and self.proc.poll() is None:self.proc.kill()
            self.proc=None
            self.data={'status':'idle'}
            self.listener=None
            self.token=''
            self.until=0
    def invite(self):
        with self.lock:
            if self.data['status'] in ('running','receiving'):raise ValueError('请先等待当前处理完成。')
            if not hub.server:raise ValueError('请先开启局域网连接。')
            self.listener=hub.server
            self.token=secrets.token_urlsafe(30)
            self.until=time.time()+600
            url='https://'+self.listener.host+'/scan#'+self.token+'~'+hub.fp.replace(':','').lower()
            return {'url':url,'fp':hub.fp,'qr':segno.make(url,error='m',micro=False).png_data_uri(scale=6),'until':self.until}
    def valid(self,request):
        key=request.headers.get('X-Scan','')
        return self.listener is not None and self.listener is hub.server and request.META.get('sound.mobile') is self.listener and time.time()<self.until and self.token and key.isascii() and secrets.compare_digest(key,self.token)
    def upload(self,request,sample=False):
        remote='sound.mobile' in request.META
        with self.lock:
            if remote and not self.valid(request):return JsonResponse({'error':'拍摄码已失效，请在电脑上刷新。'},status=403)
            if self.data['status'] in ('receiving','running','ready'):raise ValueError('已有待处理的房间，请先在电脑上保存或取消。')
            size=int(request.headers.get('Content-Length') or 0)
            if not sample and not 1024<=size<=LIMIT:raise ValueError('请选择小于 450 MiB 的视频。')
            self.version+=1
            version=self.version
            self.data={'status':'receiving','stage':'接收手机视频' if remote else '读取视频','progress':1,'sample':sample}
            self.token=''
            self.until=0
        folder=None
        try:
            folder=tempfile.TemporaryDirectory(prefix='swj-room-')
            path=Path(folder.name)/'source.video'
            if sample:shutil.copyfile(ROOT/'assets'/'room-tour.mp4',path)
            else:
                with path.open('wb') as f:
                    while size:
                        if self.version!=version or (remote and self.listener is not hub.server):raise ValueError('此次视频传输已取消。')
                        part=request.read(min(size,512*1024))
                        if not part:raise ValueError('视频传输中断，请重新选择文件。')
                        f.write(part);size-=len(part)
            with self.lock:
                if version!=self.version:raise ValueError('任务已取消。')
                self.data.update(status='running',stage='准备视觉推理',progress=3)
                threading.Thread(target=self.run,args=(folder,version),daemon=True).start()
            return JsonResponse({'status':'running'})
        except Exception:
            if folder:folder.cleanup()
            self.error(version,'视频接收中断，请重新选择文件。')
            raise ValueError('传输中断，请重试。')
    def error(self,version,message):
        with self.lock:
            if self.version==version:self.data={'status':'error','error':message}
    def run(self,folder,version):
        proc=timer=None
        try:
            with self.lock:
                if version!=self.version:return
                proc=self.proc=subprocess.Popen([sys.executable,str(ROOT/'reconstruct.py'),folder.name],cwd=ROOT,
                    stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,creationflags=0x08000000)
            timer=threading.Timer(280,lambda:proc.kill() if proc.poll() is None else None)
            timer.daemon=True;timer.start()
            for raw in proc.stdout:
                msg=json.loads(raw)
                with self.lock:
                    if self.version!=version:return
                    if 'error' in msg:
                        self.error(version,msg['error']);return
                    if 'result' in msg:
                        self.data.update(status='ready',progress=100,stage='房间草图已生成',result=msg['result'])
                        self.done=time.time()
                        expiry=threading.Timer(1800,self.expire,args=(version,));expiry.daemon=True;expiry.start()
                        return
                    self.data.update(msg)
            self.error(version,'重建进程中断，请换一段清晰的室内环拍视频。')
        except Exception:self.error(version,'无法运行建模组件，请检查本机环境和剩余空间。')
        finally:
            if timer:timer.cancel()
            if proc:
                try:proc.wait(timeout=3)
                except subprocess.TimeoutExpired:proc.kill();proc.wait()
                proc.stdout.close()
            with self.lock:
                if self.version==version:self.proc=None
            folder.cleanup()
    def expire(self,version):
        with self.lock:
            if self.version==version and self.data['status']=='ready':self.cancel()
scan=Scan()

@require_POST
def scan_view(request,op):
    try:
        if op=='upload':return scan.upload(request)
        if op=='sample':return scan.upload(request,True)
        if op=='invite':return JsonResponse(scan.invite())
        with scan.lock:
            if op=='cancel':scan.cancel()
            if op=='revoke':
                scan.token=''
                scan.until=0
            if op=='status' or op in ('cancel','revoke'):
                return JsonResponse({**scan.data,'until':scan.until if scan.listener is hub.server else 0})
    except (OSError,ValueError) as ex:return JsonResponse({'error':str(ex) if isinstance(ex,ValueError) else '无法处理视频。'},status=422)
    return JsonResponse({'error':'请求不支持'},status=400)
