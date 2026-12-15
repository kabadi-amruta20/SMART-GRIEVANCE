export type UserRole = 'citizen' | 'admin';

export type ComplaintStatus =
  | 'Submitted'
  | 'Under Review'
  | 'In Progress'
  | 'Resolved'
  | 'Rejected';

export type ComplaintPriority = 'Low' | 'Normal' | 'High' | 'Urgent';

export type AppView = 'home' | 'track' | 'submit' | 'auth' | 'dashboard' | 'admin';

export interface AuthUser {
  id: number;
  uid: string | null;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  hasPassword: boolean;
  createdAt: string;
  adminDesignation?: string | null;
  adminEmployeeCode?: string | null;
  adminId?: number | null;
}

export interface Department {
  id: number;
  name: string;
  code: string;
  description: string;
  contactEmail: string;
  slaHours: number;
  complaintCount: number;
}

export interface ComplaintCategory {
  id: number;
  name: string;
  defaultDepartmentId: number | null;
  defaultDepartmentName: string | null;
  description: string;
  complaintCount: number;
}

export interface StatusHistoryItem {
  id: number;
  complaintId: number;
  status: ComplaintStatus;
  remarks: string;
  updatedByName: string;
  createdAt: string;
}

export interface ComplaintFeedback {
  id: number;
  complaintId: number;
  rating: number;
  comments: string;
  createdAt: string;
}

export interface ComplaintRecord {
  id: number;
  complaintCode: string;
  userId: number;
  citizenName: string;
  citizenEmail?: string;
  citizenPhone?: string;
  title: string;
  description: string;
  categoryId: number;
  categoryName: string;
  departmentId: number;
  departmentName: string;
  departmentCode: string;
  location: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  attachmentName: string | null;
  attachmentType: string | null;
  attachmentPath: string | null;
  adminRemarks: string | null;
  createdAt: string;
  updatedAt: string;
  history: StatusHistoryItem[];
  feedback: ComplaintFeedback | null;
}

export interface PublicStats {
  totalComplaints: number;
  pendingComplaints: number;
  submittedComplaints: number;
  underReviewComplaints: number;
  inProgressComplaints: number;
  resolvedComplaints: number;
  rejectedComplaints: number;
  avgRating: number;
  feedbackCount: number;
  totalUsers: number;
  sampleCodes: Array<{
    complaintCode: string;
    title: string;
    status: ComplaintStatus;
  }>;
}

export interface AdminUserSummary {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  createdAt: string;
  complaintCount: number;
}

export interface AdminFeedbackItem {
  id: number;
  rating: number;
  comments: string;
  createdAt: string;
  complaintId: number;
  complaintCode: string;
  complaintTitle: string;
  departmentName: string;
  citizenName: string;
  citizenEmail: string;
}

export interface ToastNotice {
  id: number;
  type: 'success' | 'error';
  message: string;
}
