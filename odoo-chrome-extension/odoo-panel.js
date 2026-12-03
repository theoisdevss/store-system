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
      <button id="so-fetch">جلب الطلبات المعتمدة من Store System</button>
      <select id="so-order"><option value="">اختر طلبًا معتمدًا</option></select>
      <select id="so-dept"><option value="">اختر قسم الصرف الصحيح</option><option value="المطعم">المطعم</option><option value="الإيواء">الإيواء / الهاوس كيبينغ</option><option value="المغسلة">المغسلة — حركة مستقلة</option><option value="كافي العاملين">كافي العاملين</option><option value="البار العادي">البار العادي</option></select>
      <div id="so-maplist"></div>
      <button id="so-prepare">مطابقة وتجهيز الطلب المحدد</button>
      <label for="so-json">بيانات الطلب بعد المطابقة (للمراجعة)</label>
      <textarea id="so-json" placeholder='{"approved":true,"orderNo":"REQ-1001","department":"المطعم","lines":[{"odooProductId":123,"quantity":2}]} '></textarea>
      <button id="so-validate">فحص الطلب ومطابقة الأصناف</button>
      <button id="so-create" disabled>إنشاء مسودة في Odoo</button>
      <pre id="so-output">جاهز. لا توجد أي حركة تم إنشاؤها.</pre>
    </main>`;
  document.documentElement.appendChild(root);
  const $ = s => root.querySelector(s);
  let validated = null;
  let storeOrders = [], storeItems = [], odooProducts = [];
  let productDatalistReady = false;
  $("#so-close").onclick = () => root.remove();
  $("#so-fetch").onclick = () => run("#so-fetch", async()=>{
    if(!chrome.runtime || !chrome.runtime.sendMessage) throw new Error("تعذّر الاتصال بإضافة Chrome. أعد تحميل الإضافة.");
    const result = await chrome.runtime.sendMessage({type:"STORE_GET_APPROVED_ORDERS"});
    if(!result || !result.ok) throw new Error(result && result.error || "لم تصل بيانات الطلبات.");
    storeItems = result.items || [];
    const grouped = new Map();
    for(const row of (result.orders || [])){
      if(row.hotel!=="EBR" || row.kind!=="request" || row.approved!==true) continue;
      const f=String(row.code||"").split("|");
      if(f[0]!=="EBR1" || f.length<8) continue;
      for(const extra of String(f[8]||"").split(";").filter(Boolean)){
        const parts=extra.split("~"),extraId=Number(parts[0]);
        if(Number.isSafeInteger(extraId)&&extraId>0&&!storeItems.some(x=>Number(x.id)===extraId))
          storeItems.push({id:extraId,ar:parts[1]||("صنف "+extraId),en:parts[2]||"",sku:null,barcode:null});
      }
      const key=[row.hotel,f[1],f[2],f[3]].join("|");
      if(!grouped.has(key)) grouped.set(key,{key,deptCode:f[1],no:f[2],date:f[3],label:f[7]||f[1],parts:Number((f[4]||"1/1").split("/")[1])||1,seen:new Set(),lines:new Map(),approved:true});
      const g=grouped.get(key),part=Number((f[4]||"1/1").split("/")[0])||1;
      g.seen.add(part);
      for(const entry of String(f[6]||"").split(",").filter(Boolean)){
        const a=entry.split(":"); const id=Number(a[0]),qty=Number(a[1]),unit=a[2]||"قطعة";
        if(!Number.isSafeInteger(id)||id<=0||!Number.isFinite(qty)||qty<=0) continue;
        const prior=g.lines.get(id); if(prior && prior.unit!==unit) throw new Error("وحدة الصنف تغيرت داخل الطلب "+g.no);
        g.lines.set(id,{storeItemId:id,quantity:(prior?prior.quantity:0)+qty,unit});
      }
    }
    storeOrders=[...grouped.values()].filter(g=>g.lines.size && Array.from({length:g.parts},(_,i)=>g.seen.has(i+1)).every(Boolean));
    const sel=$("#so-order");
    sel.replaceChildren(new Option("اختر طلبًا معتمدًا",""));
    storeOrders.forEach((o,i)=>{const option=new Option(String(o.no)+" — "+String(o.label)+" — "+String(o.date),String(i));sel.add(option);});
    if(!storeOrders.length) return "لم أجد طلبات معتمدة مكتملة الأجزاء لفندق EBREAZE. الطلبات غير المكتملة أو غير المعتمدة مستبعدة.";
    return "تم جلب "+storeOrders.length+" طلبًا معتمدًا مكتملًا. اختر طلبًا ثم راجع القسم ومطابقة الأصناف.";
  });
  $("#so-order").onchange=()=>{invalidate();$("#so-maplist").innerHTML="";};
  $("#so-prepare").onclick=()=>run("#so-prepare",async()=>{
    invalidate();
    const idx=Number($("#so-order").value);
    if(!$("#so-order").value || !storeOrders[idx]) throw new Error("اختر طلبًا معتمدًا أولاً.");
    const order=storeOrders[idx], dept=$("#so-dept").value;
    if(!dept) throw new Error("اختر قسم الصرف الصحيح يدويًا قبل المطابقة.");
    if(!odooProducts.length) odooProducts=await rpc("product.product","search_read",[],{domain:[["active","=",true]],fields:["id","name","default_code","barcode","uom_id"],limit:2000,order:"name asc"});\n    odooProducts=odooProducts.filter(p=>!isDefaultProduct(p));
    const byStore=new Map(storeItems.map(x=>[Number(x.id),x]));
    const savedResult=await chrome.storage.local.get("storeOdooProductMap");
    const savedMap=savedResult.storeOdooProductMap||{};
    const mapped=[];
    const rows=order.lines;
    const html=[];
    for(const line of rows.values()){
      const item=byStore.get(line.storeItemId);
      if(!item) throw new Error("الصنف الداخلي "+line.storeItemId+" غير موجود في كتالوج المنظومة.");
      const exactMatch=autoMatch(item,odooProducts);
      let chosen=odooProducts.find(p=>p.id===Number(savedMap[line.storeItemId])) || exactMatch;
      const options=odooProducts.map(p=>'<option value="'+p.id+' | '+String(p.name||"").replace(/[&<>"]/g," ")+' | '+String(p.default_code||"")+'"></option>').join("");
      html.push('<label style="display:block;margin:6px 0;font-size:12px">'+String([item.ar,item.en].filter(Boolean).join(" / ")||("صنف "+item.id)).replace(/[&<>"]/g," ")+' — '+line.quantity+' '+line.unit+'<input class="so-product-map" data-item="'+line.storeItemId+'" list="so-products-list" value="'+(chosen?chosen.id+" | "+chosen.name+" | "+(chosen.default_code||""):"")+'" placeholder="ابحث باسم منتج Odoo أو أدخل رقمه" style="width:100%;direction:ltr"></label>');
      mapped.push({line,item,chosen});
    }
    $("#so-maplist").innerHTML='<datalist id="so-products-list">'+odooProducts.map(p=>'<option value="'+p.id+' | '+String(p.name||"").replace(/[&<>"]/g," ")+' | '+String(p.default_code||"")+'"></option>').join("")+'</datalist>'+html.join("");
    const payloadLines=[];
    const nextMap={...savedMap};
    const autoCount=mapped.filter(x=>x.chosen && !savedMap[x.line.storeItemId]).length;
    const savedCount=mapped.filter(x=>x.chosen && savedMap[x.line.storeItemId]).length;
    const missingCount=mapped.filter(x=>!x.chosen).length;
    for(const el of root.querySelectorAll(".so-product-map")){
      const id=Number(String(el.value).split("|")[0].trim());
      const p=odooProducts.find(x=>x.id===id);
      const item=byStore.get(Number(el.dataset.item));
      const line=rows.get(Number(el.dataset.item));
      if(!p) throw new Error("اختر منتج Odoo صحيحًا لكل صنف قبل المتابعة: "+(item.ar||item.id));
      const unit=rel(p.uom_id);
      if(unit.trim().toLowerCase()!==String(line.unit).trim().toLowerCase()) throw new Error("وحدة غير متطابقة للصنف "+item.ar+": طلب المنظومة ("+line.unit+") ووحدة Odoo ("+unit+"). لن يتم تحويل أو تخمين الوحدات.");
      payloadLines.push({odooProductId:p.id,quantity:line.quantity,unit});
      nextMap[line.storeItemId]=p.id;
    }
    await chrome.storage.local.set({storeOdooProductMap:nextMap});
    const data={approved:true,orderNo:order.no,department:dept,lines:payloadLines};
    $("#so-json").value=JSON.stringify(data,null,2);
    $("#so-validate").click();
    return "تم تجهيز بيانات الطلب للمراجعة.\\nمطابقة محفوظة: "+savedCount+"\\nمطابقة تلقائية بالاسم أو الكود: "+autoCount+"\\nتحتاج اختيارًا منك: "+missingCount+"\\nراجع الوحدات والكميات قبل إنشاء أي مسودة.";
  });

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
  function isDefaultProduct(product){\n    const text=[product?.name,product?.default_code].filter(Boolean).join(" ").toLowerCase();\n    return /(^|[^a-z0-9])default([^a-z0-9]|$)/i.test(text);\n  }\n  function normalizeName(value){
    return String(value||"").toLowerCase().normalize("NFKD")
      .replace(/[\u064B-\u065F\u0670]/g,"").replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").replace(/ـ/g,"")
      .replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
  }
  function autoMatch(item,products){
    const codes=[item.code,item.sku,item.barcode].filter(Boolean).map(x=>String(x).trim().toLowerCase());
    if(codes.length){
      const byCode=products.filter(p=>codes.includes(String(p.default_code||"").trim().toLowerCase())||codes.includes(String(p.barcode||"").trim().toLowerCase()));
      if(byCode.length===1)return byCode[0];
    }
    const names=[item.ar,item.en].map(normalizeName).filter(Boolean);
    const byName=products.filter(p=>names.includes(normalizeName(p.name)));
    return byName.length===1?byName[0]:null;
  }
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
    const raw=$("#so-json").value.trim();
    if(!raw) throw new Error("جلب طلبًا معتمدًا أو أدخل بيانات JSON أولًا.");
    let data; try{data=JSON.parse(raw)}catch(_){throw new Error("صيغة JSON غير صحيحة. راجع الأقواس والفواصل أو استخدم جلب الطلبات المعتمدة.");}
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