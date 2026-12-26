'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadPage, plain } = require('./helpers');

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days) => new Date(Date.now() - days * DAY).toISOString();

const fixtures = () => ({
  categories: [{ id: 1, name: 'カテゴリ' }],
  sections: [{ id: 10, category_id: 1, name: 'セクション' }],
  articles: [
    { id: 100, section_id: 10, body: '<p>old</p>', created_at: daysAgo(400), updated_at: daysAgo(0) },
    {
      id: 101,
      section_id: 10,
      body: `<p>${'あ'.repeat(40)}\n</p><p>${'い'.repeat(40)}</p>`,
      created_at: daysAgo(3),
      updated_at: daysAgo(65),
    },
  ],
});

async function load(data = fixtures()) {
  const requests = [];
  const page = await loadPage({
    scripts: ['assets/module-getZendeskAPI.js'],
    setup(window) {
      window.console.log = () => {};
      window.fetch = async (url) => {
        requests.push(url);
        const name = url.match(/help_center\/(\w+)\.json/)[1];
        return { json: async () => ({ [name]: data[name], next_page: null }) };
      };
    },
  });
  return { ...page, requests };
}

test('fetchZendeskContentByType: next_page を辿って結合する', async () => {
  const { window } = await load();
  const urls = [];
  window.fetch = async (url) => {
    urls.push(url);
    return {
      json: async () =>
        urls.length === 1
          ? { sections: [{ id: 1 }], next_page: '/page2' }
          : { sections: [{ id: 2 }], next_page: null },
    };
  };

  const list = await window.fetchZendeskContentByType('sections');

  assert.deepEqual(plain(list), [{ id: 1 }, { id: 2 }]);
  assert.deepEqual(urls, ['/api/v2/help_center/sections.json?page=1&per_page=100', '/page2']);
});

test('fetchZendeskArticles: 本文をテキスト化して70文字に切り詰め、キャッシュする', async () => {
  const { window, requests } = await load();

  const first = await window.fetchZendeskArticles();
  const second = await window.fetchZendeskArticles();

  assert.equal(first[0].body, 'old');
  assert.equal(first[1].body, 'あ'.repeat(40) + 'い'.repeat(30) + '…');
  assert.deepEqual(plain(second), plain(first));
  assert.equal(requests.length, 1);
});

test('retrieveZendeskCache: 期限切れは削除し、壊れた値は null を返す', async () => {
  const { window } = await load();
  const { localStorage } = window;

  localStorage.setItem('C.x', JSON.stringify({ data: [1], timestamp: Date.now() - 23 * 3600 * 1000 }));
  assert.deepEqual(plain(window.retrieveZendeskCache('C.x')), [1]);

  localStorage.setItem('C.x', JSON.stringify({ data: [1], timestamp: Date.now() - 25 * 3600 * 1000 }));
  assert.equal(window.retrieveZendeskCache('C.x'), null);
  assert.equal(localStorage.getItem('C.x'), null);

  localStorage.setItem('C.x', '{broken');
  assert.equal(window.retrieveZendeskCache('C.x'), null);
});

test('fetchAllZendeskArticles: ソート・件数制限・名称と経過表示を付与する', async () => {
  const { window } = await load();

  const byCreated = await window.fetchAllZendeskArticles({ per_page: 1 });
  assert.equal(byCreated.length, 1);
  assert.equal(byCreated[0].id, 101);
  assert.equal(byCreated[0].category_name, 'カテゴリ');
  assert.equal(byCreated[0].section_name, 'セクション');
  assert.equal(byCreated[0].created_at_timeAgo, '3日前');
  assert.equal(byCreated[0].updated_at_timeAgo, '2か月前');

  const byUpdated = await window.fetchAllZendeskArticles({ sort_by: 'updated_at' });
  assert.deepEqual(plain(byUpdated.map((a) => a.id)), [100, 101]);
  assert.equal(byUpdated[0].created_at_timeAgo, '1年前');
  assert.equal(byUpdated[0].updated_at_timeAgo, '今日');
});

test('fetchZendeskHierarchy: カテゴリ > セクション > 記事 の階層にする', async () => {
  const { window } = await load();

  const [category] = await window.fetchZendeskHierarchy();

  assert.equal(category.sections[0].id, 10);
  assert.deepEqual(plain(category.sections[0].articles.map((a) => a.id)), [100, 101]);
});
