'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadPage } = require('./helpers');

const load = (body, setup) => loadPage({ body, scripts: ['script.js'], setup });

const keydown = (window, element, key, init = {}) =>
  element.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, ...init }));

const dropdown = `
  <button class="dropdown-toggle" id="toggle">menu</button>
  <div class="dropdown-menu" id="menu">
    <a href="#" role="menuitem">Apple</a>
    <a href="#" role="menuitem">Banana</a>
    <a href="#" role="menuitem">Cherry</a>
  </div>
  <p id="outside">outside</p>`;

test('dropdown: クリックで開閉し、ARIA 属性を設定する', async () => {
  const { document } = await load(dropdown);
  const toggle = document.getElementById('toggle');
  const menu = document.getElementById('menu');

  assert.equal(toggle.getAttribute('aria-controls'), 'menu');
  assert.equal(menu.getAttribute('aria-labelledby'), 'toggle');

  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(document.activeElement.textContent, 'Apple');

  toggle.click();
  assert.equal(toggle.hasAttribute('aria-expanded'), false);
  assert.equal(document.activeElement, toggle);
});

test('dropdown: 外側クリックと Escape で閉じる', async () => {
  const { window, document } = await load(dropdown);
  const toggle = document.getElementById('toggle');

  toggle.click();
  document.getElementById('outside').click();
  assert.equal(toggle.hasAttribute('aria-expanded'), false);

  toggle.click();
  keydown(window, document.activeElement, 'Escape');
  assert.equal(toggle.hasAttribute('aria-expanded'), false);
  assert.equal(document.activeElement, toggle);
});

test('dropdown: 矢印・Home/End・頭文字でフォーカスを移動する', async () => {
  const { window, document } = await load(dropdown);
  const toggle = document.getElementById('toggle');
  const focused = () => document.activeElement.textContent;

  keydown(window, toggle, 'ArrowUp');
  assert.equal(focused(), 'Cherry');
  keydown(window, document.activeElement, 'ArrowDown');
  assert.equal(focused(), 'Apple');
  keydown(window, document.activeElement, 'ArrowUp');
  assert.equal(focused(), 'Cherry');
  keydown(window, document.activeElement, 'Home');
  assert.equal(focused(), 'Apple');
  keydown(window, document.activeElement, 'End');
  assert.equal(focused(), 'Cherry');
  keydown(window, document.activeElement, 'b');
  assert.equal(focused(), 'Banana');
});

test('collapsible: クリックで開き、Escape で閉じる', async () => {
  const { window, document } = await load(`
    <nav class="collapsible-nav" id="nav">
      <button class="collapsible-nav-toggle" id="toggle">nav</button>
    </nav>`);
  const nav = document.getElementById('nav');
  const toggle = document.getElementById('toggle');

  toggle.click();
  assert.equal(nav.getAttribute('aria-expanded'), 'true');
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');

  nav.dispatchEvent(new window.KeyboardEvent('keyup', { keyCode: 27, bubbles: true }));
  assert.equal(nav.getAttribute('aria-expanded'), 'false');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
});

test('search: クリアボタンを追加し、押すと入力を消す', async () => {
  const { document } = await load(
    `<form role="search"><input type="search" id="query" value="abc"></form>`,
    (window) => {
      window.searchClearButtonLabelLocalized = 'Clear';
    }
  );
  const form = document.querySelector('form');
  const button = form.querySelector('button.clear-button');

  assert.equal(button.getAttribute('aria-controls'), 'query');
  assert.equal(form.classList.contains('search-has-value'), true);

  button.click();
  assert.equal(document.getElementById('query').value, '');
  assert.equal(form.classList.contains('search-has-value'), false);
});

test('share: リンクは小さいウィンドウで開く', async () => {
  const opened = [];
  const { document } = await load(
    `<div class="share"><a href="https://example.test/share">share</a></div>`,
    (window) => {
      window.open = (...args) => opened.push(args);
    }
  );

  document.querySelector('.share a').click();
  assert.deepEqual(opened, [['https://example.test/share', '', 'height = 500, width = 500']]);
});

test('request: コメント有無で「解決済みにする」の文言が切り替わる', async () => {
  const { window, document } = await load(`
    <div class="request-container"><div class="comment-container">
      <textarea></textarea>
      <div class="comment-form-controls"></div>
      <button class="mark-as-solved" data-solve-translation="solve"
        data-solve-and-submit-translation="solve and submit">solve</button>
    </div></div>`);
  const textarea = document.querySelector('textarea');
  const button = document.querySelector('.mark-as-solved');
  const input = (value) => {
    textarea.value = value;
    textarea.dispatchEvent(new window.Event('input'));
  };

  input('hello');
  assert.equal(button.innerText, 'solve and submit');
  input('   ');
  assert.equal(button.innerText, 'solve');
});

test('request: セレクト変更でフォーカス位置を保存して送信する', async () => {
  const { window, document } = await load(`
    <form><select id="request-status-select"><option>a</option></select></form>`);
  const select = document.getElementById('request-status-select');
  let submitted = 0;
  select.form.submit = () => submitted++;

  select.focus();
  select.dispatchEvent(new window.Event('change'));

  assert.equal(submitted, 1);
  assert.equal(window.sessionStorage.getItem('returnFocusTo'), '#request-status-select');
});
