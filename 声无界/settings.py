"""声无界 Django 配置 · 张轩博"""
import secrets
SECRET_KEY=secrets.token_urlsafe(52)
DEBUG=False
ALLOWED_HOSTS=['127.0.0.1']
ROOT_URLCONF='urls'
LANGUAGE_CODE='zh-hans'
TIME_ZONE='Asia/Shanghai'
MIDDLEWARE=['views.Boundaries','django.middleware.security.SecurityMiddleware','django.middleware.clickjacking.XFrameOptionsMiddleware']
INSTALLED_APPS=[]
USE_TZ=True
X_FRAME_OPTIONS='DENY'
SECURE_REFERRER_POLICY='no-referrer'
DATA_UPLOAD_MAX_MEMORY_SIZE=41943040
WSGI_APPLICATION='wsgi.application'
