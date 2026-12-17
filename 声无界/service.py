"""声无界 Django 本机入口 · 张轩博"""
import sys,webbrowser,urllib.request,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from wsgi import application
from waitress import create_server

if __name__=='__main__':
    url='http://127.0.0.1:18763/'
    silent='--silent' in sys.argv
    import ctypes
    mutex=ctypes.windll.kernel32.CreateMutexW(None,False,'Local\\SoundHomeDjango18763')
    if mutex and ctypes.windll.kernel32.GetLastError()==183:
        if not silent:webbrowser.open(url+'#home')
        sys.exit()
    try:
        active=json.load(urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url+'api/ready',timeout=1))
        if active.get('name')=='swj2':
            if not silent:webbrowser.open(url+'#home')
            sys.exit()
    except Exception:pass
    try:
        server=create_server(application,host='127.0.0.1',port=18763,threads=8,max_request_body_size=632000000,channel_timeout=650)
    except OSError:
        if not silent and json.load(urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url+'api/ready',timeout=3)).get('name')=='swj2':webbrowser.open(url+'#home')
        sys.exit()
    if not silent:webbrowser.open(url+'#home')
    server.run()

