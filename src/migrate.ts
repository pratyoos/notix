import 'dotenv/config';
import { DataSource } from 'typeorm';
import databaseConfig from './config/database.config';
import { NotificationSchema1797800000000 } from './migrations/notification-schema';
import { ServiceSchema1798500000000 } from './migrations/service-schema';

async function migrate() {
  const { host, port, username, password, database } =
    databaseConfig().database;
  const db = new DataSource({
    type: 'postgres',
    host,
    port,
    username,
    password,
    database,
    migrations: [NotificationSchema1797800000000, ServiceSchema1798500000000],
  });
  await db.initialize();
  try {
    await db.runMigrations();
  } finally {
    await db.destroy();
  }
}
void migrate().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
