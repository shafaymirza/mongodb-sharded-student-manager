// Netlify Function that runs the same Express app as the local server.
// netlify.toml rewrites /api/* to this function, so the frontend keeps calling /api/...
// MONGODB_URI etc. come from the Netlify site's environment variables.

const serverless = require('serverless-http');
const app = require('../src/app');

const handler = serverless(app, {
  request(req) {
    // Depending on how the function is reached, the path can start with the
    // function path. Make sure Express always sees /api/...
    const prefix = '/.netlify/functions/api';
    if (req.url.startsWith(prefix)) req.url = '/api' + req.url.slice(prefix.length);
  }
});

module.exports.handler = async (event, context) => {
  // Keep the MongoClient alive between invocations instead of waiting for it to close
  context.callbackWaitsForEmptyEventLoop = false;
  return handler(event, context);
};
