# Quick Start Guide - Postman Testing Integration

## 🚀 Quick Setup (5 minutes)

### Step 1: Import Postman Collection
1. Open Postman
2. Click "Import" button
3. Select `Laravel_API_Testing.postman_collection.json`
4. Click "Import"

### Step 2: Set Up Environment
1. In Postman, click the gear icon (⚙️) in top right
2. Click "Add" to create new environment
3. Name: "Laravel Local"
4. Add variable: `base_url` = `http://localhost:8000/api`
5. Click "Save"

### Step 3: Start Your Laravel API
```bash
# In your Laravel project directory
php artisan serve
```

### Step 4: Test Authentication
1. In Postman, select "Laravel Local" environment
2. Go to "Authentication" → "Login"
3. Update email/password in request body
4. Click "Send"
5. Check if token is automatically saved

### Step 5: Test User Management
1. Go to "User Management" → "Get All Users"
2. Click "Send" - should return user list
3. Go to "Create User"
4. Update user data in request body
5. Click "Send" - should create new user

## 🔧 Mock Server Setup (Alternative)

### Option A: JSON Server (Recommended)
```bash
# Install JSON Server
npm install -g json-server

# Start mock server
json-server --watch mock-data.json --port 3000 --routes routes.json --middlewares cors.js
```

### Option B: Windows Batch File
```bash
# Double-click setup-mock-server.bat
# OR run in PowerShell:
.\setup-mock-server.ps1
```

### Test Mock Server
- Mock API: `http://localhost:3000/api/users`
- Live API: `http://localhost:8000/api/user`

## 📋 Available Endpoints

### Authentication
- `POST /api/auth/login` - Login user
- `POST /api/auth/register` - Register user
- `POST /api/auth/logout` - Logout user

### User Management
- `GET /api/user` - Get all users
- `POST /api/user` - Create user
- `GET /api/user/{id}` - Get user by ID
- `PUT /api/user/{id}` - Update user
- `DELETE /api/user/{id}` - Delete user

### Document Management
- `GET /api/documents` - Get all documents
- `POST /api/document` - Create document (with file upload)

### Categories
- `GET /api/category` - Get all categories
- `POST /api/category` - Create category

## 🧪 Testing Workflow

1. **Start with Mock Server**: Test your frontend against mock data
2. **Validate API Design**: Ensure responses match expected structure
3. **Test Live API**: Switch to live API and test real functionality
4. **Compare Results**: Ensure consistency between mock and live responses

## 🔍 Troubleshooting

### Common Issues:
- **CORS Errors**: Make sure your Laravel API has CORS middleware enabled
- **Authentication Issues**: Check if JWT token is properly set in environment
- **Mock Server Not Working**: Ensure port 3000 is available

### Quick Fixes:
- Restart Laravel server: `php artisan serve`
- Restart mock server: `Ctrl+C` then run setup script again
- Check environment variables in Postman

## 📚 Next Steps

1. Read the full `POSTMAN_TESTING_GUIDE.md` for detailed instructions
2. Set up automated testing with Postman Collection Runner
3. Integrate with your frontend application
4. Set up CI/CD pipeline with API testing

## 🆘 Need Help?

- Check the detailed guide: `POSTMAN_TESTING_GUIDE.md`
- Verify your Laravel API is running on `http://localhost:8000`
- Ensure all environment variables are set correctly
- Test individual endpoints before running the full collection
