import os
from unittest import TestCase
from unittest.mock import patch
from tests.test_app import client, parts


class TestOptions(TestCase):
    def test_syllabus(self):
        resp=client.post('/api/match',json=dict(topics=['replication','clocks','glaciers'],parts=parts))
        self.assertEqual(resp.json(),[1,0,None])

    @patch('learning.gemini.httpx.post')
    @patch.dict(os.environ, {}, clear=True)
    def test_zero_cloud_calls(self,send):
        self.assertFalse(client.get('/api/status').json()['gemini'])
        for flag, expected in [(False,200),(True,403)]:
            resp=client.post('/api/ask',json=dict(query='replication',parts=parts,generate=flag))
            self.assertEqual(resp.status_code,expected)
        send.assert_not_called()

    @patch('learning.gemini.httpx.post')
    @patch('app.authorised',return_value=True)
    @patch.dict(os.environ, {'GEMINI_MODEL':'mock','GEMINI_API_KEY':''},clear=True)
    def test_synthetic_response(self,auth,send):
        for cite,mode in [(1,'gemini'),(2,'fallback')]:
            reply='{"answer":"Copies","citations":['+str(cite)+']}'
            send.return_value.json.return_value={'candidates':[{'content':{'parts':[{'text':reply}]}}]}
            resp=client.post('/api/ask',json=dict(query='replication',parts=parts,generate=True))
            self.assertEqual(resp.json()['mode'],mode)
            self.assertEqual(resp.json()['refs'],[1])
            self.assertNotIn('vector clock',str(send.call_args.kwargs['json']))
