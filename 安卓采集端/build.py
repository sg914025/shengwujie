# 声无界 · 张轩博
import json, os, subprocess, secrets, zipfile, re, shutil, hashlib
from pathlib import Path
src = Path(__file__).resolve().parent
root = src.parent
os.chdir(src)
tools = root/'tools'/'android'
sdk = Path(os.getenv('SWJ_SDK', tools/'sdk'))
java = Path(os.getenv('SWJ_JDK',tools/'java/jdk-17.0.17+10'))/'bin'
bt = sdk/'build-tools/35.0.0'
platform = sdk/'platforms/android-35/android.jar'
tmp = Path(os.getenv('SWJ_BUILD',root/'check/apk'))
keydir = root/'.soundhome-signing'
keydir.mkdir(exist_ok=True)
(keydir/'.gitignore').write_text('*\n')
key = keydir/'home.p12'
pw = keydir/'password'
if not key.exists() and not pw.exists():
    pw.write_text(secrets.token_hex(32))
os.environ['SWJ_PASS'] = pw.read_text().strip()
def run(*args):
    subprocess.run(list(map(str,args)),check=True)
if not key.exists():
    run(java/'keytool.exe','-genkeypair','-alias','soundhome','-dname','CN=张轩博,O=声无界','-keyalg','RSA','-keysize','3072','-validity','10000','-keystore',key,'-storetype','PKCS12','-storepass:env','SWJ_PASS')
for part in ['classes','gen','dex']:
    path = tmp/part
    if path.exists(): shutil.rmtree(path)
    path.mkdir(parents=True)
assets = src/'assets'
web = root/'声无界'
def sha256sum(p):
    with p.open('rb') as f:
        h=hashlib.sha256()
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
        return h.hexdigest()
info=json.loads((assets/'csl/manifest.json').read_text('utf8'))
assert sha256sum(web/'models/csl.onnx')==info['source'], 'Please run split_csl.py first'
for part in ['spatial','motion','language','words']:
    assert sha256sum(assets/'csl'/(part+('.json' if part=='words' else '.onnx')))==info[part]
assert sha256sum(web/'models/csl.json')==info['words']
assert sha256sum(src/'libs/onnxruntime.aar')=='04a4617a9c797cf49225595e45b5546081cb34c86ac817581141577d3b7dbfe2'
names = dict(re.findall(r"(\d+):'([^']+)'",(web/'listen.js').read_text('utf-8').split('};')[0]))
with zipfile.ZipFile(assets/'yamnet.tflite') as z:
    labels = z.read('yamnet_label_list.txt').decode().splitlines()
for row in Path('labels-zh.txt').read_text('utf-8').splitlines():
    start,*words=row.split()
    for i,word in enumerate(words,int(start)):
        assert str(i) not in names, i
        names[str(i)]=word
assert len(labels)==len(names)==521, len(labels)
(assets/'labels.txt').write_text('\n'.join(names.get(str(i),l) for i,l in enumerate(labels)), encoding='utf-8')
shutil.copyfile(web/'vendor/LICENSE-TensorFlow.txt',assets/'LICENSE.txt')
jars = [src/'libs/zxing.jar']
native = {}
for aar in sorted(Path('libs').glob('*.aar')):
    with zipfile.ZipFile(aar) as z:
        jar = tmp/(aar.stem+'.jar')
        jar.write_bytes(z.read('classes.jar'))
        jars.append(jar)
        if aar.stem=='litert': (assets/'LiteRT-NOTICE.txt').write_bytes(z.read('LICENSE'))
        for n in z.namelist():
            if n.startswith('jni/') and n.endswith('.so'): native['lib/'+n[4:]]=z.read(n)
aapt = bt/'aapt2.exe'
run(aapt,'compile','--dir','res','-o',tmp/'res.zip')
run(aapt,'link','-o',tmp/'base.apk','--manifest','AndroidManifest.xml','-I',platform,'--java',tmp/'gen','--min-sdk-version','26','--target-sdk-version','35','-A','assets',tmp/'res.zip')
run(java/'javac.exe','--release','8','-encoding','UTF-8','-classpath',os.pathsep.join(map(str,[platform]+jars)),'-d',tmp/'classes',*Path('src').rglob('*.java'),*(tmp/'gen').rglob('*.java'))
with zipfile.ZipFile(tmp/'main.jar','w') as z:
    for p in (tmp/'classes').rglob('*.class'): z.write(p,p.relative_to(tmp/'classes').as_posix())
run(java/'java.exe','-cp',bt/'lib/d8.jar','com.android.tools.r8.D8','--lib',platform,'--min-api','26','--output',tmp/'dex',tmp/'main.jar',*jars)
with zipfile.ZipFile(tmp/'base.apk','a',compression=zipfile.ZIP_DEFLATED) as z:
    for name in ['ar.js','ar.css','ar.html','vendor/vue.global.prod.js','vendor/icons.js',
                 'vendor/LICENSE-Lucide.txt','vendor/LICENSE-Vue.txt','assets/ar-meeting.png',
                 'sign.js','sign-avatar.js','sign-engine.js','sign.css','vendor/three.min.js','vendor/LICENSE-Three.txt',
                 'vendor/LICENSE-MediaPipe.txt','vendor/vision_bundle.js','vendor/hand.task','vendor/pose.task','vendor/face.task',
                 'vendor/vision_wasm_internal.js','vendor/vision_wasm_internal.wasm',
                 'vendor/vision_wasm_nosimd_internal.js','vendor/vision_wasm_nosimd_internal.wasm',
                 'assets/train.png','assets/cafe.png','assets/story.mp4']:
        z.write(web/name,'assets/lens/'+name)
    m2=web/'models/m2etp'
    meta=json.loads((m2/'manifest.json').read_text('utf8'))
    for n in ['motion.onnx','features.onnx','gloss.onnx','words.json','manifest.json']:
        if n!='manifest.json':assert sha256sum(m2/n)==meta[Path(n).stem]
        z.write(m2/n,'assets/m2etp/'+n,compress_type=zipfile.ZIP_STORED)
    for p in (tmp/'dex').glob('*.dex'): z.write(p,p.name)
    for n,b in native.items(): z.writestr(n,b)
run(bt/'zipalign.exe','-P','16','-f','4',tmp/'base.apk',tmp/'aligned.apk')
sign=[java/'java.exe','-Dfile.encoding=UTF-8','-jar',bt/'lib/apksigner.jar']
run(*sign,'sign','--ks',key,'--ks-pass','env:SWJ_PASS','--out',tmp/'signed.apk',tmp/'aligned.apk')
run(*sign,'verify','--verbose','--print-certs',tmp/'signed.apk')
out = Path(os.getenv('SWJ_OUTPUT',root))/'声无界-安卓采集端.apk'
shutil.copyfile(tmp/'signed.apk',out)
print(out, out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest())
