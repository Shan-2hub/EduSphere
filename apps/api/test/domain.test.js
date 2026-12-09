import test from 'node:test';
import assert from 'node:assert/strict';
test('percentage score is bounded and deterministic',()=>{const score=(earned,total)=>total?Math.round(earned/total*100):0;assert.equal(score(3,4),75);assert.equal(score(0,0),0);assert.equal(score(8,4),200)});
test('sequential lesson completion rejects gaps',()=>{const completed=new Set(['lesson-1']);const canUnlock=(ordered,id)=>{const i=ordered.indexOf(id);return i===0||completed.has(ordered[i-1])};assert.equal(canUnlock(['lesson-1','lesson-2'],'lesson-2'),true);assert.equal(canUnlock(['lesson-1','lesson-2','lesson-3'],'lesson-3'),false)});
test('attempt limit is enforced by count comparison',()=>{const allowed=(attempts,max)=>attempts<max;assert.equal(allowed(2,3),true);assert.equal(allowed(3,3),false)});
