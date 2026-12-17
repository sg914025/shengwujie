"""声无界 · 张轩博 · 中文连续手语，仅本机接口"""
from pathlib import Path
import sys,subprocess,threading,json
from django.http import JsonResponse
from django.views.decorators.http import require_POST
from media_tools import qwen
ROOT=Path(__file__).resolve().parent
frame=224*224*3
gate=threading.Lock()
@require_POST
def sign_video(request):
    n=int(request.headers.get('Content-Length','0') or 0)
    if n%frame or not 12*frame<=n<=150*frame:
        return JsonResponse({'error':'请录制 0.5 至 6 秒的片段'},status=400)
    model=request.headers.get('X-Sign-Model','corrnet')
    if model not in ('corrnet','m2etp'):
        return JsonResponse({'error':'未知的手语模型'},status=400)
    if not gate.acquire(False):return JsonResponse({'error':'上一段仍在处理，请稍后重试'},status=409)
    try:
        proc=subprocess.run([sys.executable,str(ROOT/'csl_runtime.py'),model],input=request.read(n),stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=90,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        return JsonResponse(json.loads(proc.stdout))
    except (ValueError,OSError,subprocess.TimeoutExpired):
        return JsonResponse({'error':'本机连续识别失败，请检查模型或缩短视频重试。'},status=503)
    finally:gate.release()
@require_POST
def sentence(request):
    try:
        words=json.loads(request.read(3000)).get('words')
        if not isinstance(words,list) or not 1<=len(words)<=60 or not all(isinstance(x,str) and 0<len(x)<=40 for x in words):raise ValueError
        t=qwen('sign',words)['summary'].strip()
        # 不允许自动引入数字、遗漏否定或把疑问陈述化
        import re
        def facts(s):return sorted(re.findall(r'\d+|[零一二三四五六七八九十百千万两]|不|没|无|否|别|未|禁止|不能|不要|吗|几|谁|哪|什么',s))
        if not t or len(t)>200 or facts(t)!=facts(''.join(words)):raise ValueError
        return JsonResponse({'text':t})
    except Exception:
        return JsonResponse({'text':'','note':'本机语言模型不可用或结果需核对，已保留原词。'})
