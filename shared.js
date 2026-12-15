/* ============ 工具函数 ============ */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function toast(m){ const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 1800); }
function download(name, text, type='application/json'){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], {type}));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function copy(text){
  try{ await navigator.clipboard.writeText(text); toast('已复制'); }
  catch(e){ const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); toast('已复制'); }catch(_){ toast('复制失败，请手动选择'); } ta.remove(); }
}
function ask(msg, withInput, def){
  return new Promise(res => {
    $('#dlgMsg').textContent = msg;
    const inp = $('#dlgInput'); inp.hidden = !withInput; inp.value = def || '';
    $('#dlg').classList.add('open'); if(withInput) setTimeout(() => inp.focus(), 50);
    const done = v => { $('#dlg').classList.remove('open'); $('#dlgYes').onclick = $('#dlgNo').onclick = null; res(v); };
    $('#dlgYes').onclick = () => done(withInput ? inp.value.trim() : true);
    $('#dlgNo').onclick = () => done(withInput ? null : false);
  });
}
const clone = o => JSON.parse(JSON.stringify(o));

const PROVIDERS = {
  anthropic:{base:'https://api.anthropic.com', model:'claude-sonnet-5-5', hint:'会请求 {base}/v1/messages'},
  openai:{base:'https://api.openai.com/v1', model:'', hint:'会请求 {base}/chat/completions'},
  deepseek:{base:'https://api.deepseek.com', model:'deepseek-chat', hint:'会请求 {base}/chat/completions（OpenAI 兼容格式）。推理模型的思考内容会折叠显示。'},
  custom:{base:'', model:'', hint:'会请求 {base}/chat/completions。中转或本地部署的 OpenAI 兼容服务都可以填在这里。'}
};
/* ============ 存储 ============ */
const LS = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){ toast('浏览器存储不可用，设置不会保留'); } }
};
let api = LS.get('pa.api', {provider:'anthropic', conf:{}});
/* ============ 面板 ============ */
function openSheet(id){ document.querySelectorAll('.sheet').forEach(s => s.classList.remove('open')); $(id).classList.add('open'); $('#ov').classList.add('open'); }
function closeSheets(){ document.querySelectorAll('.sheet').forEach(s => s.classList.remove('open')); $('#ov').classList.remove('open'); }
$('#ov').onclick = closeSheets;
document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheets);
document.addEventListener('keydown', e => { if(e.key === 'Escape'){ closeSheets(); } });

// 分析和生图使用相同的权重颜色。片段引用只在生图编辑器中校验。
function promptMarkup(value,knownMacro){
  const text=String(value??'');
  let pos=0,html='';
  const syntax=/!macro:[^!\n]+!|\|\|[^]*?\|\||-?(?:\d*\.)?\d+::(?:(?!::)[^\n])*::/g;
  for(const m of text.matchAll(syntax)){
    const str=m[0], kind=str.startsWith('!') ? (!knownMacro || knownMacro(str)?'macro':'invalid') :
      str.startsWith('||')?'random':parseFloat(str)>=1?'up':'down';
    const weighted=kind==='up'||kind==='down';
    html+=esc(text.slice(pos,m.index))+`<span class="${kind}">${esc(weighted?str.slice(0,-2):str)}</span>`+
      (weighted?'<span class="end">::</span>':'');
    pos=m.index+str.length;
  }
  return html+esc(text.slice(pos));
}
// 不支持 field-sizing 的浏览器也要处理粘贴、程序填入和面板变宽后的缩行。
const nativePromptSize=CSS.supports('field-sizing','content');
function fitPrompt(t){
  if(nativePromptSize || !t.clientWidth)return;
  t.style.height='0px';
  t.style.height=t.scrollHeight+'px';
}
function paintPrompt(t,knownMacro){
  const ink=t.previousElementSibling;
  if(!ink?.classList.contains('cInk') || !t.clientWidth || t.hidden) return false;
  const changed=ink.dataset.source!==t.value;
  if(changed || ink.style.width!==t.clientWidth+'px')fitPrompt(t);
  if(changed){
    ink.innerHTML=promptMarkup(t.value,knownMacro)+'\n';
    ink.dataset.source=t.value;
  }
  ink.style.width=t.clientWidth+'px';
  ink.style.height=t.clientHeight+'px';
  ink.scrollTop=t.scrollTop;
  ink.scrollLeft=t.scrollLeft;
  return changed;
}
async function callApi(system, userText, img){
  const prov = api.provider, c = api.conf[prov] || {};
  const base = (c.base || PROVIDERS[prov].base || '').replace(/\/+$/, '');
  if(!base) throw new Error('还没有填写 Base URL');
  if(!c.key && prov !== 'custom') throw new Error('还没有填写 API Key');
  if(!c.model) throw new Error('还没有填写模型名');
  const temp = c.temp !== '' && c.temp != null && !isNaN(+c.temp) ? +c.temp : undefined;
  let res, data;
  if(prov === 'anthropic'){
    const content = [];
    if(img) content.push({type:'image', source:{type:'base64', media_type:img.mime, data:img.dataUrl.split(',')[1]}});
    content.push({type:'text', text:userText});
    const body = {model:c.model, max_tokens:8000, system, messages:[{role:'user', content}]};
    if(temp !== undefined) body.temperature = temp;
    res = await fetch(base + '/v1/messages', {method:'POST', headers:{'content-type':'application/json','x-api-key':c.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'}, body:JSON.stringify(body)});
    data = await res.json().catch(() => ({}));
    if(!res.ok) throw new Error(data?.error?.message || ('HTTP ' + res.status));
    return {text:(data.content || []).filter(b => b.type === 'text').map(b => b.text).join(''), think:(data.content || []).filter(b => b.type === 'thinking').map(b => b.thinking).join('\n')};
  }
  const content = img ? [{type:'image_url', image_url:{url:img.dataUrl}}, {type:'text', text:userText}] : userText;
  const body = {model:c.model, messages:[{role:'system', content:system}, {role:'user', content}]};
  if(temp !== undefined) body.temperature = temp;
  const headers = {'content-type':'application/json'};
  if(c.key) headers.authorization = 'Bearer ' + c.key;
  res = await fetch(base + '/chat/completions', {method:'POST', headers, body:JSON.stringify(body)});
  data = await res.json().catch(() => ({}));
  if(!res.ok) throw new Error(data?.error?.message || ('HTTP ' + res.status));
  const msg = data.choices?.[0]?.message || {};
  return {text: typeof msg.content === 'string' ? msg.content : (msg.content || []).map(x => x.text || '').join(''), think: msg.reasoning_content || ''};
}

function parseResult(text){
  let t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if(a < 0 || b < a) return null;
  try{ return JSON.parse(t.slice(a, b + 1)); }catch(e){ return null; }
}

/* ============ API ============ */
function fillApi(prov){
  const c = api.conf[prov] || {}, d = PROVIDERS[prov];
  $('#apiProv').value = prov;
  $('#apiBase').value = c.base ?? d.base; $('#apiKey').value = c.key || ''; $('#apiModel').value = c.model ?? d.model; $('#apiTemp').value = c.temp ?? '';
  $('#apiBaseHint').textContent = d.hint;
  $('#apiModel').placeholder = '填写模型名';
  $('#apiMsg').textContent = '';
}

// 两页沿用同一个文本 API 配置。仅同步已经保存的设置。
function bindTextApi(onChange=()=>{}){
  function saveApi(){
    const prov=$('#apiProv').value;
    api.provider=prov;
    api.conf[prov]={base:$('#apiBase').value.trim(),key:$('#apiKey').value.trim(),model:$('#apiModel').value.trim(),temp:$('#apiTemp').value.trim()};
    LS.set('pa.api',api);
    onChange();
  }
  window.addEventListener('storage',e=>{
    if(e.key!==null && e.key!=='pa.api')return;
    api=LS.get('pa.api',{provider:'anthropic',conf:{}});
    onChange();
  });
  $('#openApi').onclick = () => { fillApi(api.provider); openSheet('#apiSheet'); };
  $('#apiProv').onchange = e => fillApi(e.target.value);
  $('#apiSave').onclick = () => { saveApi(); toast('已保存，当前使用：' + $('#apiProv').selectedOptions[0].text); };
  $('#apiTest').onclick = async () => {
    saveApi(); $('#apiMsg').textContent = '测试中…';
    try{ const r = await callApi('只回复 OK', 'ping', null); $('#apiMsg').textContent = '连接成功：' + (r.text || '').slice(0, 40); }
    catch(e){ $('#apiMsg').textContent = '失败：' + (e.message === 'Failed to fetch' ? '无法连接（网络问题，或该服务不允许浏览器直接调用）' : e.message); }
  };
}

// 历史栏和示例图片在两个页面中各自响应操作。
for(const tab of document.querySelectorAll('[aria-controls$="HistoryContent"]')){
  tab.onclick=()=>{
    const content=document.getElementById(tab.getAttribute('aria-controls'));
    const folded=content.hidden=!content.hidden;
    tab.setAttribute('aria-expanded',String(!folded));
    tab.textContent=folded?'◂ History':'History ▸';
    tab.closest('main').classList.toggle('compactHistory',folded);
  };
}
const gallery=[
  ['红叶灯祭','1girl, solo, maple leaves, red paper umbrella, night, japanese lanterns, 1.25::dramatic lighting::, red theme',['girl, long black hair, hair ornament, red kimono, floral print, holding umbrella, looking back']],
  ['夏日雏菊','1girl, solo, flower field, daisy, sitting, outdoors, sunlight, 1.2::dappled sunlight::, depth of field',['girl, short brown hair, yellow hair ribbon, white sundress, smile, looking at viewer']],
  ['海边合照','1boy, 1girl, selfie, seaside cafe, blue sky, ocean, summer, close-up, anime coloring',['boy, short black hair, closed eyes, grin, striped shirt','girl, blonde hair, blue eyes, wink, v, smile, sunglasses on head']],
  ['月下星轨','1girl, solo, crescent moon, starry sky, gold filigree, 1.2::celestial background::, floating, fantasy',['girl, long purple hair, flowing hair, dark blue dress, gold jewelry, outstretched hand']],
  ['莲池秘境','no humans, green frog, lily pad, pink lotus, pond, stone bridge, japanese castle, wisteria, waterfall, mountains, sunbeam, water reflections, painterly scenery',[]],
  ['冬夜街灯','1girl, solo, winter, snowing, city street, lamppost, twilight, cold colors, bokeh, rim light',['girl, silver hair, headphones, dark blue parka, fur trim, looking back, breath']]
];
function mountGallery(choose){
  gallery.forEach(([name,base,chars],i)=>{
    const b=document.createElement('button');
    b.title='载入示例 · '+name;
    b.setAttribute('aria-label',b.title);
    b.style.setProperty('--x',(i%3)*50+'%');
    b.style.setProperty('--y',i<3?'0%':'100%');
    b.onclick=()=>choose(name,base,chars);
    $('#nGallery').append(b);
  });
}

// 两个工具分别运行。只把用户明确选择的内容交给对应标签页，不写进网址或本地存储。
function pairTools(receive){
  const link=$('#peerPage'),destination=new URL(link.href);
  const file=location.protocol==='file:';
  const origin=file?'*':location.origin;
  const path=url=>url.pathname.replace(/\/index\.html$/,'/');
  function isPartner(win){
    if(!win || win.closed)return false;
    if(file)return true;
    try{
      const url=new URL(win.location.href);
      return url.origin===location.origin && path(url)===path(destination);
    }catch{return false;}
  }
  let peer=null,channel=null,queued=null,waiting=false;
  function connect(win,port){
    peer=win;
    waiting=false;
    channel?.close();
    channel=port;
    port.onmessage=event=>receive(event.data);
    if(queued){port.postMessage(queued);queued=null;}
  }
  // 子窗口加载完毕后交回专用通道。只接受本页打开的窗口，保留原页中的临时图片和参数。
  window.addEventListener('message',event=>{
    if(event.source!==peer || !isPartner(peer) || (!file && event.origin!==origin))return;
    if(event.data==='pa-tool-ready' && event.ports[0]){
      event.ports[0].postMessage({kind:'connected'});
      connect(peer,event.ports[0]);
    }
  });
  if(isPartner(window.opener)){
    const openerTab=window.opener;
    const {port1,port2}=new MessageChannel();
    port1.onmessage=event=>{
      if(event.data?.kind==='connected')connect(openerTab,port1);
    };
    openerTab.postMessage('pa-tool-ready',origin,[port2]);
  }
  function send(data=null){
    if(peer && !peer.closed && (waiting||isPartner(peer))){
      peer.focus();
      if(data){
        if(waiting)queued=data;
        else channel.postMessage(data);
      }
      return;
    }
    const url=new URL(destination);
    if(data?.kind==='nai')url.hash='nai';
    queued=data;
    peer=window.open(url.href,'_blank');
    waiting=!!peer;
    if(!peer){queued=null;toast('请允许本站打开新标签页，或手动复制提示词。');}
  }
  link.onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    send();
  };
  return send;
}
