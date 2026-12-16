// Where the REST API lives.
//  - Local demo: frontend on http://localhost:3000, API on http://localhost:5000
//  - Netlify:    the API is a Netlify Function on the same site, reached at /api
window.API_BASE = (function () {
  const local = location.protocol === 'file:' ||
    ((location.hostname === 'localhost' || location.hostname === '127.0.0.1') && location.port !== '8888');
  return local ? 'http://localhost:5000/api' : '/api';
})();
