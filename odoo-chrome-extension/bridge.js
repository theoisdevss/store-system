const STORE_URL="https://theoisdevss.github.io/store-system/";
chrome.runtime.onMessage.addListener((msg,sender,sendResponse)=>{
 if(!msg||msg.type!=="STORE_GET_APPROVED_ORDERS")return;
 (async()=>{
  const tabs=await chrome.tabs.query({url:STORE_URL+"*"});
  if(!tabs.length)throw new Error("لم أجد تبويب Store System. افتح لوحة التحكم وسجّل الدخول أولاً.");
  const errors=[];
  for(const tab of tabs){
   try{
    // Read the website session in the page's MAIN world; isolated extension worlds
    // do not reliably expose the page's sessionStorage.
    const injected=await chrome.scripting.executeScript({
     target:{tabId:tab.id},world:"MAIN",
     func:()=>{try{return JSON.parse(sessionStorage.getItem("s")||"null")}catch(_){return null}}
    });
    const session=injected&&injected[0]?injected[0].result:null;
    if(!session||!session.a){errors.push("جلسة الدخول غير موجودة في هذا التبويب. افتح dashboard.html وسجّل الدخول فيه.");continue;}
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:["store-bridge.js"]});
    const result=await chrome.tabs.sendMessage(tab.id,{type:"STORE_READ_APPROVED",session});
    if(result&&result.sessionUpdate){
     await chrome.scripting.executeScript({
      target:{tabId:tab.id},world:"MAIN",args:[result.sessionUpdate],
      func:(s)=>{sessionStorage.setItem("s",JSON.stringify(s))}
     });
    }
    if(result&&result.ok){sendResponse(result);return;}
    if(result&&result.error)errors.push(result.error);
   }catch(e){errors.push(e.message||String(e));}
  }
  throw new Error(errors[0]||"تعذّر تشغيل جسر Store System. أعد تحميل صفحة المنظومة بعد تسجيل الدخول.");
 })().catch(e=>sendResponse({ok:false,error:e.message||String(e)}));
 return true;
});
