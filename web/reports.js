// The table, grouped counts, print view and CSV share the same filtered rows.
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function csv(rows){
 const cell=x=>{let s=String(x??'');if(/^\s*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
 return '\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')
}
export function queryRows(rows,f,sort,desc){
 let words=(f.q||'').toLowerCase().trim().split(/\s+/)
 const cmp=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'})
 return rows.filter(r=>{
 const line=Object.values(r).join(' ').toLowerCase(),day=String(r[f.by]||'').slice(0,10)
 return words.every(w=>line.includes(w))&&(!f.min||day>=f.min)&&(!f.max||day&&day<=f.max)&&Object.keys(f).every(k=>!k.startsWith('f_')||!f[k]||String(r[k.slice(2)]??'')===f[k])
 }).sort((a,b)=>cmp.compare(a[sort]??'',b[sort]??'')*(desc?-1:1))
}
export function summarize(rows,k){
 const m=new Map()
 for(let r of rows){let a=r[k]||'—',v=m.get(a)||{group:a,count:0,filled:0,vacant:0};v.count++;if(r.occupied===true)v.filled++;if(r.occupied===false)v.vacant++;m.set(a,v)}
 return [...m.values()]
}
export function reportUI(root,sets,gu,allow){
 const t=(en,g)=>gu?g:en,all=t('All','બધા'),choose=(name,label,items)=>'<label>'+esc(label)+'<select name="'+name+'">'+items.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</select></label>'
 const labels={code:'Code|કોડ',name:'Officer|અધિકારી',post:'Post|પદ',office:'Office|કચેરી',district:'District|જિલ્લો',place:'Location|સ્થળ',cadre:'Cadre|સંવર્ગ',status:'Status|સ્થિતિ',seat:'Seat|જગ્યા',since:'Since|ક્યારથી',join:'Service joining|સેવામાં જોડાયા',retire:'Retirement|નિવૃત્તિ',number:'Order no.|હુકમ ક્રમાંક',date:'Date|તારીખ',from:'Previous posting|જૂની જગ્યા',to:'New posting|નવી જગ્યા',origin:'From district|જૂનો જિલ્લો',destination:'To district|નવો જિલ્લો',kind:'Action|કાર્ય',user:'User|વપરાશકર્તા',role:'Role|ભૂમિકા',details:'Details|વિગત',count:'Count|સંખ્યા',filled:'Filled|ભરેલી',vacant:'Vacant|ખાલી',released:'Relieved|છૂટા થયા',joined:'Joined|હાજર થયા',effective:'Effective|અમલ તારીખ',group:'Group|જૂથ',subject:'Subject|વિષય',items:'Officers|અધિકારીઓ'}
 const l=k=>labels[k]?.split('|')[+gu]||k
 const names=['Officer register|અધિકારી યાદી','Seat register|જગ્યાની યાદી','Vacancies|ખાલી જગ્યાઓ','Awaiting posting|પોસ્ટિંગ બાકી','Transfer history|બદલીનો ઇતિહાસ','Transfer orders|બદલી હુકમ','District summary|જિલ્લાવાર સારાંશ','Post summary|પદવાર સારાંશ','Retirements|નિવૃત્તિ','Audit log|ઓડિટ લોગ','Service joinings|સેવામાં નિમણૂક'].map(x=>x.split('|')[+gu])
 root.innerHTML='<section class="card rpt" data-raw><div class="rbar">'+choose('report',t('Report','અહેવાલ'),Object.keys(sets).map(i=>[i,names[i]]))+'<button type="button" data-refresh>'+t('Refresh data','માહિતી તાજી કરો')+'</button></div><div class="rbody"></div></section>'
 const $=s=>root.querySelector(s),type=$('[name=report]')
 $('[data-refresh]').onclick=()=>location.reload()
 function setup(){
 const id=type.value,[rows,keys,filterKeys,dateKeys='',group='']=sets[id],cols=keys.split(' '),filters=filterKeys.split(' ').filter(Boolean),dates=dateKeys.split(' ').filter(Boolean)
 let sort=dates[0]||cols[0],desc=!!dates.length,grid=[],headers=[]
 const choices=k=>[...new Set(rows.map(r=>String(r[k]??'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).map(v=>[v,v])
 $('.rbody').innerHTML='<form class="rfilters"><label>'+t('Search all fields','બધી વિગતો શોધો')+'<input type="search" name="q"></label>'+filters.map(k=>choose('f_'+k,l(k),[['',all],...choices(k)])).join('')+(dates.length?choose('by',t('Date field','તારીખનો પ્રકાર'),dates.map(k=>[k,l(k)]))+'<label>'+t('From','થી')+'<input type="date" name="min"></label><label>'+t('Through','સુધી')+'<input type="date" name="max"></label>':'')+choose('group',t('Group by','જૂથ પ્રમાણે'),[['',t('Detailed rows','વિગતવાર')],...filters.map(k=>[k,l(k)])])+'<button type="button" data-reset>'+t('Reset filters','ફિલ્ટર દૂર કરો')+'</button></form><div class="rbar"><strong aria-live="polite"></strong>'+(allow?'<button data-export>CSV</button><button data-print>'+t('Print / PDF','પ્રિન્ટ / PDF')+'</button>':'')+'</div><div class="rprint"></div><div class="rtable"></div>'
 const form=$('.rfilters')
 form.elements.group.value=group
 function draw(){
 const f=Object.fromEntries(new FormData(form)),bad=f.min&&f.max&&f.min>f.max
 const found=queryRows(rows,f,sort,desc),summary=f.group?summarize(found,f.group):found
 const keysOut=f.group?['group','count',...(keys.includes('seat')&&keys.startsWith('seat')?['filled','vacant']:[])]:cols
 const ordered=f.group?queryRows(summary,{},keysOut.includes(sort)?sort:'count',desc):summary
 headers=keysOut.map(k=>l(k==='group'?f.group:k));grid=ordered.map(r=>keysOut.map(k=>r[k]??''))
 $('strong').textContent=bad?t('Check the date range','તારીખનો ગાળો ચકાસો'):found.length+' / '+rows.length+' '+t('records','નોંધ')
 $('.rprint').textContent=names[id]+' · '+new Date().toLocaleDateString('en-IN')+' · '+[...form.elements].filter(x=>x.name&&x.value).map(x=>x.parentNode.firstChild.textContent+' = '+x.value).join(', ')
 $('.rtable').innerHTML='<table><thead><tr>'+headers.map((h,i)=>'<th><button data-sort="'+keysOut[i]+'">'+esc(h)+(sort===keysOut[i]?desc?' ↓':' ↑':'')+'</button></th>').join('')+'</tr></thead><tbody>'+grid.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(grid.length?'':'<p>'+t('No matching records','કોઈ નોંધ મળી નથી')+'</p>')
 if(allow)for(let b of root.querySelectorAll('[data-export],[data-print]'))b.disabled=!grid.length
 }
 form.onsubmit=e=>e.preventDefault()
 form.oninput=draw
 $('[data-reset]').onclick=setup
 $('.rtable').onclick=e=>{let k=e.target.dataset.sort;if(k){desc=k===sort?!desc:false;sort=k;draw()}}
 if(allow){
 $('[data-print]').onclick=()=>window.print()
 $('[data-export]').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv([headers,...grid])],{type:'text/csv;charset=utf-8'}));a.download=names[id]+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
 }
 draw()
 }
 type.onchange=setup;setup()
}
