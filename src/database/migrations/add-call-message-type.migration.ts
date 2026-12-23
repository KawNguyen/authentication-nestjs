import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCallMessageType1797970000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "message_type_enum" ADD VALUE IF NOT EXISTS 'call'`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [{ count }] = (await queryRunner.query(
      `SELECT COUNT(*)::int AS count FROM "message" WHERE "type" = 'call'`,
    )) as { count: number }[];
    if (count > 0) {
      throw new Error(
        'Cannot remove call message type while call messages exist',
      );
    }

    await queryRunner.query(
      `ALTER TYPE "message_type_enum" RENAME TO "message_type_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "message_type_enum" AS ENUM ('text', 'image', 'video', 'audio', 'file')`,
    );
    await queryRunner.query(
      `ALTER TABLE "message" ALTER COLUMN "type" TYPE "message_type_enum" USING "type"::text::"message_type_enum"`,
    );
    await queryRunner.query(`DROP TYPE "message_type_enum_old"`);
  }
}
