(()=>{
 if(window.__storeOdooBridgeInstalled)return;window.__storeOdooBridgeInstalled=true;
 const SB="https://xthhojjcblknukwgksxw.supabase.co";
 const KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."+"eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aG9qampjYmxrbnVrd2drc3h3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ1MzA3NTEsImV4cCI6MjEwMDEwNjc1MX0."+"CDE76L1A6szBp9kYlZD3O1FtBl4CFuAseaRlEjk_Z98";
 async function rows(path,token){
  const r=await fetch(SB+"/rest/v1/"+path,{headers:{apikey:KEY,Authorization:"Bearer "+token,Accept:"application/json"}});
  const t=await r.text();if(!r.ok)throw new Error("Supabase HTTP "+r.status+": "+t.slice(0,240));
  if(!t)return [];try{return JSON.parse(t)}catch(_){throw new Error("استجابة Supabase ليست JSON صالحاً")};
 }
 chrome.runtime.onMessage.addListener((msg,sender,sendResponse)=>{
  if(!msg||msg.type!=="STORE_READ_APPROVED")return;
  (async()=>{
   const s=msg.session;
   if(!s||!s.a)throw new Error("لم أستطع قراءة جلسة لوحة التحكم من التبويب. افتح dashboard.html وسجّل الدخول.");
   const q="orders?select=hotel,kind,code,dept,no,approved,created_at,device&hotel=eq.EBR&kind=eq.request&approved=eq.true&order=created_at.desc&limit=3000";
   let orders,sessionUpdate=null;
   try{orders=await rows(q,s.a)}catch(first){
    if(!s.r)throw first;
    const rr=await fetch(SB+"/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:{apikey:KEY,"Content-Type":"application/json"},body:JSON.stringify({refresh_token:s.r})});
    const raw=await rr.text();if(!rr.ok)throw first;
    const fresh=JSON.parse(raw);const renewed={a:fresh.access_token,r:fresh.refresh_token};sessionUpdate=renewed;orders=await rows(q,renewed.a);
   }
   const active=sessionUpdate||s;
   const items=await rows("items?select=id,ar,en,sku,barcode&order=id.asc&limit=2000",active.a);
   sendResponse({ok:true,orders,items,hotel:"EBR",sessionUpdate});
  })().catch(e=>sendResponse({ok:false,error:e.message||String(e)}));
  return true;
 });
})();
