"""Serveur local de développement : sert app/ comme `python -m http.server`, mais sans cache navigateur.

Sans ça, le navigateur garde d'anciens modules JS et mélange ancien et nouveau code après une modification.
Usage : python outils/serveur.py [port]   (8080 par défaut)
"""
import functools
import http.server
import pathlib
import sys


class SansCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
racine = pathlib.Path(__file__).resolve().parent.parent / 'app'
print(f'http://localhost:{port}/  (dossier {racine})', flush=True)  # flush : Lighthouse CI attend cette ligne
http.server.ThreadingHTTPServer(('', port), functools.partial(SansCache, directory=str(racine))).serve_forever()
