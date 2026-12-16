// 场景词库：保留旧版字符串，扩展动作和公共引用只在抽取时展开。
const RollScenes=(()=>{
  const details={hands:'手部',prop:'道具',expression:'表情',gaze:'视线',camera:'镜头',light:'光线'};
  const norm=v=>v.toLowerCase().trim().replace(/_/g,' ').replace(/\s*,\s*/g,',');
  const key=a=>typeof a==='string'?a:a.core;
  const line=a=>typeof a==='string'?a:a.ref?'@'+a.ref:a.core;
  const tea={name:'端杯喝茶',core:'holding teacup, drinking tea',details:{
    hands:['holding cup with both hands','holding cup with one hand'],
    prop:['porcelain teacup','glass teacup'],expression:['gentle smile','thoughtful'],
    gaze:['looking at cup','looking down'],camera:['from side','eye level'],light:['soft lighting','diffused light']
  },steps:[
    {name:'拿起茶杯',core:'picking up teacup'},
    {name:'移近嘴唇',core:'raising teacup to lips'},
    {name:'喝一口茶',core:'holding teacup, sipping tea'},
    {name:'放下茶杯',core:'setting teacup on saucer'}
  ]};
  const defaults=[tea,{name:'托腮',core:'resting chin on hand',poses:['sitting'],details:{gaze:['looking away','looking to the side'],expression:['thoughtful','sleepy']}},
    {name:'翻书',core:'turning page, open book',details:{gaze:['looking at book','looking down']},steps:[
      {name:'打开书',core:'opening book'},{name:'阅读',core:'holding book, reading'},{name:'翻页',core:'turning page, open book'},{name:'合上书',core:'closing book'}
    ]}];
  const extras=[
    {name:'吃意面',core:'holding fork, eating pasta',poses:['sitting'],details:{gaze:['looking at food','looking down'],prop:['spaghetti','fettuccine']},steps:[
      {name:'卷起意面',core:'twirling pasta with fork'},{name:'举起叉子',core:'lifting forkful of pasta'},{name:'吃意面',core:'holding fork, eating pasta'}]},
    {name:'切牛排',core:'cutting food, holding knife and fork',poses:['sitting'],details:{prop:['steak on plate','grilled steak'],gaze:['looking at food']}},
    {name:'做笔记',core:'holding pen, writing in notebook',poses:['sitting'],details:{prop:['fountain pen','ballpoint pen'],gaze:['looking down','looking at notebook']},steps:[
      {name:'打开笔记本',core:'opening notebook'},{name:'记下一行',core:'holding pen, writing in notebook'},{name:'查看笔记',core:'reading notes, open notebook'}]}
  ];
  function enrich(books){
    for(const d of books)for(const stage of d.stages)stage.actions=stage.actions.map(a=>{
      const shared=defaults.find(x=>x.core===a);
      return shared?{ref:shared.name}:extras.find(x=>x.core===a)||a;
    });
  }
  const names=new Map([
    ['holding menu, reading menu','看菜单'],['pointing at menu','指着菜单'],['turning a page, holding menu','翻菜单'],['raising hand, calling waiter','招呼服务员'],
    ['stirring tea, holding teaspoon','搅拌茶水'],['folding napkin','折餐巾'],['pouring tea, holding teapot','倒茶'],
    ['holding spoon, eating soup','喝汤'],['holding dessert fork, eating cake','吃蛋糕'],['holding bread, taking a bite','吃面包'],
    ['holding chopsticks, eating noodles','吃面条'],['drinking water, holding glass','喝水'],['wiping mouth with napkin','擦嘴'],
    ['checking bill, holding receipt','看账单'],['putting down teacup','放下茶杯'],['holding wallet, taking out money','取钱付款'],
    ['holding book, reading','看书'],['tracing text with finger, open book','指读'],['placing bookmark in book','夹书签'],
    ['highlighting text, holding highlighter','划重点'],['typing on laptop','用电脑打字'],['erasing pencil marks, holding eraser','擦除笔迹'],
    ['resting head on folded arms','趴桌休息'],['rubbing eyes','揉眼睛'],['stretching, arms up','伸懒腰'],['looking out window, chin on hand','托腮看窗外'],
    ...defaults.concat(extras).map(a=>[a.core,a.name])
  ]);
  function resolve(a,shared){
    if(typeof a==='string')return {core:a,name:names.get(a)||a};
    if(!a.ref)return a;
    const row=shared.find(x=>x.name===a.ref);
    if(!row)throw Error('找不到公共动作「'+a.ref+'」。请先导入对应的 sharedActions。');
    return row;
  }
  function pool(d,stage,shared){
    const rows=new Map();
    for(const part of d.stages)if(!stage||stage===part.name)for(const a of part.actions){
      const row=resolve(a,shared);
      if(!rows.has(norm(row.core)))rows.set(norm(row.core),row);
    }
    return [...rows.values()];
  }
  function fits(row,pose){
    // 完整姿势按词组匹配，sitting 也能匹配 sitting on chair。
    const held=norm(pose).split(',');
    return !row.poses||row.poses.some(x=>norm(x).split(',').every(t=>held.some(h=>h===t||h.startsWith(t+' '))));
  }
  function text(v,n,label,english=false){
    if(typeof v!=='string'||!v.trim()||v.trim().length>n||/[\r\n]/.test(v.trim())||!v.replace(/[,\s]/g,''))
      throw Error(label+' 需要 1–'+n+' 字的单行文本。');
    if(english&&/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(v))throw Error(label+' 请使用英文提示词，中文说明请放到 name。');
    return v.trim();
  }
  const prompt=(v,label)=>text(v,600,label,true);
  function array(v,label){
    if(!Array.isArray(v)||!v.length)throw Error(label+' 需要非空数组。');
    return v;
  }
  function choices(v,label){
    return [...new Set(array(v,label).map(x=>prompt(x,label)))];
  }
  function action(a,label,shared,publicItem=false){
    if(typeof a==='string'&&!publicItem)return prompt(a,label);
    if(!a||typeof a!=='object'||Array.isArray(a))throw Error(label+' 需要动作对象。');
    if(!publicItem&&'ref' in a){
      if(Object.keys(a).length!==1)throw Error('公共引用只填写 ref。');
      const ref=text(a.ref,60,'ref');
      resolve({ref},shared);
      return {ref};
    }
    const out={name:text(a.name,60,label+' / name'),core:prompt(a.core,label+' / core')};
    if(a.poses!==undefined)out.poses=choices(a.poses,label+' / poses');
    if(a.details!==undefined){
      if(!a.details||typeof a.details!=='object'||Array.isArray(a.details))throw Error('details 需要一个对象。');
      out.details={};
      for(const [k,v] of Object.entries(a.details)){
        if(!Object.hasOwn(details,k))throw Error('不支持的细节 '+k+'。可用 '+Object.keys(details).join('、'));
        out.details[k]=choices(v,label+' / '+k);
      }
    }
    if(a.steps!==undefined){
      if(!Array.isArray(a.steps)||a.steps.length<2)throw Error(label+' 的 steps 至少需要两步。');
      out.steps=a.steps.map((s,i)=>typeof s==='string'?{core:prompt(s,'步骤'),name:'第 '+(i+1)+' 步'}:
        {name:text(s?.name,60,'步骤名称'),core:prompt(s?.core,'步骤 core')});
    }
    return out;
  }
  function plan(data,books,shared,uid){
    if('items' in data)throw Error('请把 scenes 和 items 分成两个 JSON 分别导入。');
    if(!Array.isArray(data.scenes)||data.scenes.length>150||(!data.scenes.length&&!data.sharedActions?.length))throw Error('scenes 需要 1–150 个场景，或配合 sharedActions 传入空数组。');
    let count=0,duplicates=0;
    const additions=[],groups=[],seen=new Set(),next=shared.slice();
    if(data.sharedActions!==undefined){
      if(!Array.isArray(data.sharedActions))throw Error('sharedActions 需要数组。');
      for(const item of data.sharedActions){
        const a=action(item,'公共动作',next,true);
        const existing=next.find(x=>x.name===a.name);
        if(existing){
          if(norm(existing.core)!==norm(a.core))throw Error('公共动作「'+a.name+'」同名但内容不同，请改名。');
          duplicates++;continue;
        }
        additions.push(a);next.push(a);count++;
      }
    }
    for(const row of data.scenes){
      const name=text(row?.name,40,'场景 name');
      if(seen.has(name))throw Error('请合并同名场景「'+name+'」后重试。');
      seen.add(name);
      const old=books.find(d=>d.name===name);
      const place=row.place===undefined||row.place===''?'':prompt(row.place,name+' / place');
      const d=old?structuredClone(old):{id:uid(),name,place,poses:[],stages:[]};
      const poses=[],stages=[];
      const poseSet=new Set(d.poses.map(norm));
      if(!old||row.poses!==undefined)for(const x of array(row.poses,name+' / poses')){
        const v=prompt(x,name+' / poses');
        if(poseSet.has(norm(v))){duplicates++;continue;}
        d.poses.push(v);poses.push(v);poseSet.add(norm(v));count++;
      }
      for(const stage of array(row.stages,name+' / stages')){
        const title=text(stage?.name,32,name+' / 阶段名称'),label=name+' / '+title+' / actions';
        let part=d.stages.find(x=>x.name===title);
        if(!part){part={name:title,actions:[]};d.stages.push(part);}
        const known=new Map(part.actions.map((a,i)=>[norm(resolve(a,next).core),i])),actions=[];
        for(const item of array(stage.actions,label)){
          const a=action(item,label,next),full=resolve(a,next),k=norm(full.core);
          if(known.has(k)){
            const i=known.get(k);
            if(typeof part.actions[i]==='string'&&typeof a!=='string')part.actions[i]=a;
            else{duplicates++;continue;}
          }else{known.set(k,part.actions.length);part.actions.push(a);}
          actions.push(a);count++;
        }
        if(actions.length)stages.push({name:title,actions});
      }
      if(poses.length||stages.length)groups.push({d,merge:!!old,poses,stages});
    }
    if(!count)throw Error('场景姿势和动作均已存在，未修改场景库。');
    return {groups,count,duplicates,additions};
  }
  return {details,defaults,enrich,resolve,pool,fits,action,plan,line,norm};
})();
