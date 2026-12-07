param(
    [string]$DatabasePath = "C:\Users\Admin\AppData\Local\Temp\hiddenstage-local-runtime.sqlite3",
    [int]$Port = 8000
)

$ErrorActionPreference = "Stop"
Set-Location -LiteralPath (Join-Path $PSScriptRoot "..")

# Explicitly override any inherited .env selection. The settings guard also
# rejects a non-loopback target whenever HIDDENSTAGE_LOCAL_RUNTIME is enabled.
$env:DJANGO_ENV_FILE = ""
$env:HIDDENSTAGE_LOCAL_RUNTIME = "1"
$env:DATABASE_URL = "sqlite:///$($DatabasePath.Replace('\', '/'))"

python -c "import os; os.environ.setdefault('DJANGO_SETTINGS_MODULE','config.settings'); import django; django.setup(); from django.conf import settings; db=settings.DATABASES['default']; print('database_engine=' + db['ENGINE']); print('database_name=' + str(db['NAME']))"
python manage.py check
python manage.py migrate --noinput
python manage.py runserver "127.0.0.1:$Port" --noreload
