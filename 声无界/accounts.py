"""声无界 · 本机账号、一次性手机授权和事件同步 · 张轩博"""
import hashlib, json, re, secrets, sqlite3, time, math
from contextlib import closing
from pathlib import Path

import segno
from django.http import JsonResponse
from django.views.decorators.http import require_POST
from house import hub

DB = Path(__file__).parent / 'data' / 'profiles.sqlite3'
COOKIE = 'swj_local'
TTL = 86400
SCHEMA = """
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, salt BLOB, hash BLOB,
 enabled INTEGER DEFAULT 0, stars TEXT DEFAULT '[]');
CREATE TABLE IF NOT EXISTS sessions(
 token TEXT PRIMARY KEY, uid INTEGER, kind TEXT, parent TEXT, expires INTEGER);
CREATE TABLE IF NOT EXISTS diary(
 uid INTEGER, eid TEXT, stamp INTEGER, label TEXT, level INTEGER, duration REAL, source TEXT,
 PRIMARY KEY(uid,eid));
CREATE INDEX IF NOT EXISTS event_time ON diary(uid,stamp);
CREATE TABLE IF NOT EXISTS attempts(name TEXT PRIMARY KEY,n INTEGER,until INTEGER);
"""

def fail(msg,status=400):
    return JsonResponse({'error':msg},status=status)

def digest(value):
    if not isinstance(value,str) or len(value)>128: raise ValueError
    return hashlib.sha256(value.encode()).hexdigest()

def issue(db,uid,kind,parent='',seconds=TTL):
    key=secrets.token_urlsafe(24)
    db.execute('INSERT INTO sessions VALUES(?,?,?,?,?)',(digest(key),uid,kind,parent,int(time.time())+seconds))
    return key

def login(db,data,now):
    name=data.get('name','').strip()
    password=data.get('password','')
    if not re.fullmatch(r'[\w.-]{2,24}',name) or not isinstance(password,str) or not 8<=len(password)<=128:
        return fail('账号需 2 至 24 个中英文、数字或 . _ - 字符，密码需 8 至 128 位。')
    attempt=db.execute('SELECT n FROM attempts WHERE name=? AND until>?',(name.lower(),now)).fetchone()
    if attempt and attempt[0]>=8:return fail('尝试次数过多，请稍后再试。',429)
    user=db.execute('SELECT * FROM users WHERE name=?',(name,)).fetchone()
    salt=user['salt'] if user else secrets.token_bytes(16)
    pw=hashlib.pbkdf2_hmac('sha256',password.encode(),salt,1000000)
    if data['cmd']=='register':
        if user:return fail('该账号已注册，请直接登录。',409)
        uid=db.execute('INSERT INTO users(name,salt,hash) VALUES(?,?,?)',(name,salt,pw)).lastrowid
    elif user and secrets.compare_digest(user['hash'],pw):
        uid=user['id']
    else:
        db.execute('INSERT INTO attempts VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET n=excluded.n,until=excluded.until',
                   (name.lower(),(attempt[0] if attempt else 0)+1,now+60))
        return fail('账号或密码有误。',401)
    db.execute('DELETE FROM attempts WHERE name=?',(name.lower(),))
    key=issue(db,uid,'web')
    result=JsonResponse(snapshot(db,uid))
    result.set_cookie(COOKIE,key,httponly=True,samesite='Strict',path='/api/account',max_age=TTL)
    return result

def snapshot(db,uid,mobile=False):
    user=db.execute('SELECT name,enabled,stars FROM users WHERE id=?',(uid,)).fetchone()
    rows=db.execute('SELECT eid AS id,stamp AS time,label,level,duration,source FROM diary WHERE uid=? ORDER BY stamp DESC LIMIT ?',
                    (uid,30 if mobile else 5000)).fetchall()
    n=db.execute("SELECT count(*) FROM sessions WHERE uid=? AND kind='phone' AND expires>?",(uid,time.time())).fetchone()[0]
    return dict(name=user['name'],saveDiary=bool(user['enabled']),favorites=json.loads(user['stars']),
                entries=[dict(r) for r in reversed(rows)],phones=n)

def update(db,uid,data,mobile):
    if 'saveDiary' in data:
        if not isinstance(data['saveDiary'],bool):raise ValueError
        db.execute('UPDATE users SET enabled=? WHERE id=?',(data['saveDiary'],uid))
    if 'favorites' in data:
        stars=data['favorites']
        if not isinstance(stars,list) or len(stars)>600 or not all(isinstance(s,str) and 0<len(s)<=100 for s in stars):raise ValueError
        db.execute('UPDATE users SET stars=? WHERE id=?',(json.dumps(stars),uid))
    if not mobile and 'removeDay' in data:
        start=int(data['removeDay'])
        db.execute('DELETE FROM diary WHERE uid=? AND stamp>=? AND stamp<?',(uid,start,start+86400000))
    rows=data.get('events',[])
    if not isinstance(rows,list) or len(rows)>128:raise ValueError
    if not rows or not db.execute('SELECT enabled FROM users WHERE id=?',(uid,)).fetchone()[0]:return
    for r in rows:
        label=r['label'].strip()
        eid=r['id']
        stamp=int(r['time'])
        level=float(r['level'])
        duration=float(r['duration'])
        if not (re.fullmatch('[a-zA-Z0-9_-]{8,80}',eid) and 0<len(label)<=100 and 0<stamp<=time.time()*1000+86400000
                and math.isfinite(level) and 0<duration<86400):raise ValueError
        db.execute('''INSERT INTO diary VALUES(?,?,?,?,?,?,?) ON CONFLICT(uid,eid)
                    DO UPDATE SET duration=max(duration,excluded.duration)''',
                   (uid,eid,stamp,label,max(-120,min(0,round(level))),duration,'安卓' if mobile else '电脑'))
    db.execute('DELETE FROM diary WHERE uid=? AND eid IN (SELECT eid FROM diary WHERE uid=? ORDER BY stamp DESC LIMIT -1 OFFSET 5000)',(uid,uid))

def dispatch(db,req,data,mobile):
    now=int(time.time())
    cmd=data['cmd']
    db.execute('BEGIN IMMEDIATE')
    db.execute('DELETE FROM sessions WHERE expires<=?',(now,))
    if not mobile and cmd in ('register','login'):return login(db,data,now)
    token=digest(data.get('token','') if mobile else req.COOKIES.get(COOKIE,''))
    kind=('code' if cmd=='claim' else 'phone') if mobile else 'web'
    session=db.execute('SELECT * FROM sessions WHERE token=? AND kind=?',(token,kind)).fetchone()
    if not session:
        if not mobile and cmd=='state':return JsonResponse({'name':''})
        return fail('登录已失效，请重新登录或生成登录码。',403)
    uid=session['uid']
    if not mobile and data.get('name')!=None and data['name']!=db.execute('SELECT name FROM users WHERE id=?',(uid,)).fetchone()[0]:
        return fail('当前账号已变更，请刷新。',403)
    if cmd=='logout':
        db.execute('DELETE FROM sessions WHERE token=? OR parent=?',(token,token))
        result=JsonResponse({'name':''})
        if not mobile:result.delete_cookie(COOKIE,path='/api/account',samesite='Strict')
        return result
    if mobile and cmd=='claim':
        db.execute('DELETE FROM sessions WHERE token=?',(token,))
        if not db.execute("SELECT 1 FROM sessions WHERE token=? AND kind='web' AND uid=?",(session['parent'],uid)).fetchone():
            return fail('授权已失效',403)
        expiry=db.execute('SELECT expires FROM sessions WHERE token=?',(session['parent'],)).fetchone()[0]
        key=issue(db,uid,'phone',session['parent'],expiry-now)
        return JsonResponse(dict(snapshot(db,uid,True),token=key))
    if not mobile and cmd=='revoke':
        db.execute("DELETE FROM sessions WHERE uid=? AND kind!='web'",(uid,))
    elif not mobile and cmd=='invite':
        with hub.lock:
            ips=hub.control({'cmd':'interfaces'})['ips']
            if not hub.server:
                if not ips:return fail('未找到局域网地址，请先连接 WiFi。')
                hub.control({'cmd':'start','ip':data.get('ip') or ips[0]})
            db.execute("DELETE FROM sessions WHERE parent=? AND kind='code'",(token,))
            code=issue(db,uid,'code',token,120)
            url='https://'+hub.server.host+'/account#'+code+'~'+hub.fp.replace(':','').lower()
            return JsonResponse(dict(url=url,qr=segno.make(url,error='m',micro=False).png_data_uri(scale=6)))
    elif cmd=='sync':update(db,uid,data,mobile)
    elif cmd!='state':return fail('操作无效')
    return JsonResponse(snapshot(db,uid,mobile))

@require_POST
def account(req):
    try:
        mobile=req.META.get('sound.mobile')
        if mobile is not None and mobile is not hub.server:return fail('服务已关闭',403)
        size=int(req.headers.get('Content-Length',0))
        if not 0<size<=110000:raise ValueError
        data=json.loads(req.read(size))
        if not isinstance(data,dict):raise ValueError
        DB.parent.mkdir(exist_ok=True)
        with closing(sqlite3.connect(DB,timeout=8)) as db,db:
            db.row_factory=sqlite3.Row
            db.executescript(SCHEMA)
            result=dispatch(db,req,data,mobile is not None)
        if mobile is not None and result.status_code==200:hub.seen=time.monotonic()
        return result
    except (ValueError,AttributeError,KeyError,TypeError,OverflowError):
        return fail('无法处理请求，请检查输入或网络地址。')
    except (OSError,sqlite3.Error):
        return fail('本机账号服务暂不可用，请检查磁盘或端口。',503)
