// A real PostgreSQL engine in its own process, so the tests need no installed database
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const db = await PGlite.create();
const server = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1', maxConnections: 10 });
await server.start();
console.log(`ready ${server.getServerConn()}`);
process.on('SIGTERM', () => process.exit(0));
