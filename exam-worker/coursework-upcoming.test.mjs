import test from 'node:test';
import assert from 'node:assert/strict';
import {isUpcoming} from './src/coursework.js';
test('administration sees a term before it starts, but only the next one',()=>{
 const now=Date.parse('2026-12-22T12:00:00Z'),subject={semesterKey:'t',batch:'دفعة 13'},terms=(startDate,status='scheduled')=>({t:{startDate,endDate:'2027-06-01',status,batches:['دفعة 13'],subjects:['s']}});
 assert.equal(isUpcoming(subject,terms('2027-01-03'),'s',now),true);
 assert.equal(isUpcoming(subject,terms('2027-01-03','active'),'s',now),true);
 assert.equal(isUpcoming(subject,terms('2026-12-22'),'s',now),false);
 assert.equal(isUpcoming(subject,terms('2027-03-14'),'s',now),false);
 assert.equal(isUpcoming(subject,terms('2027-01-03','archived'),'s',now),false);
 assert.equal(isUpcoming(subject,{},'s',now),false);
});
