import {test} from 'node:test'
import assert from 'node:assert/strict'
import {csv,queryRows,summarize} from '../web/reports.js'
const data=[{name:'Kavya Shah',district:'A',occupied:true,date:'2026-01-01'},{name:'Mihir',district:'A',occupied:false,date:'2026-01-02'},{district:'B',occupied:false}]
test('combined district, search and inclusive date filters',()=>{
 assert.deepEqual(queryRows(data,{f_district:'A',q:'shah KAV',by:'date',min:'2026-01-01',max:'2026-01-01'},'date',true),[data[0]])
 assert.equal(queryRows(data,{by:'date',max:'2026-01-02'},'date',true)[0].name,'Mihir')
})
test('summary totals use filtered data',()=>{
 assert.deepEqual(summarize(queryRows(data,{f_district:'A'},'name'),'district'),[{group:'A',filled:1,vacant:1,count:2}])
})
test('CSV preserves Gujarati, quotes and neutralizes spreadsheet formulas',()=>{
 assert.equal(csv([['ખાલી','"','=5']]),"\ufeff\"ખાલી\",\"\"\"\",\"'=5\"")
})
