const assert=require('node:assert/strict');
const ExcelJS=require('exceljs');
const {generateBatchWorkbooks,generateReceiptWorkbook,generateReceiptAdjustmentWorkbook}=require('./batch-workbooks');
(async()=>{
 const base=(key,dept,no,code)=>({key,hotel:'EBR',rev:1,dept,code,no,ds:'261123'});
 const ctx={hotels:[{code:'EBR',name:'Hotel Test'}],items:[{id:1,ar:'أرز',en:'Rice'},{id:2,ar:'حليب',en:'Milk'}],
  prices:[{id:11,name:'Rice',unit:'كيلو',cost:4,category:'منتجات جافة',archived:false}],
  links:[{item_id:1,price_id:11,method:'manual'}]};
 const rows=[
  base('a','Restaurant','R-1','EBR1F|R|R-1|261123|1|hash|1:5:3:كيلو|Restaurant||'),
  base('b','Restaurant','R-2','EBR1F|R|R-2|261123|1|hash|1:2:2:كيلو|Restaurant||'),
  base('c','Housekeeping','H-1','EBR1F|H|H-1|261123|1|hash|2:1:1:قطعة|Housekeeping||'),
  base('d','Restaurant','R-3','EBR1F|R|R-3|261123|1|hash|1:4:4:كيلو|Restaurant||')
 ];
 const out=await generateBatchWorkbooks(rows,ctx);
 assert.equal(out.orders,4);
 assert.deepEqual(new Set(out.departments),new Set(['Restaurant','Housekeeping']));
 const issue=new ExcelJS.Workbook();await issue.xlsx.load(out.issue);
 assert.equal(issue.worksheets.length,2);
 const restaurant=issue.worksheets.find(s=>s.name==='Restaurant');
 assert.ok(restaurant);
 assert.equal(restaurant.getCell('D5').value,'R-1');
 assert.equal(restaurant.getCell('D6').value,'R-2');
 const cost=new ExcelJS.Workbook();await cost.xlsx.load(out.cost);
 assert.equal(cost.worksheets.length,2);
 assert.equal(cost.getWorksheet('Restaurant').getCell('I8').value,36);
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII=';
 const receipts=new Map([
  ['R-1',{recipient_name:'Chef One',confirmed_at:'2026-11-28T10:30:00Z',items:[{id:1,requested:5,issued:3,received:2,unit:'كيلو'},{id:null,is_added:true,name_ar:'ماء إضافي',name_en:'Extra Water',requested:0,issued:0,received:4,unit:'حزمة'}],signature_png:'data:image/png;base64,'+png}],
  ['R-2',{recipient_name:'Chef Two',confirmed_at:'2026-11-28T10:35:00Z',items:[{id:1,requested:2,issued:2,received:2,unit:'كيلو'}],signature_png:'data:image/png;base64,'+png}],
  ['H-1',{recipient_name:'Housekeeper',confirmed_at:'2026-11-28T10:40:00Z',items:[{id:2,requested:1,issued:1,received:1,unit:'قطعة'}],signature_png:'data:image/png;base64,'+png}],
  ['R-3',{approval_type:'owner_override',approver_name:'THEO',approved_at:'2026-11-28T10:45:00Z',items:[{id:1,name_ar:'أرز',name_en:'Rice',requested:4,issued:4,received:3,unit:'كيلو'}],note:'short delivery'}]
 ]);
 const receiptBuf=await generateReceiptWorkbook(rows,ctx,receipts);
 const receiptWb=new ExcelJS.Workbook();await receiptWb.xlsx.load(receiptBuf);
 assert.equal(receiptWb.worksheets.length,2);
 assert.equal(receiptWb.getWorksheet('Restaurant').getCell('F6').value,2);\n assert.equal(receiptWb.getWorksheet('Restaurant').getCell('B7').value,'ماء إضافي');\n assert.equal(receiptWb.getWorksheet('Restaurant').getCell('F7').value,4);
 assert.equal(receiptWb.getWorksheet('Restaurant').getImages().length,2,'one signature image per order');
 assert.equal(receiptWb.getWorksheet('Housekeeping').getCell('C6').value,'Milk');
 assert.equal(receiptWb.getWorksheet('Restaurant').getCell('F28').value,3);
 assert.ok(receiptWb.getWorksheet('Restaurant').getCell('C29').value.includes('THEO'));
 assert.equal(receiptWb.getWorksheet('Restaurant').getImages().length,2,'owner approval must not create a fake signature image');
 const auditBuf=await generateReceiptAdjustmentWorkbook(rows,[{order_no:'R-1',department:'Restaurant',recipient_name:'Chef One',action:'quantity_changed',item_id:1,item_name_ar:'أرز',item_name_en:'Rice',previous_quantity:3,new_quantity:2,unit:'كيلو',created_at:'2026-11-28T10:30:00Z'},{order_no:'R-1',department:'Restaurant',recipient_name:'Chef One',action:'item_added',item_name_ar:'ماء إضافي',item_name_en:'Extra Water',previous_quantity:0,new_quantity:4,unit:'حزمة',created_at:'2026-11-28T10:31:00Z'}]);\n const auditWb=new ExcelJS.Workbook();await auditWb.xlsx.load(auditBuf);\n assert.equal(auditWb.getWorksheet('Receipt Changes').getCell('A5').value,'R-1');\n assert.equal(auditWb.getWorksheet('Receipt Changes').getCell('D6').value,'صنف جديد مضاف / Added item');\n console.log('Batch workbook tests passed: departmental workbooks, signed receipts, added items and separate receipt adjustment audit.');
})().catch(e=>{console.error(e);process.exit(1);});
