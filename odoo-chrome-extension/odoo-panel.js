(() => {
  if (window.__storeOdooPanel) return;
  window.__storeOdooPanel = true;
  const TYPES = {
    "المطعم": {id:245, label:"مصروفات المطعم"},
    "restaurant": {id:245, label:"مصروفات المطعم"},
    "الإيواء": {id:246, label:"الإيواء"},
    "الايواء": {id:246, label:"الإيواء"},
    "accommodation": {id:246, label:"الإيواء"},
    "المغسلة": {id:246, label:"المغسلة — حركة مستقلة"},
    "laundry": {id:246, label:"المغسلة — حركة مستقلة"},
    "كافي العاملين": {id:247, label:"كافتريا العاملين"},
    "كافتيريا العاملين": {id:247, label:"كافتريا العاملين"},
    "staff cafe": {id:247, label:"كافتريا العاملين"},
    "canteen": {id:247, label:"كافتريا العاملين"},
    "البار": {id:248, label:"البار العادي"},
    "البار العادي": {id:248, label:"البار العادي"},
    "regular bar": {id:248, label:"البار العادي"}
  };
  const root = document.createElement("aside");
  root.id = "store-odoo-panel";
  root.innerHTML = `
    <header><b>Store System ↔ Odoo 15</b><button id="so-close" type="button">×</button></header>
    <main>
      <p>ربط EBREAZE. إنشاء مسودة داخلية فقط؛ لا يوجد اعتماد أو خصم مخزون تلقائي.</p>
      <button id="so-types">فحص أنواع العمليات</button>
      <button id="so-products">فحص المنتجات</button>
      <label for="so-json">بيانات طلب معتمد بصيغة JSON</label>
      <textarea id="so-json" placeholder='{"approved":true,"orderNo":"REQ-1001","department":"المطعم","lines":[{"odooProductId":123,"quantity":2}]} '></textarea>
      <button id="so-validate">فحص الطلب ومطابقة الأصناف</button>
      <button id="so-create" disabled>إنشاء مسودة في Odoo</button>
      <pre id="so-output">جاهز. لا توجد أي حركة تم إنشاؤها.</pre>
    </main>`;
  document.documentElement.appendChild(root);
  const $ = s => root.querySelector(s);
  let validated = null;
  $("#so-close").onclick = () => root.remove();
  async function rpc(model, method, args, kwargs) {
    const response = await fetch("/web/dataset/call_kw/" + model + "/" + method, {
      method:"POST", credentials:"same-origin",
      headers:{"Content-Type":"application/json","Accept":"application/json"},
      body:JSON.stringify({jsonrpc:"2.0",method:"call",params:{model,method,args,kwargs},id:Date.now()})
    });
    if (!response.ok) throw new Error("Odoo HTTP " + response.status);
    const payload = await response.json();
    if (payload.error) throw new Error(payload.error.data?.message || payload.error.message || "Odoo RPC error");
    return payload.result;
  }
  function rel(v){return Array.isArray(v) ? v[1] || "" : "";}
  function invalidate(){validated=null;$("#so-create").disabled=true;}
  $("#so-json").addEventListener("input",invalidate);
  async function run(button, fn) {
    const b=$(button), out=$("#so-output"); b.disabled=true; out.textContent="جارٍ التنفيذ…";
    try { out.textContent=await fn(); } catch(e) { out.textContent="تعذّر التنفيذ: "+e.message; }
    finally { b.disabled = button === "#so-create" ? !validated : false; }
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
    return "المنتجات النشطة ("+rows.length+")\n"+rows.slice(0,250).map(x=>"#"+x.id+" "+x.name+" | SKU: "+(x.default_code||"-")+" | وحدة: "+rel(x.uom_id)).join("\n")+(rows.length>250?"\n... عرض أول 250 منتجًا فقط":"");
  });
  $("#so-validate").onclick=()=>run("#so-validate",async()=>{
    invalidate();
    const data=JSON.parse($("#so-json").value);
    if(!data || data.approved !== true) throw new Error("لا يمكن المتابعة إلا لطلب حالته approved: true.");
    if(!data.orderNo || !Array.isArray(data.lines) || !data.lines.length) throw new Error("رقم الطلب وقائمة الأصناف مطلوبان.");
    const key=String(data.department||"").trim().toLowerCase();
    const type=TYPES[key] || TYPES[String(data.department||"").trim()];
    if(!type) throw new Error("القسم خارج نطاق الربط المعتمد. المسموح: المطعم، الإيواء، المغسلة، كافي العاملين، البار العادي.");
    const ids=[...new Set(data.lines.map(x=>Number(x.odooProductId)))];
    if(ids.length!==data.lines.length || ids.some(x=>!Number.isSafeInteger(x)||x<=0)) throw new Error("كل صنف يحتاج odooProductId صحيحًا وفريدًا. لا تتم مطابقة الأسماء تلقائيًا.");
    if(data.lines.some(x=>!Number.isFinite(Number(x.quantity))||Number(x.quantity)<=0)) throw new Error("كل كمية يجب أن تكون رقمًا أكبر من صفر.");
    const products=await rpc("product.product","read",[ids],{fields:["id","name","active","uom_id"]});
    const byId=new Map(products.map(p=>[p.id,p]));
    if(products.length!==ids.length || products.some(p=>!p.active)) throw new Error("يوجد صنف غير موجود أو غير نشط في Odoo.");
    const lines=data.lines.map(line=>{
      const p=byId.get(Number(line.odooProductId));
      if(!p) throw new Error("لم يتم العثور على صنف Odoo رقم "+line.odooProductId);
      const unitName=rel(p.uom_id);
      if(line.unit && String(line.unit).trim().toLowerCase()!==unitName.trim().toLowerCase())
        throw new Error("وحدة الطلب لا تطابق وحدة Odoo للصنف "+p.name+" ("+unitName+"). يلزم ضبط تحويل الوحدات قبل الإنشاء.");
      return {product_id:p.id,name:p.name,product_uom:Number(p.uom_id[0]),product_uom_qty:Number(line.quantity),unit:unitName};
    });
    const origin="STORE-EBR-"+String(data.orderNo).trim()+"-"+type.id+"-"+key.replace(/[^a-z0-9\u0600-\u06ff]/g,"");
    validated={data,type,lines,origin};
    $("#so-create").disabled=false;
    return "الطلب جاهز للمسودة فقط.\nرقم الطلب: "+data.orderNo+"\nالقسم: "+data.department+"\nنوع العملية: #"+type.id+" — "+type.label+"\nعدد الأصناف: "+lines.length+"\n\nلم يتم إنشاء حركة بعد. اضغط زر إنشاء المسودة للمتابعة.";
  });
  $("#so-create").onclick=()=>run("#so-create",async()=>{
    if(!validated) throw new Error("افحص الطلب أولًا.");
    const {data,type,lines,origin}=validated;
    const pickingTypes=await rpc("stock.picking.type","read",[[type.id]],{fields:["id","name","code","default_location_src_id","default_location_dest_id"]});
    const pt=pickingTypes[0];
    if(!pt || pt.code!=="internal" || !pt.default_location_src_id?.[0] || !pt.default_location_dest_id?.[0])
      throw new Error("نوع العملية غير متاح أو ليس Internal أو لا يحتوي مواقع مصدر ووجهة.");
    const existing=await rpc("stock.picking","search_read",[[["origin","=",origin]]],{fields:["id","name","state","picking_type_id"],limit:5});
    if(existing.length) return "تم منع التكرار: توجد حركة بنفس المرجع بالفعل.\n"+existing.map(x=>x.name+" (#"+x.id+") — "+x.state).join("\n");
    const moveCommands=lines.map(line=>[0,0,{
      name:line.name,product_id:line.product_id,product_uom:line.product_uom,
      product_uom_qty:line.product_uom_qty,
      location_id:pt.default_location_src_id[0],
      location_dest_id:pt.default_location_dest_id[0]
    }]);
    const vals={
      picking_type_id:type.id,
      location_id:pt.default_location_src_id[0],
      location_dest_id:pt.default_location_dest_id[0],
      origin:origin,
      move_ids_without_package:moveCommands
    };
    const pickingId=await rpc("stock.picking","create",[vals],{});
    const created=await rpc("stock.picking","read",[[pickingId]],{fields:["id","name","state","origin","picking_type_id"]});
    const p=created[0];
    if(!p || p.state!=="draft") throw new Error("تم الإنشاء لكن حالة الحركة ليست Draft؛ أوقف الاستخدام وراجع الحركة يدويًا: "+pickingId);
    invalidate();
    return "تم إنشاء مسودة بنجاح.\n"+p.name+" (#"+p.id+")\nالحالة: "+p.state+"\nالمرجع: "+p.origin+"\n\nلم يتم Validate ولم يتم خصم المخزون. راجعها في Odoo قبل اعتماد أمين المخزن.";
  });
})();