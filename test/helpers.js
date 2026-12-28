'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.join(__dirname, '..');

/**
 * jsdom 上にページを作り、テーマの JS を読み込んで DOMContentLoaded 完了まで待つ。
 * ネットワークには接続しない（外部リソースは読み込まず、fetch は setup で差し替える）。
 */
async function loadPage({ body = '', scripts, setup }) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => errors.push(error.message));

  const { window } = new JSDOM(`<!DOCTYPE html><body>${body}</body>`, {
    url: 'https://example.test/',
    runScripts: 'outside-only',
    virtualConsole,
  });
  const loaded = new Promise((resolve) => window.addEventListener('load', resolve));

  if (setup) setup(window);
  for (const script of scripts) {
    window.eval(fs.readFileSync(path.join(root, script), 'utf8'));
  }
  await loaded;

  return { window, document: window.document, errors };
}

// jsdom 側の realm で作られたオブジェクトを deepStrictEqual で比較できるようにする
const plain = (value) => JSON.parse(JSON.stringify(value));

module.exports = { loadPage, plain };
