const r = await fetch('http://localhost:8123/assets/js/tools/sign.js');
console.log(r.status, r.headers.get('content-type'), r.headers.get('content-length'));
const r2 = await fetch('http://localhost:8123/assets/js/tools.js');
console.log(r2.status, r2.headers.get('content-type'), r2.headers.get('content-length'));
