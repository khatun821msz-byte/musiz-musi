"""Musiz Musi local server: serves the app on http://localhost:8765 and opens it."""
import http.server, socketserver, webbrowser, os, threading
PORT = 8765
os.chdir(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.webmanifest': 'application/manifest+json', '.js': 'text/javascript'}
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(('127.0.0.1', PORT), H) as httpd:
    print(f'Musiz Musi is running at http://localhost:{PORT}  (close this window to stop)')
    if os.environ.get('MUSIZ_NO_BROWSER') != '1':
        threading.Timer(0.6, lambda: webbrowser.open(f'http://localhost:{PORT}')).start()
    httpd.serve_forever()
