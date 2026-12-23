# 张轩博 · 手机端只开放本地识别需要的资源和配对、同步接口
from django.urls import path,re_path
import views,scan_api,accounts
urlpatterns=[
    path('account',accounts.account),
    path('',views.asset,{'name':'node.html'}),
    re_path(r'^(?P<name>(?:node|sensor|node_worker|listen|vendor/tf\.min|vendor/weights)\.js)$',views.asset),
    path('scan',views.asset,{'name':'phone_scan.html'}),
    path('phone_scan.js',views.asset,{'name':'phone_scan.js'}),
    path('scan/upload',scan_api.scan_view,{'op':'upload'}),
    path('pair',views.node), path('sync',views.node),path('caption',views.caption)
]
