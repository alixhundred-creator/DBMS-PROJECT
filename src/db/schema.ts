import { relations } from 'drizzle-orm';
import { boolean, integer, pgTable, serial, text } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  user_id: serial('user_id').primaryKey(),
  uid: text('uid').unique(),
  email: text('email'),
  username: text('username').notNull().unique(),
  password_hash: text('password_hash').notNull(),
  full_name: text('full_name').notNull(),
  role: text('role').notNull(),
  is_active: boolean('is_active').notNull().default(true),
  created_at: text('created_at').notNull(),
});

export const patients = pgTable('patients', {
  patient_id: serial('patient_id').primaryKey(),
  user_id: integer('user_id').references(() => users.user_id),
  first_name: text('first_name').notNull(),
  last_name: text('last_name').notNull(),
  date_of_birth: text('date_of_birth').notNull(),
  gender: text('gender').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  address: text('address'),
  registered_at: text('registered_at').notNull(),
});

export const physicians = pgTable('physicians', {
  physician_id: serial('physician_id').primaryKey(),
  user_id: integer('user_id').references(() => users.user_id),
  full_name: text('full_name').notNull(),
  specialization: text('specialization').notNull(),
  phone: text('phone'),
  consultation_fee: integer('consultation_fee').notNull().default(1500),
  is_active: boolean('is_active').notNull().default(true),
});

export const physicianAvailability = pgTable('physician_availability', {
  availability_id: serial('availability_id').primaryKey(),
  physician_id: integer('physician_id')
    .references(() => physicians.physician_id)
    .notNull(),
  day_of_week: integer('day_of_week').notNull(),
  start_time: text('start_time').notNull(),
  end_time: text('end_time').notNull(),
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
  appointment_date: text('appointment_date').notNull(),
  start_time: text('start_time').notNull(),
  status: text('status').notNull().default('Scheduled'),
  reason: text('reason'),
  diagnosis: text('diagnosis'),
  booking_source: text('booking_source').notNull().default('Call'),
  created_at: text('created_at').notNull(),
});

export const testTypes = pgTable('test_types', {
  test_type_id: serial('test_type_id').primaryKey(),
  test_name: text('test_name').notNull().unique(),
  sample_type: text('sample_type').notNull(),
  unit: text('unit'),
  reference_range: text('reference_range'),
  price: integer('price').notNull().default(0),
  turnaround_hrs: integer('turnaround_hrs').notNull().default(24),
});

export const testOrders = pgTable('test_orders', {
  order_id: serial('order_id').primaryKey(),
  order_ref: text('order_ref').notNull().unique(),
  appointment_id: integer('appointment_id')
    .references(() => appointments.appointment_id)
    .notNull(),
  physician_id: integer('physician_id')
    .references(() => physicians.physician_id)
    .notNull(),
  test_type_id: integer('test_type_id')
    .references(() => testTypes.test_type_id)
    .notNull(),
  ordered_at: text('ordered_at').notNull(),
  status: text('status').notNull().default('Ordered'),
  clinical_note: text('clinical_note'),
});

export const samples = pgTable('samples', {
  sample_id: serial('sample_id').primaryKey(),
  barcode: text('barcode').notNull().unique(),
  order_id: integer('order_id')
    .references(() => testOrders.order_id)
    .notNull()
    .unique(),
  collected_by: integer('collected_by').references(() => users.user_id),
  collected_at: text('collected_at'),
  status: text('status').notNull().default('Pending Collection'),
  remarks: text('remarks'),
});

export const labResults = pgTable('lab_results', {
  result_id: serial('result_id').primaryKey(),
  order_id: integer('order_id')
    .references(() => testOrders.order_id)
    .notNull()
    .unique(),
  result_value: text('result_value').notNull(),
  flag: text('flag').notNull().default('Normal'),
  remarks: text('remarks'),
  entered_by: integer('entered_by').references(() => users.user_id),
  entered_at: text('entered_at').notNull(),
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
