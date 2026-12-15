"""Prepare a reviewed GitHub Pages build or push it from a clean clone."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent
REPO = 'https://github.com/wad3g/the-league.git'
SOURCE = (
    '.gitignore', 'README.md', 'GUIDE.md', 'HANDOFF.md', 'app.html', 'build.py',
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
    # The full research package and download controls stay on Tailscale.
    if 'id="json"' in html:
        start = html.index('<div class="filters"><button id="json">')
        end = html.index('<h2>Season coverage</h2>',start)
        html = html[:start] + html[end:]
        html = ''.join(line for line in html.splitlines(keepends=True)
                       if not line.strip().startswith("$('json').onclick="))
    html = html.replace('Data &amp; exports','Coverage').replace('Data & exports','Coverage')
    if any(x in html for x in ['.zip', 'Save full JSON', 'Download agent package', 'manager-review']):
        raise ValueError('Unexpected research download in Pages build')
    for name in SOURCE:
        shutil.copyfile(ROOT / name, dest / name)
        (dest / name).chmod(0o755 if name.endswith('.command') else 0o644)
    docs = dest / 'docs'
    docs.mkdir()
    (docs / 'index.html').write_text(html)
    (docs / '.nojekyll').touch()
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
        print('Pages publishing source is main /docs. Check https://github.com/wad3g/the-league/settings/pages')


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
