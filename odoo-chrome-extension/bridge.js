const STORE_URL="https://theoisdevss.github.io/store-system/";
chrome.runtime.onMessage.addListener((msg,sender,sendResponse)=>{
 if(!msg||msg.type!=="STORE_GET_APPROVED_ORDERS")return;
 (async()=>{
  const tabs=await chrome.tabs.query({url:STORE_URL+"*"});
  if(!tabs.length)throw new Error("لم أجد تبويب Store System. افتح لوحة التحكم وسجّل الدخول أولاً.");
  const errors=[];
  for(const tab of tabs){
   try{
    // Explicitly inject the receiver. This also repairs tabs opened before the extension was reloaded.
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:["store-bridge.js"]});
    const result=await chrome.tabs.sendMessage(tab.id,{type:"STORE_READ_APPROVED"});
    if(result&&result.ok){sendResponse(result);return;}
    if(result&&result.error)errors.push(result.error);
   }catch(e){errors.push(e.message||String(e));}
  }
  throw new Error(errors.find(x=>x.includes("سجّل الدخول"))||errors[0]||"تعذّر تشغيل جسر Store System. أعد تحميل صفحة المنظومة بعد تسجيل الدخول.");
 })().catch(e=>sendResponse({ok:false,error:e.message||String(e)}));
 return true;
});
