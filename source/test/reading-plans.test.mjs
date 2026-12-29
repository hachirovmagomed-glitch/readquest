import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {splitLegacyState,mergeFlat} from '../storage/schema.js';

test('legacy saves and malformed plans',()=>{
  const read=flat=>mergeFlat(splitLegacyState(flat)).readingPlans;
  assert.deepEqual(read({}),[]);
  assert.deepEqual(read({readingPlans:[null,{name:'test',items:[null,{}]}]}),[{name:'test',items:[]}]);
});
test('manual entry, linking, order, multiple plans and save round trip',()=>{
  // Minimal DOM for exercising the actual UI handlers without a browser.
  class Node {
    constructor(tag){this.tag=tag;this.children=[];this.style={};}
    append(n){this.children.push(n);}
    replaceChildren(){this.children=[];}
    get childElementCount(){return this.children.length;}
    setAttribute(){} addEventListener(){} focus(){} showModal(){} close(){}
    all(){return [this,...this.children.flatMap(n=>n.all())];}
  }
  const body=new Node('body');
  let snapshot;
  const ctx={document:{body,createElement:t=>new Node(t)},window:{},confirm:()=>true,
    S:{finished:['a'],progress:{},status:{}},
    allBooks:()=>[{id:'a',title:'Алиса',author:'Кэрролл'},{id:'b',title:'Алхимик'}],
    save:()=>{snapshot=JSON.stringify(splitLegacyState(ctx.S));}};
  const src=readFileSync(new URL('../js/library.js',import.meta.url),'utf8');
  runInNewContext(src.slice(src.indexOf('function bookStatus('),src.indexOf('\n}',src.indexOf('function bookStatus('))+2)
    +'\n'+src.slice(src.indexOf('function mountReadingPlans(')),ctx);
  const elements=()=>body.children.at(-1).all();
  const click=t=>{const b=elements().find(n=>n.tag==='button'&&n.textContent===t);assert.ok(b,t);b.onclick();};
  const fill=t=>{const inputs=elements().filter(n=>n.tag==='input');inputs[0].value=t;if(inputs[1])inputs[1].value='';};
  const create=name=>{
    click('Создать список');fill(name);click('Создать');click('Добавить книгу');click('Алиса · Кэрролл');
  };
  ctx.openReadingPlans();
  create('Январь');
  click('Добавить книгу');click('Вписать вручную');fill('Алхимик');click('Добавить в список');
  click('Выше');click('Уже прочитано');
  assert.ok(elements().some(n=>n.textContent==='Прочитано · 2 из 2'));
  click('Связать с книгой');click('Алхимик');click('Назад');create('Классика');
  ctx.S=mergeFlat(JSON.parse(snapshot));
  ctx.openReadingPlans();click('Январь · 1 из 2');
  assert.equal(ctx.S.readingPlans[0].items[0].id,'b');
  click('Удалить список');click('Классика · 1 из 1');
  assert.deepEqual(ctx.S.finished,['a']);
  assert.equal(ctx.S.readingPlans.length,1);
});
