'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadPage, plain } = require('./helpers');

test('getColor / getCategoryIcon: 既知のキーと未知のキー', async () => {
  const { window } = await loadPage({ scripts: ['assets/module-getColor.js'] });

  assert.deepEqual(plain(window.getColor('サスケLead')), {
    bg: 'bg-lime-50',
    text: 'text-lime-700',
    border: 'border-lime-200',
  });
  assert.deepEqual(plain(window.getColor('unknown')), {
    bg: 'bg-gray-100',
    text: 'text-gray-700',
    border: 'border-gray-200',
  });
  assert.match(window.getCategoryIcon('API'), /fa-plug$/);
  assert.equal(window.getCategoryIcon('unknown'), '');
});

test('admin menu: 確認した場合だけキャッシュを削除する', async () => {
  let confirmed = false;
  const alerts = [];
  const { window, document, errors } = await loadPage({
    body: '<footer></footer>',
    scripts: ['assets/document_head-admin_menu.js'],
    setup(w) {
      w.confirm = () => confirmed;
      w.alert = (message) => alerts.push(message);
    },
  });
  const keys = ['C.articles', 'C.categories', 'C.sections', 'other'];
  keys.forEach((key) => window.localStorage.setItem(key, '1'));
  const button = document.querySelector('footer #admin-menu button');

  button.click();
  assert.equal(window.localStorage.length, 4);

  confirmed = true;
  button.click();
  assert.equal(window.localStorage.length, 1);
  assert.equal(window.localStorage.getItem('other'), '1');
  assert.equal(alerts.length, 1);
  // jsdom は reload を実装していないため、呼ばれたことはエラーとして観測される
  assert.equal(errors.length, 1);
  assert.match(errors[0], /navigation/);
});

test('toc: tocbot を初期化し、空リンクをテキストに置き換える', async () => {
  let options;
  const { window, document } = await loadPage({
    body: '<div class="js-toc"><a href="#">empty</a><a href="#a">a</a></div>',
    scripts: ['assets/article_page-toc.js'],
    setup(w) {
      w.tocbot = { init: (value) => (options = value) };
    },
  });
  await new Promise((resolve) => window.setTimeout(resolve, 10));

  assert.equal(options.tocSelector, '.js-toc');
  assert.equal(options.contentSelector, '.article-body');
  assert.equal(document.querySelector('.js-toc span').textContent, 'empty');
  assert.equal(document.querySelectorAll('.js-toc a').length, 1);
});

test('image modal: 本文の画像クリックで拡大表示する', async () => {
  const calls = [];
  const { document } = await loadPage({
    body: '<div class="article-body"><img src="https://example.test/a.png"></div>',
    scripts: ['assets/article_page-image_modal.js'],
    setup(w) {
      w.Swal = { fire: (value) => calls.push(value) };
    },
  });

  document.querySelector('img').click();

  assert.deepEqual(plain(calls), [
    { imageUrl: 'https://example.test/a.png', showConfirmButton: false },
  ]);
});
