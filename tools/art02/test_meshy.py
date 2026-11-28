import json
import struct
import tempfile
import unittest
import zlib
from pathlib import Path
from unittest.mock import patch
from urllib.request import Request

import meshy
from formats import glb_document, png_size, sha


def png(byte, width=32):
    def chunk(name,body):
        return struct.pack(">I",len(body))+name+body+struct.pack(">I",zlib.crc32(name+body))
    header=struct.pack(">IIBBBBB",width,32,8,2,0,0,0)
    pixels=(b"\0"+bytes([byte])*3*width)*32
    return b"\x89PNG\r\n\x1a\n"+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(pixels))+chunk(b'IEND',b'')


class Fake:
    uid="018a210d-8ba4-705c-b111-1f1776f7f578"
    def __init__(self):
        self.balance=30
        self.posts=0
        self.status=["SUCCEEDED"]
        self.fail_post=False
        self.glb=(meshy.ROOT/"public/models/cultivation/lod/master-2.glb").read_bytes()

    def api(self,path,payload=None):
        if payload is not None:
            self.posts+=1
            assert payload["texture_model"]=="meshy-7" and len(payload["image_urls"])==3
            if self.fail_post:raise RuntimeError("lost response")
            return {"result":self.uid}
        if path.endswith("/balance"):return {"balance":self.balance}
        return dict(id=self.uid,status=self.status.pop(0) if len(self.status)>1 else self.status[0],
                    consumed_credits=30,model_urls={"glb":"model"},texture_urls=[{"base_color":"color"}])

    def asset(self,url):
        return self.glb if url=="model" else png(33)


class Workflow(unittest.TestCase):
    def setUp(self):
        parent=meshy.RUN.parent/"offline-tests"
        parent.mkdir(parents=True,exist_ok=True)
        self.temp=tempfile.TemporaryDirectory(dir=parent)
        self.addCleanup(self.temp.cleanup)
        self.refs=Path(self.temp.name)
        self.run=self.refs/"run"
        for i,name in enumerate(("front","side","back")):
            (self.refs/(name+".png")).write_bytes(png(i))
        self.client=Fake()

    def start(self):
        return meshy.begin(self.client,self.run,self.refs,30)

    def test_png(self):
        self.assertEqual(png_size(png(5)),(32,32))
        for invalid in [png(0,31),png(1)[:-4],b"not PNG",png(1)+b"x"]:
            with self.assertRaises(ValueError):png_size(invalid)

    def test_duplicate_or_mismatched_views(self):
        for data in [png(0),png(2,48)]:
            (self.refs/"back.png").write_bytes(data)
            with self.assertRaises(ValueError):meshy.references(self.refs)

    def test_budget_and_approval(self):
        for approval,params in [(0,None),(31,None),(30,dict(meshy.PARAMS,geometry_resolution="2k"))]:
            with self.assertRaises(ValueError):meshy.begin(self.client,self.run,self.refs,approval,params)
        self.client.balance=29
        with self.assertRaises(ValueError):self.start()
        self.assertEqual(self.client.posts,0)

    def test_duplicate_post(self):
        self.start()
        with self.assertRaises(FileExistsError):self.start()
        self.assertEqual(self.client.posts,1)

    def test_lost_response(self):
        self.client.fail_post=True
        with self.assertRaises(RuntimeError):self.start()
        with self.assertRaises(ValueError):meshy.resume(self.client,self.run)
        with self.assertRaises(FileExistsError):self.start()
        meshy.resume(self.client,self.run,recover=self.client.uid)
        self.assertEqual(self.client.posts,1)

    def test_partial_poll_and_download(self):
        self.start()
        self.client.status=["PENDING","IN_PROGRESS","SUCCEEDED"]
        with self.assertRaises(ValueError):meshy.resume(self.client,self.run,interval=0,attempts=1)
        meshy.resume(self.client,self.run,interval=0)
        manifest=json.loads((self.run/"task.json").read_text())
        self.assertEqual(manifest["files"]["master.glb"]["sha256"],sha(self.client.glb))
        with patch.object(self.client,"api",side_effect=AssertionError):meshy.resume(self.client,self.run)
        (self.run/"master.glb").write_bytes(b"corrupt")
        meshy.resume(self.client,self.run)
        self.assertEqual(self.client.posts,1)
        self.assertEqual((self.run/"master.glb").read_bytes(),self.client.glb)

    def test_failed_task(self):
        self.start()
        self.client.status=["FAILED"]
        with self.assertRaises(ValueError):meshy.resume(self.client,self.run)
        self.assertFalse((self.run/"master.glb").exists())

    def test_external_glb(self):
        data=json.dumps({"asset":{"version":"2.0"},"meshes":[{}],"images":[{"uri":"file:///example"}]}).encode()
        data+=b' '*(-len(data)%4)
        glb=struct.pack("<4sIII4s",b'glTF',2,28+len(data),len(data),b'JSON')+data+struct.pack("<I4s",0,b'BIN\0')
        with self.assertRaisesRegex(ValueError,"self-contained"):glb_document(glb)

    def test_transport_boundary(self):
        client=meshy.Client()
        for url in ["http://assets.meshy.ai/a","https://assets.meshy.ai.example/a","https://api.meshy.ai/a"]:
            with self.assertRaises(ValueError):client.asset(url)
        with patch.dict("os.environ",{},clear=True):
            with self.assertRaises(ValueError):client.api("/openapi/v1/balance")
        with patch.object(client,"read",return_value=b"asset") as read:
            client.asset("https://assets.meshy.ai/a")
            self.assertIsNone(read.call_args.args[0].get_header("Authorization"))
        self.assertIsNone(meshy.NoRedirect().redirect_request(Request("https://assets.meshy.ai/a")))


if __name__=="__main__":unittest.main()
