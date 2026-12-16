// Single MongoClient for the whole app. It connects to mongos (localhost:27017),
// never to a shard member, so mongos can route each query to the right shard.

const { MongoClient } = require('mongodb');

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017';
const dbName = process.env.DATABASE_NAME || 'UniversityDB';
const collectionName = process.env.COLLECTION_NAME || 'students';

// Fail fast (3 s instead of the 30 s default) when mongos is down, so the API
// can answer with 503 quickly. The driver reconnects by itself when it is back.
// DB_TIMEOUT_MS raises the limit for the online version, where the first connection
// to MongoDB Atlas (DNS + TLS + login) takes longer than one to localhost.
const timeoutMS = Number(process.env.DB_TIMEOUT_MS) || 3000;
const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: timeoutMS,
  connectTimeoutMS: timeoutMS,
  appName: 'university-students-api'
});

let connectPromise = null;

async function connect() {
  if (!connectPromise) {
    connectPromise = client.connect().catch(err => {
      connectPromise = null; // allow a retry on the next request
      throw err;
    });
  }
  return connectPromise;
}

function getCollection() {
  return client.db(dbName).collection(collectionName);
}

// Returns { reachable, server } where server is "mongos" when connected to a router
async function ping() {
  try {
    await connect();
    const hello = await client.db('admin').command({ hello: 1 });
    return { reachable: true, server: hello.msg === 'isdbgrid' ? 'mongos' : (hello.setName ? 'replica set' : 'mongod') };
  } catch (err) {
    return { reachable: false, server: null };
  }
}

module.exports = { client, connect, getCollection, ping, dbName, collectionName };
