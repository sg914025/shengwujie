# 张轩博 · 主控端
from django.urls import path,re_path
import views,scan_api,csl_api,accounts
urlpatterns=[
    path('',views.asset),
    path('api/account',accounts.account),
    path('api/sign',csl_api.sign_video),
    path('api/sentence',csl_api.sentence),
    path('api/ready',views.ready),
    re_path(r'^(?P<name>vendor/(?:(?:hand|pose|face)\.task|vision_wasm_(?:nosimd_)?internal\.wasm))$',views.asset),
    re_path(r'^api/scan/(?P<op>upload|sample|invite|status|cancel|revoke)$',scan_api.scan_view),
    re_path(r'^api/(?P<op>pcm|asr|reply|summary|export|speak|home)$',views.api),
    re_path(r'^(?P<name>(?:assets/|vendor/)?[\w.-]+\.(?:html|css|js|png|svg)|assets/(?:story|room-tour)\.(?:mp4|webm))$',views.asset),
]
