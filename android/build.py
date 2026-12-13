"""Build the Musiz Musi Android APK (no Gradle needed).

Uses the JDK and Android SDK in D:\\dev-tools. Run:  python build.py
Output: ..\\Musiz-Musi.apk
"""
import os, shutil, subprocess, sys, zipfile, secrets, glob

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.dirname(HERE)
TOOLS = r'D:\dev-tools'
JDK = glob.glob(os.path.join(TOOLS, 'jdk-17*'))[0]
SDK = os.path.join(TOOLS, 'android-sdk')
BT = glob.glob(os.path.join(SDK, 'build-tools', '*'))[0]
ANDROID_JAR = glob.glob(os.path.join(SDK, 'platforms', 'android-34*', 'android.jar'))[0]
OUT = os.path.join(HERE, 'build')
APK = os.path.join(WEB, 'Musiz-Musi.apk')
VERSION_CODE, VERSION_NAME = 7, '1.6'

env = dict(os.environ, JAVA_HOME=JDK, PATH=os.path.join(JDK, 'bin') + os.pathsep + os.environ['PATH'])


def run(cmd):
    shown = ['***' if 'pass' in c.lower() and i and cmd[i - 1].startswith('-') and 'pass' in cmd[i - 1] else c for i, c in enumerate(cmd)]
    print('>', ' '.join(os.path.basename(c) if i == 0 else c for i, c in enumerate(shown))[:160])
    r = subprocess.run(cmd, env=env, shell=cmd[0].endswith('.bat'), capture_output=True, text=True)
    if r.returncode:
        print(r.stdout, r.stderr)
        sys.exit('build failed')
    return r.stdout


shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT)

# 1. web app -> assets/www
www = os.path.join(OUT, 'assets', 'www')
os.makedirs(www)
for f in ['index.html', 'manifest.webmanifest']:
    shutil.copy(os.path.join(WEB, f), www)
for d in ['css', 'js', 'icons']:
    shutil.copytree(os.path.join(WEB, d), os.path.join(www, d))

# 2. resources
run([os.path.join(BT, 'aapt2.exe'), 'compile', '--dir', os.path.join(HERE, 'res'), '-o', os.path.join(OUT, 'res.zip')])
gen = os.path.join(OUT, 'gen')
unsigned = os.path.join(OUT, 'unsigned.apk')
run([os.path.join(BT, 'aapt2.exe'), 'link', '-o', unsigned, '-I', ANDROID_JAR,
     '--manifest', os.path.join(HERE, 'AndroidManifest.xml'), '-R', os.path.join(OUT, 'res.zip'),
     '-A', os.path.join(OUT, 'assets'), '--java', gen, '--auto-add-overlay',
     '--min-sdk-version', '24', '--target-sdk-version', '34',
     '--version-code', str(VERSION_CODE), '--version-name', VERSION_NAME, '-0', 'mp3'])

# 3. java -> dex
classes = os.path.join(OUT, 'classes')
srcs = glob.glob(os.path.join(HERE, 'src', '**', '*.java'), recursive=True) + glob.glob(os.path.join(gen, '**', '*.java'), recursive=True)
run([os.path.join(JDK, 'bin', 'javac.exe'), '-source', '8', '-target', '8', '-Xlint:-options', '-encoding', 'UTF-8',
     '-bootclasspath', ANDROID_JAR, '-classpath', os.path.join(BT, 'core-lambda-stubs.jar'), '-d', classes] + srcs)
dexdir = os.path.join(OUT, 'dex')
os.makedirs(dexdir)
run([os.path.join(BT, 'd8.bat'), '--release', '--min-api', '24', '--lib', ANDROID_JAR, '--output', dexdir]
    + glob.glob(os.path.join(classes, '**', '*.class'), recursive=True))
with zipfile.ZipFile(unsigned, 'a', zipfile.ZIP_DEFLATED) as z:
    z.write(os.path.join(dexdir, 'classes.dex'), 'classes.dex')

# 4. align + sign
aligned = os.path.join(OUT, 'aligned.apk')
run([os.path.join(BT, 'zipalign.exe'), '-f', '-p', '4', unsigned, aligned])
ks = os.path.join(HERE, 'musiz-release.keystore')
props = os.path.join(HERE, 'keystore.properties')
if not os.path.exists(ks):
    pw = secrets.token_urlsafe(18)
    with open(props, 'w') as f:
        f.write(f'password={pw}\n')
    run([os.path.join(JDK, 'bin', 'keytool.exe'), '-genkeypair', '-keystore', ks, '-alias', 'musiz', '-keyalg', 'RSA',
         '-keysize', '2048', '-validity', '10000', '-storepass', pw, '-keypass', pw, '-dname', 'CN=Musiz Musi'])
pw = open(props).read().split('=', 1)[1].strip()
run([os.path.join(BT, 'apksigner.bat'), 'sign', '--ks', ks, '--ks-key-alias', 'musiz', '--ks-pass', 'pass:' + pw,
     '--key-pass', 'pass:' + pw, '--out', APK, aligned])
print(run([os.path.join(BT, 'apksigner.bat'), 'verify', '--print-certs', APK]).splitlines()[0])
print(f'\nAPK ready: {APK}  ({os.path.getsize(APK) / 1048576:.1f} MB)')
