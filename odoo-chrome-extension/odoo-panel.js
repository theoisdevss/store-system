(() => {
  if (window.__storeOdooPanel) return;
  window.__storeOdooPanel = true;
  const root = document.createElement("aside");
  root.id = "store-odoo-panel";
  root.innerHTML = `
    <header><b>Store System ↔ Odoo 15</b><button id="so-close" type="button">×</button></header>
    <main>
      <p>فحص أنواع الصرف والمنتجات عبر جلسة Odoo المفتوحة. لا يتم إنشاء أو تصديق أي حركة.</p>
      <button id="so-types">اكتشاف أنواع الصرف</button>
      <button id="so-products">فحص المنتجات</button>
      <textarea id="so-json" placeholder="الصق بيانات طلب الصرف JSON هنا بعد تصديرها من المنظومة"></textarea>
      <button id="so-validate">فحص بيانات الطلب</button>
      <pre id="so-output">جاهز.</pre>
    </main>`;
  document.documentElement.appendChild(root);
  const $ = s => root.querySelector(s);
  $("#so-close").onclick = () => root.remove();
  async function rpc(model, method, args, kwargs) {
    const response = await fetch("/web/dataset/call_kw/" + model + "/" + method, {
      method: "POST", credentials: "same-origin",
      headers: {"Content-Type":"application/json","Accept":"application/json"},
      body: JSON.stringify({jsonrpc:"2.0",method:"call",params:{model,method,args,kwargs},id:Date.now()})
    });
    if (!response.ok) throw new Error("Odoo HTTP " + response.status);
    const payload = await response.json();
    if (payload.error) throw new Error(payload.error.data?.message || payload.error.message || "Odoo RPC error");
    return payload.result;
  }
  async function run(button, fn) {
    const b=$(button), out=$("#so-output"); b.disabled=true; out.textContent="جارٍ الفحص…";
    try { out.textContent=await fn(); } catch(e) { out.textContent="فشل الفحص: "+e.message; }
    finally { b.disabled=false; }
  }
  $("#so-types").onclick=()=>run("#so-types",async()=>{
    const rows=await rpc("stock.picking.type","search_read",[],{fields:["id","name","code","default_location_src_id","default_location_dest_id","company_id"],limit:200});
    return "أنواع العمليات ("+rows.length+")\n"+rows.map(x=>[
      "#"+x.id+" "+x.name+" ["+x.code+"]",
      "المصدر: "+rel(x.default_location_src_id),
      "الوجهة: "+rel(x.default_location_dest_id),
      "الشركة: "+rel(x.company_id)
    ].join("\n")).join("\n\n");
  });
  $("#so-products").onclick=()=>run("#so-products",async()=>{
    const rows=await rpc("product.product","search_read",[],{domain:[["active","=",true]],fields:["id","name","default_code","barcode","uom_id"],limit:2000,order:"name asc"});
    return "المنتجات النشطة ("+rows.length+")\n"+rows.slice(0,250).map(x=>"#"+x.id+" "+x.name+" | SKU: "+(x.default_code||"-")+" | وحدة: "+rel(x.uom_id)).join("\n")+(rows.length>250?"\n... تم اختصار العرض لأول 250 منتج":"");
  });
  $("#so-validate").onclick=()=>run("#so-validate",async()=>{
    const data=JSON.parse($("#so-json").value);
    if(!data || !Array.isArray(data.lines) || !data.lines.length) throw new Error("الطلب يجب أن يحتوي على lines");
    if(!data.department || !data.orderNo) throw new Error("بيانات القسم ورقم الطلب مطلوبة");
    return "البيانات سليمة مبدئيًا\nرقم الطلب: "+data.orderNo+"\nالقسم: "+data.department+"\nعدد الأصناف: "+data.lines.length+"\n\nلم يتم إنشاء أي حركة.";
  });
  function rel(v){return Array.isArray(v)?v[1]||"":""}
})();