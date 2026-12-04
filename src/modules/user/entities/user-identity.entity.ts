import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('user_identities')
export class UserIdentityEntity {
  @PrimaryColumn('text') provider: string; // vd: 'google'
  @PrimaryColumn('text') subject: string; // id của Google

  @Index()
  @Column('uuid', { name: 'user_id' })
  userId: string;
}
