"""张轩博 · 无损拆分 CorrNet CSL-Daily 推理图，供移动端分批运行。"""
from pathlib import Path
import sys,hashlib,json,shutil
app=Path(__file__).resolve().parent
source=app.parent/'声无界'/'models'
sys.path.insert(0,str(app.parent/'check'/'csl'/'lib'))
import onnx
from onnx import helper as h, TensorProto
dest=app/'assets'/'csl'
dest.mkdir(exist_ok=True)
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
src=source/'csl.onnx'
assert digest(src)=='DEDABEBBE23C20617DCF66EDDDEDF2B6A8748CDADEBEFC1FC0FA7B63B3EEF5D4'.lower()
model=onnx.load(src)
info={'source':digest(src),'author':'张轩博'}
for name,first,end,input_name,shape,output in [
  ('spatial',0,50,'rgb',['n',3,224,224],['n',256,14,14]),
  ('motion',50,155,'v49',['n',256,14,14],['n',512,1,1]),
  ('language',155,173,'v154',['n',512,1,1],['steps',2001])]:
    nodes=model.graph.node[first:end]
    used={n for node in nodes for n in node.input}
    weights=[w for w in model.graph.initializer if w.name in used]
    value=lambda tag,sh:h.make_tensor_value_info(tag,TensorProto.FLOAT,sh)
    graph=h.make_graph(nodes,'CorrNet CSL-Daily · '+name,[value(input_name,shape)],[value(nodes[-1].output[0],output)],weights)
    m=h.make_model(graph,producer_name=model.producer_name,ir_version=model.ir_version,opset_imports=list(model.opset_import))
    m.metadata_props.extend(model.metadata_props)
    onnx.checker.check_model(m)
    target=dest/(name+'.onnx')
    onnx.save(m,target)
    info[name]=digest(target)
    print(name,target.stat().st_size)
shutil.copyfile(source/'csl.json',dest/'words.json')
info['words']=digest(dest/'words.json')
(dest/'manifest.json').write_text(json.dumps(info,ensure_ascii=False),encoding='utf8')
