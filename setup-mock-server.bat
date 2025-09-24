@echo off
echo Setting up Laravel API Mock Server...
echo.

echo Installing JSON Server...
npm install -g json-server

echo.
echo Starting Mock Server...
echo Mock Server will be available at: http://localhost:3000
echo.
echo Available endpoints:
echo - GET    http://localhost:3000/api/users
echo - POST   http://localhost:3000/api/user
echo - GET    http://localhost:3000/api/user/1
echo - PUT    http://localhost:3000/api/user/1
echo - DELETE http://localhost:3000/api/user/1
echo - GET    http://localhost:3000/api/documents
echo - GET    http://localhost:3000/api/category
echo - GET    http://localhost:3000/api/departments
echo.
echo Press Ctrl+C to stop the server
echo.

json-server --watch mock-data.json --port 3000 --routes routes.json --middlewares cors.js
