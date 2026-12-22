import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  doublePrecision,
  geometry,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', ['user', 'admin']);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    /** Identificador fijo de la cuenta de Google (`sub`), si la persona entra con Google. */
    googleSub: text('google_sub').unique(),
    /** Las sesiones (JWT) emitidas antes de este instante ya no valen. Se fija al unir con Google. */
    sessionsValidAfter: timestamp('sessions_valid_after', { withTimezone: true }),
    role: userRole('role').notNull().default('user'),
    blocked: boolean('blocked').notNull().default(false),
    rejectedReports: integer('rejected_reports').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('users_email_normalized', sql`${t.email} = lower(btrim(${t.email}))`),
    check('users_login_method', sql`${t.passwordHash} IS NOT NULL OR ${t.googleSub} IS NOT NULL`),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export interface ProfileSettings {
  orsProfile: 'wheelchair' | 'foot-walking';
  maxInclinePct?: number;
  maxKerbM?: number;
  preference?: 'recommended' | 'shortest';
  /** Ritmo medio del perfil en km/h: el tiempo de la ruta es distancia ÷ velocidad. */
  speedKmh?: number;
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

/** Capas de datos abiertos del Ayuntamiento (§8.3): solo informativas, se copian a diario. */
export const officialLayers = pgTable('official_layers', {
  slug: text('slug').primaryKey(),
  name: text('name').notNull(),
  sourceUrl: text('source_url').notNull(),
  syncedAt: timestamp('synced_at', { withTimezone: true }),
  sourceUpdatedAt: timestamp('source_updated_at', { withTimezone: true }),
  lastError: text('last_error'),
  lastErrorAt: timestamp('last_error_at', { withTimezone: true }),
});

export const officialFeatures = pgTable(
  'official_features',
  {
    id: serial('id').primaryKey(),
    layerSlug: text('layer_slug')
      .notNull()
      .references(() => officialLayers.slug, { onDelete: 'cascade' }),
    sourceId: text('source_id').notNull(),
    location: geometry('location', { type: 'point', mode: 'xy', srid: 4326 }).notNull(),
    line: jsonb('line'),
    title: text('title').notNull(),
    address: text('address'),
    properties: jsonb('properties').notNull().default({}),
  },
  (t) => [
    uniqueIndex('official_features_layer_source_uq').on(t.layerSlug, t.sourceId),
    index('official_features_layer_idx').on(t.layerSlug),
  ],
);

/** Lugares guardados por cada persona («Casa», «Centro de salud»…), máximo 10. */
export const savedPlaces = pgTable(
  'saved_places',
  {
    id: serial('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    label: text('label').notNull(),
    lon: doublePrecision('lon').notNull(),
    lat: doublePrecision('lat').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('saved_places_user_name').on(t.userId, sql`lower(${t.name})`)],
);
export type SavedPlace = typeof savedPlaces.$inferSelect;
