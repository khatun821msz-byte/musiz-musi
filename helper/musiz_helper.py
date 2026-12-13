"""Musiz Musi PC helper: downloads audio/video from links (YouTube, Instagram, ...) with yt-dlp
and hands the files to the Musiz Musi app on your phone.

Run "Start PC Downloader.bat". Keep this window open while you download on the phone.
"""
import hashlib
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

VERSION = '1.0'
PORT = int(os.environ.get('MUSIZ_HELPER_PORT', '8787'))
HERE = Path(__file__).resolve().parent
OUT = Path(os.environ.get('MUSIZ_DL_DIR', r'D:\Musiz Musi Downloads'))
WORK = OUT / '.work'
CFG_FILE = HERE / 'config.json'
CLOUDFLARED = [Path(r'D:\dev-tools\cloudflared\cloudflared-windows-amd64.exe'), Path(r'D:\dev-tools\cloudflared\cloudflared.exe'),
               Path(r'C:\Program Files (x86)\cloudflared\cloudflared.exe'), Path(r'C:\Program Files\cloudflared\cloudflared.exe')]

try:
    import yt_dlp
except ImportError:
    print('yt-dlp is missing. Install it with:  python -m pip install -U yt-dlp')
    input('Press Enter to close'); sys.exit(1)

# ---------- pairing code (stays the same between runs) ----------
cfg = {}
if CFG_FILE.exists():
    try: cfg = json.loads(CFG_FILE.read_text('utf-8'))
    except Exception: cfg = {}
if not re.fullmatch(r'[A-Z2-9]{8}', cfg.get('code', '')):
    cfg['code'] = ''.join(secrets.choice('ABCDEFGHJKMNPQRSTUVWXYZ23456789') for _ in range(8))
    CFG_FILE.write_text(json.dumps(cfg, indent=1), 'utf-8')
CODE = cfg['code']
TOPIC = 'musizmusi-' + hashlib.sha256(CODE.encode()).hexdigest()[:24]  # the phone works this out from the code

state = {'lan': None, 'tunnel': None, 'published': None}
jobs = {}
lock = threading.Lock()


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))  # no packet is sent
        return s.getsockname()[0]
    except Exception:
        return '127.0.0.1'
    finally:
        s.close()


def safe_name(s, n=90):
    s = re.sub(r'[\\/:*?"<>|\r\n\t]+', ' ', str(s or '')).strip(' .')
    return (s[:n].strip() or 'download')


def ffmpeg():
    return shutil.which('ffmpeg')


# ---------- downloading ----------
def run_job(job):
    jdir = WORK / job['id']
    jdir.mkdir(parents=True, exist_ok=True)

    def hook(d):
        if d.get('status') == 'downloading':
            tot = d.get('total_bytes') or d.get('total_bytes_estimate') or 0
            got = d.get('downloaded_bytes') or 0
            job['status'] = 'downloading'
            if tot: job['progress'] = max(job['progress'], min(0.95, got / tot * 0.95))
        elif d.get('status') == 'finished':
            job['status'] = 'processing'

    video = job['mode'] == 'video'
    args = ['--no-playlist', '--no-warnings', '--restrict-filenames', '-o', str(jdir / 'media.%(ext)s'),
            '--write-thumbnail', '--convert-thumbnails', 'jpg', '--embed-metadata', '--js-runtimes', 'node']
    if video:
        args += ['-f', 'bv*[vcodec^=avc1][height<=720]+ba[ext=m4a]/b[ext=mp4][vcodec^=avc1][height<=720]/bv*[height<=720]+ba/b[height<=720]/b',
                 '--merge-output-format', 'mp4']
    else:
        args += ['-f', 'ba[ext=m4a]/ba/b', '-x', '--audio-format', 'm4a', '--audio-quality', '0']
    cookies = HERE / 'cookies.txt'
    if cookies.exists():
        args += ['--cookies', str(cookies)]
    elif cfg.get('cookies_browser'):
        args += ['--cookies-from-browser', cfg['cookies_browser']]
    try:
        opts = yt_dlp.parse_options(args).ydl_opts
        opts['progress_hooks'] = [hook]
        opts['quiet'] = True
        opts['noprogress'] = True
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(job['url'], download=True)
            if info and info.get('entries'):
                info = next((e for e in info['entries'] if e), info)
        job['status'] = 'processing'
        media = [p for p in jdir.iterdir() if p.stem == 'media' and p.suffix.lower() in ('.m4a', '.mp4', '.mp3', '.webm', '.mkv', '.mov', '.opus', '.ogg', '.aac')]
        if not media:
            raise RuntimeError('No file was produced')
        f = media[0]
        if video:
            f = make_phone_friendly_video(f)
        title = (info or {}).get('track') or (info or {}).get('title') or 'Download'
        artist = (info or {}).get('artist') or (info or {}).get('uploader') or (info or {}).get('channel') or ''
        kind = 'Video' if video else 'Audio'
        dest_dir = OUT / kind
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest = dest_dir / f'{safe_name(title)}{f.suffix.lower()}'
        k = 2
        while dest.exists():
            dest = dest_dir / f'{safe_name(title)} ({k}){f.suffix.lower()}'; k += 1
        shutil.move(str(f), dest)
        thumb = next((p for p in jdir.glob('*.jpg')), None)
        if thumb:
            tdest = OUT / '.thumbs' / (job['id'] + '.jpg'); tdest.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(thumb), tdest); job['thumb_path'] = str(tdest)
        job.update(status='done', progress=1.0, title=title, artist=artist, duration=(info or {}).get('duration') or 0,
                   file_path=str(dest), file_name=dest.name, size=dest.stat().st_size,
                   mime='video/mp4' if dest.suffix.lower() == '.mp4' else 'audio/mp4' if dest.suffix.lower() == '.m4a' else 'application/octet-stream')
        print(f'  ✓ {kind}: {dest.name}')
    except Exception as e:
        msg = re.sub(r'\x1b\[[0-9;]*m', '', str(e)).replace('ERROR: ', '')
        if 'login' in msg.lower() or 'cookies' in msg.lower() or 'rate-limit' in msg.lower():
            msg += '  (This site wants you to be logged in. See "Instagram / private videos" in the helper README.)'
        job.update(status='error', error=msg[:400])
        print(f'  ✗ {job["url"]}: {msg[:200]}')
    finally:
        shutil.rmtree(jdir, ignore_errors=True)


def make_phone_friendly_video(f):
    """iPhones only play H.264 + AAC video reliably; re-encode anything else."""
    ff = ffmpeg()
    if not ff:
        return f
    probe = shutil.which('ffprobe')
    vcodec = acodec = ''
    if probe:
        try:
            out = subprocess.run([probe, '-v', 'error', '-show_entries', 'stream=codec_type,codec_name', '-of', 'json', str(f)],
                                 capture_output=True, text=True, timeout=60).stdout
            for s in json.loads(out).get('streams', []):
                if s.get('codec_type') == 'video' and not vcodec: vcodec = s.get('codec_name', '')
                if s.get('codec_type') == 'audio' and not acodec: acodec = s.get('codec_name', '')
        except Exception:
            pass
    if f.suffix.lower() == '.mp4' and vcodec == 'h264' and acodec in ('aac', ''):
        return f
    out = f.with_name('phone.mp4')
    vargs = ['-c:v', 'copy'] if vcodec == 'h264' else ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p']
    aargs = ['-c:a', 'copy'] if acodec == 'aac' else ['-c:a', 'aac', '-b:a', '160k']
    r = subprocess.run([ff, '-y', '-loglevel', 'error', '-i', str(f), *vargs, *aargs, '-movflags', '+faststart', str(out)])
    return out if r.returncode == 0 and out.exists() else f


# ---------- web server ----------
STATUS_PAGE = '''<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Musiz Musi PC Downloader</title><style>
body{font-family:system-ui,sans-serif;background:#0d0b14;color:#eee;display:grid;place-items:center;min-height:100vh;margin:0}
.c{max-width:560px;padding:32px;text-align:center}.code{font:800 56px/1.1 ui-monospace,monospace;letter-spacing:.12em;color:#fff;
background:linear-gradient(135deg,#a855f7,#ec4899);padding:18px 26px;border-radius:20px;margin:18px 0}.m{color:#aaa;font-size:15px;line-height:1.6}
b{color:#fff}.ok{color:#4ade80}.warn{color:#fbbf24}</style></head><body><div class="c"><h1>Musiz Musi · PC Downloader</h1>
<p class="m">On your phone open Musiz Musi → <b>Downloader</b> → <b>Connect PC</b>, and type this code:</p>
<div class="code">__CODE__</div><p class="m">__NET__</p><p class="m">Keep the black helper window open while you download.<br>Files are also saved on this PC in <b>__OUT__</b></p></div></body></html>'''


class Handler(BaseHTTPRequestHandler):
    server_version = 'MusizHelper/' + VERSION

    def log_message(self, *a):
        pass

    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Musiz-Code')
        self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Access-Control-Max-Age', '600')

    def send_json(self, obj, code=200):
        b = json.dumps(obj).encode()
        self.send_response(code); self.cors()
        self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store')
        self.end_headers(); self.wfile.write(b)

    def authed(self):
        if self.headers.get('X-Musiz-Code', '').strip().upper() == CODE:
            return True
        self.send_json({'error': 'Wrong code. Check the code shown on your PC.'}, 401)
        return False

    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()

    def do_GET(self):
        p = urlparse(self.path).path.rstrip('/')
        if p in ('', '/index.html'):
            if self.client_address[0] not in ('127.0.0.1', '::1'):
                return self.send_json({'app': 'musiz-helper'})
            net = (f'<span class="ok">Ready from anywhere</span> (secure link active)' if state['tunnel'] else
                   f'<span class="warn">Home Wi-Fi only</span> · phone and PC must be on the same Wi-Fi')
            b = STATUS_PAGE.replace('__CODE__', CODE).replace('__NET__', net).replace('__OUT__', str(OUT)).encode()
            self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
            return
        if p == '/ping':
            if not self.authed(): return
            return self.send_json({'app': 'musiz-helper', 'version': VERSION, 'name': socket.gethostname(), 'ffmpeg': bool(ffmpeg())})
        m = re.fullmatch(r'/jobs/([0-9a-f]{12})(/file|/thumb)?', p)
        if m:
            if not self.authed(): return
            job = jobs.get(m.group(1))
            if not job: return self.send_json({'error': 'Not found'}, 404)
            if not m.group(2): return self.send_json(public(job))
            path = job.get('file_path') if m.group(2) == '/file' else job.get('thumb_path')
            if not path or not os.path.exists(path): return self.send_json({'error': 'Not ready'}, 404)
            return self.send_file(path, job.get('mime') if m.group(2) == '/file' else 'image/jpeg')
        if p == '/jobs':
            if not self.authed(): return
            return self.send_json([public(j) for j in sorted(jobs.values(), key=lambda j: -j['created'])[:30]])
        self.send_json({'error': 'Not found'}, 404)

    def send_file(self, path, mime):
        size = os.path.getsize(path)
        self.send_response(200); self.cors()
        self.send_header('Content-Type', mime or 'application/octet-stream'); self.send_header('Content-Length', str(size)); self.end_headers()
        with open(path, 'rb') as fh:
            shutil.copyfileobj(fh, self.wfile, 256 * 1024)

    def do_POST(self):
        p = urlparse(self.path).path.rstrip('/')
        if p != '/jobs': return self.send_json({'error': 'Not found'}, 404)
        if not self.authed(): return
        try:
            n = int(self.headers.get('Content-Length', '0') or 0)
            body = json.loads(self.rfile.read(min(n, 65536)) or b'{}')
        except Exception:
            return self.send_json({'error': 'Bad request'}, 400)
        url = str(body.get('url', '')).strip()
        mode = 'video' if body.get('mode') == 'video' else 'audio'
        if not re.match(r'^https?://', url, re.I):
            return self.send_json({'error': 'That is not a web link'}, 400)
        job = {'id': uuid.uuid4().hex[:12], 'url': url, 'mode': mode, 'status': 'queued', 'progress': 0.0, 'created': time.time(),
               'title': '', 'artist': '', 'error': ''}
        jobs[job['id']] = job
        print(f'→ {mode}: {url}')
        threading.Thread(target=run_job, args=(job,), daemon=True).start()
        self.send_json(public(job))


def public(j):
    return {k: j.get(k) for k in ('id', 'url', 'mode', 'status', 'progress', 'title', 'artist', 'duration', 'file_name', 'size', 'mime', 'error')} | {
        'thumb': bool(j.get('thumb_path'))}


# ---------- secure link (Cloudflare quick tunnel) + address relay ----------
def start_tunnel():
    exe = next((str(p) for p in CLOUDFLARED if p.exists()), None) or shutil.which('cloudflared')
    if not exe:
        return
    proc = subprocess.Popen([exe, 'tunnel', '--no-autoupdate', '--url', f'http://127.0.0.1:{PORT}'],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))

    def read():
        for line in proc.stdout:
            m = re.search(r'https://[a-z0-9-]+\.trycloudflare\.com', line)
            if m and not state['tunnel']:
                state['tunnel'] = m.group(0)
                publish()
    threading.Thread(target=read, daemon=True).start()
    import atexit; atexit.register(proc.terminate)


def publish():
    """Post this PC's current address to a private relay topic (derived from the code) so the phone finds it."""
    msg = json.dumps({'url': state['tunnel'] or f'http://{state["lan"]}:{PORT}', 'lan': f'http://{state["lan"]}:{PORT}', 't': int(time.time())})
    try:
        req = urllib.request.Request(f'https://ntfy.sh/{TOPIC}', data=msg.encode(), method='POST', headers={'Cache': 'yes', 'Title': 'musiz'})
        urllib.request.urlopen(req, timeout=15).read()
        state['published'] = time.time()
    except Exception as e:
        print('  (could not publish address:', e, ')')


def republish_loop():
    while True:
        time.sleep(5 * 3600)
        state['lan'] = lan_ip(); publish()


def main():
    OUT.mkdir(parents=True, exist_ok=True); WORK.mkdir(parents=True, exist_ok=True)
    state['lan'] = lan_ip()
    srv = ThreadingHTTPServer(('0.0.0.0', PORT), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    start_tunnel()
    for _ in range(40):
        if state['tunnel']: break
        time.sleep(0.5)
    if not state['tunnel']:
        publish()
    print('=' * 58)
    print('  Musiz Musi · PC Downloader', VERSION)
    print('=' * 58)
    print(f'  Code for your phone:   {CODE}')
    print(f'  Connection:            ' + ('secure link, works anywhere' if state['tunnel'] else f'home Wi-Fi only ({state["lan"]})'))
    print(f'  Saving files to:       {OUT}')
    print(f'  ffmpeg:                {"found" if ffmpeg() else "NOT FOUND (videos may not play on iPhone)"}')
    print('  Keep this window open while downloading. Close it to stop.')
    print('-' * 58)
    threading.Thread(target=republish_loop, daemon=True).start()
    if not os.environ.get('MUSIZ_NO_BROWSER'):
        webbrowser.open(f'http://localhost:{PORT}/')
    try:
        while True: time.sleep(3600)
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
