$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    dotnet build native/windows/Aurum.csproj -c Release --nologo
    if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
    New-Item -ItemType Directory -Force dist | Out-Null
    Compress-Archive -Path 'native/windows/bin/Release/net48/*' -DestinationPath 'dist/Aurum-Windows-x64.zip' -Force
} finally { Pop-Location }
