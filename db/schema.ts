import { sqliteTable, text, integer, primaryKey, index } from 'drizzle-orm/sqlite-core';
export const users=sqliteTable('learning_users',{
 id:text('id').primaryKey(),username:text('username').notNull().unique(),displayName:text('display_name').notNull(),
 passwordHash:text('password_hash').notNull(),salt:text('salt').notNull(),recoveryHash:text('recovery_hash').notNull(),createdAt:integer('created_at').notNull(),
});
export const sessions=sqliteTable('learning_sessions',{
 tokenHash:text('token_hash').primaryKey(),userId:text('user_id').notNull(),expiresAt:integer('expires_at').notNull(),
},table=>[index('sessions_user_idx').on(table.userId),index('sessions_expiry_idx').on(table.expiresAt)]);
export const rateLimits=sqliteTable('auth_rate_limits',{
 bucket:text('bucket').primaryKey(),count:integer('count').notNull(),expiresAt:integer('expires_at').notNull(),
},table=>[index('rate_expiry_idx').on(table.expiresAt)]);
export const syncAccounts=sqliteTable('sync_accounts',{
 userId:text('user_id').primaryKey(),revision:integer('revision').notNull().default(0),writeToken:text('write_token').notNull().default(''),updatedAt:integer('updated_at').notNull().default(0),
});
export const syncRecords=sqliteTable('sync_records',{
 userId:text('user_id').notNull(),recordKey:text('record_key').notNull(),payload:text('payload').notNull(),
},table=>[primaryKey({columns:[table.userId,table.recordKey]})]);
