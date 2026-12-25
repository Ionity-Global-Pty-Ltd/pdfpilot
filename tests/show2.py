import io, glob, os
for p in glob.glob(r"C:\Users\Johan PC\AppData\Local\Temp\pp-dl-*"):
    fs = os.listdir(p)
    if fs:
        print(p, [(f, os.path.getsize(os.path.join(p, f))) for f in fs])
        for f in fs:
            b = io.open(os.path.join(p, f), 'rb').read()
            print(f, len(b), b[:20], b[-60:])
