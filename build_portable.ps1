# Empaquetado portable limpio y firmado para Alioth Magic Prescription (ALIOTH ADHD LABS)
# Genera dist\AliothMagicPrescription\AliothMagicPrescription.exe (--onedir) y lo comprime en ZIP.
# Nunca incluye la carpeta data/ (bases de datos, claves IA, firma autógrafa ni plantillas privadas).

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$Py = Join-Path $Root ".venv\Scripts\python.exe"
$Icon = Join-Path $Root "app\static\favicon.ico"
$AppName = "AliothMagicPrescription"
$Version = "1.0.0"
$Thumbprint = "597BCA3FAFA9A1EB4105910122DE77BE42C9FCD5"

Write-Host "==> Verificando PyInstaller..."
$HasPyInstaller = (& $Py -c "import importlib.util; print('OK' if importlib.util.find_spec('PyInstaller') else 'NO')") -eq "OK"
if (-not $HasPyInstaller) {
    Write-Host "==> Instalando PyInstaller en .venv..."
    & $Py -m pip install --upgrade pyinstaller
    if ($LASTEXITCODE -ne 0) { throw "No se pudo instalar PyInstaller." }
}

Write-Host "==> Limpiando compilaciones anteriores..."
Remove-Item -Recurse -Force (Join-Path $Root "build"), (Join-Path $Root "dist") -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force (Join-Path $Root "dist") | Out-Null

# Datos estáticos únicamente (JAMAIS incluir data/)
$StaticArg = "$($Root)\app\static;app\static"

Write-Host "==> Compilando $AppName (--onedir, sin consola)..."
& $Py -m PyInstaller `
    --noconfirm `
    --clean `
    --onedir `
    --windowed `
    --name $AppName `
    --icon $Icon `
    --add-data $StaticArg `
    --hidden-import uvicorn.logging `
    --hidden-import uvicorn.loops.auto `
    --hidden-import uvicorn.protocols.http.auto `
    --hidden-import uvicorn.protocols.http.h11_impl `
    --hidden-import uvicorn.protocols.websockets.auto `
    --hidden-import uvicorn.protocols.websockets.websockets_impl `
    --hidden-import uvicorn.lifespan.on `
    --hidden-import multipart `
    --collect-all pypdfium2 `
    --exclude-module pytest `
    --exclude-module tkinter `
    (Join-Path $Root "run_server.py")

if ($LASTEXITCODE -ne 0) { throw "Error al compilar con PyInstaller." }

$DistDir = Join-Path $Root "dist\$AppName"
$ExePath = Join-Path $DistDir "$AppName.exe"

# Auditoría estricta: verificar que NO exista la carpeta privada data/, branding/, *.db, *.pid ni *.log dentro de dist\
# (excluyendo el catálogo público estático app\static\data\)
$Prohibidos = Get-ChildItem $DistDir -Recurse -ErrorAction SilentlyContinue |
    Where-Object {
        ($_.FullName -notmatch "\\app\\static\\data\\" -and $_.FullName -match "\\data\\") -or
        $_.FullName -match "\\branding\\" -or
        $_.Extension -in ".db", ".db-wal", ".db-shm", ".pid", ".log"
    }
if ($Prohibidos) {
    throw "AUDITORÍA FALLIDA: se detectaron archivos privados en dist: $($Prohibidos.FullName -join ', ')"
}

# Firmar el ejecutable con el certificado local de Alioth PDF Editor (si existe en el almacén)
$Cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert -ErrorAction SilentlyContinue |
    Where-Object { $_.Thumbprint -eq $Thumbprint } | Select-Object -First 1

if ($Cert) {
    Write-Host "==> Firmando $ExePath con $($Cert.Subject)..."
    $Sig = Set-AuthenticodeSignature -FilePath $ExePath -Certificate $Cert -HashAlgorithm SHA256
    Write-Host "    Estado de firma: $($Sig.Status) ($($Sig.StatusMessage))"
} else {
    Write-Warning "Certificado $Thumbprint no encontrado; el ejecutable quedará sin firmar."
}

# Incluir README, LICENSE y carpeta data vacía de referencia
Copy-Item (Join-Path $Root "README.md") $DistDir -ErrorAction SilentlyContinue
Copy-Item (Join-Path $Root "LICENSE") $DistDir -ErrorAction SilentlyContinue

$ZipPath = Join-Path $Root "dist\$AppName-v$Version-portable.zip"
Write-Host "==> Creando paquete portable $ZipPath..."
Compress-Archive -Path $DistDir -DestinationPath $ZipPath -CompressionLevel Optimal -Force

$SizeMB = [Math]::Round((Get-Item $ZipPath).Length / 1MB, 1)
Write-Host "==> LISTO: $ZipPath ($SizeMB MB)"
