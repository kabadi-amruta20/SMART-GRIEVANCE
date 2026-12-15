APP URL - https://smart-grievance.ai.studio
# 🛡️ Smart Grievance – Online Complaint Management System

## 📌 About the Project

**Smart Grievance** is a web-based Online Complaint Management System designed to make the complaint submission and resolution process easier, faster, and more transparent.

The application allows users to register, log in, submit complaints, upload supporting documents, and track their complaint status using a unique complaint ID.

It also provides an admin dashboard where administrators can view complaints, manage users, assign departments, update complaint statuses, and monitor the complaint resolution process.

The main goal of this project is to reduce manual paperwork and provide an efficient digital platform for complaint management.

## 🎯 Objectives

- Provide an online platform for submitting complaints.
- Make complaint tracking simple and convenient.
- Generate unique IDs for every complaint.
- Improve communication between users and administrators.
- Reduce manual paperwork and processing time.
- Maintain transparency in complaint management.

## ✨ Features

### 👤 User Module
- User Registration and Login.
- Secure User Authentication.
- Submit New Complaints.
- Select Complaint Categories.
- Upload Supporting Documents.
- Generate Unique Complaint ID.
- Track Complaint Status.
- View Complaint History.
- Submit Feedback and Ratings.

### 🔐 Admin Module
- Admin Login.
- Admin Dashboard.
- View All Registered Users.
- Manage Submitted Complaints.
- Search Complaints by ID.
- Filter Complaints by Status.
- Assign Complaints to Departments.
- Update Complaint Status.
- Add Remarks and Responses.
- View User Feedback.

### 📊 Complaint Status
- Submitted
- Under Review
- In Progress
- Resolved
- Rejected

## 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| Python | Backend Development |
| React.js | Frontend Development |
| HTML5 | Web Structure |
| CSS3 | Styling |
| JavaScript | Frontend Functionality |
| MySQL | Database Management |
| Git & GitHub | Version Control |

## 🏗️ Project Architecture

The application consists of three main components:

1. **Frontend:** Provides the user interface using React.js.
2. **Backend:** Handles application logic and API requests using Python.
3. **Database:** Stores user information, complaints, departments, and complaint status history using MySQL.

## 📂 Project Structure

```text
Smart-Grievance/
│
├── frontend/
│   ├── public/
│   ├── src/
│   └── package.json
│
├── backend/
│   ├── app.py
│   ├── routes/
│   ├── models/
│   └── requirements.txt
│
├── database/
│   └── schema.sql
│
├── README.md
└── .gitignore
```

*Note: The folder structure may vary depending on the final implementation.*

## ⚙️ Installation and Setup

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### 2. Navigate to the Project Folder

```bash
cd Smart-Grievance
```

### 3. Backend Setup

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv venv
```

Activate the virtual environment:

Windows:

```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the backend server using the appropriate command for your application.

### 4. Frontend Setup

Open another terminal:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the React development server:

```bash
npm start
```

### 5. Database Setup

- Install and configure MySQL.
- Create the required database.
- Import the database schema.
- Configure database credentials in the backend environment settings.

## 🔮 Future Enhancements

- Email and SMS notifications.
- Real-time complaint status updates.
- AI-based complaint categorization.
- Mobile application integration.
- Advanced analytics and reporting.
- Multilingual support.

## 🎓 Project Information

**Project Name:** Smart Grievance – Online Complaint Management System

**Project Type:** BCA Final Year Project

**Domain:** Web Application Development

**Backend:** Python

**Frontend:** React.js

**Database:** MySQL

## 👩‍💻 Developer

**Developed as a Bachelor of Computer Applications (BCA) Final Year Project.**

---

⭐ If you find this project useful, don't forget to give it a star!

**Smart Grievance – Making Complaint Management Simple, Transparent, and Efficient.**
