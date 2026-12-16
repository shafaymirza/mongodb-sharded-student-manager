// Central error handler: logs the real error on the server console and sends the
// client only a short, safe message. No stack traces or connection strings leak out.

const UNAVAILABLE = new Set([
  'MongoServerSelectionError',
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoNotConnectedError',
  'MongoTopologyClosedError',
  'MongoPoolClearedError'
]);

// Server error codes mongos returns when a shard or config server is down
// (HostUnreachable, HostNotFound, NetworkTimeout, ShutdownInProgress,
//  FailedToSatisfyReadPreference, PrimarySteppedDown, SocketException, ...)
const UNAVAILABLE_CODES = new Set([6, 7, 89, 91, 133, 189, 9001, 10107, 11600, 11602, 13435, 13436]);

function notFound(req, res) {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Malformed JSON body (thrown by express.json())
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON in request body' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }

  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${err.name}: ${err.message}`);

  if (err.code === 11000) {
    return res.status(409).json({ error: 'A student with this studentId already exists' });
  }
  if (err.code === 121) {
    return res.status(400).json({ error: 'The database rejected the document because it breaks the collection schema' });
  }
  if (UNAVAILABLE.has(err.name) || UNAVAILABLE_CODES.has(err.code)) {
    return res.status(503).json({ error: 'Database is currently unavailable. Please try again shortly.' });
  }
  res.status(500).json({ error: 'Something went wrong on the server' });
}

module.exports = { notFound, errorHandler };
