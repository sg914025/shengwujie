"""声无界 · 张轩博。Django 接口边界和多设备同源事件测试，均不启用网络监听。"""
from django.test import SimpleTestCase, Client
from house import House
import json

class MasterTest(SimpleTestCase):
    def test_sign_models(self):
        client=Client(HTTP_HOST='127.0.0.1:18763')
        for name in ['hand.task','pose.task','face.task','vision_wasm_internal.wasm','vision_wasm_nosimd_internal.wasm']:
            res=client.head('/vendor/'+name)
            self.assertEqual(res.status_code,200)
            self.assertGreater(int(res['Content-Length']),1000000)
            self.assertEqual(res['Content-Type'],'application/wasm' if name.endswith('.wasm') else 'application/octet-stream')
        self.assertEqual(client.head('/vendor/unknown.task').status_code,404)

    def test_sign_model_routing(self):
        from unittest.mock import patch
        client=Client(HTTP_HOST='127.0.0.1:18763', HTTP_X_SOUND_WEB='2')
        data=bytes(12*224*224*3)
        def post(**extra):
            return client.post('/api/sign',data,content_type='application/octet-stream',**extra)
        with patch('csl_api.subprocess.run') as run:
            run.return_value.stdout=b'{"choices":[]}'
            self.assertEqual(post(HTTP_X_SIGN_MODEL='unknown').status_code,400)
            run.assert_not_called()
            for header,expected in [({},'corrnet'),({'HTTP_X_SIGN_MODEL':'m2etp'},'m2etp'),({'HTTP_X_SIGN_MODEL':'corrnet'},'corrnet')]:
                self.assertEqual(post(**header).status_code,200)
                self.assertEqual(run.call_args.args[0][-1],expected)
                self.assertEqual(run.call_args.kwargs['input'],data)
            self.assertEqual(client.post('/api/sign',b'bad',content_type='application/octet-stream').status_code,400)

    def test_local_only(self):
        client=Client(HTTP_HOST='127.0.0.1:18763')
        self.assertIn('camera=(self)',client.get('/')['Permissions-Policy'])
        self.assertIn('camera=()',client.get('/node.html')['Permissions-Policy'])
        self.assertEqual(client.get('/api/ready').json()['framework'],'Django')
        self.assertEqual(client.get('/api/ready',HTTP_HOST='untrusted.invalid').status_code,403)
        self.assertEqual(client.get('/settings.py').status_code,404)
        self.assertEqual(client.post('/api/home',b'{}',content_type='application/json').status_code,403)
        self.assertEqual(client.post('/api/home',b'{}',content_type='application/json',HTTP_X_SOUND_WEB='2',HTTP_ORIGIN='https://untrusted.invalid').status_code,403)
        self.assertEqual(client.post('/api/home',b'{}',content_type='application/json',HTTP_X_SOUND_WEB='2').status_code,200)
        self.assertEqual(client.get('/pair').status_code,404)

    def test_room_fusion(self):
        h=House()
        for id,room,snr in [('a',2,10),('b',1,22)]:
            h.report(100,dict(id=id,name=id,room=room,level=-22),'敲门声',.8,snr)
        self.assertEqual(len(h.events),1)
        self.assertEqual(h.events[0]['room'],1)
        self.assertFalse(h.events[0]['ambiguous'])
        h.report(101,dict(id='a',name='a',room=2,level=-17),'敲门声',.8,21)
        self.assertTrue(h.events[0]['ambiguous'])
        h.report(105,dict(id='a',name='a',room=2,level=-17),'敲门声',.8,21)
        self.assertEqual(len(h.events),2)

    def test_moving_phone(self):
        h=House()
        h.devices['p']={'id':'1'}
        msg=dict(key='p',active=True,room=1,name='手机',moving=True,level=-20,
                 event=dict(label='敲门声',score=.8,snr=20))
        h.mobile('/sync',msg)
        self.assertFalse(h.devices['p']['active'])
        self.assertFalse(h.events)
        h.mobile('/sync',dict(msg,moving=False))
        self.assertEqual(h.events[0]['room'],1)

    def test_missing_credentials(self):
        h=House()
        with self.assertRaises(ValueError):h.mobile('/pair',{'code':''})
        with self.assertRaises(KeyError):h.mobile('/sync',{'key':'bad'})
        self.assertFalse(h.devices)

class ScanTests(SimpleTestCase):
    def test_video_bounds_and_status(self):
        client=Client(HTTP_HOST='127.0.0.1:18763',HTTP_X_SOUND_WEB='2')
        self.assertEqual(client.post('/api/scan/status',b'{}',content_type='text/plain').json()['status'],'idle')
        self.assertEqual(client.post('/api/scan/upload',b'bad',content_type='application/octet-stream').status_code,422)
        self.assertEqual(client.get('/models/indoor.onnx').status_code,404)
        self.assertEqual(client.post('/api/scan/invite',b'{}',content_type='text/plain').status_code,422)
    def test_camera_permission_bound_to_invite(self):
        from scan_api import Scan
        from house import hub
        from django.test import RequestFactory
        from unittest.mock import patch
        import time
        scan=Scan()
        listener=object()
        req=RequestFactory().post('/scan/upload',b'abcdef',content_type='application/octet-stream')
        req.META['sound.mobile']=listener
        with patch.object(hub,'server',listener):
            scan.token='token';scan.until=time.time()+5;scan.listener=listener
            self.assertEqual(scan.upload(req).status_code,403)
            req=RequestFactory().post('/scan/upload',b'abcdef',content_type='application/octet-stream',HTTP_X_SCAN='token')
            req.META['sound.mobile']=listener
            self.assertTrue(scan.valid(req))
            scan.until=time.time()-1
            self.assertFalse(scan.valid(req))
            scan.cancel()
            self.assertFalse(scan.valid(req))

