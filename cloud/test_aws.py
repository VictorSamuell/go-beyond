import base64
import hashlib
import json
import os
import unittest
from unittest.mock import patch, Mock
from uuid import uuid4

import boto3
from moto import mock_aws
from . import aws_handler as api


class CloudTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, AWS_DEFAULT_REGION='us-east-1', AWS_EC2_METADATA_DISABLED='true',
                         PRINTS_TABLE='gb-test', IMAGES_BUCKET='go-beyond-test')
        env.start()
        self.addCleanup(env.stop)
        mock = mock_aws()
        mock.start()
        self.addCleanup(mock.stop)
        boto3.client('s3').create_bucket(Bucket='go-beyond-test')
        boto3.client('dynamodb').create_table(TableName='gb-test', BillingMode='PAY_PER_REQUEST',
            KeySchema=[{'AttributeName': 'pk', 'KeyType': 'HASH'}, {'AttributeName': 'sk', 'KeyType': 'RANGE'}],
            AttributeDefinitions=[{'AttributeName': k, 'AttributeType': 'S'} for k in ['pk','sk']])
        self.ana, self.bia = str(uuid4()), str(uuid4())
        self.raw = b'\xff\xd8\xffsample'
        self.uid = hashlib.sha256(self.raw).hexdigest()
        self.image = base64.b64encode(self.raw).decode()
        self.item = dict(id=self.uid, title='SSD', filename='teste.jpg', favorite=False,
                         thumbnail='data:image/jpeg;base64,' + self.image, category='Compras', createdAt='2026-12-17')

    def send(self, user, op, status=200, **data):
        event = {'requestContext': {'authorizer': {'jwt': {'claims': {'token_use':'access','sub':user}}}},
                 'body': json.dumps(dict(op=op, **data))}
        response = api.handler(event, None)
        self.assertEqual(response['statusCode'], status, response)
        return json.loads(response['body'])

    def test_isolation_and_versions(self):
        self.assertEqual(api.handler({}, None)['statusCode'], 401)
        self.send('invalid', 'list', 401)
        row = self.send(self.ana,'save',item=self.item,image=self.image)
        self.assertEqual(self.send(self.ana, 'image', id=self.uid)['image'], self.image)
        self.assertEqual(self.send(self.bia,'list',owner=self.ana)['items'], [])
        self.send(self.bia,'image',404,id=self.uid,owner=self.ana)
        self.send(self.bia,'remove',409,id=self.uid,version=row['version'])
        self.send(self.ana,'save',409,item=self.item,image=self.image)
        row['notes'] = 'rascunho'
        edited = self.send(self.ana,'save',item=row)
        self.send(self.ana,'save',409,item=row)
        self.send(self.ana,'remove',409,id=self.uid,version=row['version'])
        self.assertEqual(self.send(self.ana,'list')['items'], [edited])
        self.send(self.ana,'remove',id=self.uid,version=edited['version'])
        self.assertEqual(boto3.client('s3').list_objects_v2(Bucket='go-beyond-test')['KeyCount'],0)

    def test_invalid_input(self):
        self.send(self.ana,'image',400,id='x')
        self.send(self.ana,'save',400,item={**self.item, 'id':'0'*64},image=self.image)
        self.send(self.ana,'save',400,item={**self.item, 'thumbnail':'javascript:code'},image=self.image)
        self.send(self.ana,'ai',400,mode='library',chat={'question':'Teste','sources':[]})
        self.assertEqual(self.send(self.ana,'status')['used'],0)

    def test_quota(self):
        with patch.object(api,'LIMIT',1), patch.object(api,'TOTAL_LIMIT',2):
            store = api.AwsStore()
            store.reserve(self.ana)
            with self.assertRaises(api.Problem):
                store.reserve(self.ana)
            store.reserve(self.bia)
            with self.assertRaises(api.Problem):
                store.reserve(str(uuid4()))
            self.assertEqual(store.status(self.ana)['used'],1)

    def test_models_and_response(self):
        bedrock = Mock()
        store = Mock()
        def result(text):
            bedrock.converse.return_value = {'output':{'message':{'content':[{'text':text}]}}}
        with patch.object(api.boto3, 'client', return_value=bedrock):
            result('SSD [1]')
            answer = api.invoke(store, self.ana, dict(mode='library', chat={'question':'O que salvei?',
                'total':1,'matches':1,'sources':['SSD']}))
            self.assertEqual(answer['answer'],'SSD [1]')
            self.assertEqual(bedrock.converse.call_args.kwargs['modelId'],api.TEXT)
            result('{"description":"Um SSD","tags":["SSD"],"title":"Memória","kind":"offer","product":"SSD 1 TB","price":"R$ 299,90","reminders":[]}')
            response = api.invoke(store,self.ana,dict(mode='describe',image=self.image))
            self.assertEqual(response['tags'],['SSD'])
            self.assertEqual(response['context'], dict(kind='offer',product='SSD 1 TB',cents=29990,days=[]))
            self.assertEqual(bedrock.converse.call_args.kwargs['modelId'],api.VISION)
            result('R$ 299,00')
            self.assertEqual(api.invoke(store,self.ana,dict(mode='ocr',image=self.image))['text'],'R$ 299,00')
            self.assertEqual(api.invoke(store,self.ana,dict(mode='print',image=self.image,chat={'question':'Preço?'}))['answer'],'R$ 299,00')
            self.assertEqual(store.reserve.call_count,4)
