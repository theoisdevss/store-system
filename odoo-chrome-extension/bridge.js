const STORE_URL="https://theoisdevss.github.io/store-system/";
chrome.runtime.onMessage.addListener((msg,sender,sendResponse)=>{
 if(!msg||msg.type!=="STORE_GET_APPROVED_ORDERS")return;
 (async()=>{
  const tabs=await chrome.tabs.query({url:STORE_URL+"*"});
  if(!tabs.length)throw new Error("افتح منظومة Store System وسجّل الدخول أولاً.");
  const errors=[];
  // Try every Store System tab: the authenticated session is tab-scoped.
  for(const tab of tabs){
   try{
    const result=await chrome.tabs.sendMessage(tab.id,{type:"STORE_READ_APPROVED"});
    if(result&&result.ok){sendResponse(result);return;}
    if(result&&result.error)errors.push(result.error);
   }catch(e){errors.push(e.message||String(e));}
  }
  throw new Error(errors.find(x=>x.includes("سجّل الدخول"))||errors[0]||"لم أجد تبويب Store System مفتوحًا بجلسة دخول صالحة. افتح لوحة التحكم وسجّل الدخول ثم أعد المحاولة.");
 })().catch(e=>sendResponse({ok:false,error:e.message||String(e)}));
 return true;
});
