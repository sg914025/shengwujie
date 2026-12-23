"""声无界 Django 视图 · 张轩博"""
import json,tempfile
from pathlib import Path
from django.http import JsonResponse, HttpResponse, FileResponse, Http404
from django.views.decorators.http import require_POST, require_safe
from media_tools import HOME, ff, render, transcribe, qwen, comtypes, CreateObject
from house import hub

class Boundaries:
    def __init__(self,get_response):self.get_response=get_response
    def __call__(self,request):
        listener=request.META.get('sound.mobile')
        if listener is not None:
            request.urlconf='mobile_urls'
            host=listener.host
            origin='https://'+host
            header,value='X-Home','1'
        else:
            host='127.0.0.1:18763'
            origin='http://'+host
            header,value='X-Sound-Web','2'
        if request.headers.get('Host')!=host or request.headers.get('Origin',origin)!=origin:return HttpResponse(status=403)
        if request.method=='POST' and request.headers.get(header)!=value:return HttpResponse(status=403)
        response=self.get_response(request)
        response['Cache-Control']='no-store'
        response['Cross-Origin-Resource-Policy']='same-origin'
        # 仅本机主页面可申请 AR 取景，配对端仍禁用摄像头。
        response['Permissions-Policy']='camera=(self), microphone=(self)' if listener is None and request.path in ('/','/index.html') else 'camera=(), microphone=(self)'
        if listener:
            response['Content-Security-Policy']="default-src 'self'; worker-src 'self' blob:; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self' blob:; frame-ancestors 'none'"
            if request.path=='/node_worker.js':
                response['Content-Security-Policy']="default-src 'none'; script-src 'self' 'unsafe-eval'"
        return response

@require_safe
def asset(request,name='index.html'):
    f=HOME/name
    if not f.is_file():raise Http404
    return FileResponse(f.open('rb'),content_type={'.wasm':'application/wasm','.task':'application/octet-stream','.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.mp4':'video/mp4','.webm':'video/webm'}[f.suffix])

@require_safe
def ready(request):return JsonResponse({'name':'swj2','ready':True,'framework':'Django'})

@require_POST
def node(request):
    try:
        n=int(request.headers.get('Content-Length',0))
        if not 0<n<=2048:raise ValueError()
        data=json.loads(request.read(n))
        with hub.lock:
            if request.META['sound.mobile'] is not hub.server:raise ValueError()
            return JsonResponse(hub.mobile(request.path,data))
    except (ValueError,KeyError,TypeError,AttributeError,OverflowError):
        return JsonResponse({'error':'配对已失效，请在电脑上重新扫码'},status=403)

import threading,time
import numpy as np
caption_slots=threading.BoundedSemaphore(3)

@require_POST
def caption(request):
    """16 kHz、单声道 PCM16。推理期间不占用房间锁，返回时重新检查授权。"""
    key=request.headers.get('X-Device','')
    ticket=request.headers.get('X-Caption','')
    try:n=int(request.headers.get('Content-Length',0))
    except ValueError:n=0
    if n%2 or not 8000<=n<=8*32000:return JsonResponse({'error':'片段长度异常'},status=400)
    if not caption_slots.acquire(False):return JsonResponse({'error':'转写繁忙'},status=429)
    try:
        with hub.lock:
            if request.META.get('sound.mobile') is not hub.server or hub.server is None:raise ValueError()
            peer=hub.caption_peer(key,ticket)
            now=time.time()
            if now-peer.get('lastClip',0)<.35:return JsonResponse({'error':'发送过快'},status=429)
            peer['lastClip']=now
        pcm=request.read(n)
        if len(pcm)!=n:return JsonResponse({'error':'片段不完整'},status=400)
        try:rows=transcribe((np.frombuffer(pcm,dtype='<i2').astype('<f4')/32768).tobytes())
        except Exception:return JsonResponse({'error':'请检查电脑上的语音模型'},status=422)
        with hub.lock:hub.append_lines(key,ticket,now-n/32000,rows)
        return JsonResponse({'count':len(rows)})
    except ValueError:return JsonResponse({'error':'本次转写已暂停'},status=403)
    finally:caption_slots.release()

@require_POST
def api(request,op):
    try:
        if op=='home':
            data=json.loads(request.read(4096))
            if not isinstance(data,dict):raise ValueError('参数错误')
            return JsonResponse(hub.control(data))
        size=int(request.headers.get('Content-Length','0'))
        limit=600*1024*1024 if op in ['pcm','export'] else 40000000 if op=='asr' else 100000
        if not 0<size<=limit:raise ValueError('文件过大或没有数据')
        if op in ['pcm','export']:
            with tempfile.TemporaryDirectory(prefix='swj-') as directory:
                folder=Path(directory)
                if op=='export':
                    n=int(request.headers['X-Cue-Bytes'])
                    if not 0<n<min(size,2000000):raise ValueError('字幕数据不合法')
                    cues=json.loads(request.read(n));size-=n
                with (folder/'source.media').open('wb') as f:
                    while size:
                        buf=request.read(min(size,1048576))
                        if not buf:raise ConnectionError()
                        f.write(buf);size-=len(buf)
                if op=='export':return HttpResponse(render(folder,cues).read_bytes(),content_type='video/mp4')
                else:
                    pcm=ff(folder,['-protocol_whitelist','file,pipe','-format_whitelist','mov,matroska,webm,avi,mp4,m4a,3gp,3g2,mj2,mpeg,mpegts,ogg,flv,wav,mp3,aac,flac,aiff','-i','source.media','-vn','-t','601','-ac','1','-ar','16000','-f','f32le','pipe:1'])
                    if len(pcm)>600*16000*4:raise ValueError('当前支持 10 分钟以内的自动分析')
                    return HttpResponse(pcm,content_type='application/octet-stream')
        body=request.read(size)
        if op=='asr':return JsonResponse(transcribe(body),safe=False)
        elif op in ('reply','summary'):return JsonResponse(qwen(op,json.loads(body)))
        elif op=='speak':
            with tempfile.TemporaryDirectory(prefix='swj-') as directory:
                folder=Path(directory)
                comtypes.CoInitialize()
                try:
                    voice=CreateObject('SAPI.SpVoice',dynamic=True)
                    voices=voice.GetVoices('Language=804')
                    if voices.Count:voice.Voice=voices.Item(0)
                    out=CreateObject('SAPI.SpFileStream',dynamic=True)
                    out.Open(str(folder/'line.wav'),3,False)
                    voice.AudioOutputStream=out
                    try:voice.Speak(body.decode('utf-8')[:800],16)
                    finally:out.Close()
                    del out,voice,voices
                finally:comtypes.CoUninitialize()
                return HttpResponse((folder/'line.wav').read_bytes(),content_type='audio/wav')
        raise Http404
    except Exception as e:
        message='本地模型未响应' if op in ['reply','summary'] else str(e) if isinstance(e,ValueError) else '本地处理失败，请检查模型和文件'
        return JsonResponse({'error':message},status=422)
