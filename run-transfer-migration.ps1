#!/usr/bin/env pwsh
<#
.SYNOPSIS
  Execute migrations for the assigned_to transfer feature
#>

if ([string]::IsNullOrWhiteSpace($env:DATABASE_URL)) { throw 'Définissez DATABASE_URL avant de lancer cette migration.' }
$env:DATABASE_SSL = "true"
$env:NODE_ENV = "production"

Write-Host "🔧 Executing migration for transfer feature..." -ForegroundColor Cyan
Write-Host "📡 DATABASE_URL configurée." -ForegroundColor Yellow

node scripts/run_migrations_sql.js

if ($LASTEXITCODE -eq 0) {
    Write-Host "`n✅ Migration successful!" -ForegroundColor Green
} else {
    Write-Host "`n❌ Migration failed!" -ForegroundColor Red
    exit 1
}
