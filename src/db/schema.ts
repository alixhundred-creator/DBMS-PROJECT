import { relations } from 'drizzle-orm';
import { boolean, integer, pgTable, serial, text, varchar } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  user_id: serial('user_id').primaryKey(),
  uid: varchar('uid', { length: 191 }).unique(),
  email: varchar('email', { length: 191 }),
  username: varchar('username', { length: 100 }).notNull().unique(),
  password_hash: varchar('password_hash', { length: 255 }).notNull(),
  full_name: varchar('full_name', { length: 150 }).notNull(),
  role: varchar('role', { length: 50 }).notNull(),
  is_active: boolean('is_active').notNull().default(true),
  created_at: varchar('created_at', { length: 32 }).notNull(),
});

export const patients = pgTable('patients', {
  patient_id: serial('patient_id').primaryKey(),
  user_id: integer('user_id').references(() => users.user_id),
  first_name: varchar('first_name', { length: 100 }).notNull(),
  last_name: varchar('last_name', { length: 100 }).notNull(),
  date_of_birth: varchar('date_of_birth', { length: 32 }).notNull(),
  gender: varchar('gender', { length: 20 }).notNull(),
  phone: varchar('phone', { length: 40 }).notNull(),
  email: varchar('email', { length: 191 }),
  address: text('address'),
  registered_at: varchar('registered_at', { length: 32 }).notNull(),
});

export const physicians = pgTable('physicians', {
  physician_id: serial('physician_id').primaryKey(),
  user_id: integer('user_id').references(() => users.user_id),
  full_name: varchar('full_name', { length: 150 }).notNull(),
  specialization: varchar('specialization', { length: 120 }).notNull(),
  phone: varchar('phone', { length: 40 }),
  consultation_fee: integer('consultation_fee').notNull().default(1500),
  is_active: boolean('is_active').notNull().default(true),
});

export const physicianAvailability = pgTable('physician_availability', {
  availability_id: serial('availability_id').primaryKey(),
  physician_id: integer('physician_id')
    .references(() => physicians.physician_id)
    .notNull(),
  day_of_week: integer('day_of_week').notNull(),
  start_time: varchar('start_time', { length: 16 }).notNull(),
  end_time: varchar('end_time', { length: 16 }).notNull(),
});

export const appointments = pgTable('appointments', {
  appointment_id: serial('appointment_id').primaryKey(),
  patient_id: integer('patient_id')
    .references(() => patients.patient_id)
    .notNull(),
  physician_id: integer('physician_id')
    .references(() => physicians.physician_id)
    .notNull(),
  booked_by: integer('booked_by').references(() => users.user_id),
  appointment_date: varchar('appointment_date', { length: 32 }).notNull(),
  start_time: varchar('start_time', { length: 16 }).notNull(),
  status: varchar('status', { length: 32 }).notNull().default('Scheduled'),
  reason: text('reason'),
  diagnosis: text('diagnosis'),
  booking_source: varchar('booking_source', { length: 32 }).notNull().default('Call'),
  created_at: varchar('created_at', { length: 32 }).notNull(),
});

export const testTypes = pgTable('test_types', {
  test_type_id: serial('test_type_id').primaryKey(),
  test_name: varchar('test_name', { length: 150 }).notNull().unique(),
  sample_type: varchar('sample_type', { length: 40 }).notNull(),
  unit: varchar('unit', { length: 40 }),
  reference_range: varchar('reference_range', { length: 120 }),
  price: integer('price').notNull().default(0),
  turnaround_hrs: integer('turnaround_hrs').notNull().default(24),
});

export const testOrders = pgTable('test_orders', {
  order_id: serial('order_id').primaryKey(),
  order_ref: varchar('order_ref', { length: 40 }).notNull().unique(),
  appointment_id: integer('appointment_id')
    .references(() => appointments.appointment_id)
    .notNull(),
  physician_id: integer('physician_id')
    .references(() => physicians.physician_id)
    .notNull(),
  test_type_id: integer('test_type_id')
    .references(() => testTypes.test_type_id)
    .notNull(),
  ordered_at: varchar('ordered_at', { length: 32 }).notNull(),
  status: varchar('status', { length: 40 }).notNull().default('Ordered'),
  clinical_note: text('clinical_note'),
});

export const samples = pgTable('samples', {
  sample_id: serial('sample_id').primaryKey(),
  barcode: varchar('barcode', { length: 40 }).notNull().unique(),
  order_id: integer('order_id')
    .references(() => testOrders.order_id)
    .notNull()
    .unique(),
  collected_by: integer('collected_by').references(() => users.user_id),
  collected_at: varchar('collected_at', { length: 32 }),
  status: varchar('status', { length: 40 }).notNull().default('Pending Collection'),
  remarks: text('remarks'),
});

export const labResults = pgTable('lab_results', {
  result_id: serial('result_id').primaryKey(),
  order_id: integer('order_id')
    .references(() => testOrders.order_id)
    .notNull()
    .unique(),
  result_value: varchar('result_value', { length: 150 }).notNull(),
  flag: varchar('flag', { length: 32 }).notNull().default('Normal'),
  remarks: text('remarks'),
  entered_by: integer('entered_by').references(() => users.user_id),
  entered_at: varchar('entered_at', { length: 32 }).notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  patients: many(patients),
  physicians: many(physicians),
}));

export const patientsRelations = relations(patients, ({ one, many }) => ({
  user: one(users, {
    fields: [patients.user_id],
    references: [users.user_id],
  }),
  appointments: many(appointments),
}));

export const physiciansRelations = relations(physicians, ({ one, many }) => ({
  user: one(users, {
    fields: [physicians.user_id],
    references: [users.user_id],
  }),
  availability: many(physicianAvailability),
  appointments: many(appointments),
  orders: many(testOrders),
}));

export const appointmentsRelations = relations(appointments, ({ one, many }) => ({
  patient: one(patients, {
    fields: [appointments.patient_id],
    references: [patients.patient_id],
  }),
  physician: one(physicians, {
    fields: [appointments.physician_id],
    references: [physicians.physician_id],
  }),
  orders: many(testOrders),
}));

export const testOrdersRelations = relations(testOrders, ({ one }) => ({
  appointment: one(appointments, {
    fields: [testOrders.appointment_id],
    references: [appointments.appointment_id],
  }),
  physician: one(physicians, {
    fields: [testOrders.physician_id],
    references: [physicians.physician_id],
  }),
  testType: one(testTypes, {
    fields: [testOrders.test_type_id],
    references: [testTypes.test_type_id],
  }),
  sample: one(samples, {
    fields: [testOrders.order_id],
    references: [samples.order_id],
  }),
  result: one(labResults, {
    fields: [testOrders.order_id],
    references: [labResults.order_id],
  }),
}));
