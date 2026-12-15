"""Import if needed, validate the archive and serve only the reviewed snapshot."""
import argparse
import os
import subprocess
import sys
from pathlib import Path
import build
import serve

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--refresh',action='store_true',help='Sign into Yahoo and replace the local import')
    args=parser.parse_args()
    os.umask(0o077)
    os.chdir(Path(__file__).resolve().parent)
    if args.refresh or not (build.PRIVATE/'archive.json').exists():
        subprocess.run([sys.executable,'-B','yahoo.py'],check=True)
    if not (build.PRIVATE/'owners.csv').exists():
        raise SystemExit('Missing private/owners.csv. Check the import before publishing.')
    archive=build.load()
    build.build(archive,False,serve.ROOT)
    serve.serve()

if __name__=='__main__':
    try:
        main()
    except subprocess.CalledProcessError as exc:
        raise SystemExit(exc.returncode)
    except (ValueError,OSError,KeyError,build.sqlite3.IntegrityError) as exc:
        raise SystemExit(f'Sharing stopped. {exc}')
