"""Local dev server with no-cache headers so edits show up immediately."""
import http.server

class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        super().end_headers()

if __name__ == "__main__":
    http.server.ThreadingHTTPServer(("0.0.0.0", 8090), NoCacheHandler).serve_forever()