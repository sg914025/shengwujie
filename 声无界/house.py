"""家庭声场 · 张轩博。独立 HTTPS 接收设备事件和经用户开启的短句。"""
import time, ipaddress, threading, secrets, ssl, json, tempfile, socket, subprocess, datetime, math
from pathlib import Path
from socketserver import ThreadingMixIn
from wsgiref.simple_server import WSGIServer, WSGIRequestHandler
import segno
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID, ExtendedKeyUsageOID

ROOT=Path(__file__).resolve().parent
PORT=18764
def interfaces():
    # 枚举本机网卡，优先选择有网关的私有网络，跳过隧道和公网。
    rows=[]
    try:
        cfg=subprocess.check_output(['ipconfig'],creationflags=0x08000000,timeout=4).decode('gbk','replace')
        for block in cfg.replace('\r','').split('\n\n'):
            import re
            match=re.search(r'IPv4[^\n]*?:\s*(\d+\.\d+\.\d+\.\d+)',block)
            if not match:continue
            ip=match[1]
            if not any(ipaddress.ip_address(ip) in ipaddress.ip_network(n) for n in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16')):continue
            tail=re.findall(r'\b(?:\d+\.){3}\d+\b',block[match.end():])
            rows.append((0 if len(tail)>1 else 1,ip))
    except Exception:pass
    return list(dict.fromkeys(ip for _,ip in sorted(rows)))

def certificate(ip):
    key=ec.generate_private_key(ec.SECP256R1())
    name=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'Sound Home '+ip)])
    now=datetime.datetime.now(datetime.timezone.utc)
    cert=(x509.CertificateBuilder().subject_name(name).issuer_name(name)
          .public_key(key.public_key()).serial_number(x509.random_serial_number())
          .not_valid_before(now-datetime.timedelta(minutes=5)).not_valid_after(now+datetime.timedelta(days=7))
          .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address(ip))]),False)
          .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]),False)
          .sign(key,hashes.SHA256()))
    ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version=ssl.TLSVersion.TLSv1_2
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/'home.pem'
        path.write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption())+cert.public_bytes(serialization.Encoding.PEM))
        ctx.load_cert_chain(path)
    return ctx,cert.fingerprint(hashes.SHA256()).hex(':').upper()

class HomeServer(ThreadingMixIn,WSGIServer):
    daemon_threads=True
    allow_reuse_address=False
    def finish_request(self,request,client):
        request.settimeout(12)
        try:
            with self.ctx.wrap_socket(request,server_side=True) as sock:
                self.RequestHandlerClass(sock,client,self)
        except (OSError,ssl.SSLError):pass

class Mobile(WSGIRequestHandler):
    def log_message(self,*a):pass
    def get_environ(self):
        env=super().get_environ()
        env['HTTPS']='on'
        env['sound.mobile']=self.server
        return env

class House:
    def __init__(self):
        self.lock=threading.RLock()
        self.server=None
        self.ips=[]
        self.reset()
    def reset(self):
        self.devices={}
        self.events=[]
        self.lines=[]
        self.tickets={}
        self.code=''
        self.qr=''
        self.until=0
        self.rooms=['客厅','卧室','书房','厨房','玄关']
    def issue(self):
        self.code=secrets.token_urlsafe(24)
        self.until=time.time()+300
        self.url='https://'+self.server.host+'/#'+self.code+'~'+self.fp.replace(':','').lower()
        self.qr=segno.make(self.url,error='m',micro=False).png_data_uri(scale=6)
    def stop(self):
        old=self.server
        self.server=None
        self.reset()
        if old:
            old.shutdown()
            old.server_close()
    def idle(self,s):
        while True:
            time.sleep(10)
            with self.lock:
                if s is not self.server:return
                if time.monotonic()-self.seen>150:
                    self.stop()
                    return
    def mobile(self,path,d):
        now=time.time()
        if path=='/pair':
            if not self.code or now>self.until or not secrets.compare_digest(str(d.get('code','')),self.code) or len(self.devices)>=20:raise ValueError()
            key=secrets.token_urlsafe(32)
            self.devices[key]=dict(id=secrets.token_hex(6),name='新设备',room=0,active=False,last=now,level=-96)
            self.issue()
            return dict(key=key,rooms=self.rooms)
        if path!='/sync':raise ValueError()
        key=d['key']
        peer=self.devices[key]
        if d.get('exit'):
            self.tickets.pop(key,None)
            del self.devices[key]
            return {}
        room=int(d['room'])
        if not 0<=room<len(self.rooms):room=0
        if peer.get('room')!=room:self.tickets.pop(key,None)
        peer.update(room=room,name=str(d['name']).strip()[:16] or '移动设备',active=d.get('active') is True,last=now,level=max(-96,min(0,int(d.get('level',-96)))))
        peer['moving']=d.get('moving') is True
        if peer['moving']:
            peer.update(active=False,level=-96)
        if peer['active'] and d.get('event') and now-peer.get('sent',0)>.45:
            e=d['event']
            label=str(e['label']).strip()[:30].removeprefix('疑似')
            score=max(0,min(1,float(e['score'])))
            snr=max(0,min(60,float(e['snr'])))
            peer['sent']=now
            if label and label not in ('安静','声音不明确') and score>=.22:
                self.report(now,peer,label,score,snr)
        peer['caption']=peer['active'] and d.get('caption') is True
        if peer['caption']:
            if key not in self.tickets:self.tickets[key]=secrets.token_urlsafe(18)
        else:self.tickets.pop(key,None)
        own=[x for x in self.lines if x['device']==peer['id']][:30] if d.get('caption') is True else []
        return dict(rooms=self.rooms,latest=self.events[:1],ticket=self.tickets.get(key,''),lines=own)
    def caption_peer(self,key,ticket):
        p=self.devices.get(key)
        if (not p or not ticket or self.tickets.get(key)!=ticket or not p.get('active')
            or p.get('moving') or time.time()-p['last']>=8):raise ValueError()
        return p
    def append_lines(self,key,ticket,start,rows):
        p=self.caption_peer(key,ticket)
        for row in rows:
            self.lines.append(dict(id=secrets.token_hex(8),at=start+row['start'],end=start+row['end'],
                room=p['room'],name=p['name'],device=p['id'],label='说话声',text=row['text'],tone=row.get('tone','')))
        self.lines=sorted(self.lines,key=lambda x:-x['at'])[:200]
    def report(self,now,p,label,score,snr):
        # 相邻观测按类别归并。同类事件按相对底噪增量和分类分数排序。
        e=next((x for x in self.events if now-x['at']<2.2 and x['label']==label),None)
        if not e:e=dict(id=secrets.token_hex(8),at=now,label=label,signals={})
        else:self.events.remove(e)
        e['at']=now
        e['signals'][p['id']]=dict(room=p['room'],name=p['name'],score=score,level=p['level'],power=min(36,snr)+12*score,at=now)
        e['signals']={k:v for k,v in e['signals'].items() if now-v['at']<2.2}
        best=sorted(e['signals'].values(),key=lambda v:-v['power'])
        e.update(room=best[0]['room'],score=best[0]['score'],name=best[0]['name'],ambiguous=any(v['room']!=best[0]['room'] and v['power']>best[0]['power']-4 for v in best))
        self.events=[e]+self.events[:99]
    def control(self,d):
        with self.lock:
            cmd=d.get('cmd','state')
            self.seen=time.monotonic()
            if cmd=='interfaces' or cmd=='start':self.ips=interfaces()
            if cmd=='start' and not self.server:
                ip=d.get('ip')
                if ip not in self.ips:raise ValueError('请选择本机连接 WiFi 的地址')
                ctx,self.fp=certificate(ip)
                try:s=HomeServer((ip,PORT),Mobile)
                except OSError:raise ValueError('家庭端口不可用，请检查网络或端口占用')
                from django.core.handlers.wsgi import WSGIHandler
                s.set_app(WSGIHandler())
                s.ctx=ctx
                s.host=ip+':'+str(PORT)
                self.server=s
                threading.Thread(target=s.serve_forever,args=(.15,),daemon=True).start()
                threading.Thread(target=self.idle,args=(s,),daemon=True).start()
                self.issue()
            if cmd=='stop':self.stop()
            if cmd=='clear':self.events=[];self.lines=[];self.tickets.clear()
            if cmd=='remove':
                self.devices={k:v for k,v in self.devices.items() if v['id']!=d.get('id')}
            if cmd=='rotate' and self.server:self.issue()
            if 'rooms' in d and isinstance(d['rooms'],list) and 1<=len(d['rooms'])<=12:
                names=[str(r).strip()[:12] or ('房间 '+str(i+1)) for i,r in enumerate(d['rooms'])]
                if names!=self.rooms:self.tickets.clear();self.lines=[];self.events=[]
                if self.devices and len(self.rooms)!=len(names):
                    for v in self.devices.values():
                        old=self.rooms[v['room']]
                        if old in names:v['room']=names.index(old)
                        else:v['room']=0
                    self.events=[]
                self.rooms=names
            if not self.server:return dict(running=False,ips=self.ips,devices=[],events=[])
            now=time.time()
            self.devices={k:v for k,v in self.devices.items() if now-v['last']<600}
            self.tickets={k:t for k,t in self.tickets.items() if k in self.devices}
            result=dict(running=True,ips=self.ips,ip=self.server.server_address[0],devices=[dict(v,online=now-v['last']<8) for v in self.devices.values()],events=self.events,rooms=self.rooms,expires=max(0,int(self.until-now)),issued=self.until)
            result['lines']=self.lines
            if d.get('pair') or cmd in ('start','rotate'):result.update(url=self.url,qr=self.qr,fp=self.fp)
            return result
hub=House()
