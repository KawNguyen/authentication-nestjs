import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddConversationAvatarUrl1796651000000
  implements MigrationInterface
{
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('conversation'))) {
      throw new Error('Conversation table does not exist');
    }

    const conversation = await queryRunner.getTable('conversation');
    if (!conversation?.findColumnByName('avatar_url')) {
      await queryRunner.addColumn(
        'conversation',
        new TableColumn({
          name: 'avatar_url',
          type: 'varchar',
          isNullable: true,
        }),
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('conversation'))) return;
    const conversation = await queryRunner.getTable('conversation');
    if (conversation?.findColumnByName('avatar_url')) {
      await queryRunner.dropColumn('conversation', 'avatar_url');
    }
  }
}
