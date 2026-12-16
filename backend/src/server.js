// Local entry point:  npm start
require('dotenv').config(); // must run before the other modules read process.env

const app = require('./app');
const { connect, client } = require('./db/connection');

const PORT = Number(process.env.PORT) || 5000;

const server = app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});

// Connect at start-up for a clear log line. If mongos is down the API still starts
// and answers 503; the driver connects as soon as mongos is back.
connect()
  .then(() => console.log(`Connected to MongoDB through mongos at ${process.env.MONGODB_URI || 'mongodb://localhost:27017'}`))
  .catch(err => console.error(`MongoDB not reachable yet (${err.name}). Requests will return 503 until it is.`));

async function shutdown() {
  console.log('Shutting down...');
  server.close();
  await client.close().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
