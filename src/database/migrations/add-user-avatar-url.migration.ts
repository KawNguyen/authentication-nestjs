import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddUserAvatarUrl1796650000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('user'))) {
      throw new Error('User table does not exist');
    }

    const user = await queryRunner.getTable('user');
    if (!user?.findColumnByName('avatar_url')) {
      await queryRunner.addColumn(
        'user',
        new TableColumn({
          name: 'avatar_url',
          type: 'varchar',
          isNullable: true,
        }),
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('user'))) return;
    const user = await queryRunner.getTable('user');
    if (user?.findColumnByName('avatar_url')) {
      await queryRunner.dropColumn('user', 'avatar_url');
    }
  }
}
