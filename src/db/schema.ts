import { relations } from 'drizzle-orm';
import {
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. Users table (citizens and admins)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(), // Firebase Auth UID for Google Sign-In users
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone').notNull().default(''),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('citizen'), // 'citizen' | 'admin'
  resetTokenHash: text('reset_token_hash'),
  resetTokenExpiresAt: timestamp('reset_token_expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. Departments table
export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  code: text('code').notNull().unique(),
  description: text('description').notNull(),
  contactEmail: text('contact_email').notNull(),
  slaHours: integer('sla_hours').notNull().default(72),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Admin profiles table
export const admins = pgTable('admins', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  designation: text('designation').notNull().default('Grievance Redressal Officer'),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  employeeCode: text('employee_code').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Complaint Categories table
export const complaintCategories = pgTable('complaint_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  defaultDepartmentId: integer('default_department_id').references(
    () => departments.id,
    { onDelete: 'set null' },
  ),
  description: text('description').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. Complaints table
export const complaints = pgTable('complaints', {
  id: serial('id').primaryKey(),
  complaintCode: text('complaint_code').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  categoryId: integer('category_id')
    .references(() => complaintCategories.id)
    .notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id)
    .notNull(),
  location: text('location').notNull().default(''),
  priority: text('priority').notNull().default('Normal'), // 'Low' | 'Normal' | 'High' | 'Urgent'
  status: text('status').notNull().default('Submitted'), // 'Submitted' | 'Under Review' | 'In Progress' | 'Resolved' | 'Rejected'
  attachmentName: text('attachment_name'),
  attachmentType: text('attachment_type'),
  attachmentPath: text('attachment_path'),
  adminRemarks: text('admin_remarks'),
  assignedAdminId: integer('assigned_admin_id').references(() => admins.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 6. Complaint Status History table
export const complaintStatusHistory = pgTable('complaint_status_history', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull(),
  status: text('status').notNull(),
  remarks: text('remarks').notNull(),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  updatedByName: text('updated_by_name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Feedback table
export const feedback = pgTable('feedback', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  rating: integer('rating').notNull(),
  comments: text('comments').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relational definitions
export const usersRelations = relations(users, ({ one, many }) => ({
  adminProfile: one(admins, {
    fields: [users.id],
    references: [admins.userId],
  }),
  complaints: many(complaints),
  feedbackEntries: many(feedback),
  statusUpdates: many(complaintStatusHistory),
}));

export const departmentsRelations = relations(departments, ({ many }) => ({
  admins: many(admins),
  categories: many(complaintCategories),
  complaints: many(complaints),
}));

export const adminsRelations = relations(admins, ({ one, many }) => ({
  user: one(users, {
    fields: [admins.userId],
    references: [users.id],
  }),
  department: one(departments, {
    fields: [admins.departmentId],
    references: [departments.id],
  }),
  assignedComplaints: many(complaints),
}));

export const complaintCategoriesRelations = relations(
  complaintCategories,
  ({ one, many }) => ({
    defaultDepartment: one(departments, {
      fields: [complaintCategories.defaultDepartmentId],
      references: [departments.id],
    }),
    complaints: many(complaints),
  }),
);

export const complaintsRelations = relations(complaints, ({ one, many }) => ({
  citizen: one(users, {
    fields: [complaints.userId],
    references: [users.id],
  }),
  category: one(complaintCategories, {
    fields: [complaints.categoryId],
    references: [complaintCategories.id],
  }),
  department: one(departments, {
    fields: [complaints.departmentId],
    references: [departments.id],
  }),
  assignedAdmin: one(admins, {
    fields: [complaints.assignedAdminId],
    references: [admins.id],
  }),
  history: many(complaintStatusHistory),
  feedback: one(feedback, {
    fields: [complaints.id],
    references: [feedback.complaintId],
  }),
}));

export const complaintStatusHistoryRelations = relations(
  complaintStatusHistory,
  ({ one }) => ({
    complaint: one(complaints, {
      fields: [complaintStatusHistory.complaintId],
      references: [complaints.id],
    }),
    updatedBy: one(users, {
      fields: [complaintStatusHistory.updatedByUserId],
      references: [users.id],
    }),
  }),
);

export const feedbackRelations = relations(feedback, ({ one }) => ({
  complaint: one(complaints, {
    fields: [feedback.complaintId],
    references: [complaints.id],
  }),
  user: one(users, {
    fields: [feedback.userId],
    references: [users.id],
  }),
}));
