import { randomUUID } from 'node:crypto';
import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableColumn,
  TableForeignKey,
} from 'typeorm';

const migrationMap = 'conversation_id_uuid_migration_map';
const childTables = ['conversation_member', 'message'];
const quote = (identifier: string) => `"${identifier.replaceAll('"', '""')}"`;

type RelationColumn = {
  tableName: string;
  columnName: string;
  migrationColumn: string;
  nullable: boolean;
  foreignKey?: TableForeignKey;
};

async function getRelationColumns(
  queryRunner: QueryRunner,
): Promise<RelationColumn[]> {
  const relations: RelationColumn[] = [];

  for (const tableName of childTables) {
    if (!(await queryRunner.hasTable(tableName))) continue;
    const table = await queryRunner.getTable(tableName);
    if (!table) continue;

    const foreignKey = table.foreignKeys.find((key) =>
      key.referencedTableName.endsWith('conversation'),
    );
    const columnName =
      foreignKey?.columnNames[0] ??
      table.findColumnByName('conversationId')?.name;
    if (!columnName) continue;
    if (foreignKey && foreignKey.columnNames.length !== 1) {
      throw new Error(
        `Unexpected composite conversation foreign key on ${tableName}`,
      );
    }

    relations.push({
      tableName,
      columnName,
      migrationColumn: 'conversation_id_migration',
      nullable: table.findColumnByName(columnName)?.isNullable ?? true,
      foreignKey,
    });
  }

  return relations;
}

async function replaceRelationColumns(
  queryRunner: QueryRunner,
  relations: RelationColumn[],
  idColumn: string,
  newIdColumn: string,
  newType: 'uuid' | 'integer',
) {
  for (const relation of relations) {
    if (relation.foreignKey) {
      await queryRunner.dropForeignKey(relation.tableName, relation.foreignKey);
    }
  }

  for (const relation of relations) {
    if (!relation.nullable) {
      await queryRunner.query(
        `ALTER TABLE ${quote(relation.tableName)} ALTER COLUMN ${quote(relation.migrationColumn)} SET NOT NULL`,
      );
    }
    await queryRunner.dropColumn(relation.tableName, relation.columnName);
    await queryRunner.renameColumn(
      relation.tableName,
      relation.migrationColumn,
      relation.columnName,
    );
  }

  const conversation = await queryRunner.getTable('conversation');
  if (!conversation)
    throw new Error('Conversation table disappeared during migration');
  if (!conversation.primaryColumns.length) {
    throw new Error('Conversation table has no primary key');
  }

  const primaryKeyName =
    conversation.primaryColumns[0].primaryKeyConstraintName;
  await queryRunner.dropPrimaryKey('conversation', primaryKeyName);
  await queryRunner.dropColumn('conversation', idColumn);
  await queryRunner.renameColumn('conversation', newIdColumn, idColumn);
  await queryRunner.createPrimaryKey('conversation', [idColumn]);

  if (newType === 'uuid') {
    await queryRunner.query(
      `ALTER TABLE "conversation" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()`,
    );
  } else {
    await queryRunner.query(
      `CREATE SEQUENCE IF NOT EXISTS "conversation_id_seq"`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversation" ALTER COLUMN "id" SET DEFAULT nextval('"conversation_id_seq"')`,
    );
    await queryRunner.query(
      `ALTER SEQUENCE "conversation_id_seq" OWNED BY "conversation"."id"`,
    );
    const [{ maxId }] = await queryRunner.query(
      `SELECT COALESCE(MAX("id"), 0) AS "maxId" FROM "conversation"`,
    );
    await queryRunner.query(`SELECT setval('"conversation_id_seq"', $1, $2)`, [
      Number(maxId) || 1,
      Number(maxId) > 0,
    ]);
  }

  for (const relation of relations) {
    await queryRunner.createForeignKey(
      relation.tableName,
      new TableForeignKey({
        name: relation.foreignKey?.name,
        columnNames: [relation.columnName],
        referencedSchema: relation.foreignKey?.referencedSchema,
        referencedTableName: 'conversation',
        referencedColumnNames: [idColumn],
        onDelete: relation.foreignKey?.onDelete,
        onUpdate: relation.foreignKey?.onUpdate,
        deferrable: relation.foreignKey?.deferrable,
      }),
    );
  }
}

export class ConversationIdToUuid1795700000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: migrationMap,
        columns: [
          { name: 'legacyId', type: 'integer', isPrimary: true },
          { name: 'conversationUuid', type: 'uuid', isUnique: true },
        ],
      }),
      true,
    );

    if (!(await queryRunner.hasTable('conversation'))) return;
    const conversation = await queryRunner.getTable('conversation');
    const id = conversation?.findColumnByName('id');
    if (!id || id.type === 'uuid') return;

    const relations = await getRelationColumns(queryRunner);
    await queryRunner.addColumn(
      'conversation',
      new TableColumn({
        name: 'id_uuid_migration',
        type: 'uuid',
        isNullable: true,
      }),
    );
    for (const relation of relations) {
      await queryRunner.addColumn(
        relation.tableName,
        new TableColumn({
          name: relation.migrationColumn,
          type: 'uuid',
          isNullable: true,
        }),
      );
    }

    const oldIds: Array<{ id: number }> = await queryRunner.query(
      `SELECT "id" FROM "conversation"`,
    );
    for (const { id: legacyId } of oldIds) {
      const conversationUuid = randomUUID();
      await queryRunner.query(
        `INSERT INTO ${quote(migrationMap)} ("legacyId", "conversationUuid") VALUES ($1, $2)`,
        [legacyId, conversationUuid],
      );
      await queryRunner.query(
        `UPDATE "conversation" SET "id_uuid_migration" = $1 WHERE "id" = $2`,
        [conversationUuid, legacyId],
      );
    }

    for (const relation of relations) {
      await queryRunner.query(
        `UPDATE ${quote(relation.tableName)} AS child SET ${quote(relation.migrationColumn)} = conversation."id_uuid_migration" FROM "conversation" AS conversation WHERE child.${quote(relation.columnName)} = conversation."id"`,
      );
    }

    const currentConversation = await queryRunner.getTable('conversation');
    const oldId = currentConversation?.findColumnByName('id');
    if (oldId && !oldId.isNullable) {
      await queryRunner.query(
        `ALTER TABLE "conversation" ALTER COLUMN "id_uuid_migration" SET NOT NULL`,
      );
    }

    await replaceRelationColumns(
      queryRunner,
      relations,
      'id',
      'id_uuid_migration',
      'uuid',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('conversation'))) {
      await queryRunner.dropTable(migrationMap, true);
      return;
    }
    const conversation = await queryRunner.getTable('conversation');
    const id = conversation?.findColumnByName('id');
    if (!id || id.type !== 'uuid') {
      await queryRunner.dropTable(migrationMap, true);
      return;
    }

    const relations = await getRelationColumns(queryRunner);
    await queryRunner.addColumn(
      'conversation',
      new TableColumn({
        name: 'id_integer_migration',
        type: 'integer',
        isNullable: true,
      }),
    );
    for (const relation of relations) {
      await queryRunner.addColumn(
        relation.tableName,
        new TableColumn({
          name: relation.migrationColumn,
          type: 'integer',
          isNullable: true,
        }),
      );
    }

    if (await queryRunner.hasTable(migrationMap)) {
      await queryRunner.query(
        `UPDATE "conversation" AS conversation SET "id_integer_migration" = mapping."legacyId" FROM ${quote(migrationMap)} AS mapping WHERE conversation."id" = mapping."conversationUuid"`,
      );
    }

    const [{ maxId }] = await queryRunner.query(
      `SELECT COALESCE(MAX("id_integer_migration"), 0) AS "maxId" FROM "conversation"`,
    );
    await queryRunner.query(
      `WITH new_ids AS (
        SELECT "id", ROW_NUMBER() OVER (ORDER BY "createdAt", "id") AS "offset"
        FROM "conversation"
        WHERE "id_integer_migration" IS NULL
      )
      UPDATE "conversation" AS conversation
      SET "id_integer_migration" = $1 + new_ids."offset"
      FROM new_ids
      WHERE conversation."id" = new_ids."id"`,
      [Number(maxId)],
    );

    for (const relation of relations) {
      await queryRunner.query(
        `UPDATE ${quote(relation.tableName)} AS child SET ${quote(relation.migrationColumn)} = conversation."id_integer_migration" FROM "conversation" AS conversation WHERE child.${quote(relation.columnName)} = conversation."id"`,
      );
    }

    const currentConversation = await queryRunner.getTable('conversation');
    const oldId = currentConversation?.findColumnByName('id');
    if (oldId && !oldId.isNullable) {
      await queryRunner.query(
        `ALTER TABLE "conversation" ALTER COLUMN "id_integer_migration" SET NOT NULL`,
      );
    }

    await replaceRelationColumns(
      queryRunner,
      relations,
      'id',
      'id_integer_migration',
      'integer',
    );
    await queryRunner.dropTable(migrationMap, true);
  }
}
