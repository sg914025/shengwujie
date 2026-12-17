"""声无界 · 张轩博 · 独立账号及事件权限测试。"""
from django.test import Client, SimpleTestCase
from unittest.mock import patch
from pathlib import Path
from tempfile import TemporaryDirectory
import json,time

class Profiles(SimpleTestCase):
    def test_sessions(self):
        with TemporaryDirectory() as tmp, patch('accounts.DB',Path(tmp)/'test.db'):
            a,b=[Client(HTTP_HOST='127.0.0.1:18763',HTTP_X_SOUND_WEB='2') for _ in range(2)]
            def post(client,cmd,**kwargs):
                return client.post('/api/account',json.dumps(dict(cmd=cmd,**kwargs)),content_type='application/json')
            self.assertEqual(post(a,'sync').status_code,403)
            self.assertEqual(post(a,'register',name='账号一',password='short').status_code,400)
            for client,name in [(a,'账号一'),(b,'账号二')]:
                self.assertEqual(post(client,'register',name=name,password='testing-only').json()['name'],name)
            stamp=int(time.time()*1000)
            item={'id':'abcdef123456','label':'水声','time':stamp,'level':-22,'duration':2}
            self.assertFalse(post(a,'sync',events=[item]).json()['entries'])
            self.assertEqual(len(post(a,'sync',saveDiary=True,events=[item,item]).json()['entries']),1)
            self.assertFalse(post(b,'state').json()['entries'])
            self.assertEqual(post(a,'sync',name='账号二',favorites=['other']).status_code,403)
            self.assertEqual(post(a,'sync',events=[dict(item,duration=-2)]).status_code,400)
            self.assertEqual(post(a,'logout').status_code,200)
            self.assertEqual(post(a,'login',name='账号一',password='invalid-password').status_code,401)
            self.assertEqual(len(post(a,'login',name='账号一',password='testing-only').json()['entries']),1)
            self.assertFalse(post(a,'sync',removeDay=stamp-5).json()['entries'])
