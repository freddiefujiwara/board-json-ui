import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyBoard} from '../validation.mjs';

const example=[{time:'11:23',name:'Kai',service:'Cut'}];
const title={id:'title',type:'text',x:60,y:50,w:1080,h:40,text:'Appointments'};
const row={id:'row1',type:'text',x:60,y:140,w:1080,h:32,text:'11:23 | Kai | Cut'};
const board = objects => JSON.stringify({schema:1,demo:true,orientation:'landscape',objects});
test('accepts valid direct model output',()=>assert.ok(verifyBoard(board([title,row]),example)));
test('rejects missing appointment',()=>assert.throws(()=>verifyBoard(board([title]),example)));
test('rejects incorrect factual content',()=>assert.throws(()=>verifyBoard(board([title,{...row,text:'11:23 | Bob | Cut'}]),example)));
test('rejects incorrect geometry',()=>assert.throws(()=>verifyBoard(board([title,{...row,y:650}]),example)));
test('rejects invalid Board JSON',()=>assert.throws(()=>verifyBoard(board([title,{...row,type:'unknown'}]),example)));
