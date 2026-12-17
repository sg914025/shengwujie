// 张轩博 · 专用拍摄页
const $=id=>document.getElementById(id);
let file,link,token=location.hash.slice(1).split('~')[0]||sessionStorage.getItem('sw-scan');
if(token){sessionStorage.setItem('sw-scan',token);history.replaceState(null,'','/scan')}
else $('note').textContent='请从电脑的「视频建模」中扫码进入。';
$('camera').onclick=()=>$('shoot').click();
$('choose').onclick=()=>$('pick').click();
function select(e){
 const f=e.target.files[0];if(!f)return;e.target.value='';
 if(link)URL.revokeObjectURL(link);
 file=null;$('upload').hidden=true;$('preview').hidden=true;$('diagram').style.display='block';
 if(f.size>450*1024*1024||f.size<1024){$('note').textContent='请选择 450 MiB 以内的有效视频，建议使用 1080p 录制。';return}
 file=f;link=URL.createObjectURL(f);$('diagram').style.display='none';$('preview').hidden=false;
 $('preview').src=link;$('note').textContent=f.name+' · '+(f.size/1048576).toFixed(1)+' MiB';$('upload').hidden=!token;
}
$('preview').onloadedmetadata=()=>{if($('preview').duration>90.1){$('note').textContent='超过 90 秒，请在相册中剪短视频。';$('upload').hidden=true}};
$('shoot').onchange=$('pick').onchange=select;
$('upload').onclick=()=>{
 if(!file||!token)return;
 $('preview').pause();const r=new XMLHttpRequest();r.open('POST','/scan/upload');
 r.setRequestHeader('X-Home','1');r.setRequestHeader('X-Scan',token);r.setRequestHeader('Content-Type','application/octet-stream');
 for(const b of document.querySelectorAll('button'))b.disabled=true;
 $('progress').hidden=false;$('note').textContent='传输中，请保持页面开启';
 r.upload.onprogress=e=>{if(e.lengthComputable)$('progress').value=e.loaded/e.total*100};
 r.onloadend=()=>{
  if(r.status===200){
   sessionStorage.removeItem('sw-scan');token=null;$('note').textContent='';
   $('ok').textContent='电脑已接收，正在生成三维户型。请回电脑查看结果并保存房间。';
   $('progress').value=100;for(const b of document.querySelectorAll('button'))b.hidden=true;
   $('preview').removeAttribute('src');$('preview').hidden=true;URL.revokeObjectURL(link);file=null
  }else{
   $('note').textContent='传输未完成。请检查 WiFi，并在电脑上刷新拍摄码。';
   try{$('note').textContent=JSON.parse(r.responseText).error}catch{}
   for(const b of document.querySelectorAll('button'))b.disabled=false;
   $('progress').hidden=true
  }
 };r.send(file)
}
