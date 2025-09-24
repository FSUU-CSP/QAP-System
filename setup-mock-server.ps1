Write-Host "Setting up Laravel API Mock Server..." -ForegroundColor Green
Write-Host ""

Write-Host "Installing JSON Server..." -ForegroundColor Yellow
npm install -g json-server

Write-Host ""
Write-Host "Starting Mock Server..." -ForegroundColor Green
Write-Host "Mock Server will be available at: http://localhost:3000" -ForegroundColor Cyan
Write-Host ""
Write-Host "Available endpoints:" -ForegroundColor Yellow
Write-Host "- GET    http://localhost:3000/api/users" -ForegroundColor White
Write-Host "- POST   http://localhost:3000/api/user" -ForegroundColor White
Write-Host "- GET    http://localhost:3000/api/user/1" -ForegroundColor White
Write-Host "- PUT    http://localhost:3000/api/user/1" -ForegroundColor White
Write-Host "- DELETE http://localhost:3000/api/user/1" -ForegroundColor White
Write-Host "- GET    http://localhost:3000/api/documents" -ForegroundColor White
Write-Host "- GET    http://localhost:3000/api/category" -ForegroundColor White
Write-Host "- GET    http://localhost:3000/api/departments" -ForegroundColor White
Write-Host ""
Write-Host "Press Ctrl+C to stop the server" -ForegroundColor Red
Write-Host ""

json-server --watch mock-data.json --port 3000 --routes routes.json --middlewares cors.js
