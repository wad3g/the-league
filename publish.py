"""Prepare a reviewed GitHub Pages build or push it from a clean clone."""
import argparse
import base64
import csv
import io
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parent
REPO = 'https://github.com/wad3g/the-league.git'
SOURCE = (
    '.gitignore', 'README.md', 'GUIDE.md', 'HANDOFF.md', 'app.html', 'history-ui.js', 'build.py', 'import_trades.py',
    'history.py', 'snapshot.py', 'serve.py', 'Start-League.command', 'launch.py',
    'yahoo.py', 'login.py', 'callback_tls.py', 'test_book.py', 'test_dashboard.py',
    'test_login.py', 'test_ui.js', 'test_history.js', 'test_snapshot.js',
    'publish.py', 'Publish-League.command',
)
SITE = ('index.html',)


def prepare(dest):
    dest.mkdir(exist_ok=True, parents=True)
    if any(p.name != '.git' for p in dest.iterdir()):
        raise ValueError('Use an empty destination for staging.')
    site = ROOT / 'public'
    if not (site / 'index.html').exists():
        site = ROOT / 'docs'
    html = (site / 'index.html').read_text()
    payload = html.split('const db=', 1)[1].split(', $=id=>', 1)[0]
    archive = json.loads(payload)
    meta = archive['meta']
    if meta.get('sample') or not meta.get('history') or meta.get('warnings'):
        raise ValueError('Review the historical build before publishing.')
    if '@' in payload or 'profiles.sports.yahoo' in payload:
        raise ValueError('Check the data for contact information.')
    # The public UI uses original names and stable IDs. Keep review evidence local.
    archive.pop('aliases', None)
    for t in archive.get('standings', []):
        t.pop('alias_status', None)
    html = html.replace(payload, json.dumps(archive,ensure_ascii=False,allow_nan=False).replace('<',r'\u003c'),1)
    # The full research package and download controls stay on Tailscale.
    if 'id="json"' in html:
        start = html.index('<div class="filters"><button id="json">')
        end = html.index('<h2>Season coverage</h2>',start)
        html = html[:start] + html[end:]
        html = ''.join(line for line in html.splitlines(keepends=True)
                       if not line.strip().startswith("$('json').onclick="))
    html = html.replace('Data &amp; exports','Coverage').replace('Data & exports','Coverage')
    local_download = '<a id="download-data" href="league-data.zip" download>Download Data</a>'
    if local_download not in html:
        raise ValueError('Could not locate the header download link.')
    html = html.replace(local_download, '<!--PUBLIC_DOWNLOAD-->')
    if any(x in html for x in ['.zip', 'Save full JSON', 'Download agent package', 'manager-review']):
        raise ValueError('Unexpected research download in Pages build')
    for name in SOURCE:
        shutil.copyfile(ROOT / name, dest / name)
        (dest / name).chmod(0o755 if name.endswith('.command') else 0o644)
    docs = dest / 'docs'
    docs.mkdir()
    (docs / '.nojekyll').touch()
    bundle = io.BytesIO()
    with zipfile.ZipFile(bundle, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('league.json', json.dumps(archive, ensure_ascii=False, indent=2))
        for name, rows in archive.items():
            if not isinstance(rows, list) or not rows or not isinstance(rows[0], dict):
                continue
            buf = io.StringIO(newline='')
            writer = csv.DictWriter(buf, fieldnames=list(rows[0]), extrasaction='raise')
            writer.writeheader()
            writer.writerows(rows)
            z.writestr(name + '.csv', buf.getvalue())
    download = base64.b64encode(bundle.getvalue()).decode('ascii')
    html = html.replace('<!--PUBLIC_DOWNLOAD-->',
                        '<a href="data:application/zip;base64,' + download + '" download="league-public-data.zip">Download Data</a>')
    if 'download="league-public-data.zip"' not in html:
        raise ValueError('Could not add the public download link.')
    (docs / 'index.html').write_text(html)
    print('Validated dashboard-only GitHub Pages build.')


def push():
    with tempfile.TemporaryDirectory() as tmp:
        staging = Path(tmp) / 'stage'
        prepare(staging)
        checkout = Path(tmp) / 'repo'
        subprocess.run(['git', 'clone', '--single-branch', REPO, str(checkout)], check=True)
        def git(*args):
            return subprocess.run(['git', *args], cwd=checkout, check=True, text=True,
                                  stdout=subprocess.PIPE).stdout.strip()
        if not git('branch', '-a'):
            git('symbolic-ref', 'HEAD', 'refs/heads/main')
        if git('branch', '--show-current') != 'main':
            raise ValueError('Check the default branch. Expected main.')
        if (checkout / 'docs').is_symlink():
            raise ValueError('Unexpected link for docs.')
        if (checkout / 'docs').exists():
            extra = {p.name for p in (checkout / 'docs').iterdir()} - set(SITE) - {'.nojekyll'}
            if extra:
                raise ValueError('Review existing files in docs before publishing.')
        files = []
        for f in staging.rglob('*'):
            if not f.is_file():
                continue
            path = f.relative_to(staging)
            target = checkout / path
            if target.is_symlink() or target.parent.is_symlink():
                raise ValueError('Unexpected symlink in checkout.')
            target.parent.mkdir(exist_ok=True)
            shutil.copy2(f, target)
            files.append(str(path))
        git('add', '--', *files)
        if git('status', '--porcelain'):
            git('commit', '-m', 'Publish reviewed league archive and dashboard')
            git('push', 'origin', 'HEAD:main')
        print('GitHub main', git('rev-parse', 'HEAD'))
        # Publish only the two static assets. Reuse an existing Pages history.
        pages = Path(tmp) / 'pages'
        if subprocess.run(['git', 'ls-remote', '--exit-code', '--heads', REPO,
                           'refs/heads/gh-pages'], stdout=subprocess.DEVNULL).returncode == 2:
            pages.mkdir()
            subprocess.run(['git', 'init', '-b', 'gh-pages', str(pages)], check=True)
            subprocess.run(['git', '-C', str(pages), 'remote', 'add', 'origin', REPO], check=True)
        else:
            subprocess.run(['git', 'clone', '--single-branch', '--branch', 'gh-pages',
                            REPO, str(pages)], check=True)
        checkout = pages
        assets = ['.nojekyll', *SITE]
        if any(p.is_symlink() or p.name not in assets + ['.git'] for p in pages.iterdir()):
            raise ValueError('Unexpected files in gh-pages. Review before deploying.')
        for name in assets:
            shutil.copy2(staging / 'docs' / name, pages / name)
        git('add', '--', *assets)
        if git('status', '--porcelain'):
            git('commit', '-m', 'Deploy dashboard only')
            git('push', 'origin', 'HEAD:gh-pages')
        print('GitHub Pages', git('rev-parse', 'HEAD'))
        print('https://wad3g.github.io/the-league/')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--stage', type=Path)
    group.add_argument('--push', action='store_true')
    args = parser.parse_args()
    if args.push:
        push()
    else:
        prepare(args.stage)
