import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Inbox, RefreshCw, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { httpClient } from '@/shared/api/client';
import { useAuth } from '@/context/AuthContext';
import { CrmModal } from '@/components/common/CrmModal';
import { CrmSelect } from '@/components/common/CrmSelect';
import { UniversalStatCard } from '@/components/common/UniversalStatCard';

type Intake = {
  id: string; state: 'received' | 'processing' | 'review' | 'leads' | 'spam'; created_at: string;
  name: string; phone: string; message: string; form_type: string; reason: string | null;
  reason_code: string | null; review_required: boolean; lead_id: number | null; is_merged: boolean;
  restored_at: string | null; model: string | null; notification_state: string;
};
type Detail = Intake & { payload: Record<string, unknown>; context: { referer?: string }; kind: string };
type Feed = { items: Intake[]; total: number; counts: Record<string, number> };
const panel='light-glass-panel rounded-2xl border border-white/85 dark:border-white/10 shadow-sm backdrop-blur-2xl';
const secondary='inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-700 disabled:opacity-50';

function label(row: Pick<Intake, 'state' | 'review_required' | 'is_merged'>) {
  if(row.state==='spam') return { text:'AI filtered to Spam', color:'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800' };
  if(row.state==='received'||row.state==='processing') return { text:'Screening pending', color:'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800' };
  if(row.state==='review'||row.review_required) return { text:'Needs review', color:'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800' };
  return { text:row.is_merged?'Existing lead linked':'New lead created', color:'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800' };
}
function Badge({row}:{row:Pick<Intake,'state'|'review_required'|'is_merged'>}) {
  const badge=label(row);
  return <span className={`inline-flex rounded-md border px-2 py-1 text-[10px] font-bold ${badge.color}`}>{badge.text}</span>;
}

export function AiIntakePanel() {
  const { isOwner, hasPermission }=useAuth();
  const [filter,setFilter]=useState('all'); const [search,setSearch]=useState(''); const [query,setQuery]=useState('');
  const [page,setPage]=useState(1); const [feed,setFeed]=useState<Feed|null>(null); const [loading,setLoading]=useState(true);
  const [error,setError]=useState(''); const [selected,setSelected]=useState<string|null>(null); const [detail,setDetail]=useState<Detail|null>(null);
  const [detailError,setDetailError]=useState(''); const [acting,setActing]=useState<''|'approve'|'spam'>('');
  useEffect(()=>{const timer=setTimeout(()=>{setQuery(search);setPage(1);},300);return()=>clearTimeout(timer);},[search]);
  const load=useCallback(async()=>{
    try {
      const params=new URLSearchParams({page:String(page),per_page:'20',search:query});
      if(filter!=='all') params.set('state',filter);
      const result=await httpClient.get<Feed>('/admin/lead-intake?'+params);setFeed(result);setError('');
    } catch(err){setError(err instanceof Error?err.message:'Unable to load AI screening.');}
    finally{setLoading(false);}
  },[filter,page,query]);
  useEffect(()=>{setLoading(true);void load();const timer=setInterval(()=>void load(),5000);return()=>clearInterval(timer);},[load]);
  useEffect(()=>{
    if(!selected){setDetail(null);return;}
    let active=true;setDetail(null);setDetailError('');
    const fetchDetail=()=>httpClient.get<Detail>('/admin/lead-intake/'+selected).then(row=>{if(active){setDetail(row);setDetailError('');}}).catch(err=>{if(active)setDetailError(err instanceof Error?err.message:'Unable to open submission.');});
    void fetchDetail();const timer=setInterval(()=>void fetchDetail(),5000);return()=>{active=false;clearInterval(timer);};
  },[selected]);
  async function act(action: 'approve' | 'spam'){
    if(!detail)return;setActing(action);setDetailError('');
    try {
      await httpClient.post('/admin/lead-intake/'+detail.id+'/'+action,{});
      setDetail(await httpClient.get<Detail>('/admin/lead-intake/'+detail.id));await load();
    } catch(err){setDetailError(err instanceof Error?err.message:'Unable to update submission.');}
    finally{setActing('');}
  }
  const counts=feed?.counts||{};const canReview=isOwner||hasPermission('leads.create');
  const stats=[
    {name:'Routed to Leads',value:counts.leads||0,note:'Includes linked existing leads',icon:UserCheck,gradient:'from-emerald-600 to-emerald-400'},
    {name:'AI filtered spam',value:counts.spam||0,note:'Retained for review and restoration',icon:ShieldCheck,gradient:'from-rose-500 to-pink-400'},
    {name:'Screening pending',value:(counts.received||0)+(counts.processing||0),note:'Saved securely before screening',icon:Inbox,gradient:'from-sky-600 to-sky-400'},
    {name:'Waiting review',value:counts.needs_review||0,note:'Held out of Pipeline until approved',icon:Sparkles,gradient:'from-amber-500 to-orange-400'},
  ];
  return <section aria-label="AI lead screening" className="space-y-2.5">
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">{stats.map(stat=><UniversalStatCard key={stat.name} summaryOnly label={stat.name} value={error?'—':stat.value} icon={stat.icon} iconGradient={stat.gradient} footnoteLeft={stat.note} isLoading={loading}/>)}</div>
    <div className={`${panel} p-3 sm:p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-sm font-black text-slate-900 dark:text-white">AI lead screening</h2><p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Haiku 5.5 · silent routing · uncertain inquiries stay in AI Screening</p></div>
        <button type="button" onClick={()=>void load()} className={secondary}><RefreshCw size={13}/>Refresh</button>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <CrmSelect label="Destination" value={filter} onChange={value=>{setFilter(value);setPage(1);}} options={[{value:'all',label:'All submissions'},{value:'received',label:'Awaiting screening'},{value:'processing',label:'Screening in progress'},{value:'review',label:'Waiting review'},{value:'leads',label:'Leads'},{value:'spam',label:'Spam'}]} className="w-full sm:w-52"/>
        <label className="flex-1 min-w-40 text-[11px] font-bold text-slate-700 dark:text-slate-300">Find an inquiry<input aria-label="Search AI submissions" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Name, phone or message…" className="mt-1 block h-9 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-slate-900/70 px-3 text-xs font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-sky-400"/></label>
      </div>
      {error&&<p role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">{error}</p>}
      <div className="mt-3 divide-y divide-slate-200/70 dark:divide-white/10">
        {!feed&&loading?<p className="py-8 text-center text-xs text-slate-500">Loading saved submissions…</p>:!error&&feed?.items.length===0?<p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">No submissions match this view. New website inquiries will appear here automatically.</p>:feed?.items.map(row=><button type="button" key={row.id} onClick={()=>setSelected(row.id)} className="w-full py-3 text-left hover:bg-sky-50/50 dark:hover:bg-white/5 rounded-xl px-2 transition-colors">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-black text-slate-900 dark:text-slate-100">{row.name} <span className="ml-2 font-medium text-slate-500 dark:text-slate-400">{row.phone}</span></span><Badge row={row}/></div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2 break-words">{row.message||'Service inquiry received'}</p>
          <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400"><span>{row.reason||'Saved; waiting for screening'}{row.restored_at?' · Restored by team':''}</span><span>{new Date(row.created_at).toLocaleString('en-US',{timeZone:'America/Los_Angeles'})} PT · {row.form_type}</span></div>
        </button>)}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/70 dark:border-white/10 pt-3 text-[11px] text-slate-500"><span>{feed?.total||0} submissions · updates every 5s</span><div className="flex items-center gap-2"><button className={secondary} disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>{page}</span><button className={secondary} disabled={!feed||page*20>=feed.total} onClick={()=>setPage(p=>p+1)}>Next</button></div></div>
    </div>
    <CrmModal isOpen={Boolean(selected)} onClose={()=>setSelected(null)} title="Submission details" subtitle="Saved inquiry and private AI decision" icon={<ShieldCheck size={18}/>} maxWidth="2xl" footer={<div className="flex flex-wrap justify-end gap-2"><button type="button" className={secondary} onClick={()=>setSelected(null)}>Close</button>{detail?.lead_id&&<Link className={secondary} to={'/leads?leadId='+detail.lead_id}>Open lead #{detail.lead_id}</Link>}{detail?.state==='review'&&canReview&&<button type="button" onClick={()=>void act('spam')} disabled={acting!==''} className="rounded-xl px-4 py-2 border border-rose-200 bg-rose-50 text-xs font-bold text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200 disabled:opacity-50">{acting==='spam'?'Marking spam…':'Mark as spam'}</button>}{(detail?.state==='review'||detail?.state==='spam')&&canReview&&<button type="button" onClick={()=>void act('approve')} disabled={acting!==''} className="rounded-xl px-4 py-2 bg-gradient-to-r from-sky-600 to-cyan-500 text-xs font-bold text-white disabled:opacity-50">{acting==='approve'?(detail.state==='spam'?'Restoring…':'Approving…'):(detail.state==='spam'?'Restore to Leads':'Approve to Pipeline')}</button>}</div>}>
      {detailError&&<p role="alert" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">{detailError}</p>}
      {!detail&&!detailError?<p className="text-xs text-slate-500">Loading submission…</p>:detail&&<div className="space-y-4">
        <div className={`${panel} p-3`}><Badge row={detail}/><p className="mt-2 text-xs text-slate-700 dark:text-slate-200">{detail.reason||'Screening is pending.'}</p><p className="mt-1 text-[10px] text-slate-500">{detail.model||'Haiku 5.5'}{detail.restored_at?' · Restored by the team':''}</p></div>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">{[['Name',detail.payload.fullName],['Phone',detail.payload.phone],['Email',detail.payload.email],['Service',detail.payload.serviceType],['Address',detail.payload.address],['City / ZIP',[detail.payload.city,detail.payload.zip||detail.payload.zipCode].filter(Boolean).join(' ')]].map(([name,value])=><div key={String(name)}><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{String(name)}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-slate-800 dark:text-slate-100">{String(value||'Not provided')}</dd></div>)}</dl>
        <div><h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">Full inquiry</h3><p className="mt-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">{String(detail.payload.message||detail.payload.notes||'No additional message')}</p></div>
        <div><h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">Source & attribution</h3><p className="mt-1 text-xs break-all text-slate-500 dark:text-slate-400">{detail.context.referer||'Website'}</p>{Boolean(detail.payload.attribution)&&<pre className="mt-2 whitespace-pre-wrap break-all rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3 text-[10px] text-slate-600 dark:text-slate-300">{JSON.stringify(detail.payload.attribution,null,2)}</pre>}</div>
      </div>}
    </CrmModal>
  </section>;
}
