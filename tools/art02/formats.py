"""Offline preflight for the three references and self-contained glTF 2 binaries."""
import hashlib
import json
import struct
import zlib


def sha(data):
    return hashlib.sha256(data).hexdigest()


def png_size(data):
    if len(data) > 20_000_000 or not data.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError("Expected PNG up to 20 MB")
    pos = 8
    size = None
    compressed = bytearray()
    while pos + 12 <= len(data):
        length, tag = struct.unpack_from(">I4s", data, pos)
        end = pos + 8 + length
        if end + 4 > len(data) or zlib.crc32(data[pos+4:end]) != int.from_bytes(data[end:end+4], "big"):
            raise ValueError("Invalid PNG chunk")
        chunk = data[pos+8:end]
        if pos == 8 and tag != b'IHDR':
            raise ValueError("Missing PNG header")
        if tag == b'IHDR':
            w,h,bits,color,method,filter_method,interlace = struct.unpack(">IIBBBBB", chunk)
            if size or not (32 <= min(w,h) and max(w,h) <= 4096 and bits == 8 and color in (2,6)
                            and (method,filter_method,interlace) == (0,0,0)):
                raise ValueError("Use 8-bit RGB/RGBA, non-interlaced, 32–4096 pixels per side")
            size = w,h
            stride = 1 + w * (3 if color == 2 else 4)
        elif tag == b'IDAT':
            compressed.extend(chunk)
        elif tag == b'IEND' and length == 0 and end+4 == len(data) and size:
            decoder = zlib.decompressobj()
            raw = decoder.decompress(compressed, stride*h+1)
            if decoder.eof and not decoder.unused_data and len(raw)==stride*h and max(raw[::stride])<=4:
                return size
            break
        pos = end+4
    raise ValueError("Incomplete PNG")


def glb_document(data):
    if len(data)<28 or struct.unpack_from("<4sII",data)!=(b'glTF',2,len(data)):
        raise ValueError("Invalid GLB header")
    length,tag=struct.unpack_from("<I4s",data,12)
    if tag!=b'JSON' or length%4 or 20+length>len(data):
        raise ValueError("Invalid GLB JSON")
    doc=json.loads(data[20:20+length])
    if doc.get("asset",{}).get("version")!="2.0" or not doc.get("meshes"):
        raise ValueError("Expected glTF 2 mesh")
    def inspect(value):
        if isinstance(value, dict):
            if "uri" in value:
                raise ValueError("Only self-contained GLB buffer views are accepted")
            for child in value.values():
                inspect(child)
        elif isinstance(value,list):
            for child in value:
                inspect(child)
    inspect(doc)
    pos=20+length
    if pos+8>len(data):
        raise ValueError("Missing binary chunk")
    size,tag=struct.unpack_from("<I4s",data,pos)
    if tag!=b'BIN\0' or size%4 or pos+8+size!=len(data):
        raise ValueError("Invalid binary chunk")
    return doc
