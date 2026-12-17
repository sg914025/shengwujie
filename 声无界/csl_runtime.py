"""张轩博 · 声无界中文连续手语推理。仅由本机 Django 子进程读取 RGB 帧。"""
import json,sys,math
from pathlib import Path
ROOT=Path(__file__).resolve().parent
sys.path[:0]=[str(ROOT/'vision'),str(ROOT/'runtime')]
import numpy as np
import onnxruntime as ort
SIZE=224*224*3
def decode(logp,width=12):
    # CTC 前缀束搜索，同一词必须经过空白才能重复。保留不同候选。
    blank=-float('inf')
    beam={(): (0.,blank)}
    for row in logp:
        labels=np.argpartition(row[1:],-24)[-24:]+1
        labels=labels[np.argsort(-row[labels])]
        curr={}
        def put(prefix,b=blank,n=blank):
            pb,pn=curr.get(prefix,(blank,blank))
            curr[prefix]=(np.logaddexp(pb,b),np.logaddexp(pn,n))
        for prefix,(b,n) in beam.items():
            total=np.logaddexp(b,n)
            put(prefix,b=total+row[0])
            for c in labels:
                if prefix and c==prefix[-1]:
                    put(prefix,n=n+row[c])
                    put(prefix+(c,),n=b+row[c]-math.log(2))
                else:put(prefix+(c,),n=total+row[c]-math.log(2))
        beam=dict(sorted(curr.items(),key=lambda pair:np.logaddexp(*pair[1]),reverse=True)[:width])
    return list(beam)
def m2etp(tensor,opts):
    folder=ROOT/'models/m2etp'
    opts.enable_mem_pattern=False
    opts.enable_cpu_mem_arena=False
    def stage(name,**inputs):
        model=ort.InferenceSession(str(folder/(name+'.onnx')),opts,providers=['CPUExecutionProvider'])
        return model.run(None,inputs)
    slow,fast=stage('motion',rgb=tensor)
    encoded,=stage('features',slow=slow,fast=fast)
    del slow,fast
    return stage('gloss',encoded=encoded)[0]

def recognize(raw,engine='corrnet'):
    count,extra=divmod(len(raw),SIZE)
    if extra or not 12<=count<=150:raise ValueError('帧数不符')
    data=np.frombuffer(raw,np.uint8).reshape(count,224,224,3)
    # 画面完全静止或过暗时不给出语言猜测
    sample=data[:,::6,::6,:].astype(np.float32)
    if np.percentile(np.abs(sample[5:]-sample[:-5]),99)<9 or sample.mean()<13:
        return {'choices':[],'note':'未检测到清晰动作，请让上半身和双手完整入镜。'}
    rgb=np.pad(data,((6,6+(-count)%4),(0,0),(0,0),(0,0)),mode='edge')
    tensor=np.ascontiguousarray(rgb.transpose(0,3,1,2),dtype=np.float32)
    tensor/=127.5;tensor-=1
    opts=ort.SessionOptions();opts.intra_op_num_threads=5;opts.inter_op_num_threads=1
    if engine=='m2etp':
        logp=m2etp(tensor,opts)
    else:
        model=ort.InferenceSession(str(ROOT/'models/csl.onnx'),opts,providers=['CPUExecutionProvider'])
        logp=model.run(None,{'rgb':tensor})[0]
    assert logp.shape==(math.ceil(count/4),2001) and np.isfinite(logp).all()
    words=json.loads((ROOT/('models/m2etp/words.json' if engine=='m2etp' else 'models/csl.json')).read_text('utf8'))
    paths=decode(logp)
    choices=[]
    if paths and paths[0] and np.exp(logp[:,1:].max())>.14:
        for path in paths[:3]:
            if path:choices.append([words[c] for c in path])
    return {'model':engine,'choices':choices,'steps':len(logp),'note':'模型候选，请核对词序与含义。' if choices else '没有稳定候选，请换个角度或用连续收词。'}
if __name__=='__main__':
    print(json.dumps(recognize(sys.stdin.buffer.read(150*SIZE+1),sys.argv[1] if len(sys.argv)>1 else 'corrnet')))
