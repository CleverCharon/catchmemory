import { Inject, Injectable, OnModuleDestroy } from "@nestjs/common";
import mysql, { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import { AppConfigService } from "../config/app-config.service";
import { normalizeDatabaseError } from "./database-errors";

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor(@Inject(AppConfigService) config: AppConfigService) {
    this.pool = mysql.createPool({
      uri: config.databaseUrl,
      connectionLimit: 10,
      charset: "utf8mb4"
    });
  }

  async query<T extends RowDataPacket[]>(sql: string, values: unknown[] = []) {
    try {
      const [rows] = await this.pool.query<T>(sql, values);
      return rows;
    } catch (error) {
      normalizeDatabaseError(error);
    }
  }

  async execute(sql: string, values: unknown[] = []) {
    try {
      return await this.pool.execute(sql, values as never[]);
    } catch (error) {
      normalizeDatabaseError(error);
    }
  }

  async withTransaction<T>(runner: (connection: PoolConnection) => Promise<T>) {
    let connection: PoolConnection;

    try {
      connection = await this.pool.getConnection();
    } catch (error) {
      normalizeDatabaseError(error);
    }

    try {
      await connection.beginTransaction();
      const result = await runner(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
