'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { localParts, atOrAfter, signedOnly, shouldRunAutomatic } = require('./automation');

const before = new Date('2026-11-28T13:59:00.000Z'); // 15:59 Libya
const atTime = new Date('2026-11-28T14:00:00.000Z'); // 16:00 Libya
const after = new Date('2026-11-28T14:05:00.000Z'); // 16:05 Libya
assert.equal(localParts(before, 'Africa/Tripoli').hour, '15');
assert.equal(shouldRunAutomatic({enabled:true,now:before,time:'16:00'}), false);
assert.equal(shouldRunAutomatic({enabled:true,now:atTime,time:'16:00'}), true);
assert.equal(shouldRunAutomatic({enabled:true,now:after,time:'16:00'}), true);
assert.equal(shouldRunAutomatic({enabled:false,now:after,time:'16:00'}), false);

const orders = [{no:'A-1'},{no:'A-2'},{no:'A-3'}];
const receipts = new Map([
 ['A-1',{recipient_name:'Ahmed Ali',signature_png:'data:image/png;base64,AAAA',items:[{id:1}]}],
 ['A-2',{recipient_name:'   ',signature_png:'data:image/png;base64,BBBB',items:[{id:2}]}],
 ['A-3',{recipient_name:'Sara',signature_png:null,items:[{id:3}]}],
 ['A-4',{approval_type:'owner_override',approver_name:'THEO',items:[{id:4}]}]
]);
const result = signedOnly(orders,receipts);
const allOrders=[...orders,{no:'A-4'}];
const allResult=signedOnly(allOrders,receipts);
assert.deepEqual(allResult.eligible.map(x=>x.no),['A-1','A-4']);
assert.deepEqual(allResult.waiting.map(x=>x.no),['A-2','A-3']);
const receiptPage = fs.readFileSync(path.join(__dirname, '..', 'receipt-confirm.html'), 'utf8');
const receiptLog = fs.readFileSync(path.join(__dirname, '..', 'receipt-log.html'), 'utf8');
assert.match(receiptPage, /id="recipientName"[^>]*required/);
assert.match(receiptPage, /<canvas id="signature"/);
assert.match(receiptPage, /pointerdown/);
assert.match(receiptPage, /pointermove/);
assert.match(receiptPage, /canvas\.toDataURL\("image\/png"\)/);
assert.match(receiptPage, /signature:canvas\.toDataURL/);
assert.match(receiptLog, /x\.recipient_name/);
assert.match(receiptLog, /x\.signature_png/);
assert.match(receiptLog, /receipt_owner_approve/);
assert.match(receiptLog, /receipt_pending/);
assert.match(receiptLog, /receipt_history/);
assert.match(receiptLog, /approval_type/);
assert.match(receiptLog, /data-approve/);
console.log('Automation tests passed: Tripoli 16:00 schedule gate, mandatory named signatures, finger-drawn signature submission, and named signed-receipt log.');
