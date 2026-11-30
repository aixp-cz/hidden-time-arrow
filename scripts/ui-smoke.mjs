import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let reducedMotion = false;
class FakeElement {
  constructor(tag = 'div') {
    this.tag = tag; this.children = []; this.attrs = {}; this.dataset = {}; this.handlers = {};
    this.hidden = false; this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.classes = new Set();
    this.classList = { toggle: (name, on) => on ? this.classes.add(name) : this.classes.delete(name) };
  }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  getAttribute(name) { return this.attrs[name]; }
  addEventListener(name, fn) { this.handlers[name] = fn; }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  append(...children) { this.children.push(...children); }
  querySelector(selector) { return this.children.find(child => child.attrs.class === selector.slice(1)) ?? null; }
}
const ids = ['orbit-nodes','walker','hidden-state-label','signal-strip','direction-arrow','chart','word-rows','table-length','accuracy-value','raw-divergence','short-window-note','bias-value','noise-value','length-value','p-value','q-value','motion-toggle','motion-note','hidden-toggle','bias','noise','length'];
const elements = new Map(ids.map(id => [id, new FakeElement(id)]));
const radios = ['001011','000111','010101','0001100111','000110011011'].map((value,index) => {
  const radio = new FakeElement('input'); radio.value = value; radio.checked = index === 0; return radio;
});
globalThis.document = {
  querySelector(selector) {
    if (selector === 'input[name="necklace"]:checked') return radios.find(radio => radio.checked);
    if (selector.startsWith('#')) return elements.get(selector.slice(1));
    throw new Error('Unexpected selector: ' + selector);
  },
  querySelectorAll(selector) {
    if (selector === '.orbit-node') return elements.get('orbit-nodes').children;
    if (selector === 'input[name="necklace"]') return radios;
    throw new Error('Unexpected selector list: ' + selector);
  },
  createElementNS(_namespace, tag) { return new FakeElement(tag); },
  createElement(tag) { return new FakeElement(tag); },
};
const mediaQuery = { get matches() { return reducedMotion; }, addEventListener(name, fn) { this[name] = fn; } };
globalThis.matchMedia = () => mediaQuery;
await import(pathToFileURL(path.join(root,'docs','core.js')) + '?smoke=' + Date.now());
await import(pathToFileURL(path.join(root,'docs','app.js')) + '?smoke=' + Date.now());
const value = id => elements.get(id).textContent;
const setLength = length => elements.get('length').handlers.input({ target: { value: String(length) } });
const selectPattern = index => {
  radios.forEach((radio,i) => { radio.checked = i === index; });
  radios[index].handlers.change();
};
const accuracy = () => Number(value('accuracy-value').replace('%','').replace(',','.').trim());
const checks = [];

assert.equal(elements.get('orbit-nodes').children.length,6);
assert.equal(elements.get('orbit-nodes').children[0].querySelector('.node-index').getAttribute('visibility'),'hidden');
elements.get('hidden-toggle').handlers.click({currentTarget:elements.get('hidden-toggle')});
assert.equal(elements.get('orbit-nodes').children[0].querySelector('.node-index').getAttribute('visibility'),'visible');
assert.equal(elements.get('hidden-toggle').getAttribute('aria-pressed'),'true');
elements.get('hidden-toggle').handlers.click({currentTarget:elements.get('hidden-toggle')});
assert.equal(elements.get('orbit-nodes').children[0].querySelector('.node-index').getAttribute('visibility'),'hidden');
assert.equal(elements.get('word-rows').children.length,8);
assert.match(elements.get('chart').innerHTML, /<svg/);
checks.push('Initial rendering: chart, 8 word pairs, 6 ring nodes; SVG state indices hide/show through visibility attribute');

setLength(4);
assert.ok(Math.abs(accuracy()-58.6)<0.06);
assert.ok(Math.abs(Number(value('raw-divergence').split(' ')[0].replace(',','.'))-.119887)<0.0005);
checks.push('Default model at L=4: Bayes accuracy 58.6%, raw D4≈0.119887 nats');

selectPattern(3);
setLength(4);
assert.equal(accuracy(),50);
setLength(6);
assert.ok(accuracy()>50);
checks.push('10-state delayed pattern: chance at L=4, information appears by L=6');

selectPattern(4);
setLength(6);
assert.equal(accuracy(),50);
setLength(7);
assert.ok(accuracy()>50);
assert.equal(elements.get('orbit-nodes').children.length,12);
checks.push('12-state delayed pattern: chance at L=6, information appears by L=7');

selectPattern(1);
setLength(10);
assert.equal(accuracy(),50);
checks.push('Mirror-symmetric pattern remains exactly at chance');

selectPattern(0);
elements.get('noise').handlers.input({ target: { value: '50' } });
setLength(10);
assert.equal(accuracy(),50);
checks.push('Fully noisy observation remains exactly at chance');

elements.get('noise').handlers.input({ target: { value: '0' } });
elements.get('bias').handlers.input({ target: { value: '-40' } });
assert.equal(value('p-value'),'25 %');
assert.equal(value('q-value'),'65 %');
assert.equal(elements.get('direction-arrow').attrs.d,'M374 149 A116 116 0 0 1 337 94');
checks.push('Reverse bias updates transition probabilities and arrow direction');

const html = await readFile(path.join(root,'docs','labs.html'),'utf8');
for (const id of ['bias','noise','length']) assert.match(html,new RegExp('<label for="'+id+'"'));
assert.match(html,/id="motion-toggle"[^>]*aria-pressed="false"/);
assert.match(html,/id="hidden-toggle"[^>]*aria-pressed="false"/);
assert.match(html,/<label for="length">Délka okna<\/label>/);
assert.match(elements.get('chart').innerHTML,/délka okna L/);
checks.push('Range controls have labels, both motion controls expose pressed state, and graph calls L a window length');

reducedMotion = true;
mediaQuery.change();
assert.equal(elements.get('motion-toggle').disabled,true);
checks.push('Reduced-motion preference disables the animation control');

const result = { status:'passed', method:'minimal in-memory DOM stub; no browser engine or DOM dependency', checks, defaultAccuracyAtLength4Percent:58.6, rawD4Nats:0.119887, executedAt:new Date().toISOString() };
await writeFile(path.join(root,'results','ui-smoke.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));

function pathToFileURL(file) { return new URL('file:///'+file.replaceAll('\\','/')); }
