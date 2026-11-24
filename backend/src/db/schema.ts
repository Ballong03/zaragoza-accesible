import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  geometry,
  index,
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

export const reportTypes = pgTable('report_types', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  icon: text('icon').notNull(),
  blocksPath: boolean('blocks_path').notNull().default(false),
  radiusM: integer('radius_m').notNull().default(0),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const reportStatus = pgEnum('report_status', ['pendiente', 'aceptado', 'resuelto']);
export const aiStatus = pgEnum('ai_status', ['pendiente', 'hecho', 'error']);

export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    typeId: integer('type_id')
      .notNull()
      .references(() => reportTypes.id),
    location: geometry('location', { type: 'point', mode: 'xy', srid: 4326 }).notNull(),
    description: text('description').notNull(),
    photoPath: text('photo_path'),
    status: reportStatus('status').notNull().default('pendiente'),
    expectedEndDate: date('expected_end_date'),
    acceptedBy: uuid('accepted_by'),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** Ayuda de moderación (§7.7): solo sugerencias, nunca cambian el estado del aviso. */
    aiStatus: aiStatus('ai_status'),
    aiAnalysis: jsonb('ai_analysis'),
    aiAnalyzedAt: timestamp('ai_analyzed_at', { withTimezone: true }),
  },
  (t) => [
    index('reports_location_gix').using('gist', t.location),
    index('reports_status_idx').on(t.status),
  ],
);

export type ReportType = typeof reportTypes.$inferSelect;
export type Report = typeof reports.$inferSelect;
