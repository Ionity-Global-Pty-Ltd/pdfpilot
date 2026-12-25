import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1200 });
  console.log('body default tool:', await b.evalJs(`document.body.dataset.defaultTool`));
  console.log('before:', await b.evalJs(`({ stage: document.querySelector('#workspace')?.dataset.stage, tool: document.querySelector('#ws-tool-name')?.textContent, stageHtml: document.querySelector('.ws-stage')?.innerHTML.slice(0,200) })`));
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = location.origin + '/__fixtures/simple.pdf'; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 700));
    console.log(i, await b.evalJs(`({ stage: document.querySelector('#workspace')?.dataset.stage, tool: document.querySelector('#ws-tool-name')?.textContent, stageHtml: document.querySelector('.ws-stage')?.innerHTML.slice(0,160), toast: [...document.querySelectorAll('.toast')].map(t=>t.textContent).join('|'), busy: document.querySelector('.busy-overlay')?.hidden === false ? document.querySelector('.busy-text')?.textContent : null })`));
  }
  console.log('errors:', b.errors.slice(0, 6));
} finally { await b.close(); }
