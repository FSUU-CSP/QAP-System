# Postman Testing Integration Guide

This guide will help you set up comprehensive API testing using Postman with your Laravel application.

## Table of Contents
1. [Postman Collection Setup](#1-postman-collection-setup)
2. [Mock Server Setup](#2-mock-server-setup)
3. [JSON Server Alternative](#3-json-server-alternative)
4. [Frontend Testing](#4-frontend-testing)
5. [Environment Variables](#5-environment-variables)

## 1. Postman Collection Setup

### Step 1: Create a New Collection
1. Open Postman
2. Click "New" → "Collection"
3. Name it "Laravel API Testing"
4. Add description: "Complete API testing for Laravel Document Management System"

### Step 2: Set Up Environment Variables
1. Click the gear icon (⚙️) in the top right
2. Click "Add" to create new environment
3. Name it "Laravel Local"
4. Add these variables:
   - `base_url`: `http://localhost:8000/api`
   - `auth_token`: (leave empty, will be set dynamically)
   - `user_id`: (leave empty, will be set dynamically)

### Step 3: Create Authentication Request
1. Create new request in collection
2. Method: POST
3. URL: `{{base_url}}/auth/login`
4. Body (raw JSON):
```json
{
    "email": "admin@example.com",
    "password": "password"
}
```
5. In Tests tab, add:
```javascript
if (pm.response.code === 200) {
    const response = pm.response.json();
    pm.environment.set("auth_token", response.access_token);
    pm.environment.set("user_id", response.user.id);
}
```

### Step 4: Create User Management Requests

#### POST - Register User (recommended)
1. Method: POST
2. URL: `{{base_url}}/auth/register`
3. Headers:
   - `Content-Type`: `application/json`
4. Body (raw JSON):
```json
{
    "firstName": "Test",
    "lastName": "User",
    "email": "testuser@urios.edu.ph",
    "password": "password123",
    "password_confirmation": "password123",
    "phoneNumber": "+1234567890",
    "departmentId": "40a0e910-eef9-40aa-b801-b4d2ea00a06d"
}
```
5. Tests:
```javascript
pm.test("Status code is 201", function () {
  pm.response.to.have.status(201);
});

pm.test("User registered successfully", function () {
  const response = pm.response.json();
  pm.expect(response).to.have.property('status', 'success');
  pm.expect(response).to.have.property('user');
  pm.expect(response.user).to.have.property('id');
  pm.environment.set("created_user_id", response.user.id);
});
```

#### GET - Retrieve Users
1. Method: GET
2. URL: `{{base_url}}/user`
3. Headers:
   - `Authorization`: `Bearer {{auth_token}}`
4. Tests:
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Response is an array", function () {
    const response = pm.response.json();
    pm.expect(response).to.be.an('array');
});
```

#### GET - Retrieve Specific User
1. Method: GET
2. URL: `{{base_url}}/user/{{created_user_id}}`
3. Headers:
   - `Authorization`: `Bearer {{auth_token}}`
4. Tests:
```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("User data is correct", function () {
    const response = pm.response.json();
    pm.expect(response).to.have.property('id');
    pm.expect(response).to.have.property('email');
});
```

### Step 5: Create Document Management Requests

#### POST - Create Document
1. Method: POST
2. URL: `{{base_url}}/document`
3. Headers:
   - `Authorization`: `Bearer {{auth_token}}`
   - `Accept`: `application/json`
   - Do NOT set `Content-Type` manually; Postman will set the multipart boundary automatically
4. Body (form-data):
   - `name` (Text): "Test Document"
   - `uploadFile` (File): (select file)
   - `description` (Text, optional)
   - `location` (Text, optional; default `local`, use `s3` only if S3 is configured)
   - `categoryId` (Text): a valid category UUID (use GET `/api/category` to pick one)
   - `documentMetaDatas` (Text): []
   - `documentRolePermissions` (Text): []
   - `documentUserPermissions` (Text): []

5. Tests (paste in Scripts → Tests):
```javascript
// Status should be 200 (repository returns string id)
pm.test("Status code is 200", function () {
  pm.response.to.have.status(200);
});

// Response should be a non-empty string (the new document id)
pm.test("Returns document id", function () {
  const body = pm.response.text();
  pm.expect(body).to.be.a("string").and.to.not.be.empty;
  // optionally store created id for follow-up requests
  pm.environment.set("created_document_id", body.replace(/"/g, ''));
});
```

#### GET - Retrieve Documents
1. Method: GET
2. URL: `{{base_url}}/documents`
3. Headers:
   - `Authorization`: `Bearer {{auth_token}}`
   - `Accept`: `application/json`
4. Query Params (all are required by backend – empty values are okay):
   - `orderBy`: `createdDate desc` (e.g., `name asc` | `categoryName asc` | `location asc`)
   - `pageSize`: `10`
   - `skip`: `0`
   - `categoryId`: `` (empty or a valid category UUID)
   - `name`: `` (empty allowed)
   - `location`: `` (empty or `local`/`s3`)
   - `metaTags`: `` (empty allowed)
   - `createDateString`: `` (empty or `YYYY-MM-DD`)
5. Tests:
```javascript
pm.test("Status code is 200", function () {
  pm.response.to.have.status(200);
});

pm.test("Response is an array", function () {
  const response = pm.response.json();
  pm.expect(response).to.be.an('array');
});

// Capture totalCount/pageSize/skip response headers if present
pm.test("Paging headers present", function () {
  const total = pm.response.headers.get('totalCount');
  const size = pm.response.headers.get('pageSize');
  const skip = pm.response.headers.get('skip');
  pm.expect(total).to.exist;
  pm.expect(size).to.exist;
  pm.expect(skip).to.exist;
});
```

## 2. Mock Server Setup

### Step 1: Create Mock Server in Postman
1. In your collection, click "Mock Servers"
2. Click "Create Mock Server"
3. Select your collection
4. Name: "Laravel API Mock"
5. Environment: Create new "Mock Environment"
6. Click "Create"

### Step 2: Configure Mock Responses
1. Go to your collection
2. For each request, click "Examples" tab
3. Click "Add Example"
4. Add mock response data

#### Example Mock Response for GET /user:
```json
{
    "data": [
        {
            "id": 1,
            "email": "admin@example.com",
            "firstName": "Admin",
            "lastName": "User",
            "department": {
                "id": 1,
                "name": "IT Department"
            }
        },
        {
            "id": 2,
            "email": "user@example.com",
            "firstName": "Regular",
            "lastName": "User",
            "department": {
                "id": 2,
                "name": "HR Department"
            }
        }
    ]
}
```

#### Example Mock Response for POST /user:
```json
{
    "id": 3,
    "email": "newuser@example.com",
    "firstName": "New",
    "lastName": "User",
    "department": {
        "id": 1,
        "name": "IT Department"
    },
    "created_at": "2024-01-15T10:30:00Z"
}
```

### Step 3: Test Mock Server
1. Copy the mock server URL from Postman
2. Create new environment variable `mock_url` with the mock server URL
3. Update your requests to use `{{mock_url}}` instead of `{{base_url}}`
4. Test your requests against the mock server

## 3. JSON Server Alternative

### Step 1: Install JSON Server
```bash
npm install -g json-server
```

### Step 2: Create Mock Data File
Create `mock-data.json`:
```json
{
    "users": [
        {
            "id": 1,
            "email": "admin@example.com",
            "firstName": "Admin",
            "lastName": "User",
            "departmentId": 1,
            "department": {
                "id": 1,
                "name": "IT Department"
            }
        },
        {
            "id": 2,
            "email": "user@example.com",
            "firstName": "Regular",
            "lastName": "User",
            "departmentId": 2,
            "department": {
                "id": 2,
                "name": "HR Department"
            }
        }
    ],
    "documents": [
        {
            "id": 1,
            "title": "Sample Document",
            "description": "A sample document for testing",
            "categoryId": 1,
            "folderId": 1,
            "created_at": "2024-01-15T10:30:00Z"
        }
    ],
    "categories": [
        {
            "id": 1,
            "name": "General",
            "description": "General documents"
        }
    ],
    "departments": [
        {
            "id": 1,
            "name": "IT Department",
            "description": "Information Technology"
        },
        {
            "id": 2,
            "name": "HR Department",
            "description": "Human Resources"
        }
    ]
}
```

### Step 3: Start JSON Server
```bash
json-server --watch mock-data.json --port 3000
```

### Step 4: Test JSON Server
- GET: `http://localhost:3000/users`
- POST: `http://localhost:3000/users` (with JSON body)
- PUT: `http://localhost:3000/users/1` (with JSON body)
- DELETE: `http://localhost:3000/users/1`

## 4. Frontend Testing

### Step 1: Update Frontend API Configuration
In your Angular frontend, create environment files:

#### `src/environments/environment.ts`:
```typescript
export const environment = {
  production: false,
  apiUrl: 'http://localhost:8000/api',
  mockMode: false
};
```

#### `src/environments/environment.mock.ts`:
```typescript
export const environment = {
  production: false,
  apiUrl: 'http://localhost:3000', // JSON Server URL
  mockMode: true
};
```

### Step 2: Create API Service with Mock Support
```typescript
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private baseUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  // User management
  getUsers(): Observable<any> {
    const endpoint = environment.mockMode ? '/users' : '/user';
    return this.http.get(`${this.baseUrl}${endpoint}`);
  }

  createUser(userData: any): Observable<any> {
    const endpoint = environment.mockMode ? '/users' : '/user';
    return this.http.post(`${this.baseUrl}${endpoint}`, userData);
  }

  getUser(id: number): Observable<any> {
    const endpoint = environment.mockMode ? `/users/${id}` : `/user/${id}`;
    return this.http.get(`${this.baseUrl}${endpoint}`);
  }

  // Document management
  getDocuments(): Observable<any> {
    const endpoint = environment.mockMode ? '/documents' : '/documents';
    return this.http.get(`${this.baseUrl}${endpoint}`);
  }
}
```

### Step 3: Test Frontend Against Mock Server
1. Start JSON Server: `json-server --watch mock-data.json --port 3000`
2. Update your Angular app to use `environment.mock.ts`
3. Test all frontend functionality
4. Compare responses with live API

### Step 4: Switch Between Mock and Live API
1. To test with mock: Use `environment.mock.ts`
2. To test with live API: Use `environment.ts`
3. Use Angular CLI build configurations:
```bash
# Build with mock
ng build --configuration=mock

# Build with live API
ng build --configuration=production
```

## 5. Environment Variables

### Postman Environment Variables
- `base_url`: `http://localhost:8000/api`
- `mock_url`: `https://your-mock-server-url`
- `auth_token`: (dynamically set)
- `user_id`: (dynamically set)
- `created_user_id`: (dynamically set)

### Laravel Environment Variables
Make sure your `.env` file has:
```
APP_URL=http://localhost:8000
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=your_database
DB_USERNAME=your_username
DB_PASSWORD=your_password
```

## Testing Workflow

1. **Start with Mock Server**: Test your frontend against mock data
2. **Validate API Design**: Ensure your API responses match expected structure
3. **Test Live API**: Switch to live API and test real functionality
4. **Compare Results**: Ensure consistency between mock and live responses
5. **Automate Testing**: Use Postman's collection runner for automated testing

## Best Practices

1. **Consistent Response Format**: Ensure all API responses follow the same structure
2. **Error Handling**: Test error scenarios (400, 401, 404, 500)
3. **Authentication**: Test with and without valid tokens
4. **Data Validation**: Test with invalid data to ensure proper validation
5. **Performance**: Monitor response times and optimize as needed

## Troubleshooting

### Common Issues:
1. **CORS Errors**: Ensure your Laravel API has proper CORS configuration
2. **Authentication Issues**: Check token format and expiration
3. **Mock Server Not Working**: Verify mock server URL and examples
4. **JSON Server Issues**: Check if port 3000 is available

### Solutions:
1. **CORS**: Add proper headers in Laravel middleware
2. **Auth**: Implement proper JWT token handling
3. **Mock**: Double-check example responses in Postman
4. **JSON Server**: Use different port or stop conflicting services
