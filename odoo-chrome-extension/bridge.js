const STORE_URL="https://theoisdevss.github.io/store-system/";
chrome.runtime.onMessage.addListener((msg,sender,sendResponse)=>{
 if(!msg||msg.type!=="STORE_GET_APPROVED_ORDERS")return;
 (async()=>{
  const tabs=await chrome.tabs.query({url:STORE_URL+"*"});
  if(!tabs.length)throw new Error("افتح منظومة Store System وسجّل الدخول أولاً.");
  const tab=tabs.find(t=>t.active)||tabs[0];
  const result=await chrome.tabs.sendMessage(tab.id,{type:"STORE_READ_APPROVED"});
  sendResponse(result);
 })().catch(e=>sendResponse({ok:false,error:e.message||String(e)}));
 return true;
});
