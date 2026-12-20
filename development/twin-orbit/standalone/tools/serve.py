from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parents[1]/"dist")
class Handler(SimpleHTTPRequestHandler):
    def translate_path(self,path):
        if path.startswith("/twin-orbit/"):path=path[len("/twin-orbit"):]
        return super().translate_path(path)
with ThreadingHTTPServer(("127.0.0.1",int(os.getenv("PORT","8080"))),Handler) as server:
    url="http://127.0.0.1:%d/"%server.server_port
    print(url,url+"twin-orbit/",sep="\n",flush=True)
    server.serve_forever()
