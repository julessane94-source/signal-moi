#!/usr/bin/env pwsh
<#
.SYNOPSIS
  Exécute toutes les migrations sur la base de données de production
.DESCRIPTION
  Script pour exécuter les migrations SQL sur PostgreSQL Render
#>

param(
    [string]$DatabaseUrl = $env:DATABASE_URL
)

Write-Host "🔧 Exécution des migrations Signal-Moi..." -ForegroundColor Cyan

# Définir la variable d'environnement
if ([string]::IsNullOrWhiteSpace($DatabaseUrl)) { throw 'Définissez DATABASE_URL avant de lancer ce script.' }
$env:DATABASE_URL = $DatabaseUrl
Write-Host "📡 DATABASE_URL configurée." -ForegroundColor Yellow

# Exécuter le script de migration
try {
    Write-Host "`n▶️  Lancement des migrations..." -ForegroundColor Green
    node scripts/run_migrations_sql.js
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "`n✅ Migrations exécutées avec succès!" -ForegroundColor Green
    } else {
        Write-Host "`n❌ Erreur lors des migrations" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "❌ Erreur: $_" -ForegroundColor Red
    exit 1
}
