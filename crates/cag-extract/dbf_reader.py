import struct
def read_dbf(path, enc='cp1252'):
    b=open(path,'rb').read()
    n,hl,rl=struct.unpack('<IHH',b[4:12])
    fields=[];i=32
    while b[i]!=0x0D:
        name=b[i:i+11].split(b'\0')[0].decode();t=chr(b[i+11]);ln=b[i+16];dc=b[i+17];fields.append((name,t,ln,dc));i+=32
    rows=[]
    for r in range(n):
        rec=b[hl+r*rl:hl+(r+1)*rl]
        if rec[0:1]==b'*': continue
        o=1;d={}
        for name,t,ln,dc in fields:
            v=rec[o:o+ln].decode(enc,errors='replace').strip();o+=ln
            d[name]=v
        rows.append(d)
    return fields,rows
