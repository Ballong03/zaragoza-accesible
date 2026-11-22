import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', ['user', 'admin']);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    role: userRole('role').notNull().default('user'),
    blocked: boolean('blocked').notNull().default(false),
    rejectedReports: integer('rejected_reports').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('users_email_normalized', sql`${t.email} = lower(btrim(${t.email}))`)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export interface ProfileSettings {
  orsProfile: 'wheelchair' | 'foot-walking';
  maxInclinePct?: number;
  maxKerbM?: number;
  preference?: 'recommended' | 'shortest';
}

export interface MobilityOverrides {
  maxInclinePct?: number;
  maxKerbM?: number;
}

export const mobilityProfiles = pgTable('mobility_profiles', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  icon: text('icon').notNull(),
  description: text('description').notNull(),
  settings: jsonb('settings').$type<ProfileSettings>().notNull(),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const userMobility = pgTable('user_mobility', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  profileId: integer('profile_id')
    .notNull()
    .references(() => mobilityProfiles.id),
  overrides: jsonb('overrides').$type<MobilityOverrides>().notNull().default({}),
});

export type MobilityProfile = typeof mobilityProfiles.$inferSelect;
