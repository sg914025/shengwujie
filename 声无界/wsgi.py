# 张轩博
import os,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
sys.path[:0]=[str(ROOT),str(ROOT/'runtime')]
os.environ.setdefault('DJANGO_SETTINGS_MODULE','settings')
from django.core.wsgi import get_wsgi_application
application=get_wsgi_application()
